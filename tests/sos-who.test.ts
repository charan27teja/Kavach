import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, type TestContext } from "node:test";
import express from "express";
import type { AddressInfo } from "node:net";
import { sosDesk } from "../src/sos-desk.ts";
import { commandDatabase, SqliteIncidents } from "../src/shared/sqlite-incidents.ts";
import { encodeSos, fromHex, smsOf, toHex } from "../src/sos-packet.ts";
import { cleanName, decodeWhoPart, encodeWho, readWho, type Need, type Who, whoOfSms } from "../src/sos-who.ts";

const T = Date.UTC(2026, 11, 27, 3), ravi: Who = { name: "Ravi Kumar", age: 34, needs: ["walk", "medicine"] };
function desk(t: TestContext) {
  const store = new SqliteIncidents(commandDatabase(":memory:"), () => undefined); t.after(() => store.db.close());
  const d = sosDesk(store, { cities: [{ id: "hyderabad", center: { lat: 17.385, lng: 78.4867 } }], places: () => [{ name: "Moosa Nagar", point: { lat: 17.3792, lng: 78.4951 } }], beside: (_c, p) => p.lng > 78.6 ? "Near Yamnampet" : null, clock: () => T });
  return { store, d, call: (id: number, more = {}) => encodeSos({ id, writtenAt: T, point: { lat: 17.3797, lng: 78.4947 }, accuracy: 8, people: 4, vulnerable: false, hazard: "flood", depth: "waist", where: "roof", safe: false, update: 0, hops: 0, ...more }) };
}

test("a name in any script survives its packets, and the app writes the same bytes", () => {
  for (const line of readFileSync(new URL("../data/who-vectors.txt", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#"))) {
    const [id, edition, name, age, needs, packets] = line.split("|"), who: Who = { name: name || null, age: age ? +age : null, needs: (needs ? needs.split(",") : []) as Need[] }, parts = packets.split(" ").map((h) => decodeWhoPart(fromHex(h))!);
    assert.deepEqual(encodeWho(+id, who, +edition).map(toHex), packets.split(" "));
    assert.ok(parts.length <= 4 && parts.every((p) => p.id === +id && p.edition === +edition && p.total === parts.length));
    const back = readWho(parts.map((p) => p.text))!;
    assert.deepEqual([back.age, back.needs], [who.age, who.needs]);
    assert.ok(!name || name.startsWith(back.name!), back.name + ""); // a very long one is cut at a whole letter
  }
  const broken = encodeWho(5, ravi)[0]; broken[9] ^= 1;
  assert.equal(decodeWhoPart(broken), null);
  assert.deepEqual(encodeWho(5, { name: null, age: null, needs: [] }), [], "nothing known, nothing sent");
});
test("a name is only a name", () => {
  assert.equal(cleanName("  <b>Ravi</b>  Kumar 98480 "), "bRavib Kumar");
  assert.equal(cleanName("http://x.example"), "httpx.example");
  assert.equal(cleanName("12345 !!"), null);
  assert.equal(cleanName("लक्ष्मी देवी"), "लक्ष्मी देवी");
});
test("the parts come in any order, before or after the SOS, and count once", (t) => {
  const { d, call } = desk(t), [a, b] = encodeWho(5, ravi);
  assert.ok(b, "two parts");
  assert.equal(d.who(b), true);
  assert.equal(d.find(5), null);
  d.take(call(5), "bluetooth", "x");
  assert.equal(d.find(5)!.sos!.who, undefined, "one part is not a name");
  d.who(a); d.who(a); d.who(b);
  const i = d.find(5)!;
  assert.deepEqual({ name: i.sos!.who!.name, age: i.sos!.who!.age, needs: i.sos!.who!.needs }, ravi);
  assert.equal(i.revision, i.events.length ? i.events.at(-1)!.revision : i.revision);
  assert.doesNotMatch(i.report.details + i.report.landmark, /Ravi/, "the text that a model may read never holds the name");
  assert.equal(d.who(call(5)), false);
});
test("a corrected name wins, and an older one that is still in the air never comes back", (t) => {
  const { d, call } = desk(t); d.take(call(5), "bluetooth");
  for (const p of encodeWho(5, ravi, 15)) d.who(p);
  for (const p of encodeWho(5, { ...ravi, name: "Ravi Teja" }, 0)) d.who(p); // the edition runs in a circle
  for (const p of encodeWho(5, ravi, 15)) d.who(p);
  assert.equal(d.find(5)!.sos!.who!.name, "Ravi Teja");
});
test("the title follows when the location comes later, and names areas outside the close list", (t) => {
  const { d, call } = desk(t); d.take(call(6, { point: null }), "bluetooth");
  assert.match(d.find(6)!.report.landmark!, /^SOS /);
  d.take(call(6, { update: 1 }), "bluetooth"); assert.match(d.find(6)!.report.landmark!, /^Near Moosa Nagar · /);
  d.take(call(7, { point: { lat: 17.4559, lng: 78.6667 } }), "bluetooth"); assert.match(d.find(7)!.report.landmark!, /^Near Yamnampet · /);
});
test("the text message can carry the name, and one without it still works", (t) => {
  assert.deepEqual(whoOfSms("PEHARA SOS x 4 people, roof, name Ravi Kumar (34)"), { name: "Ravi Kumar", age: 34, needs: [] });
  assert.equal(whoOfSms("PEHARA SOS x 4 people, roof"), null);
  const { d } = desk(t), s = { id: 8, writtenAt: T, point: null, accuracy: null, people: 4, vulnerable: false, hazard: "flood" as const, depth: "waist" as const, where: "roof" as const, safe: false, update: 0, hops: 0 };
  assert.ok(d.bySms(smsOf(s) + ", name Ravi Kumar (34)", "k")); assert.equal(d.find(8)!.sos!.who!.name, "Ravi Kumar");
});
test("over the internet the name comes with the SOS, and a number only for an SOS that is known", async (t) => {
  const { d, call } = desk(t), app = express().use(d.router), server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r)); t.after(() => server.close());
  const post = async (path: string, body: unknown) => { const r = await fetch("http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/v1/resident/sos" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return [r.status, await r.json()] as [number, any]; };
  const [, { answers }] = await post("", { packets: [call(9), ...encodeWho(9, ravi)].map(toHex) });
  assert.deepEqual(answers.map((a: { answer: string }) => a.answer), ["received", "none", "none"]);
  assert.equal(d.find(9)!.sos!.who!.name, "Ravi Kumar");
  assert.equal((await post("/phone", { id: "0000000a", number: "+919811122233" }))[0], 404);
  assert.equal((await post("/phone", { id: "00000009", number: "call me" }))[0], 400);
  assert.equal((await post("/phone", { id: "00000009", number: "+919811122233" }))[0], 200);
  assert.equal(d.find(9)!.resident!.phone, "+919811122233");
});
