import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
// @ts-expect-error This package has no type file.
import WebSocket from "ws";
import { AiUnavailableError } from "../src/ai/gateway.ts";
import { haversineKm } from "../src/geo.ts";
import { placeFinder } from "../src/kavach.ts";
import { Ear, phoneLine, wav, type PhoneOptions } from "../src/phone.ts";
import { cut, lines, menu, sentences, toPhone, voices } from "../src/phone-lines.ts";
import { reportInput, type ReportInput } from "../src/shared/contracts.ts";

const SOON = { timeout: 9000 };
const SECRET = "a".repeat(48);
const tone = (ms: number, loud = 6000) => { const b = Buffer.alloc(ms * 16); for (let i = 0; i < b.length / 2; i++) b.writeInt16LE(Math.round(loud * Math.sin(i / 3)), 2 * i); return b; };
const nothing = (ms: number) => Buffer.alloc(ms * 16);
const none = { words: "", language: "English", reply_in: "en", english: "", emergency: false, hazard: "unknown", people: -1, priority: "standard", place: "", area: "" };
type Reading = Partial<typeof none> | Error;

/** Plays Exotel: opens the call, sends sound every 20 ms and gives every mark back once the sound has "played". */
async function dial(t: TestContext, readings: Reading[], o: Partial<PhoneOptions> = {}) {
  const reports: ReportInput[] = [], inputs: any[] = [], played: string[] = [];
  const ai = { generateJson: async (req: any) => {
    inputs.push(req);
    const next = readings.shift() ?? none;
    if (next instanceof Error) throw next;
    return req.schema.parse({ ...none, ...next });
  } };
  // Every sentence is a short sound that carries its own number, so the test can tell which one was played.
  const known = { get: (text: string) => { const b = Buffer.alloc(320); b.writeInt16LE(sentences.indexOf(text) + 1); return b; } };
  const server = phoneLine({ secret: SECRET, city: { id: "hyderabad", name: "Hyderabad" }, usual: "flood", ai: ai as any, voices: known, quiet: 200,
    find: (place, area) => /malakpet/i.test(place) ? { name: "Malakpet", point: { lat: 17.37, lng: 78.5 }, radius: 250 } : /uppal/i.test(place + area) ? { name: "Uppal", point: { lat: 17.4, lng: 78.55 }, radius: 1000 } : null,
    report: async (r) => { reports.push(reportInput.parse(r)); }, ...o });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const ws = new WebSocket("ws://127.0.0.1:" + (server.address() as AddressInfo).port + "/exotel/" + SECRET);
  t.after(() => { ws.terminate(); server.close(); });
  const send = (e: object) => ws.readyState === 1 && ws.send(JSON.stringify({ stream_sid: "MZ1", ...e }));
  let over = false, waiting: (() => void)[] = [];
  const wake = () => { for (const w of waiting.splice(0)) w(); };
  ws.on("message", (data: Buffer) => {
    const e = JSON.parse(String(data));
    if (e.event === "media") {
      const sound = Buffer.from(e.media.payload, "base64");
      assert.equal(sound.length % 320, 0, "sound goes out in whole frames");
      for (let i = 0; i < sound.length; i += 320) { const n = sound.readInt16LE(i); if (n) played.push(sentences[n - 1]); }
    }
    if (e.event === "mark") send(e);
    wake();
  });
  ws.on("close", () => { over = true; wake(); });
  await new Promise((done) => ws.on("open", done));
  send({ event: "connected" });
  send({ event: "start", start: { stream_sid: "MZ1", from: "+919800000000", media_format: { sample_rate: "8000" } } });
  const until = async (ok: () => boolean) => { while (!ok()) { assert.ok(!over, "the call ended early after: " + played.join(" | ")); await new Promise<void>((done) => waiting.push(done)); } await new Promise((r) => setTimeout(r, 15)); };
  const sound = (b: Buffer) => { for (let i = 0; i < b.length; i += 320) send({ event: "media", media: { payload: b.subarray(i, i + 320).toString("base64") } }); };
  let at = 0;
  return {
    reports, inputs, played, ws,
    /** Waits for one sentence that has not been used yet. */
    hears: async (text: string) => { await until(() => played.indexOf(text, at) >= 0); at = played.indexOf(text, at) + 1; },
    says: () => { sound(nothing(100)); sound(tone(600)); sound(nothing(1100)); },
    starts: () => { sound(nothing(100)); sound(tone(600)); },
    keys: (digits: string) => { for (const digit of digits) send({ event: "dtmf", dtmf: { digit, duration: "100" } }); },
    waits: async () => { await new Promise((r) => setTimeout(r, 230)); sound(nothing(60)); },
    hangsUp: () => { send({ event: "stop", stop: { reason: "canceled or call ended" } }); ws.close(); },
    ends: async () => { while (!over) await new Promise<void>((done) => waiting.push(done)); },
  };
}

test("one full answer is enough: the report is on the desk and nothing more is asked", SOON, async (t) => {
  const c = await dial(t, [{ words: "నీళ్ళు వచ్చేశాయి", language: "Telugu", reply_in: "te", english: "Water is chest deep in Malakpet and six people are on the roof.", emergency: true, hazard: "flood", people: 6, priority: "critical", place: "Malakpet" }]);
  await c.hears(menu[2][1]);
  c.keys("3");
  await c.hears(lines.what.te);
  c.says();
  await c.hears(lines.saved.te);
  await c.hears(lines.practice.te);
  await c.ends();
  assert.equal(c.reports.length, 1);
  const { clientReportId, ...r } = c.reports[0];
  assert.deepEqual(r, { region: "hyderabad", hazard: "flood", channel: "voice", priority: "critical", people: 6, landmark: "Malakpet", point: { lat: 17.37, lng: 78.5 },
    details: "Water is chest deep in Malakpet and six people are on the roof. Spoken in Telugu." });
  assert.equal(c.played.filter((s) => s === lines.place.te || s === lines.people.te).length, 0);
  const audio = c.inputs[0].input[1];
  assert.equal(audio.mime_type, "audio/wav");
  assert.equal(Buffer.from(audio.data, "base64").toString("latin1", 0, 4), "RIFF");
  assert.ok(!JSON.stringify(c.inputs[0].input[0]).includes("9800000000"), "the number of the caller is never sent to the model");
  assert.ok(!JSON.stringify(c.reports).includes("9800000000"));
});

test("somebody who just starts talking is understood, and only what is missing is asked", SOON, async (t) => {
  const c = await dial(t, [
    { words: "आग लग गई है", language: "Hindi", reply_in: "hi", english: "There is a fire.", emergency: true, hazard: "fire", priority: "critical" },
    { words: "Malakpet", language: "English", reply_in: "en", english: "They are in Malakpet.", emergency: true, hazard: "fire", place: "Malakpet" },
  ]);
  await c.hears(menu[2][1]);
  c.says();
  await c.hears(lines.place.hi);
  c.says();
  await c.hears(lines.people.hi);
  c.keys("12#");
  await c.hears(lines.saved.hi);
  await c.ends();
  assert.equal(c.reports.length, 1);
  assert.equal(c.reports[0].hazard, "fire");
  assert.equal(c.reports[0].people, 12);
  assert.equal(c.reports[0].priority, "critical", "a later short answer never makes a report less urgent");
  assert.equal(c.reports[0].landmark, "Malakpet");
});

test("a caller who hangs up halfway still leaves a report", SOON, async (t) => {
  const c = await dial(t, [{ words: "the building fell", english: "A building has fallen and people are under it.", emergency: true, hazard: "earthquake", priority: "critical" }]);
  await c.hears(menu[2][1]);
  c.keys("1");
  await c.hears(lines.what.en);
  c.starts();
  c.hangsUp(); // in the middle of the first answer
  await c.ends();
  for (let i = 0; i < 50 && !c.reports.length; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(c.reports.length, 1);
  assert.equal(c.reports[0].hazard, "earthquake");
  assert.equal(c.reports[0].people, null);
  assert.equal(c.reports[0].point, undefined, "a place nobody named is never filled in");
});

test("a place that is not on the map is asked twice, then the desk and the caller are told", SOON, async (t) => {
  const c = await dial(t, [
    { words: "flood near Ramu's shop", english: "Water is entering a home.", emergency: true, hazard: "flood", people: 2, priority: "urgent", place: "Ramu's shop" },
    { words: "Ramu's shop", place: "Ramu's shop", emergency: true, hazard: "flood", people: 2 },
    { words: "the lane behind it", emergency: true, hazard: "flood" },
  ]);
  await c.hears(menu[2][1]);
  c.keys("1");
  await c.hears(lines.what.en);
  c.says();
  await c.hears(lines.place.en);
  c.says();
  await c.hears(lines.unsure.en);
  await c.hears(lines.place.en);
  c.says();
  await c.ends();
  assert.equal(c.played.filter((s) => s === lines.place.en).length, 2);
  assert.ok(c.played.includes(lines.lost.en));
  assert.ok(!c.played.includes(lines.saved.en));
  assert.equal(c.reports[0].landmark, "Ramu's shop");
  assert.equal(c.reports[0].point, undefined);
  assert.match(c.reports[0].details, /not found on the map/);
});

test("an area alone is asked about once, and the report says that the pin is not exact", SOON, async (t) => {
  const c = await dial(t, [
    { words: "fire in Uppal", english: "There is a fire in Uppal.", emergency: true, hazard: "fire", people: 2, priority: "critical", place: "Uppal" },
    { words: "behind Ramu's shop", emergency: true, hazard: "fire", place: "Ramu's shop" },
  ]);
  await c.hears(menu[2][1]);
  c.keys("1");
  await c.hears(lines.what.en);
  c.says();
  await c.hears(lines.place.en);
  c.says();
  await c.hears(lines.saved.en);
  assert.ok(!c.played.includes(lines.unsure.en));
  assert.equal(c.reports[0].landmark, "Ramu's shop, Uppal");
  assert.match(c.reports[0].details, /The pin marks the area, not the exact spot\./);
});

test("a misheard name never moves the pin away from the area the caller named", SOON, () => {
  const { find } = placeFinder("hyderabad"), charminar = { lat: 17.3616, lng: 78.4747 };
  assert.ok(haversineKm(find("Laad Bazar", "Charminar")!.point, charminar) < 1, "the Lal Bazaar in the north sounds the same");
  assert.equal(find("Yashoda hospital", "Malakpet")!.name, "Yashoda Super Speciality Hospital");
  assert.equal(find("Charminar", "Laad Bazar")!.name, "Charminar");
  assert.equal(find("Laad Bazar", ""), null, "nothing confirms it, so the caller is asked again");
  assert.equal(find("Lal Bazaar", "")!.name, "Lal Bazaar");
  assert.equal(find("Yashoda hospital", ""), null, "there are several");
  assert.equal(find("Uppal", "Mehdipatnam"), null, "two clear places far apart are asked about");
  assert.equal(find("somewhere", ""), null);
  const delhi = placeFinder("delhi");
  assert.ok(delhi.names.length > 5 && delhi.find(delhi.names[0], "")!.radius >= 1000);
});

test("without the model the keys still make a report, and it says what was lost", SOON, async (t) => {
  const lost = () => new AiUnavailableError("off");
  const c = await dial(t, [lost(), lost(), lost(), lost()]);
  await c.hears(menu[2][1]);
  c.keys("1");
  await c.hears(lines.what.en);
  c.says();
  await c.hears(lines.hazard.en);
  c.keys("2");
  await c.hears(lines.place.en);
  c.says();
  await c.hears(lines.place.en);
  c.says();
  await c.hears(lines.people.en);
  c.keys("4#");
  await c.ends();
  assert.equal(c.reports.length, 1);
  assert.equal(c.reports[0].hazard, "fire");
  assert.equal(c.reports[0].people, 4);
  assert.equal(c.reports[0].priority, "urgent");
  assert.match(c.reports[0].details, /could not be understood/);
});

test("a silent call and a wrong number make no report, and nobody is told that one was made", SOON, async (t) => {
  const quiet = await dial(t, []);
  await quiet.hears(menu[2][1]);
  await quiet.waits();
  for (let i = 0; i < 3; i++) { await quiet.hears(lines.what.en); await quiet.waits(); }
  await quiet.hears(lines.none.en);
  await quiet.ends();
  const wrong = await dial(t, [{ words: "is this the bakery", english: "The caller asks for a bakery." }, { words: "no, the bakery" }]);
  await wrong.hears(menu[2][1]);
  wrong.keys("1");
  await wrong.hears(lines.what.en);
  wrong.says();
  await wrong.hears(lines.hazard.en);
  wrong.says();
  await wrong.hears(lines.none.en);
  await wrong.ends();
  assert.deepEqual([...quiet.reports, ...wrong.reports], []);
  assert.ok(![...quiet.played, ...wrong.played].includes(lines.saved.en));
});

test("an emergency of an unknown kind goes to the usual desk, and the report says so", SOON, async (t) => {
  const c = await dial(t, [{ words: "help us", english: "The caller asks for help in Malakpet.", emergency: true, people: 3, priority: "critical", place: "Malakpet" }, { words: "help", emergency: true }]);
  await c.hears(menu[2][1]);
  c.keys("1");
  await c.hears(lines.what.en);
  c.says();
  await c.hears(lines.hazard.en);
  c.says();
  await c.ends();
  assert.equal(c.reports[0].hazard, "flood");
  assert.match(c.reports[0].details, /^The caller did not say what kind of emergency it is\./);
});

test("the caller hears it when the report could not be saved", SOON, async (t) => {
  const c = await dial(t, [{ words: "fire", english: "Fire in Malakpet.", emergency: true, hazard: "fire", people: 1, place: "Malakpet" }], { report: async () => { throw Error("the desk is closed"); } });
  await c.hears(menu[2][1]);
  c.keys("1");
  await c.hears(lines.what.en);
  c.says();
  await c.hears(lines.failed.en);
  assert.ok(!c.played.includes(lines.saved.en));
});

test("only the full secret address is answered, and nothing else is served", SOON, async (t) => {
  const server = phoneLine({ secret: SECRET } as PhoneOptions);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const at = "127.0.0.1:" + (server.address() as AddressInfo).port;
  for (const path of ["/", "/admin", "/api/command", "/exotel/" + SECRET]) assert.equal((await fetch("http://" + at + path)).status, 404);
  for (const path of ["/", "/exotel/", "/exotel/" + "b".repeat(48), "/exotel/" + SECRET + "x"])
    await assert.rejects(new Promise((done, fail) => { const ws = new WebSocket("ws://" + at + path); ws.on("open", done); ws.on("error", fail); }), /404/);
});

test("an answer starts with speech, survives a noisy line and ends with a pause", () => {
  const cut = (sound: Buffer) => { const ear = new Ear(), found: Buffer[] = []; for (let i = 0; i < sound.length; i += 320) { const a = ear.push(sound.subarray(i, i + 320)); if (a) found.push(a); } return found; };
  const hiss = (ms: number) => { const b = Buffer.alloc(ms * 16); let x = 7; for (let i = 0; i < b.length / 2; i++) { x = (x * 1103515245 + 12345) % 2147483648; b.writeInt16LE((x % 300) - 150, 2 * i); } return b; };
  assert.equal(cut(nothing(3000)).length, 0);
  assert.equal(cut(hiss(5000)).length, 0);
  assert.equal(cut(Buffer.concat([hiss(500), tone(80), hiss(2000)])).length, 0, "a click is not an answer");
  const [one, ...more] = cut(Buffer.concat([hiss(1000), tone(500), hiss(500), tone(500), hiss(1500)]));
  assert.equal(more.length, 0, "a short pause does not cut an answer in two");
  assert.ok(one.length >= 1500 * 16 && one.length < 3200 * 16);
  assert.equal(cut(tone(60_000)).length, 2, "an endless answer is read in pieces");
  assert.equal(wav(Buffer.alloc(320)).length, 364);
});

test("every sentence is recorded in three languages and never promises a crew", SOON, () => {
  for (const [name, l] of Object.entries(lines)) for (const lang of ["en", "hi", "te"] as const) assert.ok(l[lang].length > 5, name + " " + lang);
  for (const l of Object.values(lines)) assert.ok(!/on the way|is coming|will reach you/i.test(l.en));
  const real = voices(new URL("../data/phone-lines", import.meta.url));
  assert.deepEqual(real.missing, [], "a sentence was changed: run npm run phone:voice");
  for (const text of sentences) { const s = real.get(text).length / 16_000; assert.ok(s > 0.4 && s < 16, text + " takes " + s + " s"); }
  assert.equal(voices(tmpdir()).missing.length, sentences.length);
});

test("one long recording is cut into its sentences, or refused when that is not clear", SOON, () => {
  const samples = (b: Buffer) => Int16Array.from({ length: b.length / 2 }, (_, i) => b.readInt16LE(2 * i));
  const spoken = (...parts: number[]) => samples(Buffer.concat([nothing(300), ...parts.map((p) => p > 0 ? tone(p) : nothing(-p)), nothing(300)]));
  const texts = ["x".repeat(18), "y".repeat(38), "z".repeat(18)];
  // The longest pause is inside the second sentence. Its length shows that it is one sentence.
  const three = cut(spoken(1000, -700, 1000, -900, 1000, -600, 1000), texts);
  assert.deepEqual(three.map((s) => Math.round(s.length / 800)), [12, 31, 12]);
  assert.throws(() => cut(spoken(1000, -700, 3000), texts), /not clear/, "a sentence is missing");
  assert.throws(() => cut(spoken(200, -700, 3000, -700, 3000), texts), /not clear/, "a sentence is far too short");
  assert.throws(() => cut(samples(nothing(2000)), texts), /not clear/);
});

test("speech is brought down to what a phone carries", SOON, () => {
  // A phone carries sound up to 4 kHz. A higher tone has to disappear, not turn into another one.
  const wave = (hz: number) => ({ rate: 24_000, pcm: Int16Array.from({ length: 24_000 }, (_, i) => Math.round(8000 * Math.sin((2 * Math.PI * hz * i) / 24_000))) });
  const loud = (s: Int16Array) => Math.sqrt(s.slice(200, -200).reduce((a, v) => a + v * v, 0) / (s.length - 400));
  assert.equal(toPhone(wave(1000)).length, 8000);
  assert.ok(loud(toPhone(wave(1000))) > 5000);
  assert.ok(loud(toPhone(wave(6000))) < 100);
  assert.throws(() => toPhone({ pcm: new Int16Array(10), rate: 22_050 }));
});
