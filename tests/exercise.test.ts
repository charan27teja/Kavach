import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { operations } from "../src/operations.ts";
import { hazards, reportInput, type Incident, type UpdateInput } from "../src/shared/contracts.ts";
import { listen } from "./helpers/app.ts";

const samples = reportInput.array().parse(JSON.parse(
  readFileSync(new URL("../data/exercise-reports.json", import.meta.url), "utf8")));
const [fire, flood, quake] = samples;
const secret = () => randomBytes(18).toString("hex");

async function setup(t: TestContext) {
  const app = operations({ file: ":memory:", exercise: true, localSetup: true });
  t.after(() => app.locals.close());
  const base = await listen(app);
  function client() {
    const session = secret();
    let token = "";
    return async (path: string, body?: unknown, status = 200) => {
      const response = await fetch(base + "/api/" + path, {
        method: body === undefined ? "GET" : "POST",
        headers: { "content-type": "application/json", "x-session-id": session, authorization: token },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      assert.equal(response.status, status, path + " " + JSON.stringify(result));
      if (result.token) token = "Bearer " + result.token;
      return result;
    };
  }
  const desk = client();
  await desk("login", { role: "admin", setup: true, password: secret() });
  async function crew(name: string) {
    const password = secret();
    await desk("units", { name, kind: "team", capacity: 8, point: fire.point, password }, 201);
    const operator = client();
    await operator("login", { role: "operator", name, password });
    return operator;
  }
  return { base, desk, client, crew, resident: client() };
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
