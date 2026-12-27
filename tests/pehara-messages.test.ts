import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { backupReader, listener } from "../src/ai/listener.ts";
import { Calls } from "../src/calls.ts";
import { review, type Facts } from "../src/ai/text-model.ts";
import type { Ask, Incoming, Via } from "../src/intake.ts";
import { pehara } from "../src/pehara.ts";
import { openLines, smsFilter } from "../src/message-lines.ts";
import { numberOf } from "../src/contact.ts";
import { depthOf, hazardOf, headcount, type Heard, type Messages } from "../src/messages.ts";
import type { PracticeReaders } from "../src/report-queue.ts";
import type { SqliteIncidents } from "../src/shared/sqlite-incidents.ts";
import { encodeSos, smsOf } from "../src/sos-packet.ts";
import type { Media } from "../src/types.ts";
import { listen } from "./helpers/app.ts";

const blank: Facts = { about: "rescue", people: null, place: null, priority: "urgent", language: "English", english: "They need help." };
type Script = [RegExp, Partial<Facts>][];
/** A desk with a scripted model. The last rule that fits the text answers. `null` means no model at all. */
async function desk(t: TestContext, script: Script | null, more: { hear?: (m: Media) => Promise<Heard>; backup?: (text: string) => Promise<Facts>; everywhere?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "pehara-messages-")), read: string[] = [], state = { down: false };
  const practiceReaders: PracticeReaders | undefined = script ? { local: { location: "device", model: "Test model", async read(saved) {
    read.push(saved.report.details);
    if (state.down) throw Error("down");
    return review(saved, { ...blank, ...script.findLast(([has]) => has.test(saved.report.details))?.[1] }, "Test model", 0.1);
  } } } : undefined;
  const app = pehara({ file: join(dir, "desk.sqlite"), key: join(dir, "key"), practiceReaders, ...more });
  const inbox = app.locals.messages as Messages, store = app.locals.incidents as SqliteIncidents, url = await listen(app);
  t.after(() => { inbox.close(); app.locals.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); });
  const sent: { via: Via; to: string; text: string; ask: Ask }[] = [];
  for (const via of ["telegram", "sms"] as const) inbox.connect(via, async (to, text, ask) => void sent.push({ via, to, text, ask }));
  let n = 0;
  const say = (from: string, text: string, extra: Partial<Incoming> = {}) => inbox.receive({ via: "telegram", id: String(++n), from, to: "chat-" + from, text, ...extra });
  const session = randomBytes(24).toString("hex");
  let auth = "";
  const call = async (path: string, body?: object) => {
    const res = await fetch(url + "/api/" + path, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-session-id": session, ...(auth ? { authorization: auth } : {}) }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json() as any };
  };
  const officer = async () => { auth = "Bearer " + (await call("practice/open", {})).body.token; };
  return { app, inbox, store, sent, say, read, state, call, officer, url, all: () => store.list().map((e) => e.incident) };
}
const last = <T>(list: T[]) => list.at(-1)!;

test("the first message is on the desk at once, and only what is missing is asked", async (t) => {
  const d = await desk(t, [[/chaderghat/i, { place: "Chaderghat", priority: "critical", english: "Water is chest deep and they are on a roof near Chaderghat." }], [/\n5$/, { place: "Chaderghat", people: 5, priority: "critical", english: "Five people are on a roof, water chest deep." }]]);
  await d.say("a", "Water is chest deep, we are on the roof near Chaderghat");
  let [i] = d.all();
  assert.deepEqual([i.report.channel, i.report.hazard, i.report.region, i.report.priority, i.report.depth, i.report.people, i.resident!.grade], ["telegram", "flood", "hyderabad", "critical", "chest", null, 4]);
  assert.ok(i.report.point && i.status === "delivered" && !i.unitId, "nobody is sent by itself");
  assert.match(d.sent[0].text, /Chaderghat[\s\S]*How many people[\s\S]*112/);
  assert.ok(typeof d.sent[0].ask === "object" && d.sent[0].ask.pin && d.sent[0].ask.keys);
  const asked = d.read.length;
  await d.say("a", "5");
  [i] = d.all();
  assert.deepEqual([i.report.people, i.outstanding, i.report.details], [5, 5, "Water is chest deep, we are on the roof near Chaderghat\n5"]);
  assert.equal(d.read.slice(asked).filter((x) => x === "5").length, 0, "a plain number needs no model");
  await d.say("a", "", { point: { lat: 17.3771, lng: 78.4912 } });
  [i] = d.all();
  assert.deepEqual(i.report.point, { lat: 17.3771, lng: 78.4912 });
  assert.doesNotMatch(last(d.sent).text, /112/, "the line about 112 is not repeated in every answer");
  assert.equal(d.all().length, 1);
  assert.equal(d.store.db.prepare("SELECT count(*) n FROM decisions WHERE incident=?").get(i.id)!.n, 3, "every earlier version is kept");
});

test("a message that is delivered twice counts once", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 3, english: "Three people in a flooded house." }]]);
  const m: Incoming = { via: "sms", id: "provider-7", from: "+919800000001", to: "+919800000001", text: "3 of us stuck, flood in Uppal" };
  await d.inbox.receive(m);
  const answers = d.sent.length;
  await d.inbox.receive(m);
  assert.deepEqual([d.all().length, d.sent.length], [1, answers]);
  assert.equal(d.all()[0].report.channel, "sms");
});

test("without any model the report still reaches the desk and waits for an officer", async (t) => {
  const d = await desk(t, null);
  await d.say("b", "help, 4 people stuck in flood water, chest deep, Malakpet");
  const [i] = d.all();
  assert.deepEqual([i.report.people, i.report.hazard, i.report.depth, i.report.priority, i.report.landmark], [4, "flood", "chest", "critical", "Malakpet"]);
});

test("a model that stops answering falls back to plain rules", async (t) => {
  const d = await desk(t, []);
  d.state.down = true;
  await d.say("c", "fire in the building, 2 people trapped at Abids");
  assert.deepEqual([d.all()[0].report.hazard, d.all()[0].report.people], ["fire", 2]);
});

test("another danger or place from the same phone is another report", async (t) => {
  const d = await desk(t, [
    [/uppal/i, { place: "Uppal", people: 5, english: "Five people are stuck in flood water in Uppal." }],
    [/^fire/i, { place: "Mehdipatnam", people: 2, english: "Two people are trapped by a fire in Mehdipatnam." }],
    [/^flood.*attapur/i, { place: "Attapur", people: 7, english: "Seven people are stuck in flood water in Attapur." }]]);
  await d.say("e", "Flood, 5 people stuck in Uppal");
  await d.say("e", "Fire, 2 people trapped in Mehdipatnam");
  await d.say("e", "Flood, 7 people stuck in Attapur");
  assert.deepEqual(d.all().map((i) => [i.report.hazard, i.report.people]), [["flood", 5], ["fire", 2], ["flood", 7]]);
});

test("more people raise the count, and an all-clear never closes a report", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 5, english: "Five people in flood water in Uppal." }], [/^2 more/i, { people: 2, english: "Two more people came." }],
    [/uppal[\s\S]*2 more/i, { place: "Uppal", people: 7, english: "Seven people in flood water in Uppal." }], [/^we are safe/i, { about: "safe", english: "They are safe now." }]]);
  await d.say("f", "5 people in flood water, Uppal");
  await d.say("f", "2 more people came to our roof");
  assert.equal(d.all()[0].report.people, 7);
  await d.say("f", "we are safe now");
  assert.deepEqual([d.all()[0].status, d.all().length], ["delivered", 1]);
  assert.match(d.all()[0].report.details, /safe now/);
});

test("one person who needs medicine is not the headcount, and a number does not change the language", async (t) => {
  const d = await desk(t, [[/chaderghat/i, { place: "Chaderghat", language: "Telugu", priority: "critical", english: "Water is waist deep near Chaderghat." }], [/^maa amma/, { people: 1, language: "Telugu", english: "My mother needs insulin." }], [/^5$/, { about: "other", language: "English", english: "The number 5." }]]);
  await d.say("p", "Neellu nadumu varaku vachayi, Chaderghat daggara");
  await d.say("p", "maa amma ki insulin kavali");
  assert.equal(d.all()[0].report.people, null);
  assert.match(last(d.sent).text, /ఎంత మందికి/, "still asked for the number");
  await d.say("p", "5");
  assert.equal(d.all()[0].report.people, 5);
  assert.match(last(d.sent).text, /అత్యవసర డెస్క్[^]*5 మంది/);
});

test("a report without a kind of danger asks for it, and buttons answer it", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 3, english: "Three people need help in Uppal." }], [/uppal[^]*earthquake/i, { place: "Uppal", people: 3, priority: "critical", english: "Three people, earthquake in Uppal." }]]);
  await d.say("g", "3 people need help in Uppal");
  assert.match(d.sent[0].text, /What happened/);
  await d.say("g", "Earthquake");
  const [i] = d.all();
  assert.deepEqual([i.report.hazard, i.report.depth, i.report.priority], ["earthquake", undefined, "critical"]);
});

test("greetings and questions never become reports, but a question waits for a person", async (t) => {
  const d = await desk(t, [[/metro/i, { about: "question", english: "They ask if the metro runs." }], [/joke/i, { about: "other", english: "A joke." }]]);
  await d.say("h", "/start");
  assert.match(last(d.sent).text, /Pehara disaster desk/);
  await d.say("h", "tell me a joke");
  await d.say("h", "is the metro running?");
  assert.equal(d.all().length, 0);
  await d.officer();
  const { body } = await d.call("command/messages");
  assert.deepEqual(body.waiting.map((w: any) => w.text), ["is the metro running?"]);
  assert.equal((await d.call("command/messages", { to: body.waiting[0].id, text: "Yes, but not between Uppal and Nagole." })).status, 200);
  assert.match(last(d.sent).text, /^Pehara desk: Yes/);
  assert.equal((await d.call("command/messages")).body.waiting.length, 0);
});

test("only Hyderabad is served: others get a clear answer, and an officer still sees a call for help", async (t) => {
  const d = await desk(t, [[/dharavi/i, { people: 6, place: "Dharavi, Mumbai", english: "Six people in flood water in Dharavi, Mumbai." }], [/highway/i, { people: 2, place: "Vijayawada highway", english: "Two people in flood water on the Vijayawada highway." }],
    [/bombay/i, { people: 3, place: "Uppal", english: "Three people from Bombay in flood water in Uppal." }], [/uppal/i, { people: 3, place: "Uppal", english: "Three people in flood water in Uppal." }]]);
  await d.say("q", "6 people stuck in water, Dharavi, Mumbai");
  assert.equal(d.all().length, 0);
  assert.match(last(d.sent).text, /covers Hyderabad only[\s\S]*112/);
  await d.say("r", "", { point: { lat: 13.05, lng: 80.25 } });
  assert.match(last(d.sent).text, /covers Hyderabad only/);
  await d.officer();
  assert.deepEqual((await d.call("command/messages")).body.waiting.map((w: any) => w.text), ["6 people stuck in water, Dharavi, Mumbai"]);
  await d.say("s", "2 people in water on the Vijayawada highway");
  assert.deepEqual([d.all()[0].report.region, d.all()[0].report.point], ["hyderabad", undefined], "a road named after a city is not that city");
  assert.match(d.sent.at(-2)!.text, /not where you are/); // the safety advice comes after it
  await d.say("t", "we are from Bombay, 3 people in water in Uppal");
  assert.deepEqual([d.all()[1].report.region, d.all()[1].report.landmark], ["hyderabad", "Uppal"]);
  await d.say("u", "3 people in water, Uppal");
  await d.say("u", "", { point: { lat: 19.07, lng: 72.87 } });
  assert.notEqual(d.all()[2].report.point!.lat, 19.07, "a pin far away does not move a report");
});

test("the location can come first, and with every city open each has its own desk", async (t) => {
  const d = await desk(t, [[/water/i, { people: 4, english: "Four people, water in the house." }], [/dharavi/i, { people: 6, place: "Dharavi, Mumbai", english: "Six people in flood water in Dharavi, Mumbai." }]], { everywhere: true });
  await d.say("i", "", { point: { lat: 13.05, lng: 80.25 } });
  assert.match(last(d.sent).text, /We have your location/);
  await d.say("i", "water in the house, 4 of us");
  assert.deepEqual([d.all()[0].report.region, d.all()[0].report.point], ["chennai", { lat: 13.05, lng: 80.25 }]);
  await d.say("j", "6 people stuck in water, Dharavi, Mumbai");
  assert.equal(d.all()[1].report.region, "mumbai");
  await d.say("k", "", { point: { lat: 51.5, lng: -0.1 } });
  assert.match(last(d.sent).text, /No Pehara desk covers/);
});

test("a voice note is written down, read like a text and kept for the officer", async (t) => {
  const media = { kind: "audio" as const, load: async () => ({ kind: "audio" as const, mime_type: "audio/ogg", data_base64: Buffer.from("sound").toString("base64") }) };
  const d = await desk(t, [[/నీళ్లు/, { place: "Uppal", people: 5, language: "Telugu", english: "Five people, water in the house in Uppal." }]], { hear: async () => ({ words: "ఉప్పల్‌లో ఇంట్లోకి నీళ్లు వచ్చాయి, ఐదుగురం ఉన్నాం", language: "Telugu" }) });
  await d.say("l", "", { media });
  const [i] = d.all();
  assert.deepEqual([i.report.people, i.resident!.recording, i.report.channel], [5, true, "telegram"]);
  assert.match(d.sent[0].text, /అత్యవసర డెస్క్/, "answered in Telugu");
  assert.equal(Buffer.from(d.store.db.prepare("SELECT clip FROM resident_audio WHERE incident=?").get(i.id)!.clip as Uint8Array).toString(), "sound");
  const silent = await desk(t, []);
  await silent.say("m", "", { media });
  assert.match(silent.all()[0].report.details, /Listen to the recording/, "an unread voice note is not lost");
});

test("the sender hears when a crew is coming and when everybody is safe, once each", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 2, english: "Two people in flood water in Uppal." }]]);
  await d.say("n", "2 people in flood water, Uppal");
  await d.officer();
  await d.call("practice/fill", { city: "hyderabad", pehara: "jal" });
  const state = (await d.call("command")).body, unit = state.units.find((u: any) => u.region === "hyderabad" && u.kind === "boat"), id = d.all()[0].id;
  const update = async (command: object, as?: string) => { const i = d.store.get(id)!.incident; const r = await d.call("v1/incidents/" + id + "/events", { revision: i.revision, command }); assert.equal(r.status, 200, as + JSON.stringify(r.body)); };
  await update({ action: "acknowledge" }, "acknowledge ");
  const verifiedPoint = d.all()[0].report.point!;
  await update({ action: "dispatch", unitId: unit.id, verifiedPoint }, "dispatch ");
  const before = d.sent.length;
  await d.inbox.follow();
  assert.equal(d.sent.length, before, "asking a crew is not a promise yet");
  d.store.db.prepare("UPDATE incidents SET snapshot=json_set(snapshot,'$.status','accepted') WHERE id=?").run(id);
  await d.inbox.follow();
  await d.inbox.follow();
  assert.match(last(d.sent).text, new RegExp(unit.name + " is on the way[\\s\\S]*112"));
  assert.equal(d.sent.length, before + 1);
  d.store.db.prepare("UPDATE incidents SET snapshot=json_set(snapshot,'$.status','rescued') WHERE id=?").run(id);
  await d.inbox.follow();
  assert.match(last(d.sent).text, /dropped at safety/);
});

test("only the officer sees the talk, and the number of the sender stands on the report alone", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 2, english: "Two people in flood water in Uppal." }]]);
  await d.inbox.receive({ via: "sms", id: "1", from: "+919811122233", to: "+919811122233", text: "2 people in flood water, Uppal" });
  assert.equal((await d.call("command/messages")).status, 401);
  await d.officer();
  const { body } = await d.call("command/messages"), id = d.all()[0].id;
  assert.deepEqual(body.talks[id].map((m: any) => m.who), ["resident", "pehara", "pehara"], "what we know, then the precautions");
  // A delayed second SMS from the same number gets its own case and conversation.
  await d.inbox.receive({ via: "sms", id: "2", from: "+919811122233", to: "+919811122233", text: "one of us is hurt", at: Date.now() - 5000 });
  assert.equal(d.all().length, 2);
  const second = d.all().find(i => i.id !== id)!;
  assert.equal(second.report.details, "one of us is hurt");
  assert.equal(second.resident?.phone, "+919811122233");
  const talks = (await d.call("command/messages")).body.talks;
  assert.deepEqual(talks[id], body.talks[id]);
  assert.deepEqual(talks[second.id].map((m: any) => m.who), ["resident", "pehara"]);
  assert.doesNotMatch(JSON.stringify(body), /9811122233/, "not in the talk");
  const shown = (await d.call("command")).body.incidents[0];
  assert.equal(shown.resident.phone, "+919811122233", "so that the officer can call back");
  assert.doesNotMatch(JSON.stringify(shown.report), /9811122233/);
  assert.equal((await d.call("command/messages", { to: id, text: "Stay on the roof." })).status, 200);
  assert.deepEqual([last(d.sent).to, last(d.sent).text], ["+919811122233", "Pehara desk: Stay on the roof."]);
});

test("a call that rings back asks only for what is missing and ends as one report", async (t) => {
  const d = await desk(t, [[/attapur/i, { place: "Attapur", language: "English", english: "Water in the house in Attapur." }], [/attapur[^]*4 people/i, { place: "Attapur", people: 4, english: "Four people, water in the house in Attapur." }]]);
  const calls = new Calls(d.inbox, true), sid = "CA" + "a".repeat(32), step = (b: object = {}) => calls.step({ CallSid: sid, Direction: "outbound-api", To: "+919811122233", ...b }, "https://pehara.example/next");
  await step();
  await step({ Digits: "1" });
  assert.match(await step({ SpeechResult: "Water is in our house in Attapur" }), /How many people/);
  assert.match(await step({ Digits: "4" }), /How deep is the water/);
  assert.equal(d.all()[0].report.depth, "unknown", "the levels in our own question are not an answer");
  assert.match(await step({ Digits: "2" }), /I have noted: 4 people, flood, water to the knees, Attapur\.[\s\S]*with the rescue desk[\s\S]*1 1 2/);
  const [i] = d.all();
  assert.deepEqual([d.all().length, i.report.channel, i.report.people, i.report.depth, i.report.hazard], [1, "voice", 4, "knee", "flood"]);
  assert.equal(d.sent.length, 0, "a caller hears the answers and gets no texts");
  const quiet = "CA" + "b".repeat(32);
  for (const b of [{}, { Digits: "1" }, {}, {}, {}]) await calls.step({ CallSid: quiet, To: "+919811122233", ...b }, "https://pehara.example/next");
  await d.officer();
  assert.match((await d.call("command/messages")).body.waiting[0].text, /nothing was heard/);
});

test("SMS classification does not require a prefix or a fixed danger word", () => {
  const filter = smsFilter({ SMS_TESTERS: "+91 98111 22233, 9811122244" });
  assert.deepEqual(filter("where is my boat", "+919811122233"), { text: "where is my boat", sure: true });
  assert.deepEqual(filter("hi", "09811122244"), { text: "hi", sure: true });
  assert.equal(filter("  ", "+919800000009"), null);
  assert.deepEqual(filter("we can't get out", "+919800000009"), { text: "we can't get out", sure: false });
  assert.deepEqual(filter("Pehara: 3 people in Uppal", "+919800000009"), { text: "3 people in Uppal", sure: true });
  for (const text of ["we are stuck, water everywhere", "ఇంట్లోకి నీళ్లు వచ్చాయి", "aag lag gayi", "my father is bleeding"]) assert.deepEqual(filter(text, "+919800000009"), { text, sure: false }, text);
  assert.equal(smsFilter({ SMS_KEYWORD: "ALL" })("hi", "+919800000009")!.sure, true);
});

test("simple unprefixed SMS appeals work without a model, even from the same number", async (t) => {
  const d = await desk(t, null), from = "+919800000008";
  const pleas = ["Help", "We can't get out", "Send a boat", "Help me at Uppal", "Fire near Uppal", "No way out"];
  for (const text of [...pleas, "బాగున్నాను", "see you at dinner", "no help needed"]) {
    await d.inbox.receive({ via: "sms", id: text, from, to: from, text, unsure: true });
  }
  assert.deepEqual(d.all().map(i => i.report.details).sort(), pleas.sort());
});

test("a text that may be private goes to our own model only, and stays only if it is a call for help", async (t) => {
  const seen: string[] = [], backup = async (text: string) => { seen.push(text); return { ...blank, english: "Four people in flood water in Uppal.", people: 4, place: "Uppal" }; };
  const d = await desk(t, [[/movie/i, { about: "other", english: "They talk about a film." }], [/uppal/i, { place: "Uppal", people: 4, english: "Four people in flood water in Uppal." }]], { backup });
  const sms = (text: string, unsure = true) => d.inbox.receive({ via: "sms", id: text, from: "+919800000009", to: "+919800000009", text, ...(unsure ? { unsure } : {}) });
  await sms("the flood movie was great");
  assert.deepEqual([d.all().length, d.sent.length], [0, 0], "no answer to a private text");
  await sms("4 people stuck in flood water, Uppal");
  assert.equal(d.all().length, 1);
  d.store.clear(); d.state.down = true;
  await sms("our boat trip was fun, no help needed");
  await sms("please help me with homework");
  assert.deepEqual([d.all().length, seen.length], [0, 0], "never to the backup");
  await sms("5 people stuck in the water at Uppal", false);
  assert.deepEqual([d.all().length, seen.length > 0], [1, true], "a text for the desk may use it when our model is off");
});

test("the answers say what was understood, how things stand and what to do, and never repeat themselves", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 3, english: "Three people, water to the waist, flood in Uppal." }], [/^where/i, { about: "question", english: "They ask where the boat is." }], [/^ok/i, { about: "other", english: "Thanks." }],
    [/^what should/i, { about: "question", english: "They ask what they should do." }], [/^no, 6/i, { people: 6, english: "Six people." }], [/uppal[^]*no, 6/i, { place: "Uppal", people: 6, english: "Six people, water to the waist, flood in Uppal." }]]);
  await d.say("v", "3 of us in Uppal, water to the waist");
  assert.match(d.sent[0].text, /registered: 3 people, flood, water to the waist, Uppal\./);
  const revision = d.all()[0].revision;
  await d.say("v", "where is the boat?");
  assert.match(last(d.sent).text, /No crew has been sent yet/, "it never sounds as if somebody were coming");
  const n = d.sent.length;
  await d.say("v", "ok");
  await d.say("v", "ok ok");
  assert.equal(d.sent.length, n, "the same sentence is not sent twice");
  await d.say("v", "what should we do now?");
  assert.match(last(d.sent).text, /highest floor/);
  assert.equal(d.all()[0].revision, revision, "questions change nothing in the report");
  await d.say("v", "no, 6 people");
  assert.equal(d.all()[0].report.people, 6);
  assert.match(last(d.sent).text, /^PEHARA EMERGENCY DESK\nYour report is updated: 6 people/);
});

test("the officer reads a foreign message in English, and the demo phone can be rung from the desk", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 3, language: "Telugu", english: "Three people in flood water in Uppal." }]]);
  await d.say("w", "Uppal lo mugguram neellalo chikkukunnam");
  await d.officer();
  assert.equal((await d.call("command/messages")).body.talks[d.all()[0].id][0].english, "Three people in flood water in Uppal.");
  d.app.locals.lines = { list: () => [], ring: async () => { throw Error("Twilio: 400 +919811122233 is not verified"); } };
  const ring = await d.call("command/messages/ring", {});
  assert.equal(ring.status, 409);
  assert.doesNotMatch(ring.body.error, /9811122233/);
});

test("the backup reader needs the same written yes as voice", async () => {
  const gateway = { generateJson: async (r: any) => r.schema.parse({ ...blank, hazard: "none", english: r.input[0].text }) };
  assert.equal(backupReader({ GEMINI_API_KEY: "k" }, gateway), null);
  assert.equal((await backupReader({ GEMINI_API_KEY: "k", PEHARA_VOICE_SHARE: "yes" }, gateway)!("hello")).english, "Message:\nhello");
});

test("a cleared desk forgets the talks, and the next message starts a new report", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 2, english: "Two people in flood water in Uppal." }]]);
  await d.say("o", "2 people in flood water, Uppal");
  d.store.clear();
  assert.equal(d.store.db.prepare("SELECT count(*) n FROM message_log").get()!.n, 0);
  await d.say("o", "2 people in flood water, Uppal");
  assert.equal(d.all().length, 1);
});

test("words tell the kind of danger, the depth and a plain number", () => {
  assert.deepEqual(["there was a landslide, water too", "smoke on the second floor", "ghar mein aag lagi", "వరద వచ్చింది", "neellu vachayi", "people under rubble", "good morning"].map(hazardOf),
    ["landslide", "fire", "fire", "flood", "flood", "earthquake", null]);
  assert.deepEqual(["water up to the waist", "knee deep", "we are on the roof"].map(depthOf), ["waist", "knee", "unknown"]);
  assert.deepEqual(["5", "about 12 people", "five", "౬", "3 or 4", "0", "my number is long and this is a whole sentence 5"].map(headcount), [5, 12, 5, 6, null, null, null]);
});

test("voice and photos leave this computer only after a written yes", async () => {
  const gateway = { generateJson: async (r: any) => r.schema.parse({ words: r.input[1].mime_type, language: "Telugu" }) };
  assert.equal(listener({ GEMINI_API_KEY: "k" }, gateway), null);
  assert.equal(listener({ PEHARA_VOICE_SHARE: "yes" }, gateway), null);
  const hear = listener({ GEMINI_API_KEY: "k", PEHARA_VOICE_SHARE: "yes" }, gateway)!;
  assert.equal((await hear({ kind: "audio", mime_type: "audio/ogg; codecs=opus", data_base64: "" })).words, "audio/ogg");
});

test("SMS, the phone line and the desk share one link, and private texts are dropped", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 2, english: "Two people in flood water in Uppal." }], [/^Mum|dinner/, { about: "other", english: "A private message." }]]), asked: { url: string; body: any }[] = [], links: string[] = [];
  const get = (async (url: any, init: any) => {
    asked.push({ url: String(url), body: init?.body && JSON.parse(init.body) });
    return Response.json(String(url).endsWith("/webhooks") && init?.method === "GET" ? [] : { id: "hook-1", state: "Sent" });
  }) as typeof fetch;
  const port = 39000 + Math.floor(Math.random() * 2000);
  const lines = openLines(d.inbox, { SMS_GATE_USER: "u", SMS_GATE_PASSWORD: "p", SMS_NUMBER: "+919800000077", SMS_GATE_SIGNING_KEY: "sign", PUBLIC_HOOK_URL: "https://pehara.example", HOOK_PORT: String(port) },
    { upgrade: (_q, socket) => void socket.end("HTTP/1.1 418 Phone\r\n\r\n"), ready: (link) => void links.push(link), down: () => {} }, get);
  t.after(() => lines.stop());
  for (let i = 0; i < 50 && !asked.some((a) => a.body?.event); i++) await delay(20);
  const hook = asked.find((a) => a.body?.event)!.body;
  assert.equal(hook.event, "sms:received");
  assert.deepEqual(links, ["https://pehara.example"]);
  const text = async (id: string, message: string) => {
    const raw = JSON.stringify({ event: "sms:received", payload: { messageId: id, message, sender: "+919811122233", receivedAt: new Date().toISOString() } }), at = String(Math.floor(Date.now() / 1000));
    return (await fetch(hook.url.replace("https://pehara.example", "http://127.0.0.1:" + port), { method: "POST", body: raw, headers: { "content-type": "application/json", "x-timestamp": at, "x-signature": createHmac("sha256", "sign").update(raw + at).digest("hex") } })).status;
  };
  assert.equal(await text("0", "See you at dinner tonight"), 204);
  assert.equal(await text("1", "Mum, the flood in Uppal was bad, call me"), 204);
  assert.equal(await text("2", "PEHARA 2 people in flood water, Uppal"), 204);
  assert.equal(await text("2", "PEHARA 2 people in flood water, Uppal"), 204);
  for (let i = 0; i < 50 && !asked.some((a) => a.body?.textMessage); i++) await delay(20);
  assert.equal(d.all().length, 1, "one report, although the phone delivered it twice");
  assert.equal(d.all()[0].report.details, "2 people in flood water, Uppal");
  assert.equal(await text("3", "PEHARA 2 people in flood water, Uppal"), 204);
  assert.equal(await text("3", "PEHARA 2 people in flood water, Uppal"), 204);
  assert.equal(await text("4", "See you at dinner tonight"), 204);
  for (let i = 0; i < 50 && d.all().length < 2; i++) await delay(20);
  assert.equal(new Set(d.all().map(i => i.id)).size, 2, "same phone and words, two distinct gateway IDs");
  assert.ok(d.all().every(i => i.report.details === "2 people in flood water, Uppal"));
  assert.equal(asked.find((a) => a.body?.textMessage)!.body.phoneNumbers[0], "+919811122233");
  assert.equal(await text("5", "The stairs are gone and we are upstairs"), 204);
  for (let i = 0; i < 50 && d.all().length < 3; i++) await delay(20);
  assert.ok(d.all().some(i => i.report.details === "The stairs are gone and we are upstairs"));
  assert.equal(d.all().length, 3);
  assert.ok(d.read.some(x => /dinner/.test(x)), "the on-device classifier checks ordinary messages");
  assert.equal(d.store.db.prepare("SELECT count(*) n FROM message_log WHERE text LIKE '%Mum%' OR text LIKE '%dinner%'").get()!.n, 0, "and neither is kept");
  const list = lines.list() as any[];
  assert.deepEqual(list.map((l) => [l.id, l.state]), [["telegram", "off"], ["sms", "on"], ["call", "off"], ["phone", "on"]]);
  assert.match(list[1].qr, /^data:image\/gif/);
  assert.equal(list[1].open, "smsto:+919800000077:");
  assert.doesNotMatch(JSON.stringify(list), /hooks|pehara\.example/, "the address that takes messages is never shown");
  assert.equal((await fetch("http://127.0.0.1:" + port + "/api/command")).status, 404, "the desk is not behind the link");
});

test("the app's SOS by text joins the Bluetooth case, is not questioned, and hears about the crew", async (t) => {
  const d = await desk(t, null), s = { id: 0xc0ffee12, writtenAt: Date.now(), point: { lat: 17.3797, lng: 78.4947 }, accuracy: 10, people: 4, vulnerable: false, hazard: "flood", depth: "waist", where: "roof", safe: false, update: 1, hops: 0 } as const;
  d.app.locals.sos.take(encodeSos(s), "bluetooth", "neighbour");
  const from = "+919811122244";
  await d.inbox.receive({ via: "sms", id: "s1", from, to: from, text: smsOf(s) });
  await d.inbox.receive({ via: "sms", id: "s1", from, to: from, text: smsOf(s) }); // delivered twice
  const own = d.store.list().filter((e) => e.incident.sos);
  assert.equal(own.length, 1);
  assert.deepEqual(own[0].incident.sos!.ways, ["bluetooth", "sms"]);
  assert.deepEqual(d.sent.map((m) => m.text), ["PEHARA OK C0FFEE12 1. The desk has your SOS."]);
  await d.officer();
  const talk = (await d.call("command/messages")).body as unknown as { talks: Record<string, { text: string }[]> };
  assert.match(talk.talks[own[0].incident.id][0].text, /4 people on a roof/);
  assert.doesNotMatch(JSON.stringify(talk), /9811122244/);
  // A separate ordinary SMS must leave the app's SOS untouched.
  await d.inbox.receive({ via: "sms", id: "s2", from, to: from, text: "One of us is hurt, water is rising" });
  assert.equal(d.store.list().filter((e) => e.incident.sos).length, 1);
  assert.doesNotMatch(d.store.get(own[0].incident.id)!.incident.report.details, /hurt/);
  assert.equal(d.all().length, 2);
  assert.equal(d.all().find(i => !i.sos)!.report.details, "One of us is hurt, water is rising");
});

test("a complete call for help gets two messages: how it stands, then the precautions for that danger", async (t) => {
  const d = await desk(t, [[/moosa/i, { place: "Moosa Nagar", people: 4, priority: "critical", english: "Four people on the roof, water to the chest, flood." }], [/fire/i, { place: "Uppal", people: 2, priority: "critical", english: "Two people, fire in the building." }]]);
  const sms = (from: string, id: string, text: string) => d.inbox.receive({ via: "sms", id, from, to: from, text });
  await sms("+919800000011", "a1", "4 of us on the roof near Moosa Nagar, water to the chest");
  assert.equal(d.sent.length, 2);
  assert.match(d.sent[0].text, /^PEHARA EMERGENCY DESK\nYour emergency is registered: 4 people, flood, water to the chest, Moosa Nagar\.\nPriority: CRITICAL\.[^]*112/);
  assert.match(d.sent[1].text, /^PRECAUTIONS[^]*highest floor/);
  assert.doesNotMatch(d.sent.map((m) => m.text).join(), /thank you|crew is coming/i);
  await sms("+919800000012", "b1", "fire in our building in Uppal, 2 people");
  assert.match(d.sent.at(-1)!.text, /^PRECAUTIONS[^]*by the stairs/);
});

test("a badly heard call is understood, and nobody is asked twice where they are", async (t) => {
  const d = await desk(t, [[/sreenidhi institute[^]*(three|3) people/i, { place: "Sreenidhi Institute of Science and Technology", people: 3, priority: "urgent", english: "Three people at Sreenidhi Institute of Science and Technology, water up to the waist." }],
    [/sreenidhi institute/i, { place: "Sreenidhi Institute of Science and Technology", people: 1, priority: "urgent", english: "I am at Sreenidhi Institute of Science and Technology, water is coming up to our waist level." }],
    [/nowhere/i, { place: "Nowhere", people: 2, english: "Two people in flood water at Nowhere." }], [/ghatkesar/i, { place: "Ghatkesar", people: null, english: "They are in Ghatkesar." }]]);
  const phone = (sid: string) => { const c = new Calls(d.inbox, true); return (b: object = {}) => c.step({ CallSid: sid, Direction: "outbound-api", To: "+919811122233", ...b }, "https://pehara.example/next"); };
  let step = phone("CA" + "b".repeat(32));
  await step(); await step({ Digits: "1" });
  // Word for word what the telephone made of a real call on 26 December 2026.
  const people = await step({ SpeechResult: "I am at Srinivi Institute of Science and Technology There's there's some water coming up up to our base level. And" });
  assert.match(people, /How many people/, "I am is not a headcount, and the place and the depth are known");
  const end = await step({ SpeechResult: "three people" });
  assert.match(end, /I have noted: 3 people, flood, water to the waist, Sreenidhi Institute of Science and Technology\.[^]*Hangup/);
  const [i] = d.all();
  assert.deepEqual([i.report.people, i.report.depth, !!i.report.point], [3, "waist", true]);
  step = phone("CA" + "c".repeat(32));
  await step(); await step({ Digits: "1" });
  assert.match(await step({ SpeechResult: "2 people in flood water at Nowhere" }), /Where are you\?/);
  assert.match(await step({ SpeechResult: "nowhere I said" }), /I did not find that place\. Say only the name of your area/);
  assert.match(await step({ SpeechResult: "Got Kesar" }), /How deep/, "found, so no street and no landmark is asked for");
  assert.doesNotMatch(await step({ Digits: "2" }), /landmark|Where are you/);
});

test("Telegram asks once for a number to call back on, and no model ever reads it", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 3, english: "Three people in flood water in Uppal." }]]);
  await d.say("p", "Flood water in our house in Uppal, 3 people");
  assert.match(d.sent[0].text, /112/);
  assert.match(last(d.sent).text, /PRECAUTIONS[\s\S]*Which phone number/);
  assert.deepEqual(last(d.sent).ask, { pin: true, phone: true }, "Uppal is large, so the button for the location stays too");
  const read = d.read.length;
  await d.say("p", "", { phone: "919811122233" });
  let [i] = d.all();
  assert.equal(i.resident!.phone, "+919811122233");
  assert.match(last(d.sent).text, /ending in 2233/);
  assert.equal(d.read.length, read, "a shared contact needs no model");
  await d.say("p", "no, call me on 98765 43210 please");
  [i] = d.all();
  assert.equal(i.resident!.phone, "+919876543210", "the newest one counts");
  await d.say("p", "Water is rising in Uppal, my number is 98765 43210");
  assert.doesNotMatch(d.read.join(" ") + JSON.stringify(d.all().map((x) => x.report)), /98765|43210|9811122233/, "neither the model nor the report text");
  await d.officer();
  assert.doesNotMatch(JSON.stringify((await d.call("command/messages")).body), /43210|9811122233/, "and not the talk");
  assert.equal(d.sent.filter((s) => /Which phone number/.test(s.text)).length, 1, "asked once");
  await d.say("p", "/new"); await d.say("p", "Fire in the kitchen in Uppal, 3 people");
  assert.equal(last(d.all()).resident!.phone, "+919876543210", "the next report of the same person has it at once");
});

test("a number before the report is kept for it, and other digits are no phone numbers", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 3, english: "Three people in flood water in Uppal." }]]);
  await d.say("q", "+91 98111 22233");
  assert.equal(d.all().length, 0);
  await d.say("q", "Flood water in our house in Uppal, 3 people");
  assert.equal(d.all()[0].resident!.phone, "+919811122233");
  assert.doesNotMatch(d.sent.map((s) => s.text).join(), /Which phone number/);
  for (const [text, number] of [["98111 22233", "+919811122233"], ["0 98111-22233", "+919811122233"], ["९८१११२२२३३", "+919811122233"], ["+44 20 7946 0958", "+442079460958"], ["5 people", null], ["17.3616, 78.4747", null], ["1234567890", null], ["500007", null]] as const) assert.equal(numberOf(text), number, text);
});

test("a call back carries the number that was rung, and older texts get theirs", async (t) => {
  const d = await desk(t, [[/attapur/i, { place: "Attapur", people: 4, english: "Four people, water in the house in Attapur." }]]);
  await d.inbox.receive({ via: "call", id: "c:1", from: "c", to: "+919811122233", text: "Water in the house in Attapur, 4 people" });
  assert.equal(d.all()[0].resident!.phone, "+919811122233");
});

test("an SMS that answers the officer's chat stays in that report, the next call for help is a new one", async (t) => {
  const d = await desk(t, [[/uppal/i, { place: "Uppal", people: 2, english: "Two people in flood water in Uppal." }], [/second floor/i, { about: "other", english: "They are on the second floor." }]]);
  const sms = (id: string, text: string, from = "+919811122233") => d.inbox.receive({ via: "sms", id, from, to: from, text });
  await sms("1", "2 people in flood water, Uppal");
  await d.officer();
  const [first] = d.all();
  assert.equal((await d.call("command/messages", { to: first.id, text: "Which floor are you on?" })).status, 200);
  await sms("2", "we are on the second floor");
  assert.equal(d.all().length, 1, "the answer is no new report");
  assert.ok((await d.call("command/messages")).body.talks[first.id].some((m: any) => m.who === "resident" && /second floor/.test(m.text)));
  await sms("3", "2 people in flood water, Uppal", "+919811122244");
  assert.equal(d.all().length, 2);
});

const other = (about: Facts["about"], english: string, hazard: string, more = {}) => ({ ...blank, priority: "standard", about, english, hazard, ...more }) as Facts;
test("a text that is no emergency is answered and stays out of the queue, and anything that could be one never does", async (t) => {
  const d = await desk(t, null, { backup: async (text) => /weather/.test(text) ? other("question", "What is the weather tomorrow in Hyderabad?", "none", { place: "Hyderabad" }) : /hello/.test(text) ? other("other", "Test, hello, is this working?", "none")
    : /tree/.test(text) ? other("other", "A tree fell on an electric pole near Tarnaka, sparks.", "cyclone", { place: "Tarnaka" }) : /chest pain/.test(text) ? other("rescue", "My father has chest pain.", "other", { priority: "critical", people: 1 }) : other("other", text, "none") });
  const sms = (id: string, text: string) => d.inbox.receive({ via: "sms", id, from: "+9198111222" + id, to: "+9198111222" + id, text });
  await sms("01", "Test test hello is this working"); await sms("02", "what is the weather tomorrow in hyderabad"); await sms("03", "Win 50000 rs loan");
  assert.equal(d.all().length, 0);
  assert.match(d.sent[0].text, /Tell us what happened, where and how many/);
  await d.officer(); assert.match(JSON.stringify((await d.call("command/messages")).body.waiting), /weather tomorrow/, "a question still reaches an officer");
  await sms("04", "tree fell on electric pole near tarnaka, sparks"); await sms("05", "my father has chest pain");
  assert.deepEqual(d.all().map((i) => i.report.hazard), ["cyclone", "other"], "the reader names what the word lists miss");
  await sms("06", "help"); await sms("07", "somebody is stuck"); await sms("08", "water is inside"); await sms("09", "send ambulance");
  assert.equal(d.all().length, 6, "words of distress win, whatever the reader says");
});
test("without a reader every text stays a report", async (t) => {
  const d = await desk(t, null, { backup: async () => { throw Error("down"); } });
  await d.inbox.receive({ via: "sms", id: "1", from: "+919811122201", to: "+919811122201", text: "Test test hello" }); assert.equal(d.all().length, 1);
});
test("\"we are safe now\" goes to the report that the same phone sent before, and an officer still closes it", async (t) => {
  const d = await desk(t, null, { backup: async (text) => /safe/.test(text) ? other("safe", "We are safe now, the crew came.", "none") : other("rescue", "Two people in flood water in Uppal.", "flood", { people: 2, place: "Uppal", priority: "critical" }) });
  const sms = (id: string, from: string, text: string) => d.inbox.receive({ via: "sms", id, from, to: from, text }), a = "+919811122233";
  await sms("1", a, "2 people in flood water, Uppal"); await sms("2", a, "we are safe now, crew came thank you");
  const [i] = d.all(); assert.equal(d.all().length, 1);
  assert.match(i.report.details, /safe now/); assert.deepEqual([i.status, i.report.priority, i.report.people], ["delivered", "critical", 2]);
  assert.match(d.sent.at(-1)!.text, /noted that you are safe/);
  await sms("3", "+919811122299", "we are safe now, crew came thank you"); assert.equal(d.all().length, 1, "nothing to add it to, and no new flood");
  await sms("4", a, "3 people in flood water, Uppal again"); assert.equal(d.all().length, 2, "a new call for help is a new report");
});
