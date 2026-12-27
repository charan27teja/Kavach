import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pehara } from "../src/pehara.ts";
import { deskEnv } from "../src/cloud.ts";
import { limited, most } from "../src/limits.ts";
import { KINDS, LINE } from "../src/spoken.ts";
import { instructions, voicePass } from "../src/voice.ts";
// @ts-expect-error Browser code has no type file.
import { readiness, spokenReport, waterDepth } from "../public/voice-report.js";
// @ts-expect-error Browser code has no type file.
import { callLocations } from "../public/voice-location.js";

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
  assert.match(text, /^You are the automated Pehara desk for disaster reporting/);
  assert.doesNotMatch(text, /\bgemma\b/i);
  assert.match(text, /from the first words/);
  assert.doesNotMatch(text, /Should I use your location or a different location/);
  assert.ok(setup.inputAudioTranscription.customVocabulary.includes("Shaikpet"));
  assert.ok(setup.inputAudioTranscription.customVocabulary.length <= 100);
  assert.ok(/Never bring up practice, simulation/.test(text) && /asks whether this is a real emergency service, say truthfully/.test(text) && !text.includes("Say it is practice") && text.includes(pass.near) && /Never say that help, a boat or a team is coming/.test(text) && /Never tell the caller to wait for rescue/.test(text));
  assert.deepEqual(setup.tools[0].functionDeclarations[0].parameters.properties.hazard.enum, KINDS);
  assert.doesNotMatch(text, /\nfire:|forest fire|Kavach/, "there is no fire desk"); // the last word is the old name
});

test("the number of people is asked for in immediate danger too, and nobody is held up who cannot say", () => {
  const at = { point: { lat: 17.4, lng: 78.4 } }, facts = { hazard: "flood", danger: "critical", somewhere_else: true };
  assert.deepEqual(readiness(facts, at).missing, ["people"]);
  for (const known of [{ people: 10 }, { unknown: true }, { danger: "standard" }]) assert.equal(readiness({ ...facts, ...known }, at).ready, true);
  assert.match(instructions("en", null, true, [], LINE), /Ask once how many people need help[^.]*also in immediate danger/);
  const page = readFileSync(new URL("../public/voice.js", import.meta.url), "utf8");
  assert.match(page, /name === "send_report"\) \{[^]*?!asked && !facts\.people && !facts\.unknown[^]*?Ask now how many people need help/);
});

test("when the first voice is at its limit, the backup voice gets the call, and one refusal by both ends it", async () => {
  const models: string[] = [], refuse = (some: (model: string) => boolean) => (async (_url: string, init: any) => {
    const model = JSON.parse(init.body).bidiGenerateContentSetup.model;
    models.push(model);
    return some(model) ? Response.json({ error: { message: "quota" } }, { status: 429 }) : Response.json({ name: "auth_tokens/backup" });
  }) as unknown as typeof fetch;
  const pass = await voicePass("key", "en", null, true, { names: [] }, refuse((m) => m.endsWith("live-1")), "gemini-live-1");
  assert.deepEqual([pass.model, models], ["models/gemini-4-live", ["models/gemini-live-1", "models/gemini-4-live"]]);
  await assert.rejects(voicePass("key", "en", null, true, { names: [] }, refuse(() => true), "gemini-live-1"), /429/);
  assert.equal(models.length, 4);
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
  for (const place of ["Shakepe", "Shakepet", "Sheikhpet", "शेकपेट", "షేక్‌పేట్"]) {
    assert.equal((await api(on, "v1/place", { place, city: "hyderabad" })).name, "Shaikpet");
  }
  assert.deepEqual(await api(on, "v1/place", { place: "Shakepe", city: "chennai" }), {});
});

const pin = { lat: 17.3727, lng: 78.4988 };
function conversation(where: () => typeof pin | null = () => pin) {
  const facts = {}, lookups: string[] = [];
  const location = callLocations(facts, { where, city: () => "hyderabad", lookup: (body: { place: string }) => {
    lookups.push(body.place);
    return api(on, "v1/place", { ...body, city: "hyderabad" });
  } });
  return { facts, lookups, ...location };
}

test("an opening location survives the next answer and reaches the desk as an approximate pin", async () => {
  const call = conversation();
  const first = await call.save({ place: "Shakepe" }, "I'm in Shakepe");
  assert.deepEqual(first.missing, ["hazard", "people"]);
  assert.equal(first.place, "Shaikpet");
  const next = await call.save({ hazard: "flood", people: 2, danger: "urgent" }, "Two people here need help");
  assert.equal(next.ready, true);
  const reused = await call.save({ somewhere_else: false, place: "Shared location" }, "Use the location I shared.");
  assert.equal(reused.place, "Shaikpet");
  assert.deepEqual(call.lookups, ["Shaikpet"]);
  const body = spokenReport(call.facts, call.placed(), "hyderabad", randomUUID());
  const got = await api(on, "v1/resident/reports", body, 201, other());
  assert.equal(got.resident.approx, true);
  assert.equal(got.report.landmark, "Shaikpet");
  assert.deepEqual(got.report.point, { lat: 17.4058, lng: 78.40065 });
});

test("a place in the transcript or area field works even when the voice tool leaves place blank", async () => {
  for (const text of ["I'm in Shakepe, water is rising", "Use the location I shared, like Shakepe", "Shaikpet", "We are stuck at Uppal."]) {
    const result = await conversation().save({ hazard: "flood", people: 2 }, text);
    assert.equal(result.place, text.includes("Uppal") ? "Uppal" : "Shaikpet");
    assert.equal(result.ready, true);
  }
  assert.equal((await conversation(() => null).save({ area: "Shaikpet" })).place, "Shaikpet");
  for (const text of ["I am not in Shaikpet", "I'm between Shaikpet and Uppal", "I came from Shaikpet", "I need help"]) {
    assert.equal((await conversation().save({ hazard: "flood" }, text)).place, "");
  }
});

test("a shared pin needs permission, late GPS works and a correction never uses the old location", async () => {
  let point: typeof pin | null = null;
  const call = conversation(() => point);
  await call.save({ hazard: "cyclone", danger: "critical", people: 3 });
  point = pin;
  assert.equal(call.placed(), null);
  const shared = await call.save({}, "Use the location I shared");
  assert.equal(shared.ready, true);
  assert.deepEqual(call.placed().point, pin);
  assert.equal(call.placed().approx, undefined);
  assert.equal((await call.save({ place: "Shakepe" })).place, "Shaikpet");
  const corrected = await call.save({ place: "Moon base" });
  assert.equal(corrected.custom_pending, true);
  assert.equal(call.placed(), null);
  assert.deepEqual(corrected.missing, ["place or landmark"]);
  assert.equal((await call.save({ place: "Uppal" })).place, "Uppal");
  assert.equal((await call.save({ somewhere_else: false }, "Use my GPS", "Near Charminar")).place, "Near Charminar");
  assert.deepEqual(call.placed().point, pin);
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

test("the water level is understood from the caller's own words, and never guessed", () => {
  for (const [said, level] of [["There is flooding, the water is up to my chest", "chest"], ["Flood in HITEC City. Water: neck deep", "chest"], ["water is above our heads", "chest"], ["the water has reached our waist", "waist"], ["knee deep water in the house", "knee"], ["the water is only at the ankles", "ankle"],
    ["the water is about 5 feet", "chest"], ["water is three feet deep", "waist"], ["2 ft of water", "knee"], ["1.5 metres of water", "chest"], ["water was at the knees, now it is at the waist", "waist"],
    ["पानी छाती तक है", "chest"], ["पानी कमर तक आ गया", "waist"], ["पानी घुटनों तक है", "knee"], ["నీరు ఛాతీ వరకు ఉంది", "chest"], ["నీళ్లు నడుము దాకా వచ్చాయి", "waist"], ["నీరు మోకాళ్ల వరకు ఉంది", "knee"], ["నీరు 5 అడుగులు ఉంది", "chest"],
    ["we are stuck in the flood at HITEC City, ten people", ""], ["there is water everywhere and my father has chest pain", ""], ["he broke his knee in the flood", ""], ["we are 10 feet away from the flood", ""], ["water. ten people", ""], ["my knee", ""]] as const)
    assert.equal(waterDepth(said), level, said);
  const text = instructions("en", null, false, []);
  assert.match(text, /number of people and, in a flood, how deep the water is are the only questions/);
  assert.match(text, /or the caller cannot say, call send_report immediately/, "nobody is held up");
});

test("a visitor on the residents' entrance speaks to the assistant too, and never sees the key", async (t) => {
  const { mobileAccess } = await import("../src/mobile-access.ts"), { spokenRoutes } = await import("../src/spoken.ts"), { default: express } = await import("express"), { request } = await import("node:http");
  const asked: string[] = [], get = (async (url: string | URL | Request, init?: RequestInit) => { asked.push(String(url) + JSON.stringify(init?.headers ?? "")); return new Response(JSON.stringify({ name: "auth_tokens/once" }), { status: 200, headers: { "content-type": "application/json" } }); }) as typeof fetch;
  const app = express(), desk = app.use("/api/v1", spokenRoutes({ key: "secret-key-of-the-server", get })), server = mobileAccess(desk, "http://127.0.0.1:41998", async () => "none").app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r)); t.after(() => { server.closeAllConnections(); server.close(); });
  const call = (path: string, body?: object, origin = "http://127.0.0.1:41998") => new Promise<{ status: number; text: string }>((done, fail) => { const r = request({ host: "127.0.0.1", port: (server.address() as { port: number }).port, path, method: body ? "POST" : "GET", headers: { host: "127.0.0.1:41998", origin, "x-session-id": "a".repeat(48), "content-type": "application/json" } }, (res) => { let text = ""; res.on("data", (x) => (text += x)).on("end", () => done({ status: res.statusCode!, text })); }); r.on("error", fail).end(body && JSON.stringify(body)); });
  assert.deepEqual(JSON.parse((await call("/api/v1/voice")).text), { on: true });
  const pass = await call("/api/v1/voice", { language: "en", city: "hyderabad" });
  assert.equal(pass.status, 200); assert.ok(asked.length, "the server asks for a pass"); assert.doesNotMatch(pass.text, /secret-key-of-the-server/);
  assert.equal((await call("/api/v1/place", { place: "Uppal", city: "hyderabad" })).status, 200);
  assert.equal((await call("/api/v1/voice", { language: "en", city: "hyderabad" }, "https://evil.example")).status, 403);
  // Every file that the assistant loads, also the microphone that is loaded only once somebody speaks.
  const seen = new Set<string>(), open = ["voice.js", "voice.css"];
  for (let f; (f = open.pop()); ) { if (seen.has(f)) continue; seen.add(f); const file = "../public/" + f; app.get("/" + f, (_q, r) => void r.sendFile(fileURLToPath(new URL(file, import.meta.url)))); if (f.endsWith(".js")) for (const [, a, b] of readFileSync(new URL(file, import.meta.url), "utf8").matchAll(/from "\.\/([\w-]+\.js)"|addModule\("\/([\w-]+\.js)"/g)) open.push(a ?? b); }
  assert.ok(seen.has("voice-mic.js")); for (const f of seen) assert.equal((await call("/" + f)).status, 200, f);
  const page = readFileSync(new URL("../public/resident.js", import.meta.url), "utf8");
  assert.doesNotMatch(page, /!entry && navigator.onLine|entry \? reportForm/, "the page asks for the assistant on every entrance");
});

test("for a demonstration nobody is stopped by a limit, and one word brings the limits back", async () => {
  const ports = { desk: 1, resident: 2, hooks: 3 }, me = other(), ask = (status: number) => api(on, "v1/voice", { language: "en", city: "hyderabad" }, status, me);
  assert.equal(limited(deskEnv({}, "https://pehara.example", ports)), false, "the server has none");
  assert.equal(limited(deskEnv({ PEHARA_LIMITS: "on" }, "https://pehara.example", ports)), true);
  assert.deepEqual([limited({}), most(15)], [true, 15]);
  process.env.PEHARA_LIMITS = "off";
  try {
    assert.deepEqual([most(15), most(40, 400)], [Infinity, 400]);
    for (let i = 0; i < 50; i++) await ask(200);
  } finally { delete process.env.PEHARA_LIMITS; }
  await ask(429);
});
