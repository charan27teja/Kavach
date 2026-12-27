// Telegram, SMS and ring-back calls on the Pehara desk. A message is saved before anything reads it. Our own model reads
// the words, code decides what happens next. A call for help is on the desk after the first message, and the sender is
// asked only for what is missing. Every automatic reply is a fixed sentence from src/replies.ts. An officer sends every crew.
import { createHash, randomUUID } from "node:crypto";
import express from "express";
import { most } from "./limits.ts";
import { z } from "zod";
import { haversineKm } from "./geo.ts";
import { numberOf, withoutNumber } from "./contact.ts";
import { VIAS, type Ask, type Incoming, type Need, type Sender, type Via } from "./intake.ts";
import type { Facts as ModelFacts } from "./ai/text-model.ts";
import { practiceReport } from "./practice-report.ts";
import { say, type Lang, type Line, levelNames, precautions } from "./replies.ts";
import type { PracticeReaders } from "./report-queue.ts";
import { reportInput, type Hazard, type Incident, type Point, type ReportInput } from "./shared/contracts.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
import type { Media } from "./types.ts";

type City = { id: string; name: string; also?: string; center: Point };
export type Place = { name: string; point: Point; radius: number }; // how far off the real place can be, in metres
export type Heard = { words: string; language: string };
export type MessageOptions = {
  cities: City[];
  home: string; // where a report goes when the sender names no city
  /** The cities that have a desk. Everybody else is told so, and an officer still sees the message. Left out: every city. */
  served?: { ids: string[]; km: number };
  usual(city: string): Hazard; // and what it counts as until they say what happened
  find(city: string, place: string, area: string): Place | null;
  /** A place named somewhere in a text, for when no model picked it out. */
  mention?(city: string, text: string): Place | null;
  beside?(city: string, point: Point): string;
  readers?: PracticeReaders;
  /** Reads a text when our own model is off. Never used for a text that may be private. */
  backup?: ((text: string, call?: boolean) => Promise<ModelFacts>) | null;
  /** Writes down a voice note or says what a photo shows. Without it an officer has to listen. */
  hear?: ((media: Media) => Promise<Heard>) | null;
  /** An SOS that the Pehara app sent as a text message, and its news in words the app understands. */
  sos?: { bySms(text: string, from: string): { incident: string; answer: string; about: string } | null; newsBySms(incident: string): string | null };
  /** Reads a report again after the sender added something. */
  again?(incident: string, revision: number): unknown;
  lines?(): object[];
  ring?(): Promise<void>;
  clock?: () => number;
};
type Facts = { about: "rescue" | "safe" | "question" | "other"; people: number | null; place: string; priority: ReportInput["priority"]; language: string; english: string; hazard: Hazard | null; depth: NonNullable<ReportInput["depth"]>; by: "model" | "rules" };
type Thread = { key: string; via: Via; chat: string; lang: Lang; incident: string | null; asked: string | null; pin: string | null; aloud: number; at: number; phone: string | null };
/** What the desk has to remember about a report that came as a message. `guess` means nobody said what happened yet. */
type Case = { incident: string; thread: string; radius: number; guess: number; told: string | null; hinted: number; called: number };

const TALK_MS = 3 * 3600_000, MAX_IN = 30, MAX_OUT = 40, WINDOW_MS = 600_000, READ_MS = 9000, NEAR_KM = 90;
const rank = { standard: 0, urgent: 1, critical: 2 };
const levels = ["unknown", "ankle", "knee", "waist", "chest"] as const;
const digest = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);
const receipt = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;

// The model does not name the kind of disaster, because its instructions were measured without that question.
// It does translate every message, so plain word lists are enough. The first clear word wins, then the first hint.
const clear: [Hazard, RegExp][] = [
  ["earthquake", /\b(earth ?quakes?|quake|tremors?|bh[uoo]+kamp\w*)\b|भूकंप|భూకంప|زلزلہ/i],
  ["landslide", /\b(land ?slides?|mud ?slides?|rock ?slides?)\b|भूस्खलन|కొండచరియ/i],
  ["cyclone", /\b(cyclones?|hurricane|typhoon|too?fan\w*)\b|चक्रवात|तूफ़?ान|తుపాను|తుఫాను/i],
  ["fire", /\b(fires?|wildfire|flames?|aag|mantalu|agni)\b|आग|మంటలు|అగ్ని|آگ/i],
  ["flood", /\b(floods?|flooded|flooding|baa?dh|baarh|varada\w*)\b|बाढ़|बाढ़|వరద|سیلاب/i],
];
const hint: [Hazard, RegExp][] = [
  ["fire", /\b(smoke|burning|burnt|explosion|blast|cylinder|dhua?n)\b|धुआ|పొగ/i],
  ["earthquake", /\b(rubble|debris|shaking|collapsed?|building fell|wall fell)\b|मलबा|శిథిల/i],
  ["landslide", /\b(mud|boulders?|hillside|rocks fell)\b/i],
  ["cyclone", /\b(strong winds?|gale|storm)\b/i],
  ["flood", /\b(water|drown\w*|submerged?|overflow\w*|boat|paa?ni|nee?l+u|neeru|munig\w*)\b|पानी|डूब|నీళ్|నీరు|నీటి|మునిగ|پانی/i],
];
export function hazardOf(text: string): Hazard | null {
  for (const list of [clear, hint]) {
    const found = list.map(([kind, test]) => ({ kind, at: text.search(test) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0];
    if (found) return found.kind;
  }
  return null;
}
export function depthOf(text: string): Facts["depth"] {
  return /\b(chest|neck|shoulder|chhaa?ti|chaathi)\b|छाती|ఛాతీ|గొంతు/i.test(text) ? "chest" : /\b(waist|hip|kamar|nadumu)\b|कमर|నడుము/i.test(text) ? "waist"
    : /\b(knees?|ghutn\w*|moka\w*)\b|घुटन|మోకా/i.test(text) ? "knee" : /\bankles?\b|टखन|చీలమండ/i.test(text) ? "ankle" : "unknown";
}
/** The number in a short answer to "How many people need help?". */
export function headcount(text: string): number | null {
  const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"], t = text.trim();
  if (t.length > 40) return null;
  const digits = t.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966)).replace(/[౦-౯]/g, (c) => String(c.charCodeAt(0) - 0xc66)).match(/\d+/g);
  const n = digits?.length === 1 ? Number(digits[0]) : digits ? 0 : words.findIndex((w) => new RegExp("\\b" + w + "\\b", "i").test(t));
  return n > 0 && n <= 5000 ? n : null;
}
/** Without the questions of a phone call, which are stored with the answers. "Ankle, knee, waist or chest?" is not what the caller said. */
const answers = (text: string) => text.replace(/\(Asked: [^)]*\)\s*/g, "");
const script = (text: string): Lang => /[\u0C00-\u0C7F]/.test(text) ? "te" : /[\u0900-\u097F\u0600-\u06FF]/.test(text) ? "hi" : "en";
const langOf = (language: string, text: string): Lang => /telugu/i.test(language) ? "te" : /hindi|urdu/i.test(language) ? "hi" : script(text);

const HELP = /\b(help|rescue|stuck|trapped|stranded|sos|bacha+o|madad|phas\w*|sahaa?yam|kaa?paa?d\w*)\b|बचाओ|मदद|फंस|फँस|సహాయం|కాపాడ|చిక్కు|مدد|بچاؤ/i;
const HURT = /\b(emergency|ambulance|injur\w*|bleed\w*|unconscious|danger|khatra|pramaa?dam|insulin|oxygen)\b|खतरा|घायल|ప్రమాదం|గాయ/i;
/** Let short distress messages through even if the sender cannot name a hazard. */
const distress = (text: string) =>
  /^(?:please\s+|pls\s+)?(?:help(?: me| us)?|rescue(?: me| us)?|sos|flood(?:ing)?|fire|earthquake|landslide|cyclone|emergency)(?:[,:!]?\s+(?:in|at|near|from)\s+|[.!?\s]*$)/iu.test(text) ||
  /\b(?:no way out|stairs (?:are )?gone|house is (?:flooded|on fire)|water (?:is )?inside|road is blocked)\b/iu.test(text) ||
  /^(?:madad|bachao|बचाओ|मदद|సహాయం|కాపాడండి)[.!?\s]*$/iu.test(text) ||
  /\b(?:trapped|stranded|stuck|drowning|save (?:me|us)|send (?:a )?(?:boat|help|ambulance)|need (?:urgent )?help|can(?:not|'t|t) (?:get out|escape|breathe|move)|water (?:is )?(?:rising|entering)|on (?:the |a )?(?:roof|terrace)|bleeding|unconscious|injured|bachao|madad karo|phas gaye|kapadandi)\b|बचाओ|फंस|फँस|కాపాడ|చిక్కు|నీళ్లు వచ్చాయి/iu.test(text);
export const urgent = (text: string) => HELP.test(text) || HURT.test(text) || !!hazardOf(text);
const asksStatus = /\b(where|when|status|how long|coming|come|reach\w*|sent|kab|kaha+n?|eppudu|ekkada|vastun\w*|vachchara|vastara)\b|कब|कहाँ|कहां|आ रह|ఎప్పుడు|ఎక్కడ|వస్తు|వచ్చా/i;
const asksAdvice = /\b(what (should|do|can) (i|we)|what to do|kya kare\w*|kya karna|em cheyali|emi cheyali|safe)\b|क्या करें|क्या करना|ఏం చేయాలి|ఏమి చేయాలి/i;

/** Only what is certain, for when no model answers. The report then waits for an officer. */
function byRules(all: string): Facts {
  const text = answers(all);
  const n = text.match(/(\d{1,4})\s*(?:of us|people|persons?|members?|ppl|log\b|mandi|మంది|लोग)/i), hazard = hazardOf(text), depth = depthOf(text);
  const help = !!n || (HELP.test(text) && !/\b(no|not|never|without|don'?t)\b.{0,15}\b(help|rescue)/i.test(text));
  return { about: help ? "rescue" : hazard ? "other" : "question", people: n ? Number(n[1]) || null : null, place: "", priority: depth === "chest" ? "critical" : help ? "urgent" : "standard",
    language: "", english: "", hazard, depth, by: "rules" };
}

export function messages(store: SqliteIncidents, o: MessageOptions) {
  const db = store.db, now = o.clock ?? Date.now, senders = new Map<Via, Sender>();
  const busy = new Map<string, Promise<void>>(), counts = new Map<string, { in: number; out: number; until: number }>();
  store.transact(() => db.exec(`
    CREATE TABLE IF NOT EXISTS message_threads(
      key TEXT PRIMARY KEY, via TEXT NOT NULL, chat TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'en',
      incident TEXT REFERENCES incidents(id) ON DELETE SET NULL, asked TEXT, pin TEXT, aloud INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS message_cases(
      incident TEXT PRIMARY KEY REFERENCES incidents(id) ON DELETE CASCADE, thread TEXT NOT NULL,
      radius INTEGER NOT NULL DEFAULT 0, guess INTEGER NOT NULL DEFAULT 0, told TEXT, hinted INTEGER NOT NULL DEFAULT 0) STRICT;
    CREATE TABLE IF NOT EXISTS message_log(
      id TEXT PRIMARY KEY, thread TEXT NOT NULL, via TEXT NOT NULL, incident TEXT REFERENCES incidents(id) ON DELETE CASCADE,
      at INTEGER NOT NULL, who TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, waits INTEGER NOT NULL DEFAULT 0) STRICT;
    CREATE INDEX IF NOT EXISTS message_order ON message_log(incident);
    DELETE FROM message_log WHERE incident IS NULL AND at < ${Math.floor(now()) - 7 * 86400_000};
  `));
  if (!db.prepare("SELECT 1 FROM pragma_table_info('message_log') WHERE name='english'").get()) db.exec("ALTER TABLE message_log ADD COLUMN english TEXT");
  db.exec("UPDATE message_log SET who='pehara' WHERE who='kavach'"); // old name
  if (!db.prepare("SELECT 1 FROM pragma_table_info('message_threads') WHERE name='phone'").get()) db.exec("ALTER TABLE message_threads ADD COLUMN phone TEXT");
  if (!db.prepare("SELECT 1 FROM pragma_table_info('message_cases') WHERE name='called'").get()) db.exec("ALTER TABLE message_cases ADD COLUMN called INTEGER NOT NULL DEFAULT 0");
  // Texts and calls from before the desk showed numbers get theirs as well.
  for (const row of db.prepare(`SELECT i.id AS id, i.snapshot AS snapshot, t.chat AS chat FROM message_cases c JOIN message_threads t ON t.key=c.thread JOIN incidents i ON i.id=c.incident
    WHERE t.via IN ('sms','call') AND json_extract(i.snapshot,'$.resident.phone') IS NULL`).all()) {
    const item = JSON.parse(String(row.snapshot)) as Incident, phone = numberOf(String(row.chat));
    if (phone && item.resident) db.prepare("UPDATE incidents SET snapshot=? WHERE id=?").run(JSON.stringify({ ...item, resident: { ...item.resident, phone } }), String(row.id));
  }

  // ---------- What is remembered ----------
  const thread = (key: string) => db.prepare("SELECT * FROM message_threads WHERE key=?").get(key) as Thread | undefined;
  const known = (incident: string) => db.prepare("SELECT * FROM message_cases WHERE incident=?").get(incident) as Case | undefined;
  const set = (key: string, change: Partial<Omit<Thread, "key">>) => {
    for (const [name, value] of Object.entries(change)) db.prepare(`UPDATE message_threads SET ${name}=? WHERE key=?`).run(value as string | number | null, key);
  };
  const mark = (incident: string, change: Partial<Omit<Case, "incident">>) => {
    for (const [name, value] of Object.entries(change)) db.prepare(`UPDATE message_cases SET ${name}=? WHERE incident=?`).run(value as string | number | null, incident);
  };
  /** False when this delivery was here before. */
  const log = (row: { id: string; thread: string; via: Via; incident?: string | null; at: number; who: "resident" | "pehara" | "officer"; kind: string; text: string }) =>
    !!db.prepare("INSERT OR IGNORE INTO message_log(id,thread,via,incident,at,who,kind,text) VALUES (?,?,?,?,?,?,?,?)")
      .run(row.id, row.thread, row.via, row.incident ?? null, row.at, row.who, row.kind, row.text.slice(0, 2000)).changes;
  /** The report this sender is still talking about. A finished or old one is not continued. */
  function current(t: Thread | undefined): Incident | null {
    const i = t?.incident ? store.get(t.incident)?.incident : null;
    return i && i.status !== "rescued" && !i.resident?.withdrawnAt ? i : null;
  }
  function counted(key: string) {
    for (const [k, c] of counts) if (c.until < now()) counts.delete(k);
    const c = counts.get(key) ?? { in: 0, out: 0, until: now() + WINDOW_MS };
    counts.set(key, c);
    return c;
  }

  // ---------- Reading ----------
  /** `secret`: perhaps a private text, so nobody but our own model may see it. */
  async function read(text: string, secret = false, call = false): Promise<Facts> {
    const own = answers(text), full = (f: { about: Facts["about"]; people: number | null; place: string | null; priority: Facts["priority"]; language: string; english: string; hazard?: Hazard | "none" }): Facts =>
      ({ ...f, people: f.people || null, place: f.place ?? "", hazard: hazardOf(f.english) ?? hazardOf(own) ?? (f.hazard && f.hazard !== "none" ? f.hazard : null), depth: depthOf(f.english + "\n" + own), by: "model" });
    // The quick reader comes first. Gemma answers when it cannot, and alone when a text may be private.
    if (o.backup && !secret) try {
      let late: NodeJS.Timeout | undefined;
      return full(await Promise.race([o.backup(text.slice(0, 1000), call), new Promise<never>((_, no) => { late = setTimeout(() => no(Error("late")), READ_MS); })]).finally(() => clearTimeout(late)));
    } catch (error) { console.warn("Messages: the first reader did not answer. " + (error as Error).message.slice(0, 120)); }
    // An ordinary text without a danger signal is classified on this computer only.
    const model = o.readers?.local, allowed = model && (model.location === "device" ||
      ((!secret || urgent(text) || distress(text)) && o.readers?.canShare?.("", 0, false, "local") === true));
    if (allowed && (!model.ready || await model.ready())) try {
      const id = randomUUID(), stop = AbortSignal.timeout(READ_MS);
      const r = await model.read({ id, revision: 1, report: { clientReportId: id, region: o.home, hazard: "other", channel: "sms", details: text.slice(0, 1000), priority: "standard", people: null } }, stop);
      if (r !== "complex") return full({ ...r, hazard: undefined }); // our own model only repeats the kind that it was given
    } catch { console.warn("Messages: the text model did not answer."); }
    return byRules(text);
  }
  const here = o.served ? o.cities.filter((c) => o.served!.ids.includes(c.id)) : o.cities, reach = o.served?.km ?? NEAR_KM;
  const cityAt = (p: Point) => here.map((c) => ({ c, km: haversineKm(c.center, p) })).sort((a, b) => a.km - b.km).find((x) => x.km <= reach)?.c ?? null;
  /** A city the sender names. Nothing is concluded from the language or the phone number. */
  function cityIn(...texts: string[]): City | null {
    for (const text of texts) {
      const hits = here.flatMap((c) => [c.name, ...(c.also ?? "").split(" ").filter((n) => n.length > 3)].map((n) => ({ c, at: text.search(new RegExp("\\b" + n.replace(/[^\w ]/g, ".") + "\\b", "i")) }))).filter((x) => x.at >= 0);
      if (hits.length) return hits.sort((a, b) => a.at - b.at)[0].c;
    }
    return null;
  }
  /** Whether the place is in a city without a desk. Only a full name counts: the "Vijayawada highway" also runs through Hyderabad. */
  function away(f: Facts): boolean {
    const parts = f.place.toLowerCase().split(",").map((p) => p.trim()), named = (c: City) => [c.name, ...(c.also ?? "").split(" ").filter((n) => n.length > 3)].some((n) => parts.includes(n.toLowerCase()));
    return o.cities.some((c) => !here.includes(c) && named(c)) && !here.some(named);
  }
  function where(f: Facts, text: string, city?: string): { city: string; spot: Place | null } {
    const at = cityIn(f.place, f.english, f.by === "rules" ? text : "")?.id ?? city ?? o.home, own = o.cities.find((c) => c.id === at)!;
    const parts = f.place.split(",").map((p) => p.trim()).filter((p) => p && p.toLowerCase() !== own.name.toLowerCase());
    return { city: at, spot: parts.length ? o.find(at, parts[0], parts.slice(1).join(", ")) : f.by === "rules" ? o.mention?.(at, text) ?? null : null };
  }

  // ---------- The desk ----------
  /** Changes a report that came as a message. The first words stay, and the audit log keeps every earlier version. */
  function amend(id: string, change: (item: Incident) => void): Incident {
    const at = new Date(now()).toISOString();
    const item = store.transact(() => {
      const i = JSON.parse(String(db.prepare("SELECT snapshot FROM incidents WHERE id=?").get(id)!.snapshot)) as Incident;
      change(i);
      i.report = reportInput.parse(i.report);
      if (!i.rescued) i.outstanding = i.report.people;
      i.revision++;
      i.events.push({ ...i.events.at(-1)!, actor: "resident", action: "locate", decisionBy: undefined, at, revision: i.revision });
      db.prepare("UPDATE incidents SET revision=?,snapshot=? WHERE id=?").run(i.revision, JSON.stringify(i), id);
      db.prepare("INSERT INTO decisions VALUES (?,?,?,?,?,?)").run(id, i.revision, "resident", at, "message", JSON.stringify({ ...i, events: i.events.slice(-1) }));
      return i;
    });
    o.again?.(id, item.revision);
    return item;
  }
  /** Reports that only name an area would sit exactly on top of each other. Each gets its own spot near the middle. */
  function apart(p: Place): Point {
    const same = store.list().filter((e) => e.incident.report.point && haversineKm(e.incident.report.point, p.point) < Math.min(0.3, p.radius / 2000)).length;
    const away = Math.min(70 * Math.sqrt(same), p.radius / 2) / 111_320, turn = same * 2.4;
    return same ? { lat: p.point.lat + away * Math.cos(turn), lng: p.point.lng + (away * Math.sin(turn)) / Math.cos((p.point.lat * Math.PI) / 180) } : p.point;
  }
  function create(t: Thread, id: string, text: string, f: Facts, exact: Point | null, clip: Media | null): Incident | null {
    const named = where(f, text), city = (exact && cityAt(exact)?.id) || named.city, spot = exact ? null : named.spot;
    const hazard = f.hazard ?? o.usual(city), landmark = (f.place || spot?.name || (exact && o.beside?.(city, exact)) || "").slice(0, 160).trim();
    const item = practiceReport({ clientReportId: receipt(id), region: city, hazard, channel: t.via === "call" ? "voice" : t.via === "sms" ? "sms" : "telegram", details: text.slice(0, 1000).trim(), priority: f.priority, people: f.people,
      ...(hazard === "flood" ? { depth: f.depth } : {}), ...(landmark ? { landmark } : {}), ...(exact ? { point: exact } : spot ? { point: apart(spot) } : {}) }, new Date(now()).toISOString());
    // A text and a call come from a number. In a chat the desk only knows the one that somebody gave.
    const phone = t.phone ?? (t.via === "sms" || t.via === "call" ? numberOf(t.chat) : null);
    item.resident = { grade: hazard === "flood" ? levels.indexOf(f.depth) : 0, ...(phone ? { phone } : {}), ...(clip?.kind === "audio" ? { recording: true } : {}) };
    const done = store.insert("message:" + t.key, item, clip?.kind === "audio" ? { mime: clip.mime_type.split(";")[0], clip: Buffer.from(clip.data_base64, "base64") } : undefined);
    if (!done.ok) { console.error("Messages: a report was not saved. " + done.error); return null; }
    db.prepare("INSERT OR IGNORE INTO message_cases(incident,thread,radius,guess) VALUES (?,?,?,?)").run(done.incident.id, t.key, exact ? 0 : Math.round(spot?.radius ?? 0), f.hazard ? 0 : 1);
    db.prepare("UPDATE message_log SET incident=? WHERE id=?").run(done.incident.id, id);
    set(t.key, { incident: done.incident.id, pin: null });
    return done.incident;
  }
  /** Adds an answer or a correction. Once a crew is on its way only a missing headcount is filled in, the rest stays in the talk. */
  function add(open: Incident, text: string, f: Partial<Facts>, exact: Point | null = null): Incident {
    const early = !open.unitId && !open.rescued, info = known(open.id)!, spot = !exact && early && f.place ? where(f as Facts, text, open.report.region) : null;
    const people = f.people && (early || open.report.people === null) ? f.people : null;
    if (!early && !people) return open;
    const next = amend(open.id, (i) => {
      const r = i.report;
      if (text && r.details.length + text.length < 999) r.details += "\n" + text;
      if (people) r.people = Math.max(people, i.rescued);
      if (!early) return;
      if (f.priority && rank[f.priority] > rank[r.priority]) r.priority = f.priority;
      if (f.hazard && info.guess) r.hazard = f.hazard;
      if (r.hazard !== "flood") delete r.depth;
      else if (f.depth && f.depth !== "unknown") r.depth = f.depth;
      if (exact) { r.point = exact; r.region = cityAt(exact)?.id ?? r.region; r.landmark ??= o.beside?.(r.region, exact)?.slice(0, 160); if (!r.landmark) delete r.landmark; }
      else if (spot?.spot && (!r.point || spot.spot.radius < info.radius)) { r.point = apart(spot.spot); r.region = spot.city; r.landmark = f.place!.slice(0, 160); }
      else if (f.place && !r.landmark) r.landmark = f.place.slice(0, 160);
      i.resident = { ...i.resident!, grade: r.hazard === "flood" ? levels.indexOf(r.depth ?? "unknown") : 0 };
    });
    if (early) mark(open.id, { ...(f.hazard ? { guess: 0 } : {}), ...(exact ? { radius: 0 } : spot?.spot && next.report.landmark === f.place!.slice(0, 160) ? { radius: Math.round(spot.spot.radius) } : {}) });
    return next;
  }

  // ---------- Answers ----------
  async function send(t: Thread, text: string, ask: Ask, who: "pehara" | "officer" = "pehara", later = false, incident = thread(t.key)?.incident): Promise<boolean> {
    const out = senders.get(t.via);
    if (!out || (who === "pehara" && ++counted(t.key).out > most(MAX_OUT, 400))) return false;
    log({ id: randomUUID(), thread: t.key, via: t.via, incident, at: now(), who, kind: "text", text });
    return out(t.chat, text, ask, !!t.aloud && who === "pehara", later).then(() => true, (error) => { console.error("A " + VIAS[t.via] + " answer was not sent: " + (error as Error).message.slice(0, 160)); return false; });
  }
  const tell = (key: string, line: Line, facts: { place?: string; crew?: string; level?: string; then?: Line; bare?: boolean; heard?: string } = {}, ask: Ask = false, later = false, incident?: string) => {
    const t = thread(key)!, said = say(line, t.lang, { ...facts, demo: true }), text = said && (facts.heard ? say("understood", t.lang, { place: facts.heard, bare: true }) + "\n\n" : "") + said;
    // Somebody who writes "ok" three times does not need the same sentence three times.
    const last = db.prepare("SELECT text,at,who FROM message_log WHERE thread=? AND who<>'resident' ORDER BY rowid DESC LIMIT 1").get(key);
    if (last && last.who === "pehara" && last.text === text && now() - Number(last.at) < WINDOW_MS) return Promise.resolve(false);
    return text ? send(t, text, ask, "pehara", later, incident ?? t.incident) : Promise.resolve(false);
  };
  const counting = [["1", "2", "3", "4"], ["5", "6", "8", "10"]];
  const kinds: Record<Lang, string[][]> = { en: [["Flood", "Fire"], ["Earthquake", "Landslide", "Cyclone"]], hi: [["बाढ़", "आग"], ["भूकंप", "भूस्खलन", "चक्रवात"]], te: [["వరద", "మంటలు"], ["భూకంపం", "కొండచరియలు", "తుఫాను"]] };
  const count: Record<Lang, (n: number) => string> = { en: (n) => n + (n === 1 ? " person" : " people"), hi: (n) => n + " लोग", te: (n) => n === 1 ? "1 వ్యక్తి" : n + " మంది" };
  const danger: Record<Lang, Partial<Record<Hazard, string>>> = { en: { flood: "flood", fire: "fire", earthquake: "earthquake", landslide: "landslide", cyclone: "cyclone" }, hi: { flood: "बाढ़", fire: "आग", earthquake: "भूकंप", landslide: "भूस्खलन", cyclone: "चक्रवात" }, te: { flood: "వరద", fire: "మంటలు", earthquake: "భూకంపం", landslide: "కొండచరియలు", cyclone: "తుఫాను" } };
  const water: Record<Lang, Record<string, string>> = { en: { ankle: "water to the ankles", knee: "water to the knees", waist: "water to the waist", chest: "water to the chest" }, hi: { ankle: "पानी टखनों तक", knee: "पानी घुटनों तक", waist: "पानी कमर तक", chest: "पानी छाती तक" }, te: { ankle: "నీరు చీలమండ వరకు", knee: "నీరు మోకాళ్ల వరకు", waist: "నీరు నడుము వరకు", chest: "నీరు ఛాతీ వరకు" } };
  /** What the desk has understood, put together from the facts. No model writes to the public, so it can never promise a crew. */
  function heardOf(i: Incident, lang: Lang): string {
    const r = i.report;
    return [r.people && count[lang](r.people), !known(i.id)?.guess && danger[lang][r.hazard], r.hazard === "flood" && water[lang][r.depth ?? ""], r.landmark].filter(Boolean).join(", ");
  }
  /** How things stand, for somebody who asks where the crew is. */
  function standing(key: string, i: Incident) {
    const crew = (i.unitId && (store.crew(i.unitId) as { name?: string } | undefined)?.name) || "A crew", there = i.lastPosition && i.verifiedPoint && haversineKm(i.lastPosition.point, i.verifiedPoint) < 0.03;
    return i.status === "accepted" || i.status === "in_progress" ? tell(key, there ? "arrived" : "sent", { crew }) : tell(key, "standing");
  }
  /** Says what the desk has now and asks for the one thing it needs most. `before` is what it had understood until now. */
  async function reply(key: string, i: Incident, first: boolean, exact = false, before = "") {
    const sent = await answered(key, i, first, exact, before), t = thread(key)!, text = known(i.id)?.guess ? null : precautions(i.report.hazard, t.lang, t.via === "sms");
    // Then the precautions, in a message of their own. Not on a call, and not again and again.
    if (!text || (t.via !== "sms" && t.via !== "telegram") || i.unitId || db.prepare("SELECT 1 FROM message_log WHERE thread=?1 AND who='pehara' AND substr(text,1,length(?2))=?2 AND at>?3").get(key, text, now() - 10 * 60_000)) return sent;
    // This message comes last, so the buttons of the question before it have to be on it too.
    if (t.via !== "telegram") { await send(t, text, false, "pehara", true); return sent; }
    const asked = thread(key)!.asked, info = known(i.id)!, open = !i.resident?.phone, number = open && !info.called;
    if (number) mark(i.id, { called: 1 });
    const more = { ...(!i.report.point || info.radius > 300 ? { pin: true } : {}), ...(asked === "people" ? { keys: counting } : {}), ...(open ? { phone: true } : {}) };
    await send(t, text + (number ? "\n\n" + say("phone", t.lang, { bare: true }) : ""), Object.keys(more).length ? more : false, "pehara", true);
    return sent;
  }
  function answered(key: string, i: Incident, first: boolean, exact: boolean, before: string) {
    const t = thread(key)!, info = known(i.id)!, r = i.report, place = r.landmark ?? "", now = heardOf(i, t.lang), heard = now !== before ? now : "", bare = !first, lead: Line = first ? (heard ? "noted" : "got") : exact ? "exact" : "added", ask = (asked: string | null) => set(key, { asked });
    if (i.unitId) return tell(key, "added", { bare: true, heard });
    if (!r.point) { ask("place"); return tell(key, "where", { bare, heard }, { pin: true }); }
    if (info.guess) { ask("hazard"); return tell(key, lead, { place, bare, heard, then: "kind" }, { keys: kinds[t.lang] }); }
    const formal = t.via === "sms" || t.via === "telegram", whole = { place: now, level: levelNames[r.priority][t.lang], bare }, form: Line = first ? "alert" : "update";
    if (info.radius > 300 && !info.hinted) { mark(i.id, { hinted: 1 }); ask(r.people === null ? "people" : "place"); if (formal) return tell(key, form, { ...whole, then: r.people === null ? "many" : "exactly" }, { pin: true, ...(r.people === null ? { keys: counting } : {}) }); return tell(key, heard ? "exactly" : "closer", { place, bare, heard, ...(r.people === null ? { then: "many" as const } : {}) }, { pin: true, ...(r.people === null ? { keys: counting } : {}) }); }
    if (r.people === null) { ask("people"); return formal ? tell(key, form, { ...whole, then: "many" }, { keys: counting }) : tell(key, lead, { place, bare, heard, then: "many" }, { keys: counting }); }
    if (t.via === "telegram" && !i.resident?.phone && !info.called) { mark(i.id, { called: 1 }); ask("phone"); return tell(key, form, { ...whole, then: "phone" }, { phone: true }); }
    ask(null);
    return formal ? tell(key, form, whole) : tell(key, lead, { place, bare, heard });
  }

  const elsewhereInIndia = (key: string) => tell(key, here.length === 1 && here[0].id === "hyderabad" ? "outside" : "far");

  // ---------- One message ----------
  function receive(m: Incoming): Promise<void> {
    const key = digest(m.via + ":" + m.from);
    if (++counted(key).in > most(MAX_IN, 400)) return Promise.resolve();
    const next = (busy.get(key) ?? Promise.resolve()).then(() => take(key, m))
      .catch((error) => console.error("A " + VIAS[m.via] + " message was not handled: " + (error as Error).message.slice(0, 200)))
      .finally(() => { if (busy.get(key) === next) busy.delete(key); });
    busy.set(key, next);
    return next;
  }
  /** The report that an SMS answers, or null when it stands for itself. */
  function chatting(key: string, at: number): string | null {
    const t = thread(key);
    if (!t) return null;
    const last = db.prepare("SELECT incident,at FROM message_log WHERE thread=? AND who='officer' AND incident IS NOT NULL ORDER BY rowid DESC LIMIT 1").get(key);
    return last && at - Number(last.at) < 20 * 60_000 && current({ ...t, incident: String(last.incident) }) ? String(last.incident) : null;
  }
  async function take(key: string, m: Incoming) {
    const id = digest(m.via + ":" + m.from + ":" + m.id), at = Math.min(m.at ?? now(), now()), said = m.text.trim().slice(0, 1500), before = thread(key);
    // In a chat a number is the one to call back on. It is taken out here, before anything reads the words.
    const phone = m.via === "telegram" ? numberOf(m.phone ? "+" + m.phone.replace(/\D/g, "") : said) : null, rest = phone && !m.phone ? withoutNumber(said) : { text: said, bare: !!m.phone }, own = rest.text;
    const kind = m.media ? (m.media.kind === "audio" ? "voice" : "photo") : m.point && !own ? "pin" : "text";
    const sos = m.via === "sms" && kind === "text" ? o.sos?.bySms(own, key) : null;
    if (sos) { // The app wrote this text, so there is nothing to read or to ask.
      db.prepare("INSERT INTO message_threads(key,via,chat,lang,at) VALUES (?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET chat=excluded.chat, at=excluded.at").run(key, m.via, m.to, "en", at);
      set(key, { incident: sos.incident, asked: null });
      db.prepare("INSERT OR IGNORE INTO message_cases(incident,thread) VALUES (?,?)").run(sos.incident, key);
      if (log({ id, thread: key, via: m.via, incident: sos.incident, at, who: "resident", kind, text: sos.about })) await send(thread(key)!, sos.answer, false);
      return;
    }
    // Each ordinary SMS on the practice desk stands alone. Keep the sender for replies
    // and rate limits, but never attach a new text to the last open incident.
    // An answer to an officer who wrote in the chat belongs to that report. Every other text is a new one.
    const chat = m.via === "sms" ? chatting(key, at) : null;
    if (chat) set(key, { incident: chat });
    const newSms = m.via === "sms" && !chat;
    if (newSms && !own) return;
    const keep = () => {
      db.prepare("INSERT INTO message_threads(key,via,chat,lang,at) VALUES (?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET chat=excluded.chat, at=excluded.at").run(key, m.via, m.to, script(own), at);
      return log({ id, thread: key, via: m.via, incident: newSms ? undefined : current(thread(key))?.id, at, who: "resident", kind, text: own || (phone ? "Phone number" : { voice: "Voice note", photo: "Photo", pin: "Location" }[kind as "voice"]) || "" });
    };
    let early: Facts | null = null;
    if (m.unsure) { // Perhaps a private text. It is kept only once it turns out to be a call for help.
      early = await read(own, true);
      if (early.by === "rules" && distress(own) && !/\b(?:no (?:more )?(?:help|rescue|danger|emergency)|not|never|don't|dont)\b/i.test(own)) {
        early = { ...early, about: "rescue", priority: early.priority === "standard" ? "urgent" : early.priority };
      } else if (early.about !== "rescue" || (early.by === "rules" && !early.hazard)) {
        return console.log("A text was not a call for help, so it was dropped");
      }
    }
    if (!keep()) return; // delivered twice
    if (newSms || (before && at - before.at > TALK_MS)) set(key, { incident: null, asked: null, pin: null });
    set(key, { aloud: m.media?.kind === "audio" ? 1 : 0 });
    if (!newSms && !m.media && !m.point && /^(\/(start|help|new)\b.*|hi+|hello|hey|namaste|namaskaram|नमस्ते|నమస్కారం)[!. ]*$/i.test(own)) {
      if (/^\/(start|new)/i.test(own)) set(key, { incident: null, asked: null, pin: null });
      return void await tell(key, "hello");
    }
    const open = current(thread(key));
    if (phone) {
      set(key, { phone });
      if (open && open.resident?.phone !== phone) amend(open.id, (i) => { i.resident = { ...i.resident!, phone }; });
      if (rest.bare && !m.media && !m.point) {
        const t = thread(key)!, needs = open && !open.unitId ? (!open.report.point ? "where" : open.report.people === null ? "many" : null) : null;
        if (t.asked === "phone") set(key, { asked: needs === "many" ? "people" : needs ? "place" : null });
        return void await tell(key, "numbered", { place: phone.slice(-4), bare: !!open, then: open ? needs ?? undefined : "pin" }, needs === "many" ? { keys: counting } : needs || !open ? { pin: true } : false);
      }
    }

    // A shared location says where, never what.
    if (kind === "pin") {
      if (!cityAt(m.point!)) return void await elsewhereInIndia(key);
      const point = { lat: m.point!.lat, lng: m.point!.lng };
      if (!open) { set(key, { pin: JSON.stringify({ point, at }) }); return void await tell(key, "pin"); }
      return void await reply(key, add(open, "", {}, point), false, true);
    }

    let words = own, clip: Media | null = null;
    if (m.media) {
      clip = await m.media.load().catch(() => null);
      const heard = clip && o.hear ? await o.hear(clip).catch((error) => { console.warn("Messages: a " + kind + " was not read. " + (error as Error).message.slice(0, 160)); return null; }) : null;
      words = [own, heard?.words.trim()].filter(Boolean).join("\n");
      if (words) db.prepare("UPDATE message_log SET text=? WHERE id=?").run(words.slice(0, 2000), id);
      else if (kind === "voice" && clip && !open) { // Nobody understood it yet, so an officer listens.
        create(thread(key)!, id, "Voice note that was not understood. Listen to the recording.", { ...byRules(""), about: "rescue", priority: "urgent" }, null, clip);
        return void await tell(key, "unread");
      } else { db.prepare("UPDATE message_log SET waits=1 WHERE id=?").run(id); return void await tell(key, "unread"); }
    }

    // A short answer to our own question needs no model.
    const asked = thread(key)!.asked;
    if (open && !clip) {
      // On a call our own question stands before the answer. Without it a number or a water level is clear at once, and no model has to be asked.
      const plain = words.replace(/^\(Asked:.*?\)\s*/s, ""), level = plain !== words && plain.length < 60 && /^\(Asked: How deep/.test(words) ? depthOf(plain) : "unknown";
      const n = asked === "people" || /^\W*\d{1,4}\W*$/.test(plain) ? headcount(plain) : null, kind = asked === "hazard" && words.length < 40 ? hazardOf(words) : null;
      const had = heardOf(open, thread(key)!.lang);
      if (level !== "unknown") return void await reply(key, add(open, words, { depth: level, ...(level === "chest" ? { priority: "critical" as const } : {}) }), false, false, had);
      if (n) return void await reply(key, add(open, words, { people: n }), false, false, had);
      if (kind) return void await reply(key, add(open, words, { hazard: kind, priority: (await read(open.report.details + "\n" + words)).priority }), false, false, had);
    }
    const [alone, whole] = (await Promise.all([early ?? read(words, false, m.via === "call"), open ? read(open.report.details + "\n" + words, false, m.via === "call") : null]));
    // "I am at the bridge" on the phone is not a headcount. Only somebody who says that they are alone is one person.
    if (m.via === "call" && !/\b(alone|only me|just me|myself|by myself|one person|1 person|1 people)\b|अकेल|ఒక్క|ఒంటరి/i.test(words + "\n" + (open?.report.details ?? ""))) for (const f of [alone, whole]) if (f?.people === 1) f.people = null;
    if (words.replace(/[^\p{L}]/gu, "").length > 5) set(key, { lang: langOf(alone.language, words) }); // a word or a number says nothing about the language
    if (alone.english && !/^english$/i.test(alone.language)) db.prepare("UPDATE message_log SET english=? WHERE id=?").run(alone.english.slice(0, 600), id);
    const had = open ? heardOf(open, thread(key)!.lang) : "", empty = !alone.people && !alone.place && !alone.hazard && alone.depth === "unknown" && !m.point && !clip;
    if (open && alone.about !== "rescue" && alone.about !== "safe" && (empty || alone.about === "question")) {
      // "What should we do?", "where is the boat?" or "ok, thanks" change nothing in the report.
      if (asksAdvice.test(words) && open.report.hazard === "flood") return void await tell(key, "tips");
      if (asksStatus.test(words) || (empty && alone.by === "model")) return void await standing(key, open);
    }
    const pinned = JSON.parse(thread(key)!.pin ?? "null") as { point: Point; at: number } | null, exact = m.point ? { lat: m.point.lat, lng: m.point.lng } : pinned && at - pinned.at < TALK_MS ? pinned.point : null;
    if (exact ? !cityAt(exact) : alone.about === "rescue" && away(alone)) { // no desk there, but a call for help is never dropped
      if (alone.about === "rescue") db.prepare("UPDATE message_log SET waits=1, incident=NULL WHERE id=?").run(id);
      return void await elsewhereInIndia(key);
    }
    if (open && whole && !elsewhere(open, alone, words)) {
      // "My mother needs insulin" is one more fact about "we", not a headcount of one. So the number comes from the whole talk.
      const facts: Partial<Facts> = { people: whole.by === "model" ? whole.people : alone.people, place: alone.place || whole.place, priority: rank[whole.priority] > rank[alone.priority] ? whole.priority : alone.priority, hazard: alone.hazard ?? whole.hazard, depth: alone.depth !== "unknown" ? alone.depth : whole.depth, by: alone.by, english: "" };
      return void await reply(key, add(open, words, alone.about === "safe" ? { priority: alone.priority } : facts, exact), false, !!exact, had); // an all-clear never closes a report by itself
    }
    // Somebody who only says that they are safe belongs to the report they sent before. An officer still closes it.
    if (newSms && alone.by === "model" && alone.about === "safe" && !alone.hazard && !alone.people) {
      const last = db.prepare("SELECT c.incident FROM message_cases c JOIN incidents i ON i.id=c.incident WHERE c.thread=? ORDER BY i.rowid DESC LIMIT 1").get(key), i = last && store.get(String(last.incident))?.incident;
      if (i && i.status !== "rescued" && now() - Date.parse(i.receivedAt) < 24 * 3600_000) {
        add(i, words, { priority: i.report.priority });
        db.prepare("UPDATE message_log SET incident=? WHERE id=?").run(i.id, id);
        return void await tell(key, "well");
      }
    }
    // Every text that could be an emergency is a report. Only what the model calls something else, and what names no danger, no people and no
    // urgency anywhere, is answered and left with the messages, where an officer can still see it.
    const idle = newSms && alone.by === "model" && alone.about !== "rescue" && !alone.hazard && !alone.people && alone.depth === "unknown" && alone.priority === "standard" && !urgent(words) && !distress(words);
    const report = newSms && !idle || alone.about === "rescue" || (alone.about === "other" && alone.hazard && (alone.place || exact || alone.by === "rules"));
    if (!report) {
      const person = alone.about !== "other"; // a question, or somebody who says they are safe
      if (person) db.prepare("UPDATE message_log SET waits=1 WHERE id=?").run(id);
      await tell(key, person ? "person" : "hello");
      if (person && asksAdvice.test(words) && alone.hazard === "flood") await tell(key, "tips", {}, false, true);
      return;
    }
    set(key, { incident: null, asked: null });
    const made = create(thread(key)!, id, words, alone, exact, clip);
    if (!made) return void db.prepare("UPDATE message_log SET waits=1 WHERE id=?").run(id);
    await reply(key, made, true);
  }
  /** The message is about another rescue: another kind of danger, or a place that is clearly not where the open report is. */
  function elsewhere(open: Incident, f: Facts, text: string): boolean {
    if (f.about !== "rescue") return false;
    const info = known(open.id)!;
    if (f.hazard && !info.guess && f.hazard !== open.report.hazard) return true;
    const named = f.place ? where(f, text, open.report.region) : null;
    if (!open.report.point || !named?.spot) return !!named && named.city !== open.report.region && !!open.report.point;
    const km = haversineKm(open.report.point, named.spot.point), whole = !!f.people && open.report.people !== null; // two complete reports from one phone
    return km > (whole ? Math.max(0.5, (named.spot.radius + info.radius) / 2000) : 1.5 + (named.spot.radius + info.radius) / 1000);
  }

  // ---------- News for the sender ----------
  const order = ["sent", "arrived", "landed"] as const;
  async function follow() {
    for (const c of db.prepare("SELECT * FROM message_cases WHERE told IS NOT 'landed'").all() as Case[]) {
      const i = store.get(c.incident)?.incident, t = thread(c.thread);
      if (!i || !t || !senders.has(t.via)) continue;
      const at = i.lastPosition && i.verifiedPoint && haversineKm(i.lastPosition.point, i.verifiedPoint) < 0.03;
      const stage = i.status === "rescued" ? "landed" : i.status === "in_progress" && at ? "arrived" : i.status === "accepted" || i.status === "in_progress" ? "sent" : null;
      if (!stage || (c.told && order.indexOf(stage) <= order.indexOf(c.told as "sent"))) continue;
      mark(c.incident, { told: stage }); // before sending, so that a slow service never gets it twice
      const line = i.sos && t.via === "sms" ? stage !== "arrived" && o.sos?.newsBySms(c.incident) : null;
      if (i.sos) { if (line) await send(t, line, false, "pehara", false, c.incident); continue; }
      const crew = i.unitId && (store.crew(i.unitId) as { name?: string } | undefined)?.name;
      await tell(t.key, stage, { crew: crew || "A crew" }, false, false, c.incident);
    }
  }
  let following = false;
  const timer = setInterval(() => { if (!following) { following = true; void follow().catch((error) => console.error("Messages: " + (error as Error).message)).finally(() => { following = false; }); } }, 1500);
  timer.unref();

  // ---------- For the officer ----------
  const router = express.Router(); // mounted behind the officer check of the desk
  const shown = (r: Record<string, unknown>) => ({ id: r.id, via: r.via, at: new Date(Number(r.at)).toISOString(), who: r.who, kind: r.kind, text: r.text, ...(r.english ? { english: r.english } : {}) });
  router.get("/", (_req, res) => {
    const talks: Record<string, object[]> = {};
    for (const r of db.prepare("SELECT * FROM message_log WHERE incident IS NOT NULL ORDER BY rowid").all()) (talks[String(r.incident)] ??= []).push(shown(r));
    res.set("Cache-Control", "no-store").json({ exercise: true, lines: o.lines?.() ?? [], talks, waiting: db.prepare("SELECT * FROM message_log WHERE waits=1 ORDER BY at DESC LIMIT 20").all().map(shown) });
  });
  router.post("/ring", async (_req, res) => {
    if (!o.ring) return res.status(409).json({ error: "Calls are not set up." });
    try { await o.ring(); res.json({ ok: true }); }
    catch (error) { res.status(409).json({ error: (error as Error).message.replace(/\+?\d{8,}/g, "…").slice(0, 200) }); }
  });
  const answer = z.strictObject({ to: z.string().min(1).max(64), text: z.string().trim().min(1).max(500) });
  router.post("/", async (req, res) => {
    const { to, text } = answer.parse(req.body), row = db.prepare("SELECT thread FROM message_cases WHERE incident=? UNION SELECT thread FROM message_log WHERE id=? AND waits=1").get(to, to), t = row && thread(String(row.thread));
    if (!t || !senders.has(t.via)) return res.status(409).json({ error: "This person cannot be answered from here." });
    if (!await send(t, "Pehara desk: " + text, false, "officer", false, known(to) ? to : null)) return res.status(502).json({ error: VIAS[t.via] + " did not take the message." });
    db.prepare("UPDATE message_log SET waits=0 WHERE id=?").run(to);
    res.json({ ok: true });
  });

  return {
    receive, router, follow,
    connect(via: Via, sender: Sender) { senders.set(via, sender); },
    talking(via: Via, from: string) {
      if (via === "sms") return !!chatting(digest(via + ":" + from), now()); // Apply the private-text filter and strip the keyword on every new SMS.
      const t = thread(digest(via + ":" + from));
      return !!t && now() - t.at < TALK_MS;
    },
    /** For a phone call, where the next question has to be asked straight away. */
    needs(via: Via, from: string): Exclude<Need, null>[] {
      const i = current(thread(digest(via + ":" + from))), info = i && known(i.id);
      if (!i || !info || info.guess) return ["again"];
      return [!i.report.point && "place", i.report.people === null && "people", i.report.hazard === "flood" && (i.report.depth ?? "unknown") === "unknown" && "depth", info.radius > 300 && "landmark"].filter((x): x is "place" => !!x);
    },
    /** What the desk has understood of a call, to be read back at its end. */
    summary(via: Via, from: string): string { const key = digest(via + ":" + from), i = current(thread(key)); return i ? heardOf(i, thread(key)!.lang) : ""; },
    /** A call with nothing understood still shows on the desk. */
    missed(via: Via, id: string, from: string) {
      const key = digest(via + ":" + from), row = digest(via + ":missed:" + id);
      log({ id: row, thread: key, via, at: now(), who: "resident", kind: "text", text: "Somebody called, but nothing was heard." });
      db.prepare("UPDATE message_log SET waits=1 WHERE id=?").run(row);
    },
    close() { clearInterval(timer); },
  };
}
export type Messages = ReturnType<typeof messages>;
