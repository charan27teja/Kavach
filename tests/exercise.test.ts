import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { AlertFeed, pendingSOS } from "../src/shared/alerts.ts";
import { operations } from "../src/operations.ts";
import { hazards, reportInput, type Incident, type UpdateInput } from "../src/shared/contracts.ts";
import { listen } from "./helpers/app.ts";

const samples = reportInput.array().parse(JSON.parse(
  readFileSync(new URL("../data/exercise-reports.json", import.meta.url), "utf8")));
const [fire, flood, quake] = samples;
const secret = () => randomBytes(18).toString("hex");

async function setup(t: TestContext, alerts?: AlertFeed) {
  const app = operations({ file: ":memory:", exercise: true, alerts, localSetup: true });
  t.after(() => app.locals.close());
  const base = await listen(app);
  function client() {
    const session = secret();
    let token = "";
    return async (path: string, body?: unknown, status: number | number[] = 200) => {
      const response = await fetch(base + "/api/" + path, {
        method: body === undefined ? "GET" : "POST",
        headers: { "content-type": "application/json", "x-session-id": session, authorization: token },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      assert.ok([status].flat().includes(response.status), path + " " + response.status + " " + JSON.stringify(result));
      if (result.token) token = "Bearer " + result.token;
      return result;
    };
  }
  const desk = client();
  const password = secret();
  await desk("login", { role: "admin", setup: true, password });
  async function crew(name: string) {
    const password = secret();
    await desk("units", { name, kind: "team", capacity: 8, point: fire.point, password }, 201);
    const operator = client();
    await operator("login", { role: "operator", name, password });
    return operator;
  }
  return { base, desk, client, crew, password, resident: client() };
}

test("exercise validates reports, scopes receipts and preserves unknown locations", async t => {
  const { base, desk, resident, client } = await setup(t);
  assert.equal((await fetch(base + "/api/v1/incidents")).status, 400);
  assert.deepEqual((await resident("v1/hazards")).hazards, hazards);
  for (const change of [{ people: -1 }, { hazard: "invalid" }, { point: { lat: 92, lng: 0 } }, { role: "admin" }])
    await resident("v1/reports", { ...fire, ...change }, 400);
  const first = await resident("v1/reports", fire, 201);
  assert.deepEqual(await resident("v1/reports", fire), first);
  await resident("v1/reports", { ...fire, people: 8 }, 409);
  await resident("v1/reports", flood, 201);
  const unknown = await resident("v1/reports", quake, 201);
  assert.equal(unknown.outstanding, null);
  assert.equal(unknown.verifiedPoint, null);
  assert.equal(unknown.report.point, undefined);
  assert.equal((await desk("v1/incidents")).incidents.length, 3);
  assert.deepEqual((await desk("v1/incidents?region=hyderabad&hazard=fire")).incidents, [first]);
  await desk("v1/incidents?hazard=invalid", undefined, 400);
  const other = client();
  assert.deepEqual((await other("v1/incidents")).incidents, []);
  await other("v1/incidents/" + first.id, undefined, 404);
  assert.equal((await desk("desk")).cases.length, 0);
});

test("officer reservation, crew isolation and cumulative progress share one revision history", async t => {
  const { desk, resident, crew } = await setup(t);
  const responder = await crew("Fire crew");
  const stranger = await crew("Other crew");
  const unitId = (await desk("desk")).units[0].id;
  const first: Incident = await resident("v1/reports", fire, 201);
  const second: Incident = await resident("v1/reports", { ...fire, clientReportId: randomUUID() }, 201);
  const path = "v1/incidents/" + first.id;
  const events = path + "/events";
  const other = "v1/incidents/" + second.id + "/events";
  const ack = { revision: 1, command: { action: "acknowledge" } };
  await resident(events, ack, 401);
  await responder(events, ack, 403);
  await desk(events, ack);
  await desk(other, ack);
  await desk(events, ack, 409);
  const assign: UpdateInput = { revision: 2, command: { action: "dispatch", unitId, verifiedPoint: fire.point! } };
  await desk(events, assign);
  await desk(other, assign, 409);
  await stranger(path, undefined, 404);
  assert.equal((await responder("v1/incidents")).incidents.length, 1);
  const accept = { revision: 3, command: { action: "accept" } };
  await desk(events, accept, 403);
  await stranger(events, accept, 404);
  await responder(events, accept);
  const progress = (revision: number, rescued: number) => ({
    revision, command: { action: "progress", rescued, accessBlocked: true, position: fire.point },
  });
  await responder(events, progress(4, 3));
  await responder(events, progress(4, 3), 409);
  await responder(events, progress(5, 6), 409);
  await responder(events, progress(5, 1), 409);
  const current: Incident = await resident(path);
  assert.equal(current.outstanding, 2);
  assert.equal(current.accessBlocked, true);
  assert.deepEqual(current.lastPosition?.point, fire.point);
  assert.deepEqual(current.events.map(e => e.status), ["delivered", "acknowledged", "assigned", "accepted", "in_progress"]);
  assert.equal((await responder(events, progress(5, 5))).status, "rescued");
  await desk(other, assign);
});

test("exercise endpoints are opt-in and cannot attach to a persistent database", async t => {
  assert.throws(() => operations({ file: "invalid.sqlite", exercise: true }), /in-memory/);
  const app = operations({ file: ":memory:" });
  t.after(() => app.locals.close());
  const base = await listen(app);
  assert.equal((await fetch(base + "/api/v1/incidents", { headers: { "x-session-id": secret() } })).status, 404);
});

test("only one officer reserves a contested boat and a rejected decision leaves no partial history", async t => {
  const { desk, client, password, resident } = await setup(t);
  const second = client();
  await second("login", { role: "admin", password });
  await desk("units", { name: "Drill boat", kind: "boat", capacity: 6, point: flood.point, password: secret() }, 201);
  const unitId = (await desk("desk")).units[0].id;
  const paths = await Promise.all([desk, second].map(async officer => {
    const incident = await resident("v1/reports", { ...flood, clientReportId: randomUUID() }, 201);
    const path = "v1/incidents/" + incident.id;
    await officer(path + "/events", { revision: 1, command: { action: "acknowledge" } });
    return path;
  }));
  const command = { action: "dispatch", unitId, verifiedPoint: flood.point };
  await desk(paths[0] + "/events", { revision: 1, command }, 409);
  const results = await Promise.all([desk, second].map((officer, i) =>
    officer(paths[i] + "/events", { revision: 2, command }, [200, 409])));
  assert.equal(results.filter(r => r.status === "assigned").length, 1);
  assert.equal(results.filter(r => /already assigned/.test(r.error)).length, 1);
  const items: Incident[] = await Promise.all(paths.map(path => desk(path)));
  assert.deepEqual(items.map(item => item.revision).sort(), [2, 3]);
  assert.notEqual(items[0].events[1].decisionBy, items[1].events[1].decisionBy);
  const winner = items.find(i => i.revision === 3)!;
  assert.equal(winner.events.at(-1)?.unitId, unitId);
  assert.equal(winner.events.at(-1)?.action, "dispatch");
  const loser = items.find(i => i.revision === 2)!;
  assert.equal(loser.unitId, null);
  assert.equal(loser.events.length, 2);
  assert.ok((await resident("v1/incidents/" + winner.id)).events.every((e: any) => !e.decisionBy));
  assert.ok((await resident("v1/reports", winner.report)).events.every((e: any) => !e.decisionBy));
  await desk("units/" + unitId + "/action", { action: "status", paused: true }, 409);
});

test("voice and manual SOS share the officer inbox during a forecast and voice outage", async t => {
  const { exerciseReport } = await import(new URL("../public/exercise-client.js", import.meta.url).href);
  const { saveFacts } = await import(new URL("../public/voice-report.js", import.meta.url).href);
  const alerts = new AlertFeed();
  const { resident, desk, crew } = await setup(t, alerts);
  const responder = await crew("Exercise crew");
  await responder("v1/inbox", undefined, 403);
  await resident("v1/inbox", undefined, 401);
  await resident("voice", { language: "hi" }, 503);
  assert.equal(await alerts.refresh("test", async () => { throw Error("unavailable"); }), false);
  const facts = {};
  saveFacts(facts, { hazard: "flood", depth: "waist", people: 2 });
  saveFacts(facts, { hazard: "fire", danger: "critical", people_unknown: true, what: "Smoke" });
  const spoken = exerciseReport(facts, { approx: true, point: fire.point, name: "Exercise landmark" }, "hyderabad", randomUUID());
  assert.equal(spoken.hazard, "fire");
  assert.equal(spoken.depth, undefined);
  assert.equal(spoken.point, undefined);
  assert.equal(spoken.people, null);
  await resident("v1/reports", { ...spoken, depth: "ankle" }, 400);
  const manual = exerciseReport({ hazard: "earthquake", danger: "urgent", what: "Debris" }, null, "guwahati", randomUUID(), "app");
  const report = await resident("v1/reports", manual, 201);
  await resident("v1/reports", manual);
  await resident("v1/reports", spoken, 201);
  await resident("v1/reports", quake, 201);
  const inbox = await desk("v1/inbox");
  assert.deepEqual(inbox.sos.map((s: any) => s.hazard), ["fire", "earthquake"]);
  assert.equal(inbox.sos[1].incidentId, report.id);
  assert.equal((await desk("v1/inbox?region=guwahati")).sos.length, 1);
  const now = Date.parse(report.receivedAt);
  const target = (delta: number) => pendingSOS([report], now + delta, { backupMs: 100, commandMs: 300 })[0].target;
  assert.deepEqual([target(0), target(100), target(300)], ["duty", "backup", "command"]);
  await desk("v1/incidents/" + report.id + "/events", { revision: 1, command: { action: "acknowledge" } });
  assert.equal((await desk("v1/inbox?region=guwahati")).sos.length, 0);
  assert.equal((await desk("v1/inbox")).sos.length, 1);
});

test("trusted feed refresh, cache expiry, cancellation and drills have distinct provenance", async t => {
  let now = Date.now();
  const feed = new AlertFeed(() => now);
  const { desk, resident } = await setup(t, feed);
  const row = { region: "hyderabad", hazard: "cyclone", source: "Fixture", id: "1", headline: "Synthetic wind",
    issuedAt: new Date(now).toISOString(), expiresAt: new Date(now + 600000).toISOString(), severity: "severe" };
  feed.exercise(row);
  assert.equal(await feed.refresh("Fixture", async () => [row]), true);
  const modes = async () => (await desk("v1/inbox?hazard=cyclone")).alerts.map((a: any) => a.mode).sort();
  assert.deepEqual(await modes(), ["exercise", "live"]);
  assert.equal((await desk("v1/inbox?hazard=fire")).alerts.length, 0);
  assert.equal(await feed.refresh("Fixture", async () => [{ ...row, source: "Spoofed" }]), false);
  assert.deepEqual(await modes(), ["cached", "exercise"]);
  await resident("v1/reports", { ...fire, mode: "live" }, 400);
  await feed.refresh("Fixture", async () => []);
  assert.deepEqual(await modes(), ["exercise"]);
  await feed.refresh("Fixture", async () => [row]);
  now += 300000;
  assert.deepEqual(await modes(), ["cached", "exercise"]);
  now += 300000;
  assert.deepEqual(await modes(), []);
});

test("a review reads saved evidence without changing the incident or leaking to residents",async t=>{
  const {desk,resident}=await setup(t);
  const item=await resident("v1/reports",quake,201);
  const path="v1/incidents/"+item.id+"/reading";
  await resident(path,{revision:1},401);
  await desk(path,{revision:2},409);
  const reading=await desk(path,{revision:1,sharePracticeText:true});
  assert.equal(reading.by,"rules");
  assert.equal(reading.original,quake.details);
  assert.match(reading.doubts.join(" "),/location/);
  assert.deepEqual(await resident("v1/incidents/"+item.id),item);
});
