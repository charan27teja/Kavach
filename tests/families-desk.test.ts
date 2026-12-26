import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { pehara } from "../src/pehara.ts";
import { practiceReport } from "../src/practice-report.ts";
import type { SqliteIncidents } from "../src/shared/sqlite-incidents.ts";
import { listen } from "./helpers/app.ts";

async function desk(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "pehara-families-")), app = pehara({ file: join(dir, "desk.sqlite"), key: join(dir, "key") }), store = app.locals.incidents as SqliteIncidents, url = await listen(app);
  t.after(() => { app.locals.messages.close(); app.locals.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); });
  const session = randomBytes(24).toString("hex"); let auth = "";
  const call = async (path: string, body?: object) => { const r = await fetch(url + "/api/" + path, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-session-id": session, ...(auth ? { authorization: auth } : {}) }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() as any }; };
  const add = (owner: string, details: string, more: object = {}, at = new Date().toISOString()) => { const i = practiceReport({ clientReportId: randomUUID(), region: "hyderabad", hazard: "flood", channel: "sms", details, priority: "urgent", people: null, ...more }, at); assert.ok(store.insert(owner, i).ok); return i.id; };
  const safe = (id: string) => { const i = store.get(id)!.incident, at = new Date().toISOString(); store.db.prepare("UPDATE incidents SET revision=?,snapshot=? WHERE id=?").run(i.revision + 1, JSON.stringify({ ...i, status: "rescued", rescued: 6, outstanding: 0, revision: i.revision + 1, events: [...i.events, { ...i.events.at(-1)!, at, status: "rescued" }] }), id); };
  return { call, add, safe, store, officer: async () => { auth = "Bearer " + (await call("practice/open", {})).body.token; }, look: async () => (await call("command/families?city=hyderabad&hazard=flood")).body };
}
const roof = { lat: 17.37918, lng: 78.49512 }, near = { lat: 17.3794, lng: 78.4954 };

test("two languages, one family: the desk asks, the officer joins, and they are counted once", async (t) => {
  const d = await desk(t);
  assert.equal((await d.call("command/families")).status, 401, "only officers see it");
  await d.officer();
  const a = d.add("message:1", "Hum chhe log chhat par hain, darzi ki dukaan ke peeche, do bachche", { point: roof, landmark: "Moosa Nagar darzi" }), b = d.add("message:2", "Six people on the roof behind the tailor shop, two small kids", { point: near, people: 6 });
  d.add("message:3", "One old man alone in a car near the metro", { point: { lat: 17.3998, lng: 78.5591 }, people: 1 });
  const seen = await d.look(), s = seen.suggestions[0];
  assert.deepEqual([seen.reports, seen.families, seen.suggestions.length], [3, 2, 1]);
  assert.deepEqual([...s.reports].sort(), [a, b].sort()); assert.equal(s.people, 6); assert.ok(s.good.length > 1);
  assert.equal((await d.call("command/families/join", { reports: s.reports.map((id: string) => ({ id, revision: 1 })) })).body.joined, 1);
  const after = await d.look(); assert.deepEqual([after.families, after.suggestions.length], [2, 0]);
  assert.equal(d.store.links().length, 1);
});
test("a no is remembered and never asked again", async (t) => {
  const d = await desk(t); await d.officer();
  const a = d.add("message:1", "Six people on the roof behind the tailor shop", { point: roof, people: 6 }), b = d.add("message:2", "Six people on the roof behind the tailor", { point: near, people: 6 });
  assert.equal((await d.look()).suggestions.length, 1);
  assert.equal((await d.call("command/families/apart", { id: a, others: [b] })).status, 200);
  assert.equal((await d.look()).suggestions.length, 0);
});
test("a call about people who are already safe is not a new rescue, but the same phone calling again is an alarm", async (t) => {
  const d = await desk(t); await d.officer();
  const first = d.add("message:1", "Six people on the roof behind the tailor shop, two kids", { point: roof, people: 6 }, new Date(Date.now() - 3600_000).toISOString()); d.safe(first);
  const relative = d.add("message:2", "Chhe log chhat par, darzi ki dukaan ke peeche, do bachche", { point: near }), own = d.add("message:1", "Six people on the roof behind the tailor, two kids, nobody came", { point: roof, people: 6 }, new Date(Date.now() + 1000).toISOString());
  const { late } = await d.look(), of = (id: string) => late.find((l: any) => l.report === id);
  assert.deepEqual([of(relative).safe, of(relative).again], [first, false]); assert.equal(of(own).again, true);
});
test("one browser with many reports is a shared desk, not one family", async (t) => {
  const d = await desk(t), shared = "a".repeat(64); await d.officer();
  d.add(shared, "Eight people on the first floor, water at the chest", { point: { lat: 17.3978, lng: 78.4098 }, people: 8 }); d.add(shared, "Nine of us with my mother who cannot walk", { point: { lat: 17.331, lng: 78.505 }, people: 9 });
  d.add(shared, "Eleven passengers at the bus stand", { point: { lat: 17.378, lng: 78.4806 }, people: 11 }); d.add(shared, "Five people on the terrace near the bridge", { point: { lat: 17.3795, lng: 78.5163 }, people: 5 });
  assert.equal((await d.look()).suggestions.length, 0);
});
