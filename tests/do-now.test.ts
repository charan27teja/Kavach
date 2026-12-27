import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pehara } from "../src/pehara.ts";
import { listen } from "./helpers/app.ts";
import express from "express";
import { planSteps } from "../src/plan-steps.ts";
// @ts-expect-error Browser code has no type file.
import { checked, kmTo, pair, plan } from "../public/do-now.js";
// @ts-expect-error Browser code has no type file.
import { entries, groups, left, numbered, together } from "../public/do-now-list.js";

type Step = { id: string; title: string; why: string; kind: string; done: unknown; wet: boolean; calls: number; unit?: string; to?: { lat: number; lng: number } };
const first = JSON.parse(readFileSync(new URL("../public/geo/first.json", import.meta.url), "utf8")), crews = JSON.parse(readFileSync(new URL("../public/pehara/practice.json", import.meta.url), "utf8")).cities.hyderabad.crews;
const boats = crews.map((c: { name: string; point: object }) => ({ id: c.name, name: c.name, point: c.point })), titles = (p: { steps: Step[] }) => p.steps.map((s) => s.title);
const area = (name: string) => first.areas.find((a: { name: string }) => a.name === name);

test("a calm river asks for nothing", () => {
  assert.deepEqual(plan({ level: 0, first, boats }).steps, []);
  assert.deepEqual(plan({ level: 2, first: null, boats }).steps, [], "without the facts nothing is made up");
  assert.equal(checked({ level: 0, confirmed: 0 }), "");
});

test("a watch only prepares: boats to the lowest areas and a word to the first places", () => {
  const p = plan({ level: 1, first, boats }), kinds = new Set(p.steps.map((s: Step) => s.kind));
  assert.deepEqual([...kinds].sort(), ["boat", "warn"], "nobody is moved and no road is closed on a watch");
  assert.equal(p.steps.filter((s: Step) => s.kind === "boat").length, 4);
  assert.ok(titles(p).includes("Warn Fever Hospital"));
  assert.ok(!titles(p).some((t) => /Osmania|Petla Burz/.test(t)), "what lies higher waits");
  assert.equal(new Set(p.steps.filter((s: Step) => s.unit).map((s: Step) => s.unit)).size, 4, "no boat is sent to two places");
});

test("danger closes the low crossings first and then follows the water", () => {
  const p = plan({ level: 2, first, boats });
  assert.equal(p.steps[0].title, "Close Moosarambagh bridge and Chaderghat causeway");
  assert.ok(p.steps.slice(1, 5).every((s: Step) => s.kind === "boat"));
  const clear = p.steps.filter((s: Step) => s.kind === "clear").map((s: Step) => s.title);
  assert.ok(clear.indexOf("Move people out of Durga Nagar") < clear.indexOf("Move passengers out of Mahatma Gandhi Bus Station"));
  assert.ok(clear.indexOf("Move patients out of Fever Hospital") < clear.indexOf("Move patients out of Petla Burz maternity hospital"));
  assert.match(p.steps.find((s: Step) => s.id === "clear:moosa-nagar").why, /^Take them to Chanchalguda Junior College, 1\.\d km away on dry ground\.$/);
  assert.equal(titles(p).filter((t) => /Mahatma Gandhi Bus Station$/.test(t) && /^Move p/.test(t)).length, 1, "the bus station is on the list once");
});

test("in a test the list follows the height, and says where the water already is", () => {
  const low = plan({ level: 1, rise: 3, first, boats }), high = plan({ level: 2, rise: 7, first, boats });
  assert.ok(!titles(low).some((t) => /Bus Station/.test(t)));
  assert.ok(titles(high).some((t) => /Osmania General Hospital/.test(t)));
  assert.equal(high.steps.find((s: Step) => s.id === "clear:fever-hospital").wet, true);
  assert.equal(high.steps.find((s: Step) => s.id === "clear:osmania-general-hospital").wet, false);
});

test("people who call move their area up, and one account counts once", () => {
  const here = area("Shankar Nagar"), calls = ["a", "b", "b", "c"].map((who) => ({ who, point: { lat: here.lat, lng: here.lng } }));
  const one = plan({ level: 2, first, boats: boats.slice(0, 1), reports: calls }), boat = one.steps.find((s: Step) => s.kind === "boat");
  assert.match(boat.title, /to Shankar Nagar$/);
  assert.match(one.steps.find((s: Step) => s.id === "clear:shankar-nagar").why, /^3 reports of water from there\. Take them to YMCA/);
  assert.equal(one.confirmed, 3);
  assert.equal(checked(one), "3 reports of water near the river confirm this.");
  assert.match(checked(plan({ level: 2, first, boats })), /Call the areas before you move people/);
  assert.equal(plan({ level: 2, first, boats, reports: [{ who: "x", point: { lat: 17.498, lng: 78.357 } }] }).confirmed, 0, "Miyapur does not confirm the river");
});

test("a boat that waits or drives keeps its area, and the others share the rest", () => {
  const wait = area("Moosa Nagar").wait, there = boats.map((b: object, i: number) => i === 2 ? { ...b, point: { lat: wait.lat, lng: wait.lng } } : b), p = plan({ level: 2, first, boats: there, moving: new Map([["Boat 1", "boat:krishna-nagar"], ["Boat 5", "boat:moosa-nagar"]]) });
  const of = (id: string) => p.steps.find((s: Step) => s.id === id);
  assert.deepEqual([of("boat:moosa-nagar").unit, of("boat:moosa-nagar").done, of("boat:moosa-nagar").title], ["Boat 5", true, "Boat 5 waits near Moosa Nagar"]);
  assert.deepEqual([of("boat:krishna-nagar").unit, of("boat:krishna-nagar").moving, of("boat:krishna-nagar").done], ["Boat 1", true, null]);
  assert.equal(p.steps.at(-1).done, true, "what is done goes to the end");
  const ticked = plan({ level: 2, first, boats, done: new Map([["close:crossings", 5]]) });
  assert.equal(ticked.steps[0].kind, "boat");
});

test("the boats together drive the shortest way, and wait where the ground is dry", () => {
  const pairs = pair(boats, first.areas.slice(0, 4)), sum = (list: [{ point: object }, { wait: object }][]) => list.reduce((n, [b, a]) => n + kmTo(b.point, a.wait), 0);
  const plain = boats.map((b: object, i: number) => [b, first.areas[i]]);
  assert.equal(pairs.length, 4);
  assert.ok(sum(pairs) <= sum(plain));
  for (const a of first.areas) { assert.ok(a.wait && a.hall, a.name); assert.ok(kmTo(a, a.wait) < 2, a.name + " is served from near by"); }
});

test("the reports and the gauge are held against each other", () => {
  const near = { who: "a", point: { lat: area("Moosa Nagar").lat, lng: area("Moosa Nagar").lng } }, calm = { level: 0, old: false }, rising = { level: 2, old: false };
  assert.equal(checked(plan({ level: 0, first, reports: [near] }), calm), "1 report of water near the river, but the gauge is calm. Look at it first.");
  assert.match(checked(plan({ level: 1, first, reports: [near] }), calm), /A second one would confirm it\. The gauge 58 km downstream has not risen yet\.$/);
  assert.match(checked(plan({ level: 2, first }), rising), /The gauge downstream is rising too\.$/);
  assert.doesNotMatch(checked(plan({ level: 2, first }), { level: null, old: true }), /gauge/, "an old reading proves nothing");
  assert.equal(plan({ level: null, first }).level, null, "no reading is not the same as calm");
});

test("all boats are one thing to approve", () => {
  const p = plan({ level: 2, first, boats }), list = entries(p), send = list.find((e: Step) => e.kind === "boats");
  assert.equal(send.title, "Move 4 boats to the river");
  assert.equal(list[1], send, "right after the bridges");
  assert.equal(left(p), list.length);
  const going = plan({ level: 2, first, boats, moving: new Map(send.waiting.map((b: Step) => [b.unit, b.id])) });
  assert.equal(entries(going).find((e: Step) => e.kind === "boats").title, "Boats are on their way to the river");
  assert.equal(left(going), list.length - 1);
  const pins = numbered(p), wide = together(pins, 0.6), close = together(pins, 0.01);
  assert.deepEqual(new Set(wide.flatMap((w: { ns: number[] }) => w.ns)), new Set(pins.map((p: { n: number }) => p.n)), "no number is lost when they are drawn as one");
  const list2 = groups(p), ns = list2.flatMap((g: { rows: { n: number }[] }) => g.rows.map((r) => r.n));
  assert.deepEqual(ns, ns.map((_: number, i: number) => i + 1), "the numbers run through all groups");
  const ticked = groups(plan({ level: 2, first, boats, done: new Map([["close:crossings", 5]]) }));
  assert.deepEqual([ticked[0].rows[0].done, ticked[0].rows[0].n], [5, 1], "a tick changes no number");
  assert.ok(wide.length < close.length);
});

type Spot = { lat: number; lng: number };
test("the desk keeps ticks and boats, and only a test can be cleared", async (t) => {
  let now = Date.UTC(2026, 11, 27);
  const home: Record<string, Spot> = { b1: { lat: 17.3838, lng: 78.4903 }, b2: { lat: 17.3874, lng: 78.5118 } }, at = structuredClone(home), busy = new Set<string>();
  const app = express().use(express.json()).use("/plan", planSteps(new DatabaseSync(":memory:"), { clock: () => now, free: (id) => at[id] && !busy.has(id) ? { name: id, point: at[id] } : null, place: (list) => { for (const b of list) at[b.unit] = b.point; } }).router).use(((_e, _q, res, _n) => res.sendStatus(400)) as express.ErrorRequestHandler);
  const server = app.listen(0); t.after(() => { server.close(); });
  await new Promise((done) => server.once("listening", done));
  const url = "http://127.0.0.1:" + (server.address() as { port: number }).port + "/plan", post = (path: string, body: object) => fetch(url + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const city = "hyderabad", step = { city, step: "warn:fever-hospital", done: true };
  await post("/", { ...step, run: "test" });
  assert.deepEqual(await (await post("/", { ...step, run: "live" })).json(), { live: { "warn:fever-hospital": now }, test: { "warn:fever-hospital": now }, boats: [] });
  assert.equal((await post("/", { ...step, run: "live", step: "DROP TABLE" })).status, 400);

  const go = (run: string, ...boats: [string, string][]) => post("/boats", { city, run, boats: boats.map(([unit, step]) => ({ unit, step })) }), wait = area("Moosa Nagar").wait;
  assert.equal((await go("test", ["b1", "boat:charminar"])).status, 400, "only to a known dry place");
  const sent = await (await go("test", ["b1", "boat:moosa-nagar"])).json();
  assert.deepEqual(sent.boats, [{ unit: "b1", run: "test", step: "boat:moosa-nagar", to: { lat: wait.lat, lng: wait.lng } }]);
  busy.add("b2");
  assert.equal((await go("test", ["b1", "boat:moosa-nagar"], ["b2", "boat:shankar-nagar"])).status, 409, "a boat with a report is not taken away from it");
  await post("/at", { city, boats: [{ unit: "b1", point: { lat: 17.38, lng: 78.495 } }, { unit: "b2", point: { lat: 1, lng: 1 } }] });
  assert.deepEqual([at.b1, at.b2], [{ lat: 17.38, lng: 78.495 }, home.b2], "only boats of the list are moved");
  busy.clear();
  await go("live", ["b2", "boat:shankar-nagar"]);
  await post("/at", { city, boats: [{ unit: "b2", point: { lat: 17.381, lng: 78.5 } }] });
  const fresh = await (await post("/fresh", { city, run: "test" })).json();
  assert.deepEqual([fresh.test, Object.keys(fresh.live), fresh.boats.map((b: { unit: string }) => b.unit)], [{}, ["warn:fever-hospital"], ["b2"]]);
  assert.deepEqual([at.b1, at.b2], [home.b1, { lat: 17.381, lng: 78.5 }], "the boat of the test goes home, the real one stays");
  await post("/", { city, run: "test", step: "slope:stop", done: true }); await post("/", { ...step, run: "test" });
  assert.deepEqual(Object.keys((await (await post("/fresh", { city, run: "test", only: "slope" })).json()).test), ["warn:fever-hospital"], "the slopes end on their own");
  assert.equal((await post("/fresh", { city })).status, 400, "it has to say which one ends");
  busy.add("b2");
  now += 25 * 3600_000;
  assert.deepEqual(await (await fetch(url + "/" + city)).json(), { live: {}, test: {}, boats: [] }, "yesterday does not tick off today, and a boat with a report leaves the list");
});

test("on the whole desk a waiting boat goes to the first report, and leaves the list", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pehara-now-")), app = pehara({ file: join(dir, "a.sqlite"), key: join(dir, "a.key") }), base = await listen(app), city = "hyderabad", session = "ab".repeat(16);
  t.after(() => { app.locals.incidents.db.close(); rmSync(dir, { recursive: true, force: true }); });
  const api = async (path: string, body?: unknown, token = "", from = session) => { const res = await fetch(base + "/api/" + path, { method: body ? "POST" : "GET", ...(body ? { body: JSON.stringify(body) } : {}), headers: { "content-type": "application/json", "x-session-id": from, ...(token ? { authorization: "Bearer " + token } : {}) } }); return { status: res.status, got: await res.json() as any }; };
  const officer = (await api("practice/open", {})).got.token;
  await api("practice/fill", { city, pehara: "jal", only: "crews" });
  const boat = async (name: string) => (await api("command", undefined, officer)).got.units.find((u: { name: string; region: string }) => u.region === city && u.name === name), one = await boat("Boat 1"), wait = area("Shankar Nagar").wait, spot = { lat: wait.lat, lng: wait.lng };
  assert.equal((await api("command/plan/" + city)).status, 401, "only an officer sees and changes the list");
  const other = "cd".repeat(16), driver = (await api("practice/open", { crew: "Boat 1" }, "", other)).got.token;
  assert.ok((await api("command/plan/" + city, undefined, driver, other)).status >= 401);

  const order = { city, run: "live", boats: [{ unit: one.id, step: "boat:shankar-nagar" }] };
  assert.deepEqual((await api("command/plan/boats", order, officer)).got.boats, [{ unit: one.id, run: "live", step: "boat:shankar-nagar", to: spot }]);
  await api("command/plan/at", { city, boats: [{ unit: one.id, point: spot }] }, officer);
  assert.deepEqual((await boat("Boat 1")).point, spot, "the desk knows the boat by the river, so the next suggestion can use it");

  let i = (await api("v1/reports", { clientReportId: randomUUID(), region: city, hazard: "flood", channel: "app", details: "Water in the lane, four of us on the roof", priority: "critical", people: 4, landmark: "Shankar Nagar", point: spot }, "", "ef".repeat(16))).got;
  for (const command of [{ action: "acknowledge" }, { action: "dispatch", unitId: one.id, verifiedPoint: spot }]) i = (await api("v1/incidents/" + i.id + "/events", { revision: i.revision, command }, officer)).got;
  assert.equal(i.status, "assigned");
  assert.deepEqual((await api("command/plan/" + city, undefined, officer)).got.boats, []);
  assert.equal((await api("command/plan/boats", order, officer)).status, 409, "and it is not called away from people who wait");
  await api("command/plan/at", { city, boats: [{ unit: one.id, point: one.point }] }, officer);
  assert.deepEqual((await boat("Boat 1")).point, spot);
});
