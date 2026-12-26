import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { practiceReaders } from "../src/ai/practice-readers.ts";
import { askPlace, followModel, review, textModel, type Facts } from "../src/ai/text-model.ts";
import { pehara } from "../src/pehara.ts";
import { listen } from "./helpers/app.ts";

const found: Facts = { about: "rescue", people: 6, place: "Musa Nagar", priority: "critical", language: "Telugu", english: "Six people are on the upper floor." };
const form = (more = {}) => ({ clientReportId: randomUUID(), channel: "sms" as const, priority: "urgent" as const, hazard: "flood" as const, region: "hyderabad",
  details: "మేము ఆరుగురం మేడ మీద ఉన్నాం", people: null as number | null, ...more });
const saved = (more = {}) => ({ id: randomUUID(), revision: 1, report: form(more) });

/** Stands in for the model. Answers like llama.cpp does, or not at all while `down` is set. */
async function model(t: TestContext, reply: () => unknown = () => found) {
  const seen: { body: any; headers: IncomingHttpHeaders }[] = [], state = { down: false };
  const server = createServer(async (req, res) => {
    if (state.down) return void res.writeHead(530).end();
    if (req.method === "GET") return void res.writeHead(200, { "content-type": "application/json" }).end('{"data":[]}');
    let raw = "";
    for await (const part of req) raw += part;
    seen.push({ body: JSON.parse(raw), headers: req.headers });
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply()) } }] }));
  }).listen(0, "127.0.0.1");
  t.after(() => { server.closeAllConnections(); server.close(); });
  await once(server, "listening");
  return { url: "http://127.0.0.1:" + (server.address() as { port: number }).port, seen, state };
}

test("the address is checked, and a hosted model needs HTTPS and a key", () => {
  assert.equal(textModel({}), null);
  for (const PEHARA_MODEL_URL of ["http://models.example", "https://user:word@models.example", "https://models.example/?key=1"])
    assert.throws(() => textModel({ PEHARA_MODEL_URL, PEHARA_MODEL_KEY: "k" }));
  assert.throws(() => textModel({ PEHARA_MODEL_URL: "https://models.example" }), /KEY/);
  assert.equal(textModel({ PEHARA_MODEL_URL: "https://models.example", PEHARA_MODEL_KEY: "k" })!.location, "hosted");
  const allowed = (env: NodeJS.ProcessEnv, audio = false, who: "local" | "gemini" = "local") => practiceReaders({ PEHARA_MODEL_URL: "https://models.example", PEHARA_MODEL_KEY: "k", ...env }).canShare!("", 1, audio, who);
  assert.equal(allowed({}), false);
  assert.equal(allowed({ PEHARA_MODEL_SHARE: "yes" }), true);
  assert.equal(allowed({ PEHARA_MODEL_SHARE: "yes" }, true), false);
  assert.equal(allowed({ PEHARA_MODEL_SHARE: "yes" }, false, "gemini"), false);
});

test("the request is the one that was measured and carries the text alone", async (t) => {
  const { url, seen } = await model(t);
  const reader = textModel({ PEHARA_MODEL_URL: url + "/v1", PEHARA_MODEL_KEY: "secret" })!;
  const item = saved({ landmark: "Private lane 4", point: { lat: 17.4, lng: 78.4 } });
  const result = await reader.read(item, AbortSignal.timeout(5000));
  const [{ body, headers }] = seen, measured = JSON.parse(readFileSync(new URL("../models/gemma/messages.json", import.meta.url), "utf8"));
  assert.equal(headers.authorization, "Bearer secret");
  assert.deepEqual(body.messages, [{ role: "system", content: measured.system }, { role: "user", content: "Message:\n" + item.report.details }]);
  assert.deepEqual([body.temperature, body.max_tokens, body.chat_template_kwargs.enable_thinking], [0, 400, false]);
  assert.doesNotMatch(JSON.stringify(body), /Private lane|17\.4|78\.4/);
  assert.ok(result !== "complex" && result.by === "local" && result.model === "Gemma 4 26B" && result.original === item.report.details);
  assert.equal(await reader.ready!(), true);
});

test("the form is never overruled quietly", () => {
  const read = (more: object, facts: Partial<Facts> = {}) => review(saved(more), { ...found, ...facts }, "m", 1) as Exclude<ReturnType<typeof review>, "complex">;
  assert.deepEqual(read({ priority: "critical" }).doubts, []);
  assert.equal(read({}).people, 6);
  const less = read({ people: 4, priority: "critical" }, { priority: "standard" });
  assert.equal(less.people, 4);
  assert.equal(less.priority, "critical");
  assert.match(less.doubts.join(), /form says 4 people, the message says 6/);
  assert.equal(read({ priority: "standard" }).priority, "critical");
  assert.match(read({ priority: "standard" }).doubts.join(), /more serious/);
  assert.match(read({ people: 3 }, { about: "safe" }).doubts.join(), /may not be a call for rescue/);
  assert.deepEqual([read({}, { place: "null" }).place, read({}, { place: " " }).place], [null, null]);
  assert.ok(read({}, { place: null }).doubts.includes(askPlace));
  assert.match(read({}, { people: 0 }).doubts.join(), /number of people/);
});

async function desk(t: TestContext, practiceReaders_: ReturnType<typeof practiceReaders>) {
  const dir = mkdtempSync(join(tmpdir(), "pehara-model-")), app = pehara({ file: join(dir, "x.sqlite"), key: join(dir, "x.key"), practiceReaders: practiceReaders_ });
  const url = await listen(app), session = "4".repeat(32);
  t.after(() => { app.locals.close(); rmSync(dir, { recursive: true, force: true }); });
  let token = "";
  const call = async (path: string, body?: unknown) => {
    const res = await fetch(url + "/api/" + path, { method: body ? "POST" : "GET", body: body && JSON.stringify(body) as any, headers: { "content-type": "application/json", "x-session-id": session, ...(token ? { authorization: "Bearer " + token } : {}) } });
    assert.ok(res.ok, path + " " + res.status);
    return res.json() as Promise<any>;
  };
  token = (await call("practice/open", {})).token;
  const wait = async (id: string, status: string) => {
    for (const end = Date.now() + 12_000; ;) {
      const intake = await call("command/intake"), row = intake.readings.find((r: any) => r.incident === id);
      if (row?.status === status) return { intake, row };
      assert.ok(Date.now() < end, JSON.stringify(row));
      await delay(60);
    }
  };
  return { call, wait };
}
/** The same reader, but treated as if it stood on somebody else's computer. */
const hosted = (url: string, share: string) => {
  const readers = practiceReaders({ PEHARA_MODEL_URL: url, PEHARA_MODEL_KEY: "k", PEHARA_MODEL_SHARE: share });
  readers.local!.location = "hosted";
  return readers;
};

test("without a clear yes nothing is sent, and the officer still has the report", async (t) => {
  const { url, seen } = await model(t), { call, wait } = await desk(t, hosted(url, ""));
  const item = await call("v1/reports", form());
  const { intake, row } = await wait(item.id, "manual");
  assert.equal(row.reason, "permission-required");
  assert.equal(intake.reader.allowed, false);
  assert.equal(seen.length, 0);
});

test("a report is read, keeps its place, and the reading outlives the officer's review", async (t) => {
  const { url, seen } = await model(t, () => ({ ...found, place: null, priority: "urgent" })), { call, wait } = await desk(t, hosted(url, "yes"));
  const item = await call("v1/reports", form({ landmark: "Practice lane 4", point: { lat: 17.4, lng: 78.4 } }));
  const { intake, row } = await wait(item.id, "read");
  assert.deepEqual([row.reading.model, row.reading.people, row.reading.place, row.reading.language, row.reading.doubts], ["Gemma 4 26B", 6, "Practice lane 4", "Telugu", []]);
  assert.deepEqual([intake.reader.online, intake.reader.location], [true, "hosted"]);
  assert.doesNotMatch(JSON.stringify(seen.map((s) => s.body)), /Practice lane|17\.4/);
  await call("v1/incidents/" + item.id + "/events", { revision: 1, command: { action: "acknowledge" } });
  const later = (await call("command/intake")).readings.find((r: any) => r.incident === item.id);
  assert.equal(later.reading.english, found.english);
  // A phone transcript is text too, so it does not have to wait for Gemini.
  const spoken = await call("v1/reports", form({ channel: "voice", landmark: "Practice lane 5" }));
  assert.equal((await wait(spoken.id, "read")).row.reading.by, "local");
});

test("when the model goes away the original waits for an officer and can be read later", async (t) => {
  const { url, state } = await model(t), { call, wait } = await desk(t, hosted(url, "yes"));
  state.down = true;
  const item = await call("v1/reports", form({ landmark: "Practice lane 6", priority: "critical" }));
  const { intake, row } = await wait(item.id, "manual");
  assert.deepEqual([row.reason, row.reading, intake.reader.online], ["reader-failed", null, false]);
  assert.equal((await call("command")).incidents[0].report.details, item.report.details);
  state.down = false;
  await call("command/intake/" + item.id + "/retry", { revision: 1 });
  assert.equal((await wait(item.id, "read")).row.reading.people, 6);
});

test("a running desk takes over a model that is switched on later, and its next address", async (t) => {
  t.mock.method(console, "log", () => {}); t.mock.method(console, "warn", () => {});
  const dir = mkdtempSync(join(tmpdir(), "pehara-env-")), file = join(dir, ".env"), one = await model(t), two = await model(t);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const readers = practiceReaders({}, followModel({}, file, 0)), { call, wait } = await desk(t, readers);
  const send = async () => (await call("v1/reports", form({ priority: "critical", details: "Six people are on the upper floor " + randomUUID() }))).id as string;
  assert.equal(readers.local, undefined);
  await wait(await send(), "manual");
  writeFileSync(file, "PEHARA_MODEL_URL=" + one.url + "\nPEHARA_MODEL_KEY=k\n");
  await wait(await send(), "read");
  writeFileSync(file, "PEHARA_MODEL_URL=" + two.url + "\nPEHARA_MODEL_KEY=k\n");
  await wait(await send(), "read");
  assert.deepEqual([one.seen.length, two.seen.length], [1, 1]);
  writeFileSync(file, "PEHARA_MODEL_URL=http://models.example\nPEHARA_MODEL_KEY=k\n"); // a wrong address switches it off and never breaks the desk
  assert.equal(readers.local, undefined);
  writeFileSync(file, "PEHARA_MODEL_URL=https://models.example\nPEHARA_MODEL_KEY=k\n");
  assert.deepEqual([readers.local!.location, readers.canShare!("", 1, false, "local")], ["hosted", false]);
  writeFileSync(file, "PEHARA_MODEL_URL=https://models.example\nPEHARA_MODEL_KEY=k\nPEHARA_MODEL_SHARE=yes\n");
  assert.deepEqual([readers.canShare!("", 1, false, "local"), readers.canShare!("", 1, true, "local"), readers.canShare!("", 1, false, "gemini")], [true, false, false]);
  assert.equal(followModel({ PEHARA_MODEL_URL: one.url }, file, 0)()!.location, "device"); // set outside the file, so it stays
});
