import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { practiceReaders } from "../src/ai/practice-readers.ts";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { operations } from "../src/operations.ts";
import type { PracticeReaders } from "../src/report-queue.ts";
import type { Incident } from "../src/shared/contracts.ts";
import type { Reading } from "../src/shared/intelligence.ts";

const report = () => ({
  clientReportId: randomUUID(), channel: "app", priority: "critical", hazard: "flood", region: "hyderabad",
  details: "6 people on roof, water rising", people: 6, landmark: "Practice bridge",
} as const);
const extraction = { language: "en", english: "6 people on roof", people: 6, place: "Practice bridge",
  priority: "critical", depth: "unknown", about: "rescue", doubts: [] } as const;
function local(item: Pick<Incident, "id" | "revision" | "report">): Reading {
  return { ...extraction, doubts: [], exercise: true, by: "qwen", incident: item.id, revision: item.revision,
    original: item.report.details, channel: item.report.channel, hazard: item.report.hazard, seconds: 0.01 };
}

async function desk(t: TestContext, practiceReaders?: PracticeReaders) {
  const dir = mkdtempSync(join(tmpdir(), "kavach-intake-"));
  const file = join(dir, "practice.sqlite");
  const password = randomUUID(), session = "1".repeat(32);
  let close: () => void, url: string, token = "";
  async function call(path: string, body?: unknown, expected = 200, officer = true) {
    const response = await fetch(url + path, {
      method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined,
      headers: { "content-type": "application/json", "x-session-id": session,
        authorization: officer && token ? "Bearer " + token : "" },
    });
    const data = await response.json();
    assert.equal(response.status, expected, path + " " + (data.error ?? ""));
    return data;
  }
  async function start(setup: boolean) {
    const app = operations({ exercise: true, commandFile: file, file: ":memory:", localSetup: true, practiceReaders });
    const server = app.listen(0, "127.0.0.1");
    close = () => { server.closeAllConnections(); server.close(); app.locals.close(); };
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    url = "http://127.0.0.1:" + address.port + "/api/";
    token = (await call("login", { role: "admin", password, setup })).token;
  }
  t.after(() => { close?.(); rmSync(dir, { recursive: true, force: true }); });
  await start(true);
  async function wait(id: string, status: string) {
    const until = Date.now() + 12_000;
    for (;;) {
      const row = await call("command/intake/" + id);
      if (row.status === status) return row;
      assert.ok(Date.now() < until, JSON.stringify(row));
      await delay(50);
    }
  }
  return { file, call, wait, restart: async () => { close(); await start(false); } };
}

test("S01: the optional local chat reader uses saved text only and routes ambiguous output to review", async t => {
  const received: string[] = [];
  const server = createServer(async (req,res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    received.push(body);
    const content = JSON.stringify(received.length === 1 ? extraction : {complex:true});
    res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify({choices:[{message:{content}}]}));
  }).listen(0,"127.0.0.1");
  t.after(() => { server.closeAllConnections(); server.close(); });
  await once(server,"listening");
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const readers = practiceReaders({ KAVACH_LOCAL_CHAT_URL:"http://127.0.0.1:"+addr.port+"/v1/chat/completions", KAVACH_LOCAL_MODEL:"fictional" });
  const { call, wait } = await desk(t,readers);
  const data = { ...report(), point:{lat:17.38,lng:78.48} };
  const item = await call("v1/reports",data,201,false);
  const result = (await wait(item.id,"read")).reading;
  assert.equal(result.by,"local");
  assert.equal(result.model,"fictional");
  assert.equal(JSON.parse(received[0]).messages[1].content,data.details);
  for (const field of [item.id, data.clientReportId, data.landmark, "17.38"]) assert.ok(!received[0].includes(field));
  const complex = await call("v1/reports",report(),201,false);
  assert.equal((await wait(complex.id,"manual")).model,"gemini");
  assert.equal(received.length,2);
});

test("S01: provider configuration denies remote text endpoints and limits hosted approvals to the exact evidence", () => {
  assert.deepEqual(practiceReaders({GEMINI_API_KEY:"unused"}),{});
  for (const host of ["example.org","127.0.0.1@example.org","0.0.0.0"])
    assert.throws(() => practiceReaders({KAVACH_LOCAL_CHAT_URL:"http://"+host+":5000/v1/chat/completions",KAVACH_LOCAL_MODEL:"fake"}));
  const incident = randomUUID();
  const {canShare} = practiceReaders({KAVACH_GEMINI_APPROVALS:JSON.stringify([{incident,revision:1,audio:false}])});
  assert.ok(canShare);
  assert.equal(canShare(incident,1,false,"gemini"),true);
  assert.equal(canShare(incident,2,false,"gemini"),false);
  assert.equal(canShare(incident,1,true,"gemini"),false);
  assert.equal(canShare(incident,1,false,"local"),false);
  assert.equal(canShare(randomUUID(),1,false,"gemini"),false);
});

test("S01: both readers off, duplicate urgent delivery and restart preserve one original and one job", async t => {
  const { call, wait, restart, file } = await desk(t);
  const payload = { report: report(), grade: 3 };
  const send = (status: number) => call("v1/resident/reports", payload, status, false);
  const receipt = await send(201);
  const copies = await Promise.all([send(200), send(200)]);
  assert.ok(copies.every(copy => copy.id === receipt.id));
  const { incidents } = await call("command");
  assert.deepEqual(incidents.map((item: Incident) => item.report), [payload.report]);
  assert.equal(incidents[0].unitId, null);
  assert.equal((await call("v1/inbox")).sos[0].incidentId, receipt.id);
  await call("v1/resident/reports", { ...payload, grade: 4 }, 409, false);
  assert.equal((await wait(receipt.id, "manual")).reason, "reader-disabled");
  await call("command/intake", undefined, 401, false);
  assert.deepEqual((await call("command/intake")).manual.map((row: { incident: string }) => row.incident), [receipt.id]);
  await restart();
  assert.equal((await send(200)).id, receipt.id);
  assert.equal((await call("command")).incidents.length, 1);
  const path = "command/intake/" + receipt.id;
  await call(path, undefined, 401, false);
  await call(path + "/retry", { revision: 1 }, 401, false);
  await call(path + "/retry", { revision: 2 }, 409);
  await call(path + "/retry", { revision: 1 }, 202);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    assert.equal(db.prepare("SELECT count(*) n FROM report_jobs").get()?.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM decisions").get()?.n, 1);
  } finally { db.close(); }
});

test("S01: simulated phone, SMS and Telegram retain source and reject unauthorized deliveries", async t => {
  const { call, wait } = await desk(t, { qwen: async item => local(item) });
  for (const channel of ["phone", "sms", "telegram"]) {
    const input = { ...report(), simulated: true, channel, deliveryId: "exercise-1",
      ...(channel === "phone" ? { call: { interrupted: true, seconds: 12 } } : {}) };
    await call("command/intake", input, 401, false);
    await call("command/intake", { ...input, simulated: false }, 400);
    const { incident } = await call("command/intake", input, 201);
    assert.equal((await call("command/intake", input)).incident.id, incident.id);
    assert.equal(incident.simulation.deliveryId,"exercise-1");
    if (channel === "phone") assert.deepEqual(incident.simulation.call, input.call);
    await call("command/intake", { ...input, clientReportId: randomUUID() }, 409);
    assert.equal(incident.report.channel, channel === "phone" ? "voice" : channel);
    await call("command/intake", { ...input, details: "different content" }, 409);
    const row = await wait(incident.id, channel === "phone" ? "manual" : "read");
    assert.equal(row.model, channel === "phone" ? "gemini" : "local");
  }
  assert.equal((await call("command")).incidents.length, 3);
});

test("S01: the receipt and desk are available while a reader is blocked, stale output cannot edit the case", async t => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const { call, wait } = await desk(t, { qwen: async item => { await gate; return local(item); } });
  const payload = report();
  const item = await call("v1/reports", payload, 201, false);
  await wait(item.id, "running");
  assert.deepEqual((await call("command")).incidents[0].report, payload);
  await call("v1/incidents/" + item.id + "/events", { revision: 1, command: { action: "acknowledge" } });
  release();
  const row = await wait(item.id, "manual");
  assert.equal(row.reason, "case-changed");
  assert.equal(row.reading, null);
  const saved = (await call("command")).incidents[0];
  assert.equal(saved.status, "acknowledged");
  assert.equal(saved.unitId, null);
});

test("S01: local text retries after restart and a failing reader stops at three attempts", async t => {
  let fail = true;
  const { call, wait, restart } = await desk(t, { qwen: async item => {
    if (fail) throw Error("offline");
    return local(item);
  } });
  const item = await call("v1/reports", report(), 201, false);
  await wait(item.id, "retry");
  await restart();
  const row = await wait(item.id, "manual");
  assert.equal(row.attempts, 3);
  assert.equal(row.reason, "reader-failed");
  fail = false;
  await call("command/intake/" + item.id + "/retry", { revision: 1 }, 202);
  assert.equal((await wait(item.id, "read")).reading.incident, item.id);
  assert.equal((await call("command")).incidents[0].revision, 1);
});

test("S01: ambiguous text and saved audio use Gemini only with permission, private metadata stays local", async t => {
  const inputs: unknown[] = [];
  let approved = false;
  const { call, wait } = await desk(t, {
    qwen: async () => "complex", canShare: () => approved,
    gemini: { async generateJson(req) { inputs.push(req.input); return req.schema.parse(extraction); } },
  });
  const text = await call("v1/reports", report(), 201, false);
  const denied = await wait(text.id, "manual");
  assert.equal(denied.reason, "permission-required");
  assert.equal(inputs.length, 0);
  approved = true;
  await call("command/intake/" + text.id + "/retry", { revision: 1 }, 202);
  assert.equal((await wait(text.id, "read")).reading.by, "gemini");
  const payload = { report: { ...report(), channel: "voice" }, grade: 2, phone: "0000000000",
    audio: { mime: "audio/webm", data: "YWJj" } };
  const voice = await call("v1/resident/reports", payload, 201, false);
  assert.equal((await wait(voice.id, "read")).reading.by, "gemini");
  assert.deepEqual(inputs[1], [{ type: "text", text: payload.report.details },
    { type: "audio", mime_type: "audio/webm", data: "YWJj" }]);
  assert.equal(inputs.length, 2);
});

test("S01: hosted text adapters require approval and fall back to an independently authorized Gemini reader", async t => {
  let allow = false, failed = false, calls = 0;
  const { call, wait } = await desk(t, {
    local: { location: "hosted", async read(item) {
      calls++;
      if (failed) throw Error("Text reader unavailable");
      assert.equal(item.report.point, undefined);
      return { ...local(item), by: "local", model: "synthetic-reader" };
    } },
    canShare: (_id, _revision, _audio, model) => model === "gemini" || allow,
    gemini: { async generateJson(req) { return req.schema.parse(extraction); } },
  });
  const submit = () => call("v1/reports", { ...report(), point: { lat: 17, lng: 78 } }, 201, false);
  const denied = await submit();
  assert.equal((await wait(denied.id, "manual")).reason, "permission-required");
  assert.equal(calls, 0);
  allow = true;
  const allowed = await submit();
  assert.equal((await wait(allowed.id, "read")).reading.model, "synthetic-reader");
  failed = true;
  const fallback = await submit();
  assert.equal((await wait(fallback.id, "read")).reading.by, "gemini");
  assert.equal(calls, 2);
});
