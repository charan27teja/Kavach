import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import express from "express";
import { practiceReport } from "../src/practice-report.ts";
import { commandDatabase, SqliteIncidents } from "../src/shared/sqlite-incidents.ts";
import { receipt, sosDesk } from "../src/sos-desk.ts";
import { decodeAnswers, decodeSos, encodeAnswers, encodeSos, fromHex, smsOf, type Sos, sosOfSms, toHex, decodePiece, decodeWish, encodePiece } from "../src/sos-packet.ts";

const T = Date.parse("2026-12-26T08:00:00Z");
const base: Sos = { id: 0xa1b2c3d4, writtenAt: T, point: { lat: 17.3797, lng: 78.4947 }, accuracy: 16, people: 6, vulnerable: true, hazard: "flood", priority: "critical", depth: "waist", where: "roof", safe: false, update: 1, hops: 0 };
const cities = [{ id: "hyderabad", center: { lat: 17.385, lng: 78.4867 } }, { id: "kochi", center: { lat: 9.9312, lng: 76.2673 } }];
function setup() {
  let now = T;
  const store = new SqliteIncidents(commandDatabase(":memory:"), (id) => id === "boat" ? { kind: "boat", capacity: 8, paused: false } : undefined);
  const desk = sosDesk(store, { cities, places: (c) => c === "hyderabad" ? [{ name: "Moosa Nagar", point: { lat: 17.3792, lng: 78.4951 } }] : [], clock: () => now });
  return { store, desk, later: (ms: number) => (now += ms), items: () => store.list().map((e) => e.incident) };
}
const send = (s: Partial<Sos> = {}) => encodeSos({ ...base, ...s });

test("an SOS survives its 20 bytes, and the phones it passed do not change its checksum", () => {
  const b = send(), s = decodeSos(b, T)!;
  assert.equal(b.length, 20);
  assert.ok(Math.abs(s.point!.lat - 17.3797) < 2e-5 && Math.abs(s.point!.lng - 78.4947) < 2e-5);
  assert.deepEqual({ ...s, point: base.point }, base);
  b[17] = (b[17] & 15) | 0x50;
  assert.equal(decodeSos(b, T)!.hops, 5);
  assert.deepEqual(decodeSos(send({ point: null, accuracy: null, people: null, depth: "unknown", where: "unknown" }), T)!.point, null);
  assert.equal(decodeSos(send({ people: 400 }), T)!.people, 127);
});
test("a damaged or foreign packet is not an SOS", () => {
  for (let i = 0; i < 20; i++) { if (i === 17) continue; const b = send(); b[i] ^= 0x04; assert.equal(decodeSos(b, T), null, "byte " + i); }
  for (const hex of ["", "4b", "zz", "4b11", "00".repeat(20), "4b11" + "00".repeat(18), "ff".repeat(20)]) assert.equal(decodeSos(fromHex(hex), T), null);
});
test("the time is right for a late SOS and for a phone whose clock runs ahead", () => {
  const b = send();
  assert.equal(decodeSos(b, T + 5 * 3600_000)!.writtenAt, T);
  assert.equal(decodeSos(b, T + 20 * 86400_000)!.writtenAt, T);
  assert.equal(decodeSos(send({ writtenAt: T + 30 * 60_000 }), T)!.writtenAt, T);
});
test("answers and the text message carry the same facts", () => {
  const list = [{ id: base.id, answer: "received" as const }, { id: 7, answer: "sent" as const }, { id: 9, answer: "safe" as const }];
  assert.deepEqual(decodeAnswers(encodeAnswers(list)), list);
  const bad = encodeAnswers(list); bad[5] ^= 1; assert.equal(decodeAnswers(bad), null);
  const text = smsOf(base);
  assert.ok(text.length <= 160, String(text.length));
  assert.match(text, /6 people, roof, water waist, 17\.3797,78\.4947/);
  assert.equal(sosOfSms("Fwd: " + text, T)!.id, base.id);
  assert.equal(sosOfSms("PEHARA SOS hello", T), null);
});
test("the app and the desk write the same bytes", () => {
  const lines = readFileSync(new URL("../data/sos-vectors.txt", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#"));
  assert.ok(lines.length >= 6);
  for (const line of lines) {
    const [hex, id, minute, lat, lng, accuracy, people, vulnerable, hazard, priority, depth, where, safe, update, hops] = line.split("|"), none = (x: string) => x === "-" ? null : Number(x);
    const s = { id: Number(id), writtenAt: Number(minute) * 60_000, point: lat === "-" ? null : { lat: Number(lat), lng: Number(lng) }, accuracy: none(accuracy), people: none(people), vulnerable: vulnerable === "1", hazard, priority, depth, where, safe: safe === "1", update: Number(update), hops: Number(hops) } as Sos;
    assert.equal(toHex(encodeSos(s)), hex);
  }
});
test("one SOS through many phones and in three ways is one case with six people", () => {
  const { desk, items } = setup();
  assert.equal(desk.take(send({ hops: 2 }), "bluetooth", "aa").result, "new");
  assert.equal(desk.take(send({ hops: 1 }), "bluetooth", "bb").result, "known");
  assert.equal(desk.take(send({ hops: 3 }), "internet", "cc").result, "known");
  assert.equal(desk.take(send(), "sms").result, "known");
  const [i, ...more] = items();
  assert.equal(more.length, 0);
  assert.equal(i.outstanding, 6);
  assert.deepEqual(i.sos!.ways, ["bluetooth", "internet", "sms"]);
  assert.equal(i.sos!.hops, 0);
  assert.equal(i.report.channel, "relay"); assert.equal(i.report.region, "hyderabad"); assert.equal(i.report.clientReportId, receipt(base));
  assert.equal(i.report.landmark, "Near Moosa Nagar · C3D4");
  assert.equal(i.resident!.grade, 3);
});
test("a late SOS says when it was written", () => {
  const { desk, items, later } = setup(), b = send(); later(50 * 60_000);
  desk.take(b, "bluetooth");
  assert.equal(items()[0].sos!.writtenAt, new Date(T).toISOString());
  assert.equal(items()[0].receivedAt, new Date(T + 50 * 60_000).toISOString());
  later(30 * 3600_000); assert.equal(desk.take(send({ id: 5 }), "bluetooth").result, "refused");
});
test("details added after pressing SOS update the case, older ones never do, and the first version is kept", () => {
  const { desk, items, store } = setup();
  desk.take(send({ people: null, depth: "unknown", where: "unknown", update: 0 }), "bluetooth");
  assert.equal(items()[0].outstanding, null);
  assert.equal(desk.take(send({ update: 2 }), "bluetooth").result, "updated");
  assert.equal(desk.take(send({ people: 3, update: 1 }), "bluetooth").result, "known");
  const [i] = items();
  assert.equal(i.outstanding, 6); assert.equal(i.report.depth, "waist"); assert.equal(i.revision, 2); assert.equal(i.events.at(-1)!.actor, "resident");
  const log = store.db.prepare("SELECT snapshot FROM decisions WHERE incident=? ORDER BY revision").all(i.id).map((r) => JSON.parse(String(r.snapshot)).report.people);
  assert.deepEqual(log, [null, 6]);
});
test("\"we are safe\" never closes a case by itself", () => {
  const { desk, items } = setup();
  desk.take(send(), "bluetooth"); desk.take(send({ safe: true, update: 2 }), "bluetooth");
  assert.equal(items()[0].status, "delivered"); assert.equal(items()[0].sos!.safe, true); assert.equal(items()[0].outstanding, 6);
});
test("the desk answers what is in the air: received, then crew sent, then silence", () => {
  const { desk, items, store, later } = setup(), read = () => desk.answers().flatMap((b) => decodeAnswers(b)!);
  desk.take(send(), "bluetooth");
  for (let n = 1; n <= 5; n++) desk.take(send({ id: n }), "bluetooth");
  assert.equal(desk.answers().length, 2); assert.equal(read().length, 6);
  assert.equal(read().find((x) => x.id === base.id)!.answer, "received");
  const i = items().find((x) => x.report.clientReportId === receipt(base))!;
  store.db.prepare("UPDATE incidents SET snapshot=? WHERE id=?").run(JSON.stringify({ ...i, unitId: "boat", status: "assigned" }), i.id);
  assert.equal(read().find((x) => x.id === base.id)!.answer, "sent");
  later(11 * 60_000); assert.equal(desk.answers().length, 0);
});
test("an SOS without a location still arrives, and one from Kochi goes to Kochi", () => {
  const { desk, items } = setup();
  desk.take(send({ point: null, accuracy: null }), "bluetooth"); desk.take(send({ id: 2, point: { lat: 9.95, lng: 76.27 } }), "internet");
  assert.deepEqual(items().map((i) => [i.report.region, i.report.landmark, !!i.report.point]), [["hyderabad", "SOS C3D4", false], ["kochi", "SOS 0002", true]]);
});
test("a report from the website is not mixed up with an SOS", () => {
  const { desk, store, items } = setup();
  store.insert("someone", practiceReport({ clientReportId: receipt(base), region: "hyderabad", hazard: "flood", channel: "app", details: "x", priority: "urgent", people: 2 }));
  assert.equal(desk.take(send(), "bluetooth").result, "new"); assert.equal(items().length, 2);
});

test("an SOS sent as a text message is the same case, and the answers are in words the app reads", () => {
  const { store, desk, items } = setup();
  desk.take(send(), "bluetooth", "a");
  const first = desk.bySms(smsOf({ ...base, update: base.update }), "sender")!;
  assert.equal(items().length, 1);
  assert.equal(first.incident, items()[0].id);
  assert.match(first.answer, /^PEHARA OK A1B2C3D4 1\. The desk has your SOS\.$/);
  assert.deepEqual(items()[0].sos!.ways, ["bluetooth", "sms"]);
  assert.equal(desk.bySms("PEHARA SOS " + "A".repeat(27) + " 6 people", "sender"), null);
  assert.equal(desk.bySms("Six people on a roof, please help", "sender"), null);
  assert.equal(desk.newsBySms("nobody"), null);
  assert.match(desk.newsBySms(first.incident)!, /^PEHARA OK A1B2C3D4 1/);
  // A phone with the first version of the app understands only the old name, so it is answered with that.
  const old = desk.bySms(smsOf(base).replace("PEHARA", "KAVACH"), "sender")!; // old name
  assert.equal(items().length, 1);
  assert.match(old.answer, /^KAVACH OK A1B2C3D4 1\./); // old name
  assert.match(desk.newsBySms(first.incident)!, /^KAVACH OK A1B2C3D4 1/); // old name
  store.db.close();
});
test("one address can bring a whole street: known calls always get an answer, only a flood of new ones waits", async () => {
  const { desk, items, later } = setup(), app = express().use(desk.router), server = app.listen(0);
  try {
    const url = "http://127.0.0.1:" + (server.address() as { port: number }).port + "/api/v1/resident/sos";
    const bring = (ids: number[]) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ packets: ids.map((id) => toHex(send({ id }))) }) });
    const ids = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
    for (let i = 0; i < 12; i++) assert.equal((await bring(ids(1 + i * 50, 50))).status, 200);
    assert.equal(items().length, 600);
    const late = await bring([9001]);
    assert.equal(late.status, 429);
    assert.ok(Number(late.headers.get("retry-after")) > 0);
    for (let i = 0; i < 300; i++) if (i % 50 === 0) assert.equal((await bring(ids(1 + i, 50))).status, 200);
    later(61_000);
    assert.equal((await bring([9001])).status, 200);
  } finally { server.close(); }
});

test("a phone that calls again after the rescue is a new, critical case that points to the first one", () => {
  const { store, desk, items } = setup(), first = 0x0abc36c4, again = ((1 << 28) | first) >>> 0;
  desk.take(send({ id: first, depth: "ankle", vulnerable: false }), "bluetooth", "a");
  const i = items()[0], done = { ...i, status: "rescued", rescued: 6, outstanding: 0, revision: i.revision + 1 };
  store.db.prepare("UPDATE incidents SET revision=?,snapshot=? WHERE id=?").run(done.revision, JSON.stringify(done), i.id);
  assert.equal(desk.answer(first), "safe");
  const r = desk.take(send({ id: again, depth: "ankle", vulnerable: false }), "bluetooth", "a"), next = items().find((x) => x.id !== i.id)!;
  assert.equal(r.result, "new"); assert.equal(r.answer, "received");
  assert.equal(next.sos!.again, i.id); assert.equal(next.sos!.code, i.sos!.code, "they read out the same code");
  assert.equal(next.report.priority, "critical"); assert.match(next.report.details, /^Still there after the rescue/);
  // Any other phone with such a number is simply a new call.
  desk.take(send({ id: 0x70001234 }), "bluetooth", "b"); assert.equal(items().at(-1)!.sos!.again, undefined);
});

test("a voice message arrives in pieces, in any order, with gaps and repeats, and is heard once", async () => {
  const { desk, store } = setup(), call: Sos = { ...base, id: 0x1234abcd }, sound = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(1996, 7)]);
  const all = Array.from({ length: 10 }, (_, index) => encodePiece({ id: call.id, take: 0, total: 10, index, sound: sound.subarray(index * 200, index * 200 + 200) }));
  assert.equal(all[0].length, 211); assert.deepEqual(Buffer.from(decodePiece(all[3])!.sound), sound.subarray(600, 800));
  const broken = all[2].slice(); broken[50] ^= 1; assert.equal(desk.piece(broken), null); assert.equal(desk.piece(encodeSos(call)), null);
  for (const i of [3, 1, 3, 9, 0, 2]) assert.equal(desk.piece(all[i])!.done, false);
  for (const i of [4, 5, 6, 7, 8]) desk.piece(all[i]);
  assert.equal(desk.find(call.id), null, "The pieces wait for their SOS");
  desk.take(encodeSos(call), "bluetooth", "a");
  assert.deepEqual([desk.piece(all[5])!.first, desk.piece(all[6])!.first], [true, false]);
  const item = desk.find(call.id)!, row = store.db.prepare("SELECT mime,clip FROM resident_audio WHERE incident=?").get(item.id)!;
  assert.deepEqual([row.mime, Buffer.compare(Buffer.from(row.clip as Uint8Array), sound)], ["audio/ogg", 0]);
  assert.deepEqual([item.sos!.voice!.way, item.sos!.voice!.take, item.resident!.recording, item.status, item.revision], ["bluetooth", 0, true, "delivered", 2]);
  assert.ok(desk.hex().some((h) => h.startsWith("4b221234abcd00")), "The phone is told");
  assert.equal(desk.voice(call.id, 0, sound, "internet"), "known"); assert.equal(desk.voice(call.id, 1, Buffer.concat([sound, sound]), "internet"), "kept");
  assert.equal(desk.voice(call.id, 2, Buffer.alloc(500), "internet"), "refused"); assert.equal(desk.voice(99, 0, sound, "internet"), "refused");
  desk.take(encodeSos({ ...call, update: 1, people: 3 }), "bluetooth", "a"); assert.equal(desk.find(call.id)!.sos!.voice!.take, 1, "Later details keep the voice");
});

test("the app's wish for a call is read, and nothing else is taken for one", () => {
  assert.equal(decodeWish(send()), null); assert.equal(decodeWish(encodeAnswers([{ id: 5, answer: "sent" }])), null);
  assert.equal(decodeWish(fromHex("4b3312345678000000000000000000000000fb3a")), 0x12345678); const broken = fromHex("4b3312345678000000000000000000000000fb3a"); broken[4] ^= 1; assert.equal(decodeWish(broken), null);
});
