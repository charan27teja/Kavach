import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Advisor, advise, SavedAnswers, type World } from "../src/advice.ts";
import type { AiGateway } from "../src/ai/gateway.ts";
import type { DeskView } from "../src/command-api.ts";
import { haversineKm } from "../src/geo.ts";
import { pehara } from "../src/pehara.ts";
import { proneIn } from "../src/prone.ts";
import { cacheOnlyGateway } from "../src/runtime.ts";
import type { Incident } from "../src/shared/contracts.ts";
import { commandDatabase } from "../src/shared/sqlite-incidents.ts";
// @ts-expect-error Browser code has no type file.
import { kmBetween, listed, pickCrews, share } from "../public/crew-plan.js";

let dir: string, close: () => void, server: Server, base: string, officer = "";
const at = { lat: 17.3924, lng: 78.4675 }, desk = "ab".repeat(16);
async function api(path: string, body?: unknown, token = officer, session = desk, status = 200): Promise<any> {
  const res = await fetch(base + "/api/" + path, { method: body ? "POST" : "GET", ...(body ? { body: JSON.stringify(body) } : {}), headers: { "content-type": "application/json", "x-session-id": session, ...(token ? { authorization: "Bearer " + token } : {}) } });
  const got = await res.json() as any;
  assert.equal(res.status, status, path + " " + JSON.stringify(got).slice(0, 200));
  return got;
}
before(async () => {
  dir = mkdtempSync(join(tmpdir(), "pehara-crews-"));
  const app = pehara({ file: join(dir, "a.sqlite"), key: join(dir, "a.key") });
  close = () => app.locals.incidents.db.close();
  server = await new Promise((ready) => { const s = app.listen(0, "127.0.0.1", () => ready(s)); });
  base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  officer = (await api("practice/open", {}, "")).token;
  await api("practice/fill", { city: "hyderabad", pehara: "jal", only: "crews" }, "");
});
after(async () => { await new Promise((done) => server.close(done)); close(); rmSync(dir, { recursive: true, force: true }); });

const report = (people: number | null, more = {}) => ({ clientReportId: randomUUID(), region: "hyderabad", hazard: "flood", channel: "social", details: people + " people at Nampally metro station, water is at the chest", priority: "critical", people, depth: "chest", landmark: "Nampally", point: at, ...more });
const add = async (people: number | null, more = {}): Promise<Incident> => api("v1/reports", report(people, more), "", randomUUID().replaceAll("-", ""), 201);
const act = (i: Incident, command: object, status = 200, token = officer, session = desk): Promise<Incident> => api("v1/incidents/" + i.id + "/events", { revision: i.revision, command }, token, session, status);
const units = async () => new Map<string, string>((await api("command")).units.filter((u: any) => u.region === "hyderabad").map((u: any) => [u.name, u.id]));
const crew = async (name: string) => { const session = randomUUID().replaceAll("-", ""), { token } = await api("practice/open", { crew: name }, "", session); return { act: (i: Incident, c: object, status = 200): Promise<Incident> => act(i, c, status, token, session), get: (id: string, status = 200): Promise<Incident> => api("v1/incidents/" + id, undefined, token, session, status) }; };

test("two boats go to twenty people, and each one brings out its own share", async () => {
  const id = await units(), one = await crew("Boat 5"), two = await crew("Boat 1");
  let i = await act(await add(20), { action: "acknowledge" });
  await act(i, { action: "dispatch", unitId: id.get("Boat 5"), verifiedPoint: at }, 409); // the old request still asks for one crew that fits
  i = await act(i, { action: "dispatch", unitId: id.get("Boat 5"), verifiedPoint: at, more: [id.get("Boat 1")] });
  assert.deepEqual(i.runs!.map((r) => [r.unitId, r.seats, r.status]), [[id.get("Boat 5"), 12, "assigned"], [id.get("Boat 1"), 8, "assigned"]]);
  assert.deepEqual([i.status, i.outstanding, i.unitId], ["assigned", 20, id.get("Boat 5")]);

  let mine = await two.get(i.id);
  assert.deepEqual([mine.report.people, mine.outstanding, mine.status, mine.runs], [8, 8, "assigned", undefined], "a crew sees only its own people");
  mine = await two.act(mine, { action: "accept" });
  await two.act(mine, { action: "progress", rescued: 9, accessBlocked: false, position: at }, 409);
  mine = await two.act(mine, { action: "progress", rescued: 8, accessBlocked: false, position: at });
  assert.equal(mine.status, "rescued", "its own work is done");
  i = await api("v1/incidents/" + i.id);
  assert.deepEqual([i.status, i.rescued, i.outstanding, i.runs!.map((r) => r.status)], ["in_progress", 8, 12, ["assigned", "done"]]);

  // Boat 1 is free again while Boat 5 still works. Boat 5 is not.
  let other = await act(await add(5, { landmark: "Koti" }), { action: "acknowledge" });
  await act(other, { action: "dispatch", unitId: id.get("Boat 5"), verifiedPoint: at }, 409);
  other = await act(other, { action: "dispatch", unitId: id.get("Boat 1"), verifiedPoint: at });
  assert.equal(other.runs, undefined, "one crew that fits works as before");

  let first = await one.act(await one.get(i.id), { action: "accept" });
  first = await one.act(first, { action: "progress", rescued: 12, accessBlocked: false, position: at });
  i = await api("v1/incidents/" + i.id);
  assert.deepEqual([i.status, i.rescued, i.outstanding], ["rescued", 20, 0]);
  await crew("Boat 6").then((x) => x.get(i.id, 404));
  const done = await two.act(await two.act(await two.get(other.id), { action: "accept" }), { action: "progress", rescued: 5, accessBlocked: false });
  assert.equal(done.status, "rescued");
});

test("a second boat can follow later, and the same boat can make another trip", async () => {
  const id = await units(), six = await crew("Boat 6");
  let i = await act(await add(20), { action: "acknowledge" });
  i = await act(i, { action: "dispatch", unitId: id.get("Boat 6"), verifiedPoint: at, more: [] });
  assert.deepEqual(i.runs!.map((r) => r.seats), [8]);
  await act(i, { action: "reinforce", units: [id.get("Boat 6")] }, 409);
  i = await act(i, { action: "reinforce", units: [id.get("Boat 3")] });
  assert.deepEqual(i.runs!.map((r) => r.seats), [8, 10]);
  await six.act(await six.act(await six.get(i.id), { action: "accept" }), { action: "progress", rescued: 8, accessBlocked: false });
  i = await api("v1/incidents/" + i.id);
  i = await act(i, { action: "reinforce", units: [id.get("Boat 6")] });
  assert.deepEqual(i.runs!.map((r) => [r.seats, r.status]), [[8, "done"], [10, "assigned"], [2, "assigned"]]);
  await act(i, { action: "reinforce", units: [id.get("Boat 1")] }, 409); // everybody has a place now
  const none = await act(await add(null), { action: "acknowledge" });
  await act(none, { action: "dispatch", unitId: id.get("Boat 1"), verifiedPoint: at, more: [id.get("Boat 5")] }, 409);
  await api("command/clear", { confirm: "CLEAR", version: (await api("command")).version });
});

test("a desk from before keeps its data and learns to send several crews", () => {
  const file = join(dir, "old.sqlite"), old = commandDatabase(file);
  old.exec("DROP TABLE reservations; CREATE TABLE reservations(unit TEXT PRIMARY KEY, incident TEXT UNIQUE NOT NULL REFERENCES incidents(id))");
  old.exec("INSERT INTO incidents VALUES ('i','o','r',1,'{}'); INSERT INTO reservations VALUES ('u1','i')");
  old.close();
  const db = commandDatabase(file);
  db.exec("INSERT INTO reservations VALUES ('u2','i')");
  assert.equal(db.prepare("SELECT count(*) n FROM reservations").get()!.n, 2);
  assert.throws(() => db.exec("INSERT INTO reservations VALUES ('u1','i')"), "a crew still serves one report at a time");
  db.close();
  assert.ok(DatabaseSync);
});

test("the fewest crews are chosen, then the nearest", () => {
  const boats = [["b1", 8, 2.3], ["b3", 10, 4.5], ["b6", 8, 5.9], ["b5", 12, 7.8]].map(([id, capacity, km]) => ({ id, capacity, km })), ids = (n: number | null) => pickCrews(boats, n).map((c: any) => c.id);
  assert.deepEqual([ids(5), ids(9), ids(18), ids(20), ids(30)], [["b1"], ["b3"], ["b3", "b1"], ["b5", "b1"], ["b5", "b3", "b1"]]);
  assert.deepEqual([ids(null), ids(0), ids(99).length, pickCrews([], 4)], [["b1"], [], 4, []]);
  assert.deepEqual(share(pickCrews(boats, 18), 18).map((c: any) => c.seats), [10, 8]);
  const there = { lat: 17.3229, lng: 78.4852 };
  assert.ok(Math.abs(kmBetween(at, there) - haversineKm(at, there)) < 1e-9, "the page and the server show the same distance");
  assert.deepEqual([listed(["A"]), listed(["A", "B"]), listed(["A", "B", "C"])], ["A", "A and B", "A, B and C"]);
});

// ---------- Suggestions ----------
const world: World = () => ({ relief: [{ id: "h", name: "Moosanagar Community Hall", point: at, capacity: 150, sheltered: 60 }], localities: [{ id: "n", name: "Nampally", ...at, aliases: [] }] });
const boat = (name: string, capacity: number, north: number) => ({ id: name, name, kind: "boat" as const, capacity, paused: false, point: { lat: at.lat + north, lng: at.lng }, region: "hyderabad", equipment: "boat" });
const boats = [boat("Boat 1", 8, 0.02), boat("Boat 3", 10, 0.04), boat("Boat 5", 12, 0.07)];
const item = (id: string, people: number | null, more: any = {}): Incident => ({ id, exercise: true, report: report(people, more.report) as any, receivedAt: new Date().toISOString(), revision: 1, status: "delivered", verifiedPoint: null, unitId: null, lastPosition: null, rescued: 0, outstanding: people, accessBlocked: false, events: [], ...more.item });
const view = (...items: Incident[]): DeskView => ({ entries: items.map((incident) => ({ owner: incident.id, incident })), links: [], units: boats });

test("suggestions name enough crews for each report, the most urgent first, and never the same crew twice", async () => {
  const { suggestions } = await advise("hyderabad", view(item("low", 3, { report: { priority: "standard", depth: "ankle", details: "3 people wait on the first floor", landmark: "Koti", point: { lat: 17.385, lng: 78.484 } } }), item("big", 20)), world, cacheOnlyGateway(), null);
  assert.deepEqual(suggestions.map((s) => [s.incident, s.crews.map((c) => c.unit + " " + c.seats), s.left]), [["big", ["Boat 5 12", "Boat 1 8"], 0], ["low", ["Boat 3 3"], 0]]);
  assert.match(suggestions[0].reason, /^20 people, chest-deep water.*Boat 5 and Boat 1 together have 20 places/);
  assert.deepEqual([suggestions[0].source, suggestions[0].relief], ["rules", "Moosanagar Community Hall"]);
  const busy = item("big", 20, { item: { status: "assigned", unitId: "Boat 5", runs: [{ unitId: "Boat 5", seats: 12, status: "assigned", rescued: 0, accessBlocked: false, lastPosition: null }] } });
  assert.deepEqual((await advise("hyderabad", view(busy), world, cacheOnlyGateway(), null)).suggestions.map((s) => [s.people, s.crews.map((c) => c.unit)]), [[8, ["Boat 1"]]], "only the people without a place need another boat");
  const fire = item("f", 4, { report: { hazard: "fire", depth: undefined } });
  assert.equal((await advise("hyderabad", view(fire), world, cacheOnlyGateway(), null)).suggestions.length, 0, "a boat does not go to a fire");
  const reviewed = async (skip: DeskView["skip"]) => (await advise("hyderabad", { ...view(item("one", 4)), skip }, world, cacheOnlyGateway(), null)).suggestions.map((s) => s.crews.map((c) => c.unit));
  assert.deepEqual([await reviewed({}), await reviewed({ one: ["Boat 1"] }), await reviewed({ one: null })], [[["Boat 1"]], [["Boat 3"]], []], "a crew the officer rejected is not suggested again, and a blocked report waits");
});

const says = (reason: (p: any) => string) => { const asked: any[] = []; return { asked, ai: { generateJson: async (q: any) => { if (q.task !== "explain") throw Object.assign(Error("no"), {}); const p = JSON.parse(q.input).proposals; asked.push(...p); return { items: p.map((x: any) => ({ id: x.id, reason: reason(x) })) }; }, embed: cacheOnlyGateway().embed, stats: () => ({ live_calls: 1, failures: 0, last_model: "m", degraded: false }) } as unknown as AiGateway }; };
test("Gemini explains, a wrong number or a promise is thrown away, and good answers are saved for later", async () => {
  const file = join(dir, "answers.json"), good = says((p) => p.people + " people need " + p.places_together + " places."), quiet = cacheOnlyGateway();
  const both = (a: AiGateway) => ({ ...quiet, generateJson: (q: any) => (q.task === "explain" ? a.generateJson(q) : quiet.generateJson(q)) }) as AiGateway;
  const saved = new SavedAnswers(file), one = await advise("hyderabad", view(item("big", 20)), world, both(good.ai), saved);
  assert.deepEqual([one.suggestions[0].reason, one.suggestions[0].source], ["20 people need 20 places.", "gemini"]);
  saved.flush();
  assert.doesNotMatch(readFileSync(file, "utf8"), /Nampally metro/, "only the answers are kept, not the messages");
  const later = await advise("hyderabad", view(item("other-id", 20)), world, quiet, new SavedAnswers(null, file));
  assert.deepEqual([later.suggestions[0].reason, later.suggestions[0].source], ["20 people need 20 places.", "saved"]);
  for (const bad of ["99 people need help.", "Boat 5 is on its way.", ""]) assert.equal((await advise("hyderabad", view(item("big", 20)), world, both(says(() => bad).ai), new SavedAnswers(null))).suggestions[0].source, "rules", bad);
});

test("the desk answers at once, asks Gemini once, and looks again only when something changed", async () => {
  const good = says((p) => p.people + " people wait."), quiet = cacheOnlyGateway(), ai = { ...good.ai, generateJson: (q: any) => (q.task === "explain" ? good.ai.generateJson(q) : quiet.generateJson(q)) } as AiGateway;
  const advisor = new Advisor(world, ai, new SavedAnswers(null)), v = view(item("big", 20)), settle = async (x: DeskView) => { let a = advisor.get("hyderabad", x); for (let n = 0; a.pending && n < 200; n++) { await new Promise((r) => setTimeout(r, 5)); a = advisor.get("hyderabad", x); } return a; };
  assert.deepEqual([advisor.get("hyderabad", v).pending, advisor.get("hyderabad", v).suggestions.length], [true, 0]);
  assert.equal((await settle(v)).suggestions[0].source, "gemini");
  await settle(view(item("big", 20, { item: { revision: 9 } })));
  assert.equal(good.asked.length, 1, "a crew that only moves asks nothing");
  assert.equal((await settle(view(item("big", 20, { item: { status: "rescued", outstanding: 0 } })))).suggestions.length, 0);
});

test("every kind of disaster gets its own crews", async () => {
  const team = (name: string, equipment: string) => ({ ...boat(name, 10, 0.01), kind: "team" as const, equipment }), all = [boats[0], team("Engine 1", "ladder"), team("Rescue 3", "ground")];
  const goes = async (hazard: string) => (await advise("hyderabad", { ...view(item("x", 4, { report: { hazard, depth: undefined } })), units: all }, world, cacheOnlyGateway(), null)).suggestions.flatMap((s) => s.crews.map((c) => c.unit));
  assert.deepEqual(await goes("flood"), ["Boat 1"]);
  for (const hazard of ["fire", "earthquake", "cyclone", "landslide", "heatwave", "industrial_accident", "tsunami", "other"]) assert.deepEqual(await goes(hazard), ["Rescue 3"], hazard);
  const big = await advise("hyderabad", { ...view(item("x", 18, { report: { hazard: "earthquake", depth: undefined } })), units: [team("Rescue 3", "ground"), team("Rescue 4", "ground"), team("Engine 1", "ladder")] }, world, cacheOnlyGateway(), null);
  assert.deepEqual(big.suggestions[0].crews.map((c) => c.unit).sort(), ["Rescue 3", "Rescue 4"], "two teams go to a big group, as with boats");
});

test("reliability follows the design: five factors, weak reports last, one crew at most and a question", async () => {
  const look = (...items: Incident[]) => advise("hyderabad", view(...items), world, cacheOnlyGateway(), null), here = { app: { channel: "app" } };
  const seen = item("seen", 4, { report: { ...here.app, priority: "urgent", depth: "waist", details: "We are four people on the roof, water is at the waist" } });
  const rumour = item("rumour", 20, { report: { channel: "social", priority: "critical", details: "Forwarded as received: twenty people trapped near the bridge, share this fast", landmark: "Koti", point: { lat: 17.385, lng: 78.484 } } });
  const got = await look(rumour, seen), { evidence, suggestions, checks } = got;
  assert.deepEqual([evidence.seen.score, evidence.seen.tier], [75, "strong"], "seen, exact place, time and detail");
  assert.deepEqual(evidence.seen.factors.map((f) => [f.key, f.points, f.max]), [["direct", 25, 25], ["location", 20, 20], ["time", 15, 15], ["detail", 15, 15], ["support", 0, 25]]);
  assert.equal(evidence.rumour.tier, "weak");
  assert.deepEqual(suggestions.map((s) => [s.incident, s.crews.length, !!s.unverified]), [["seen", 1, false], ["rumour", 1, true]], "danger alone does not put a rumour first");
  assert.match(suggestions[1].reason, /^Unverified: verify first\. /);
  assert.equal(checks[0].incident, "rumour");
  const empty = await look(item("empty", null, { report: { channel: "social", depth: undefined, details: "We are in danger" } }));
  assert.equal(empty.evidence.empty.factors.find((f) => f.key === "detail")!.points, 0, "a number nobody gave earns nothing");
  const named = await look(item("named", 4, { report: { channel: "voice" }, item: { resident: { spoken: true, approx: true } } }));
  assert.equal(named.evidence.named.factors.find((f) => f.key === "location")!.points, 0, "a place that was only named is not an exact location");
});

test("urgency counts the people and how close the place is to danger-prone ground, apart from reliability", async () => {
  const near: World = (region, hazard) => ({ ...world(region, hazard), prone: proneIn("hyderabad", hazard) }), ids = { app: { channel: "app", priority: "urgent", depth: "waist" } };
  const moosa = { lat: 17.3797, lng: 78.4947 }, dry = { lat: 17.52, lng: 78.35 }, there = (id: string, people: number, point: object, hazard = "flood") => item(id, people, { report: { ...ids.app, hazard, point, landmark: id, details: people + " people are stuck in house " + id } });
  const { evidence, suggestions } = await advise("hyderabad", view(there("dry", 4, dry), there("river", 4, moosa)), near, cacheOnlyGateway(), null);
  const part = (id: string, label: RegExp) => evidence[id].urgency!.factors.find((f) => label.test(f.label))!.points;
  assert.deepEqual([part("river", /danger-prone/), part("dry", /danger-prone/)], [15, 0]);
  assert.match(evidence.river.urgency!.near!, /^Inside an area that flooded before: Moosa Nagar, Chaderghat \(2025\)$/);
  assert.equal(evidence.river.urgency!.score - evidence.dry.urgency!.score, 15);
  assert.equal(evidence.river.score, evidence.dry.score, "a dangerous place does not make a report more believable");
  assert.deepEqual(suggestions.map((s) => s.incident), ["river", "dry"], "the same danger, so the place decides");
  const crowd = await advise("hyderabad", view(there("few", 2, dry), there("many", 18, { lat: 17.3, lng: 78.35 })), near, cacheOnlyGateway(), null);
  assert.deepEqual([crowd.evidence.few, crowd.evidence.many].map((e) => e.urgency!.factors.find((f) => f.label === "Number of people")!.points), [2, 18]);
  assert.equal(crowd.suggestions[0].incident, "many");
  assert.ok(proneIn("hyderabad", "landslide")!({ lat: 17.4308, lng: 78.4103 }).points > 0, "Jubilee Hills is steep");
  assert.deepEqual([proneIn("hyderabad", "cyclone"), proneIn("chennai", "flood")], [undefined, undefined], "nothing is made up where we have no map");
});

test("only the officer gets suggestions", async () => {
  await api("command/advice/hyderabad", undefined, "", desk, 401);
  const got = await api("command/advice/hyderabad");
  assert.ok(Array.isArray(got.suggestions));
  await api("command/advice/No%20City", undefined, officer, desk, 404);
});
