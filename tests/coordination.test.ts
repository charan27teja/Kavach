import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pehara } from "../src/pehara.ts";
import { drill } from "../src/watch.ts";

const root = "command/coordination";
const point = { lat: 17.385, lng: 78.4867 };
const request = () => ({ id: randomUUID(), kind: "team", quantity: 4, reason: "Blocked crossing",
  urgency: "critical", neededBy: new Date(Date.now() + 3600000).toISOString() });
async function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "pehara-coordination-"));
  let base = "", token = "", close: () => void;
  async function start() {
    const app = pehara({ file: join(dir,"test.sqlite"), key: join(dir,"test.key") });
    const server = app.listen(0,"127.0.0.1");
    close = () => { server.closeAllConnections(); server.close(); app.locals.close(); };
    await once(server,"listening");
    const addr = server.address();
    assert.ok(addr && typeof addr === "object");
    base = "http://127.0.0.1:" + addr.port + "/api/";
    token = (await client().api("practice/open", {})).token;
  }
  function client() {
    const session = randomUUID().replaceAll("-", "");
    let credential: string | undefined;
    const headers = () => ({ "content-type": "application/json", "x-session-id": session, authorization: "Bearer " + (credential ?? token) });
    async function api(path: string, body?: unknown, status = 200) {
      const r = await fetch(base + path, { method: body ? "POST" : "GET", headers: headers(), body: body ? JSON.stringify(body) : undefined });
      const text = await r.text();
      assert.equal(r.status, status, path + " " + text.slice(0,160));
      return JSON.parse(text);
    }
    const call = (path = "", body?: unknown, status = 200) => api(root + path, body, status);
    const stream = async (since: number) => {
      const r = await fetch(base + root + "/live?since=" + since, { headers: headers(), signal: AbortSignal.timeout(5000) });
      const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let data = "";
      while (!data.includes("data: ")) data += (await reader.read()).value;
      await reader.cancel();
      return data;
    };
    return { api, call, stream, login: (value: string) => { credential = value; } };
  }
  async function open(seat: string) {
    const c = client();
    await c.call("/seat", { seat });
    return c;
  }
  t.after(() => { close?.(); rmSync(dir,{recursive:true,force:true}); });
  await start();
  return { open, client, restart: async () => { close(); token = ""; await start(); } };
}

test("S03: watch ID, delivery, escalation, backup acknowledgment and durable history", async t => {
  let now = 120 * 5000 * 2900000 + 53 * 5000;
  t.mock.method(Date, "now", () => now);
  const { open, restart } = await setup(t);
  const duty = await open("duty"), backup = await open("backup");
  const alertId = drill("hyderabad", now)[0].alert!.id;
  const watch = await duty.api("command/watch/hyderabad");
  assert.deepEqual(watch.tracks.map((t:{key:string}) => t.key), ["jal","bhu","cyclone","landslide"]);
  assert.equal(watch.tracks[0].alert.id,alertId);
  await duty.call("/notifications",{alertId:"outdated"},409);
  await backup.call("/notifications",{alertId},403);
  const path = "/notifications/" + alertId;
  await duty.call("/notifications", { alertId });
  await duty.call("/notifications", { alertId });
  assert.equal((await duty.call()).warnings.length, 1);
  await duty.call(path, { action: "delivered" });
  assert.equal((await duty.call()).warnings[0].acknowledged, null);
  now += 16000;
  assert.equal((await duty.call()).warnings[0].attempts, 2);
  now += 30000;
  const n = (await backup.call()).warnings[0];
  assert.equal(n.stage, "backup");
  assert.equal(n.delivered, null);
  await duty.call(path, { action: "acknowledge" }, 409);
  await backup.call(path, { action: "acknowledge" });
  const acknowledged = (await backup.call()).warnings[0];
  assert.equal(acknowledged.acknowledged, now);
  assert.equal(acknowledged.next, null);
  now += 100000;
  await restart();
  const desk = await open("command");
  assert.deepEqual((await desk.call()).warnings[0], acknowledged);
  await desk.call("/seat", { seat: "duty" }, 409);
});

test("S04/S07: contested grants, partial escalation, separate desks, SSE replay, restart and exclusive return", async t => {
  const { open, restart, client } = await setup(t);
  const city = await open("duty"), state = await open("state"), nation = await open("national");
  await client().call("", undefined, 403);
  const add = async (name: string, region = "hyderabad") => city.api("units", {
    name, kind: "team", equipment: "ground", region, capacity: 8, point, password: randomUUID(),
  },201);
  await add("First"); await add("Second"); await add("Third", "telangana");
  const { available } = await city.call();
  const ids = available.map((u: {id:string}) => u.id);
  const input = request(), path = "/help-requests/" + input.id;
  await city.call("/help-requests", input);
  await city.call("/help-requests", input);
  assert.equal((await city.call()).requests.length, 1);
  assert.equal((await state.call()).requests.length, 0);
  const approve = { action: "approve", revision: 1, units: ids };
  await state.call(path, approve, 409);
  const results = await Promise.all([city.call(path, approve), city.call(path, approve, 409)]);
  assert.equal(results[0].unfilled, 2);
  assert.equal((await city.call()).available.length, 0);
  const incident = await city.api("v1/reports", { clientReportId: randomUUID(), region: "hyderabad", channel: "app",
    hazard: "earthquake", people: 2, priority: "urgent", details: "Practice", point }, 201);
  const events = "v1/incidents/" + incident.id + "/events";
  await city.api(events, { revision: 1, command: { action: "acknowledge" } });
  const dispatch = { revision: 2, command: { action: "dispatch", unitId: ids[0], verifiedPoint: point } };
  await city.api(events, dispatch, 409);
  const before = (await state.call()).cursor;
  const partial = await city.call(path, { action: "escalate", revision: 2 });
  assert.equal(partial.escalations[0].request.need.teams, 2);
  assert.equal((await nation.call()).requests.length, 0);
  const replay = await state.stream(before);
  assert.match(replay, /data: "transfers"/);
  assert.doesNotMatch(replay, /reports|Practice/);
  const seen = Number(/id: (\d+)/.exec(replay)![1]);
  const s = await state.call();
  await state.call(path, { action: "approve", units: [s.available[0].id], revision: 3 });
  const up = await state.call(path, { action: "escalate", revision: 4 });
  assert.equal(up.escalations[1].request.need.teams, 1);
  assert.equal(up.escalations[1].parent, partial.escalations[0].request.id);
  const next = await city.stream(seen);
  assert.ok([...next.matchAll(/id: (\d+)/g)].every(m => Number(m[1]) > seen));
  assert.deepEqual((await nation.call()).requests, (await city.call()).requests);
  await restart();
  const own = await open("command"), other = await open("state");
  assert.equal((await own.call()).available.length, 0);
  for (const [i, action] of ["depart","arrive","return"].entries()) {
    const change = { action, unit: ids[0], revision: 5 + i };
    await other.call(path, change, 409);
    await own.call(path, change);
  }
  assert.equal((await own.call()).available.length, 1);
  await own.api(events, dispatch);
  assert.equal((await own.call()).available.length, 0);
});

test("S04: Zaraar's state and national reserves take only the city shortfall and use one booking per unit", async t => {
  const { open, restart } = await setup(t);
  const city = await open("duty"), state = await open("state"), nation = await open("national");
  for (let i=0;i<2;i++) await city.api("practice/unit",{kind:"team",region:"hyderabad"});
  const input = request(), path = "/help-requests/" + input.id;
  await city.call("/help-requests",input);
  const units = (await city.call()).available.map((u:{id:string}) => u.id);
  await city.call(path,{action:"approve",revision:1,units});
  await city.call(path,{action:"reserve",revision:2});
  await city.call(path,{action:"escalate",revision:3},409);
  const pool = (await state.call()).reserves;
  assert.equal(pool.requests[0].request.need.teams,2);
  assert.equal(pool.requests[0].urgency,input.urgency);
  assert.equal(pool.requests[0].request.id,input.id);
  const unit = pool.units.find((u:{kind:string}) => u.kind==="teams");
  const grant = {action:"decide",id:input.id,revision:1,units:[unit.id],escalate:true,reason:"One available"};
  await nation.call("/reserves",grant,403);
  await state.call("/reserves",grant);
  await state.call("/reserves",grant,409);
  const next = (await nation.call()).reserves.requests[0];
  assert.equal(next.request.need.teams,1);
  assert.equal(next.urgency,input.urgency);
  assert.equal(next.parent,input.id);
  assert.equal((await city.call()).reserves.requests.length,2);
  await restart();
  const reopened = await open("state");
  const free = async () => (await reopened.call()).reserves.units.some((u:{id:string}) => u.id===unit.id);
  assert.equal(await free(),false);
  for (const [i,status] of ["en-route","arrived","returned"].entries())
    await reopened.call("/reserves",{action:"move",revision:i+2,id:input.id,status});
  assert.equal(await free(),true);
});

test("S02/S05: stale suggestion replaced, officer reviews access, manual crew pickup reaches resident", async t => {
  const { open, client } = await setup(t);
  const officer = await open("duty"), resident = client(), crew = client();
  resident.login("");
  for (let i=0; i<2; i++) await officer.api("practice/unit", { kind:"boat", region:"hyderabad" });
  const submit = (priority: string, people: number) => resident.api("v1/resident/reports", {
    report: { channel:"app", hazard:"flood", clientReportId:randomUUID(), details:"Test family at bridge",
      region:"hyderabad", priority, people, point }, grade:3,
  },201);
  await submit("urgent", 6);
  const item = await submit("critical", 4);
  const incident = "v1/incidents/" + item.id;
  const update = incident + "/events";
  await officer.api(update,{ revision:1,command:{action:"acknowledge"} });
  const rank = async () => (await officer.call()).recommendations[0];
  const suggested = await rank();
  assert.equal(suggested.id, item.id);
  const first = suggested.choices[0];
  const transfer = { ...request(), kind:"boat", quantity:1 };
  await officer.call("/help-requests", transfer);
  await officer.call("/help-requests/" + transfer.id, { revision:1,action:"approve",units:[first.id] });
  const approve = (unitId: string, status=200) => officer.api(update,{revision:2,
    command:{action:"dispatch",unitId,verifiedPoint:point}},status);
  await approve(first.id,409);
  const next = (await rank()).choices[0];
  assert.notEqual(next.id, first.id);
  const assess = (blocked: boolean) => officer.call("/reports/" + item.id + "/assessment",
    {revision:2,blocked,mobility:true,rising:true});
  await assess(true);
  assert.equal((await rank()).choices.length,0);
  await approve(next.id,409);
  await assess(false);
  await approve(next.id);
  crew.login((await crew.api("practice/open",{crew:next.name})).token);
  await crew.call("/seat",{seat:"command"},403);
  const task = await crew.api(incident);
  assert.equal(task.status,"assigned");
  await crew.api(update,{revision:3,command:{action:"accept"}});
  const cursor = (await officer.call()).cursor;
  await crew.api(update,{revision:4,command:{action:"progress",rescued:2,accessBlocked:true,position:point}});
  assert.match(await officer.stream(cursor), /positions/);
  for (const c of [crew,resident,officer]) {
    const current = await c.api(incident);
    assert.equal(current.outstanding,2);
    assert.equal(current.accessBlocked,true);
  }
});
