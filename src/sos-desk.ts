// Puts an offline SOS on the desk. One SOS arrives many times, through many phones and in several ways, and counts once.
import { createHash } from "node:crypto";
import express from "express";
import { most } from "./limits.ts";
import { z } from "zod";
import { haversineKm } from "./geo.ts";
import { practiceReport } from "./practice-report.ts";
import type { Incident } from "./shared/contracts.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
import { type Answer, answerSms, codeOf, decodePiece, decodeSos, encodeAnswers, encodeHeard, encodeSos, fromHex, type Sos, sosOfSms, toHex, wordOf } from "./sos-packet.ts";
import { decodeWhoPart, readWho, type Who, whoOfSms } from "./sos-who.ts";

export type Way = "bluetooth" | "internet" | "sms";
type Place = { name: string; point: { lat: number; lng: number } };
type City = { id: string; center: { lat: number; lng: number } };
const OWNER = "offline-sos", QUIET = 10 * 60_000, OLD = 24 * 3600_000, AHEAD = 40;
/** New cases a minute from one address. Many phones can share one address, and a listening box brings the calls of a whole street, so this is far above any real flood. */
const FRESH = 600;
/** Ten seconds of voice are about 12 KB. */
const MOST_SOUND = 52_000;
const clean = (s: Sos) => ({ update: s.update, people: s.people, vulnerable: s.vulnerable, where: s.where, safe: s.safe, hops: s.hops, ...(s.accuracy ? { accuracy: s.accuracy } : {}) });

/** The same SOS always gets the same receipt, whoever brings it. */
export function receipt(s: Pick<Sos, "id">) {
  const h = createHash("sha256").update("kavach-sos:" + s.id).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
const spot = { unknown: "", roof: " on a roof", upstairs: " upstairs", ground: " on the ground floor", street: " in the street", vehicle: " in a vehicle", tree: " in a tree" };
export function words(s: Sos) {
  const who = s.people === null ? "Number of people not known" + (spot[s.where] && "," + spot[s.where]) : s.people + (s.people === 1 ? " person" : " people") + spot[s.where];
  return ["Offline SOS " + codeOf(s.id) + ".", who + ".", s.depth !== "unknown" && "Water up to the " + s.depth + ".", s.vulnerable && "Somebody cannot move alone.", s.safe && "They say they are safe now."].filter(Boolean).join(" ");
}
/** 1 to 4 for the water picture of the control room. */
const grade = (s: Sos) => ["unknown", "ankle", "knee", "waist", "chest"].indexOf(s.depth);

export function sosDesk(store: SqliteIncidents, options: { cities: City[]; places(city: string): Place[]; beside?(city: string, point: { lat: number; lng: number }): string | null; home?: string; clock?: () => number }) {
  const now = options.clock ?? Date.now, home = options.home ?? "hyderabad";
  const heard = new Map<number, { last: number; phones: Set<string>; ways: Set<Way>; best: number }>();
  // Only an SOS that came by text needs its number later, for the answers by text.
  store.db.exec("CREATE TABLE IF NOT EXISTS sos_texts(incident TEXT PRIMARY KEY REFERENCES incidents(id) ON DELETE CASCADE, number INTEGER NOT NULL, word TEXT NOT NULL DEFAULT 'PEHARA') STRICT");
  // Every text from before this column came from the first version of the app.
  if (!store.db.prepare("SELECT 1 FROM pragma_table_info('sos_texts') WHERE name='word'").get()) store.db.exec("ALTER TABLE sos_texts ADD COLUMN word TEXT NOT NULL DEFAULT 'KAVACH'"); // old name
  const listeners = new Set<() => void>();
  const changed = () => { for (const f of listeners) f(); };
  const row = (id: number) => store.db.prepare("SELECT id FROM incidents WHERE owner=? AND receipt=?").get(OWNER, receipt({ id }));
  const find = (id: number) => { const r = row(id); return r ? store.get(String(r.id))!.incident : null; };

  function cityFor(s: Sos) {
    if (!s.point) return home;
    return options.cities.map((c) => ({ c, km: haversineKm(c.center, s.point!) })).sort((a, b) => a.km - b.km)[0]?.c.id ?? home;
  }
  function nearest(s: Sos, city: string) {
    const near = s.point && options.places(city).map((p) => ({ p, km: haversineKm(p.point, s.point!) })).sort((a, b) => a.km - b.km)[0];
    // The close list first. Outside of it the full list of the city names the area, so that the title says where, not only "SOS".
    const area = near && near.km < 2 ? "Near " + near.p.name : (s.point && options.beside?.(city, s.point)) || (near && near.km < 4 ? "Near " + near.p.name : null);
    return (area ? area + " · " : "SOS ") + codeOf(s.id);
  }
  const facts = (s: Sos): Pick<Incident["report"], "people" | "priority" | "details" | "depth" | "point"> => ({
    details: words(s), priority: s.priority, people: s.people, ...(s.hazard === "flood" && s.depth !== "unknown" ? { depth: s.depth } : {}), ...(s.point ? { point: s.point } : {}),
  });
  function news(id: number, way: Way, from: string) {
    const h = heard.get(id) ?? { last: 0, phones: new Set<string>(), ways: new Set<Way>(), best: 15 };
    h.last = now(); h.ways.add(way); if (h.phones.size < 500) h.phones.add(way + from);
    heard.set(id, h);
    if (heard.size > 5000) for (const [k, x] of heard) if (now() - x.last > QUIET) heard.delete(k); // the cases themselves stay in the database
    return h;
  }

  /** Takes one packet. "new" is a new case, "updated" added something, "known" was here before, "refused" is not a usable SOS. */
  function take(packet: Uint8Array, way: Way, from = ""): { result: "new" | "updated" | "known" | "refused"; id?: number; answer?: Answer } {
    const s = decodeSos(packet, now());
    if (!s || now() - s.writtenAt > OLD) return { result: "refused" };
    const h = news(s.id, way, from), old = find(s.id);
    if (!old) {
      // The highest four signs count how often a phone had to call again after somebody marked its people as safe.
      const again = Array.from({ length: s.id >>> 28 }, (_, k) => find(((k << 28) | (s.id & 0x0fffffff)) >>> 0)).filter((i) => !!i).at(-1);
      // Full protection against a flood of made-up calls needs a real sign-in. Until then the desk stays usable.
      if ([...heard.values()].filter((x) => now() - x.last < 60_000).length > 60 * AHEAD) return { result: "refused" };
      const region = cityFor(s), item = practiceReport({ clientReportId: receipt(s), region, hazard: s.hazard, channel: "relay", landmark: nearest(s, region), ...facts(s) }, new Date(now()).toISOString());
      if (again) Object.assign(item.report, { priority: "critical", details: ("Still there after the rescue. " + item.report.details).slice(0, 1000) });
      item.sos = { ...(again ? { again: again.id } : {}), code: codeOf(s.id), writtenAt: new Date(s.writtenAt).toISOString(), ways: [way], ...clean(s) };
      item.resident = { grade: grade(s) };
      const done = store.insert(OWNER, item);
      if (!done.ok) return { result: "refused" };
      h.best = s.hops; settle(s.id); changed();
      return { result: "new", id: s.id, answer: "received" };
    }
    const newer = s.update > (old.sos?.update ?? 0), shorter = s.hops < (old.sos?.hops ?? 15), fresh = !old.sos?.ways.includes(way);
    if (newer || shorter || fresh) amend(old.id, s, way, newer);
    if (newer) changed();
    return { result: newer ? "updated" : "known", id: s.id, answer: answer(s.id) };
  }
  /** The audit log keeps every earlier version, so what they sent first is never lost. */
  function amend(id: string, s: Sos, way: Way, newer: boolean) {
    store.transact(() => {
      const stored = store.db.prepare("SELECT snapshot FROM incidents WHERE id=?").get(id), item = JSON.parse(String(stored!.snapshot)) as Incident, at = new Date(now()).toISOString();
      const ways = [...new Set([...item.sos!.ways, way])];
      if (!newer) item.sos = { ...item.sos!, ways, hops: Math.min(item.sos!.hops, s.hops) };
      else {
        const { point, ...rest } = facts(s);
        delete item.report.depth;
        Object.assign(item.report, rest, point ? { point } : {});
        // The first message often leaves before the phone knows where it is. The title follows as soon as it does.
        if (point && /^SOS [0-9A-F]{4}$/.test(item.report.landmark ?? "")) item.report.landmark = nearest(s, item.report.region);
        item.sos = { ...item.sos!, ...clean(s), ways, hops: Math.min(item.sos!.hops, s.hops) };
        item.resident = { ...item.resident, grade: grade(s) };
        item.outstanding = s.people === null ? null : Math.max(0, s.people - item.rescued);
        item.revision++;
        item.events.push({ ...item.events.at(-1)!, actor: "resident", action: "locate", decisionBy: undefined, at, revision: item.revision });
      }
      store.db.prepare("UPDATE incidents SET revision=?,snapshot=? WHERE id=?").run(item.revision, JSON.stringify(item), id);
      if (newer) store.db.prepare("INSERT INTO decisions VALUES (?,?,?,?,?,?)").run(id, item.revision, "resident", at, "sos update", JSON.stringify({ ...item, events: item.events.slice(-1) }));
    });
  }
  function answer(id: number): Answer {
    const i = find(id);
    return !i ? "none" : i.status === "rescued" ? "safe" : i.unitId ? "sent" : "received";
  }
  /** The answers to repeat by Bluetooth: for every SOS that is still in the air, the newest first. */
  function answers(limit = 16): Uint8Array[] {
    const list = [...heard].filter(([, h]) => now() - h.last < QUIET).sort((a, b) => b[1].last - a[1].last).slice(0, limit).map(([id]) => ({ id, answer: answer(id) })).filter((x) => x.answer !== "none");
    return Array.from({ length: Math.ceil(list.length / 4) }, (_, i) => encodeAnswers(list.slice(i * 4, i * 4 + 4)));
  }

  // ---- Who it is ----
  const names = new Map<string, { id: number; edition: number; total: number; parts: Map<number, Uint8Array>; at: number }>();
  /** Writes it to the report. A newer edition wins; the four bits of it run in a circle. */
  function tell(id: number, who: Who, edition: number): boolean {
    const i = find(id), old = i?.sos?.who;
    if (!i || !i.sos || old && (old.edition === edition || ((edition - (old.edition ?? 0)) & 15) > 8)) return false;
    store.transact(() => {
      const item = JSON.parse(String(store.db.prepare("SELECT snapshot FROM incidents WHERE id=?").get(i.id)!.snapshot)) as Incident, at = new Date(now()).toISOString();
      item.sos = { ...item.sos!, who: { ...who, edition, at } };
      item.revision++;
      item.events.push({ ...item.events.at(-1)!, actor: "resident", action: "locate", decisionBy: undefined, at, revision: item.revision });
      store.db.prepare("UPDATE incidents SET revision=?,snapshot=? WHERE id=?").run(item.revision, JSON.stringify(item), i.id);
      store.db.prepare("INSERT INTO decisions VALUES (?,?,?,?,?,?)").run(i.id, item.revision, "resident", at, "sos name", JSON.stringify({ ...item, events: item.events.slice(-1) }));
    });
    changed();
    return true;
  }
  /** The parts can arrive before the SOS they belong to. Then they wait for it. */
  function settle(id: number) {
    for (const [key, c] of names) if (c.id === id && c.parts.size === c.total && find(id)) { names.delete(key); const who = readWho(Array.from({ length: c.total }, (_, n) => c.parts.get(n)!)); if (who) tell(id, who, c.edition); }
  }
  /** One packet about a person. True when it was one, whether it said something new or not. */
  function who(packet: Uint8Array): boolean {
    const p = decodeWhoPart(packet);
    if (!p) return false;
    if (find(p.id)?.sos?.who?.edition === p.edition) return true;
    const key = p.id + ":" + p.edition + ":" + p.total, c = names.get(key) ?? { id: p.id, edition: p.edition, total: p.total, parts: new Map<number, Uint8Array>(), at: 0 };
    c.parts.set(p.index, p.text); c.at = now(); names.set(key, c);
    if (names.size > 300) names.delete([...names].sort((a, b) => a[1].at - b[1].at)[0][0]);
    settle(p.id);
    return true;
  }

  /** An SOS that the app sent as a text message. Null when the text holds none. */
  function bySms(text: string, from: string): { incident: string; answer: string; about: string } | null {
    const s = sosOfSms(text, now()), r = s && take(encodeSos(s), "sms", from), item = s && r!.result !== "refused" && find(s.id);
    if (!s || !item) return null;
    const about = whoOfSms(text);
    if (about && !item.sos?.who) tell(s.id, about, 0);
    const word = wordOf(text); // the phone understands only the word it uses itself
    store.db.prepare("INSERT INTO sos_texts(incident,number,word) VALUES (?,?,?) ON CONFLICT(incident) DO UPDATE SET word=excluded.word").run(item.id, s.id, word);
    return { incident: item.id, answer: answerSms(s.id, r!.answer!, word), about: words(s) };
  }
  /** The news for somebody who sent the SOS as a text message. */
  function newsBySms(incident: string) {
    const r = store.db.prepare("SELECT number,word FROM sos_texts WHERE incident=?").get(incident);
    return r ? answerSms(Number(r.number), answer(Number(r.number)), String(r.word)) : null;
  }

  // ---- Voice messages ----
  const coming = new Map<string, { id: number; take: number; total: number; parts: Map<number, Uint8Array>; at: number }>(), whole = new Map<number, { take: number; at: number }>();
  /** Keeps the newest recording of a known SOS. Anything that is not the sound the app makes is refused. */
  function voice(id: number, take: number, sound: Uint8Array, way: "bluetooth" | "internet"): "kept" | "known" | "refused" {
    const clip = Buffer.from(sound), i = find(id);
    if (!i || !i.sos || clip.length < 100 || clip.length > MOST_SOUND || clip.toString("latin1", 0, 4) !== "OggS") return "refused";
    if ((i.sos.voice?.take ?? -1) >= take) return "known";
    store.transact(() => {
      const item = JSON.parse(String(store.db.prepare("SELECT snapshot FROM incidents WHERE id=?").get(i.id)!.snapshot)) as Incident, at = new Date(now()).toISOString();
      item.sos = { ...item.sos!, voice: { at, way, take } };
      item.resident = { grade: 0, ...item.resident, recording: true };
      item.revision++;
      item.events.push({ ...item.events.at(-1)!, actor: "resident", action: "locate", decisionBy: undefined, at, revision: item.revision });
      store.db.prepare("INSERT INTO resident_audio(incident,mime,clip) VALUES (?,'audio/ogg',?) ON CONFLICT(incident) DO UPDATE SET mime=excluded.mime,clip=excluded.clip").run(i.id, clip);
      store.db.prepare("UPDATE incidents SET revision=?,snapshot=? WHERE id=?").run(item.revision, JSON.stringify(item), i.id);
      store.db.prepare("INSERT INTO decisions VALUES (?,?,?,?,?,?)").run(i.id, item.revision, "resident", at, "sos voice", JSON.stringify({ ...item, events: item.events.slice(-1) }));
    });
    changed();
    return "kept";
  }
  /** One piece from the air. Returns how much of the message is here, or null when it is no piece. */
  function piece(bytes: Uint8Array): { id: number; have: number; total: number; done: boolean; first: boolean } | null {
    const p = decodePiece(bytes);
    if (!p) return null;
    const done = whole.get(p.id);
    if (done && done.take >= p.take) { done.at = now(); return { id: p.id, have: p.total, total: p.total, done: true, first: false }; }
    const key = p.id + ":" + p.take + ":" + p.total, c = coming.get(key) ?? { id: p.id, take: p.take, total: p.total, parts: new Map<number, Uint8Array>(), at: 0 };
    c.parts.set(p.index, p.sound); c.at = now(); coming.set(key, c);
    if (coming.size > 40) for (const [k, x] of [...coming].sort((a, b) => a[1].at - b[1].at).slice(0, coming.size - 40)) if (x !== c) coming.delete(k);
    if (c.parts.size < c.total) return { id: p.id, have: c.parts.size, total: c.total, done: false, first: false };
    // The SOS itself may still be on its way. Then the pieces wait for it.
    const result = voice(p.id, p.take, Buffer.concat(Array.from({ length: c.total }, (_, n) => c.parts.get(n)!)), "bluetooth");
    if (result === "refused") { if (find(p.id)) coming.delete(key); return { id: p.id, have: c.total, total: c.total, done: false, first: false }; }
    coming.delete(key); whole.set(p.id, { take: p.take, at: now() }); if (whole.size > 500) whole.delete(whole.keys().next().value!);
    changed();
    return { id: p.id, have: p.total, total: p.total, done: true, first: true };
  }
  /** The recordings the desk has, for phones that still repeat theirs. */
  const heardVoices = () => { const list = [...whole].filter(([, w]) => now() - w.at < 60_000).sort((a, b) => b[1].at - a[1].at).slice(0, 6).map(([id, w]) => ({ id, take: w.take })); return Array.from({ length: Math.ceil(list.length / 3) }, (_, i) => encodeHeard(list.slice(i * 3, i * 3 + 3))); };

  const router = express.Router(), calls = new Map<string, { n: number; until: number }>();
  /** A phone that has internet brings its own SOS and those it carries for others. */
  router.post("/api/v1/resident/sos", express.json({ limit: "4kb" }), (req, res) => {
    // Behind our own public door every phone arrives from this machine, so the address it reports is counted.
    const from = req.socket.remoteAddress ?? "", key = (from.endsWith("127.0.0.1") && req.get("cf-connecting-ip")) || from, seen = calls.get(key), c = seen && seen.until > now() ? seen : { n: 0, until: now() + 60_000 };
    calls.set(key, c); if (calls.size > 5000) calls.clear();
    const body = z.strictObject({ packets: z.string().regex(/^[0-9a-f]{40}$/i).array().min(1).max(50) }).safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "Send up to 50 SOS packets." });
    const answers = [];
    for (const hex of body.data.packets) {
      // An SOS the desk already knows is always answered. Only new ones count, and the phone keeps what was refused and tries again.
      const packet = fromHex(hex);
      if (who(packet)) { answers.push({ id: 0, answer: "none" }); continue; }
      const s = decodeSos(packet, now()), fresh = !!s && !find(s.id);
      if (fresh && c.n >= most(FRESH)) return res.status(429).set("Retry-After", String(Math.ceil((c.until - now()) / 1000))).json({ error: "Too many new calls from one address. Try again in a minute." });
      const r = take(packet, req.query.heard === "bluetooth" ? "bluetooth" : "internet", key); // a laptop that listens for this server says how it heard them
      if (r.result === "new") c.n++;
      answers.push({ id: r.id ?? 0, answer: r.answer ?? "none" });
    }
    res.json({ exercise: true, answers });
  });
  /** The number to call back on. It comes over the internet only, and only for an SOS that is already here. */
  router.post("/api/v1/resident/sos/phone", express.json({ limit: "1kb" }), (req, res) => {
    const body = z.strictObject({ id: z.string().regex(/^[0-9a-f]{8}$/i), number: z.string().regex(/^\+?\d{8,15}$/) }).safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "Send one number and the SOS it belongs to." });
    const i = find(parseInt(body.data.id, 16));
    if (!i) return res.status(404).json({ error: "The desk does not know this SOS." });
    if (i.resident?.phone !== body.data.number) store.transact(() => {
      const item = JSON.parse(String(store.db.prepare("SELECT snapshot FROM incidents WHERE id=?").get(i.id)!.snapshot)) as Incident;
      item.resident = { grade: 0, ...item.resident, phone: body.data.number };
      item.revision++;
      item.events.push({ ...item.events.at(-1)!, actor: "resident", action: "locate", decisionBy: undefined, at: new Date(now()).toISOString(), revision: item.revision });
      store.db.prepare("UPDATE incidents SET revision=?,snapshot=? WHERE id=?").run(item.revision, JSON.stringify(item), i.id);
    });
    changed();
    res.json({ exercise: true, kept: true });
  });
  /** With internet the recording comes in one piece. Only for an SOS that is already here. */
  router.post("/api/v1/resident/sos/voice", express.raw({ type: "audio/ogg", limit: MOST_SOUND }), (req, res) => {
    const q = z.object({ id: z.string().regex(/^[0-9a-f]{8}$/i), take: z.coerce.number().int().min(0).max(255) }).safeParse(req.query);
    if (!q.success || !Buffer.isBuffer(req.body)) return res.status(400).json({ error: "Send one recording and the number of its SOS." });
    const id = parseInt(q.data.id, 16), result = voice(id, q.data.take, req.body, "internet");
    if (result === "refused") return res.status(404).json({ error: "The desk does not know this SOS, or cannot use the recording." });
    whole.set(id, { take: q.data.take, at: now() });
    res.json({ exercise: true, kept: true });
  });
  router.use("/api/v1/resident/sos", ((_e, _req, res, _next) => { res.status(400).json({ error: "Send JSON." }); }) as express.ErrorRequestHandler);

  return { take, who, voice, piece, bySms, newsBySms, answers, answer, find, router, onChange(f: () => void) { listeners.add(f); return () => listeners.delete(f); }, hex: () => [...heardVoices(), ...answers()].map(toHex),
    stats: () => ({ inTheAir: [...heard.values()].filter((h) => now() - h.last < QUIET).length }) };
}
export type SosDesk = ReturnType<typeof sosDesk>;
