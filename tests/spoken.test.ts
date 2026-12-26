import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pehara } from "../src/pehara.ts";
import { KINDS } from "../src/spoken.ts";
// @ts-expect-error Browser code has no type file.
import { spokenReport } from "../public/voice-report.js";

let dir: string, on: { base: string; close(): Promise<void>; app: any }, off: typeof on;
const asked: any[] = [], fake = (async (_url: string, init: any) => { asked.push(JSON.parse(init.body)); return Response.json({ name: "auth_tokens/one-call" }); }) as unknown as typeof fetch;
async function open(name: string, voice: { key: string; get: typeof fetch } | null) {
  const app = pehara({ file: join(dir, name + ".sqlite"), key: join(dir, name + ".key"), voice }), server: Server = await new Promise((ready) => { const s = app.listen(0, "127.0.0.1", () => ready(s)); });
  return { app, base: "http://127.0.0.1:" + (server.address() as AddressInfo).port, close: async () => { await new Promise((done) => server.close(done)); app.locals.incidents.db.close(); } };
}
before(async () => { dir = mkdtempSync(join(tmpdir(), "pehara-spoken-")); on = await open("on", { key: "real-key", get: fake }); off = await open("off", null); });
after(async () => { await on.close(); await off.close(); rmSync(dir, { recursive: true, force: true }); });
async function api(desk: typeof on, path: string, body?: unknown, status = 200, session = "ab".repeat(16), more: Record<string, string> = {}): Promise<any> {
  const res = await fetch(desk.base + "/api/" + path, { method: body ? "POST" : "GET", ...(body ? { body: JSON.stringify(body) } : {}), headers: { "content-type": "application/json", "x-session-id": session, ...more } });
  const got = await res.json();
  assert.equal(res.status, status, path + " " + JSON.stringify(got).slice(0, 200));
  return got;
}
const other = () => randomUUID().replaceAll("-", "");

test("the resident page gets a pass that works once, without the key, for the disasters of this desk", async () => {
  assert.deepEqual(await api(on, "v1/voice"), { on: true });
  const pass = await api(on, "v1/voice", { language: "te", city: "hyderabad", point: { lat: 17.3727, lng: 78.4988 } });
  assert.ok(pass.url.startsWith("wss://generativelanguage.googleapis.com/") && !JSON.stringify(pass).includes("real-key"));
  assert.match(pass.near, /^Near /);
  const { uses, bidiGenerateContentSetup: setup } = asked.at(-1), text: string = setup.systemInstruction.parts[0].text;
  assert.deepEqual([uses, setup.generationConfig.speechConfig.languageCode], [1, "te-IN"]);
  assert.match(text, /^You are Pehara, an automated/);
  assert.ok(/Never bring up practice, simulation/.test(text) && /asks whether this is a real emergency service, say truthfully/.test(text) && !text.includes("Say it is practice") && text.includes(pass.near) && /Never say that help, a boat or a team is coming/.test(text) && /Never tell the caller to wait for rescue/.test(text));
  assert.deepEqual(setup.tools[0].functionDeclarations[0].parameters.properties.hazard.enum, KINDS);
  assert.doesNotMatch(text, /\nfire:|forest fire|Kavach/, "there is no fire desk"); // the last word is the old name
});

test("one person cannot start many calls, and other sites cannot start any", async () => {
  const me = other();
  for (let i = 0; i < 6; i++) await api(on, "v1/voice", { language: "en", city: "chennai" }, 200, me);
  assert.match((await api(on, "v1/voice", { language: "en", city: "chennai" }, 429, me)).error, /Use the form/);
  await api(on, "v1/voice", { language: "en", city: "chennai" }, 200, other());
  await api(on, "v1/voice", { language: "fr", city: "chennai" }, 400);
  await api(on, "v1/voice", { language: "en", city: "atlantis" }, 400);
  await api(on, "v1/voice", { language: "en", city: "hyderabad" }, 403, other(), { origin: "https://example.com" });
  await api(on, "v1/voice", undefined, 400, "short");
});

test("without a key the page can fall back to the form", async () => {
  assert.deepEqual(await api(off, "v1/voice"), { on: false });
  assert.match((await api(off, "v1/voice", { language: "en", city: "hyderabad" }, 503)).error, /Use the form/);
});

test("a named place is found in the city that was chosen, and never made up", async () => {
  const here = await api(on, "v1/place", { place: "Chadarghat bridge", city: "hyderabad" });
  assert.equal(here.name, "Chaderghat");
  assert.equal((await api(on, "v1/place", { place: "Nungambakkam", city: "chennai" })).name, "Nungambakkam");
  assert.deepEqual(await api(on, "v1/place", { place: "Moon base", city: "hyderabad" }), {});
});

test("a conversation becomes one report, and a place that was only named waits for the officer", async () => {
  const me = other(), id = randomUUID(), at = { name: "Chaderghat", point: { lat: 17.3763, lng: 78.4925, accuracy: 400 }, approx: true };
  const spoken = spokenReport({ hazard: "flood", people: 5, depth: "chest", danger: "critical", what: "Five people are stuck on the first floor." }, at, "hyderabad", id);
  const got = await api(on, "v1/resident/reports", spoken, 201, me);
  assert.deepEqual([got.report.channel, got.report.people, got.report.depth, got.report.landmark, got.resident.grade, got.resident.spoken, got.resident.approx], ["voice", 5, "chest", "Chaderghat", 4, true, true]);
  assert.equal((await api(on, "v1/resident/reports", spoken, 200, me)).id, got.id, "sending again does not make another report");
  const lost = spokenReport({ hazard: "heatwave", what: "People have no shade.", danger: "standard", unknown: true }, null, "hyderabad", randomUUID());
  assert.deepEqual([lost.report.hazard, lost.report.people, lost.report.point, lost.approx, lost.grade], ["other", null, undefined, undefined, 0]);
  await api(on, "v1/resident/reports", lost, 201, me);
  await api(on, "v1/resident/reports", { ...spoken, spoken: undefined, report: { ...spoken.report, clientReportId: randomUUID() } }, 400, me);
  await api(on, "v1/resident/reports", { ...spoken, report: { ...spoken.report, clientReportId: randomUUID(), channel: "app" } }, 400, me);
});
