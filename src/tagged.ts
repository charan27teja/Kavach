// Turns a public post that tags the desk into a report, and picks the one answer it gets.
// It knows nothing about the networks, so the practice page and the real accounts use the same code.
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { AiUnavailableError, type AiGateway } from "./ai/gateway.ts";
import { loadCity } from "./city.ts";
import { haversineKm } from "./geo.ts";
import { READ_SYSTEM, readByRule, readSchema, type Read } from "./intake.ts";
import { Places, sound, written } from "./places.ts";
import { say, type Lang, type Line } from "./replies.ts";
import type { Incident, Point, ReportInput } from "./shared/contracts.ts";
import { z } from "zod";
import { decisionActor, type SqliteIncidents } from "./shared/sqlite-incidents.ts";
// @ts-expect-error Shared browser directory.
import { cities } from "../public/command-cities.js";

export type Post = {
  network: string; // X, Bluesky or Practice
  handle: string; // the name of the desk's own account there
  id: string; author: string; text: string;
  thread: string; // the first post of the conversation
  answers?: boolean; // it answers another post, so the tag may only have been carried along
  under?: string; // the words of the post it answers or quotes. That is often the one who needs help
  name?: string; url?: string;
  private?: boolean; // a direct message: everything in it belongs to the person's newest report
  unsure?: boolean; // set here: the words do not say what happened
  dm?: boolean; // the desk reads direct messages there, so the answer may invite them
};
export type Outcome = { did: "report" | "update" | "ignored"; incident?: string; reply: string | null };
type Found = { region: string; landmark?: string; point?: Point };

const HOME = "hyderabad", OPEN_MS = 12 * 3600_000, MAX_TEXT = 1000;
/** Nothing to add or to answer. */
const ACK = /^[^\p{L}\p{N}]*((ok(ay)?|k|thanks?|thank|you|u|so|very|much|ty|hmm*|sir|bro|धन्यवाद|शुक्रिया|ठीक|है|ధన్యవాదాలు|సరే)(?![\p{L}\p{M}\p{N}])[^\p{L}\p{N}]*)*$/iu;
const whisper: Partial<Record<Line, Line>> = { unclear: "askAll", spot: "askPlace", count: "askCount", nature: "askNature", cause: "askCause", review: "joined" };
const levels = ["standard", "urgent", "critical"] as const;
const depths = ["unknown", "ankle", "knee", "waist", "chest"]; // the desk draws the water by this number
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
/** The same post always gets the same receipt, so reading it twice cannot open two reports. */
const receiptOf = (id: string) => digest("post:" + id).replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, "$1-$2-4$3-8$4-$5");
const SYSTEM = READ_SYSTEM + `
11. This message is a public post that tagged the desk. \`answered_post\` is somebody else's post that it answers or quotes. People often tag the desk under a post by the person in need, so take the facts from both.
12. News, politics, films, jokes, prayers and posts about a past disaster are other, even when they use words such as flood or fire.
13. This replaces the end of rule 9. Also when \`same_rescue\` is true, fill people, depth, priority, place and area only from the new message. Use -1, unknown or empty for what the new message does not say. The desk keeps the earlier facts itself. A short answer to our question, such as a place, a number of people or a kind of emergency, is still about rescue.
14. Never guess the hazard. A cry for help that names no water, fire, shaking, storm or other cause has the hazard other. \`cause\` is true when the new message or the answered post says what happened, also when that is not one of the hazards, such as a fallen tree.`;
const schema = readSchema.extend({ cause: z.boolean() });

/** The words of a post without the names it is addressed to. */
export function wordsOf(text: string, handle: string): string {
  const own = new RegExp("@" + handle.replaceAll(".", "\\.") + "(?!\\w)", "gi");
  return text.replace(own, " ").replace(/^(\s*@\w+(?:[.-]\w+)*)+/, " ").replace(/[^\S\n]+/g, " ").trim();
}

export class TaggedPosts {
  #store: SqliteIncidents;
  #reader: AiGateway | null;
  #places?: Places;
  #hoods?: Record<string, Record<string, [string, number, number][]>>;
  #busy = new Map<string, Promise<unknown>>();
  #recent = new Map<string, number[]>();

  constructor(store: SqliteIncidents, reader: AiGateway | null = null) {
    this.#store = store;
    this.#reader = reader;
  }

  /** Posts of one person are handled in order, so "5 people" follows "we are stuck". */
  receive(post: Post): Promise<Outcome> {
    const owner = digest("post:" + post.author);
    const next = (this.#busy.get(owner) ?? Promise.resolve()).catch(() => {}).then(() => decisionActor.run("social", () => this.#take(owner, post)));
    this.#busy.set(owner, next);
    const done = () => { if (this.#busy.get(owner) === next) this.#busy.delete(owner); };
    next.then(done, done);
    return next;
  }

  async #take(owner: string, post: Post): Promise<Outcome> {
    const none: Outcome = { did: "ignored", reply: null }, receipt = receiptOf(post.id);
    if (this.#store.db.prepare("SELECT 1 FROM incidents WHERE owner=? AND receipt=?").get(owner, receipt)) return none;
    const now = Date.now(), sent = (this.#recent.get(owner) ?? []).filter((at) => now - at < 600_000);
    // One account must not flood the desk. In private, people in trouble send many short messages.
    if (sent.length >= (post.private ? 40 : 12)) return none;
    for (const [k, list] of this.#recent) if (now - list.at(-1)! > 600_000) this.#recent.delete(k);
    this.#recent.set(owner, [...sent, now]);

    const open = this.#open(owner), lead = post.private ? open.at(-1)?.lead : open.findLast((o) => o.thread === post.thread)?.lead;
    const text = wordsOf(post.text, post.handle), under = lead ? "" : wordsOf(post.under ?? "", post.handle);
    if (!text && !under || post.private && ACK.test(text)) return none;
    // Only the same conversation is background. A new post that gives no place must be asked for one, even if an older post had it.
    const { read, by } = await this.#read(post.network, text, under, lead);
    // There is no fire desk. The report still arrives, as Other, and goes to a rescue team.
    if (read.hazard === "fire") Object.assign(read, { hazard: "other", cause: true });
    // The profile of the account says that this is practice. The answer only adds when to call 112.
    post = { ...post, unsure: (read.hazard ?? "other") === "other" && read.about !== "flood" && read.depth === "unknown" && !read.cause };
    const missing = (i: Incident) => this.#missing(i, !!post.unsure);
    const answer = (line: Line, more = false) => post.private ? say(whisper[line] ?? (more ? "joined" : line), read.reply_in as Lang, {})
      : say(line, read.reply_in as Lang, { open: true, dm: post.dm && ["count", "nature", "cause", "received", "flooded"].includes(line) });
    const all = [text, under].filter(Boolean).join("\n\nThe post they answered: ").slice(0, MAX_TEXT), found = this.#find(all, read), at = lead && (lead.verifiedPoint ?? lead.report.point);
    const clash = !!lead && !!read.hazard && ![read.hazard, "other"].includes(lead.report.hazard) && read.hazard !== "other" && !read.correction;
    const elsewhere = !!at && !!found.point && !read.correction && haversineKm(at, found.point) > 2.5;
    const follows = !!lead && !clash && !elsewhere && (by === "rules" || post.private || read.same_rescue || !lead.report.landmark);

    if (follows && (post.private ? read.about !== "rescue" && read.about !== "flood" && read.about !== "observation" : read.about === "question" || read.about === "safe")) {
      this.#join(owner, post, lead, { ...this.#report(receipt, all, read, found), region: lead.report.region, hazard: lead.report.hazard, depth: undefined, priority: "standard" });
      return { did: "update", incident: lead.id, reply: answer(post.private ? missing(lead) : "review", true) };
    }
    if (["other", "question", "safe"].includes(read.about))
      // Somebody who tags us and is not understood is told what to write. A stray answer in a thread is left alone.
      return { ...none, reply: post.answers || lead || read.about === "safe" ? null : answer("unclear") };

    const report = this.#report(receipt, all, read, found);
    if (follows && (!found.landmark && !found.point || found.region === lead.report.region)) {
      const now = this.#store.get(this.#follow(owner, post, lead, report))!.incident, twin = now.id === lead.id ? undefined : this.#twin(owner, now.report, now.id);
      // Joining can fail when both already lead other messages. The officer still sees that they match.
      if (twin && !this.#store.link(twin.id, twin.revision, now.id, now.revision).ok) return { did: "update", incident: now.id, reply: answer(missing(now), true) };
      return { did: "update", incident: (twin ?? now).id, reply: answer(missing(twin ?? now), true) };
    }
    // Frightened people post the same thing again. That is one group of people, not two.
    const twin = this.#twin(owner, report);
    if (twin) {
      this.#follow(owner, post, twin, { ...report, people: report.people ?? twin.report.people });
      return { did: "update", incident: this.#open(owner).at(-1)!.lead.id, reply: answer(missing(twin), true) };
    }
    const made = this.#save(owner, post, report);
    return { did: "report", incident: made.id, reply: answer(missing(made)) };
  }

  /** What to ask for next. Without knowing what happened nobody can choose the right crew. */
  #missing({ report: r, resident, post }: Incident, unsure: boolean): Line {
    const ask = unsure && !!post?.unsure;
    if (!r.landmark && !r.point && !resident?.addedPoint) return ask ? "unclear" : "spot";
    return r.people === null ? (ask ? "nature" : "count") : ask ? "cause" : r.hazard === "flood" ? "flooded" : "received";
  }
  /** The open reports of this person, oldest first. A joined message leads to the report it was joined to. */
  #open(owner: string): { thread?: string; lead: Incident }[] {
    const parents = new Map(this.#store.links().map((l) => [l.witness, l.parent])), all = this.#store.list(), byId = new Map(all.map((e) => [e.incident.id, e.incident]));
    return all.filter(({ owner: o, incident: i }) => o === owner && !i.resident?.withdrawnAt && Date.now() - Date.parse(i.receivedAt) < OPEN_MS)
      .map(({ incident: i }) => ({ thread: i.post?.thread, lead: byId.get(parents.get(i.id) ?? "") ?? i })).filter(({ lead }) => lead.status !== "rescued");
  }
  /** Another open report of the same person that says the same: the same words, or the same place and people. */
  #twin(owner: string, r: ReportInput, not?: string): Incident | undefined {
    return this.#open(owner).map((o) => o.lead).findLast(({ id, report: old }) => id !== not && old.region === r.region && [r.hazard, "other"].includes(old.hazard) &&
      (old.details.endsWith(r.details) || (!!r.landmark && r.landmark === old.landmark && (r.people === null || r.people === old.people))));
  }

  async #read(network: string, text: string, under: string, lead?: Incident): Promise<{ read: Read & { cause?: boolean }; by: "gemini" | "rules" }> {
    this.#places ??= new Places(loadCity(HOME));
    if (this.#reader) try {
      const input = JSON.stringify({ known_places: this.#places.names, sent_over: network,
        earlier: lead ? [{ minutes_ago: Math.round((Date.now() - Date.parse(lead.receivedAt)) / 60_000), text: lead.report.details }] : [],
        message: text || "(only the tag)", ...(under ? { answered_post: under } : {}) });
      return { by: "gemini", read: await this.#reader.generateJson({ task: "understand", system: SYSTEM, input: [{ type: "text", text: input }], schema }) };
    } catch (error) {
      if (!(error instanceof AiUnavailableError)) throw error;
      console.error("Posts: " + error.message);
    }
    return { by: "rules", read: readByRule([text, under].filter(Boolean).join("\n"), this.#places) };
  }

  /** Where it is. A point only comes from written coordinates or from our own list of places, never from Gemini. */
  #find(text: string, read: Read): Found {
    const said = [text, read.place, read.area].join(" ").toLowerCase(), pin = written(text);
    if (pin) {
      const near = cities.map((c: any) => ({ id: c.id, km: haversineKm(c.center, pin) })).sort((a: any, b: any) => a.km - b.km)[0];
      if (near.km < 45) return { region: near.id, landmark: read.place.trim().slice(0, 160) || undefined, point: pin };
    }
    // "#ChennaiFloods" names the city too. Short names need a clear end, or Kota would be found in Kotak.
    const named = (name: string) => new RegExp("(?<![\\p{L}\\p{M}])" + name.toLowerCase().replace(/[^\p{L}\s-]/gu, "") + (name.length < 6 ? "(?![\\p{L}\\p{M}])" : ""), "u").test(said);
    const region: string = cities.find((c: any) => [c.name, ...c.also.split(" ").filter(Boolean)].some(named))?.id ?? HOME;
    let known: { name: string; lat: number; lng: number; radius: number } | null = null;
    if (region === HOME) known = this.#places!.find(read.place, read.area);
    else {
      this.#hoods ??= JSON.parse(readFileSync(new URL("../public/kavach/places.json", import.meta.url), "utf8"));
      const hit = Object.values(this.#hoods![region] ?? {}).flat().filter(([name]) => name.length > 4 && named(name)).sort((a, b) => b[0].length - a[0].length)[0];
      if (hit) known = { name: hit[0], lat: hit[1], lng: hit[2], radius: 500 };
    }
    if (!known) return { region, landmark: read.place.trim().slice(0, 160) || undefined };
    // "Moosarambagh bridge" may only be known as Moosarambagh Park. The desk must see that it is close, not the same.
    const landmark = ((!read.place || sound(read.place) === sound(known.name) ? "" : "Near ") + known.name).slice(0, 160);
    // Posts that only name an area would sit exactly on top of each other. Each gets its own spot near the middle.
    const same = this.#store.list().filter(({ incident: i }) => i.report.landmark === landmark && i.status !== "rescued" && !i.resident?.withdrawnAt).length;
    const away = Math.min(70 * Math.sqrt(same), known.radius / 2) / 111_320, turn = same * 2.4;
    return { region, landmark, point: { lat: known.lat + away * Math.cos(turn), lng: known.lng + (away * Math.sin(turn)) / Math.cos((known.lat * Math.PI) / 180) } };
  }

  #report(receipt: string, details: string, read: Read, found: Found): ReportInput {
    const hazard = read.hazard ?? (read.about === "flood" || read.depth !== "unknown" ? "flood" : "other");
    return { clientReportId: receipt, channel: "social", hazard, details, priority: read.priority, people: read.people > 0 ? read.people : null, ...found,
      ...(hazard === "flood" ? { depth: read.depth } : {}) };
  }
  #incident(post: Post, report: ReportInput, receivedAt = new Date().toISOString(), first?: Incident["post"]): Incident {
    // Fields that are not known are left out, the same as in every other report.
    const clean = JSON.parse(JSON.stringify(report)) as ReportInput;
    return {
      id: randomUUID(), exercise: true, report: clean, receivedAt, revision: 1, status: "delivered", verifiedPoint: null, unitId: null, lastPosition: null,
      rescued: 0, outstanding: clean.people, accessBlocked: false, resident: { grade: depths.indexOf(clean.depth ?? "unknown") }, post: first ?? { network: post.network, thread: post.thread, ...(post.name ? { author: post.name } : {}), ...(post.url ? { url: post.url } : {}), ...(post.private ? { private: true } : {}), ...(post.unsure ? { unsure: true } : {}) },
      events: [{ at: receivedAt, action: "submit", unitId: null, actor: "resident", status: "delivered", revision: 1, rescued: 0, accessBlocked: false }],
    };
  }
  #save(owner: string, post: Post, report: ReportInput): Incident {
    const result = this.#store.insert(owner, this.#incident(post, report));
    if (!result.ok) throw Error(result.error);
    return result.incident;
  }
  #change(lead: Incident, action: "locate", change: Partial<NonNullable<Incident["resident"]>>) {
    const next = structuredClone(lead), at = new Date().toISOString();
    next.resident = { grade: 0, ...next.resident, ...change };
    next.revision++;
    next.events.push({ ...next.events.at(-1)!, actor: "resident", action, decisionBy: undefined, at, revision: next.revision });
    return this.#store.commit(lead.revision, next, action).ok;
  }
  /** Keeps the new message beside the report it belongs to. */
  #join(owner: string, post: Post, lead: Incident, report: ReportInput) {
    const extra = this.#save(owner, post, report), now = this.#store.get(lead.id)!.incident;
    this.#store.link(now.id, now.revision, extra.id, extra.revision);
  }
  /** More from the same person. Returns the report that now leads. */
  #follow(owner: string, post: Post, lead: Incident, more: ReportInput): string {
    const old = lead.report, hazard = old.hazard === "other" ? more.hazard : old.hazard;
    const told = !!lead.post?.unsure && !post.unsure;
    const news = told || (!old.point && !!more.point) || (!old.landmark && !!more.landmark) || (more.people !== null && more.people !== old.people) ||
      hazard !== old.hazard || (!!more.depth && more.depth !== "unknown" && more.depth !== old.depth) || levels.indexOf(more.priority) > levels.indexOf(old.priority);
    if (news && lead.status === "delivered") {
      // Nobody has worked on it yet, so one complete report replaces the first. It keeps both texts and its place in the queue.
      const place = more.point ? more : more.landmark && !old.point ? more : old, depth = more.depth && more.depth !== "unknown" ? more.depth : old.depth;
      const whole = this.#incident(post, { ...more, region: old.region, hazard, details: (old.details + "\n" + more.details).slice(-MAX_TEXT), people: more.people ?? old.people,
        priority: levels[Math.max(levels.indexOf(old.priority), levels.indexOf(more.priority))], landmark: place.landmark, point: place.point, depth: hazard === "flood" ? depth : undefined }, lead.receivedAt, lead.post && { ...lead.post, ...(told ? { unsure: undefined } : {}) });
      // The report keeps its first time for the queue. This event is when the newest message came.
      whole.revision = 2;
      whole.events.push({ ...whole.events[0], revision: 2, action: "update", at: new Date().toISOString() });
      if (this.#store.replace(owner, lead, whole).ok) return whole.id;
    }
    // An officer is already on it. The report stays as it was reviewed, and gains a pin if it had none.
    if (more.point && !old.point && !lead.verifiedPoint && !lead.resident?.addedPoint && !lead.unitId) this.#change(lead, "locate", { addedPoint: more.point });
    this.#join(owner, post, lead, { ...more, region: old.region, hazard: old.hazard, depth: old.hazard === "flood" ? more.depth : undefined });
    return lead.id;
  }
}
