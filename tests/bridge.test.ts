import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import express from "express";
import { decodeWarning, encodeWarning } from "../src/alert-packet.ts";
import { bridge } from "../src/bridge.ts";
import { sosDesk } from "../src/sos-desk.ts";
import { commandDatabase, SqliteIncidents } from "../src/shared/sqlite-incidents.ts";
import { decodeAnswers, encodePiece, encodeSos, fromHex } from "../src/sos-packet.ts";
import { encodeWho } from "../src/sos-who.ts";

/** A server as the app sees it, and a laptop that listens for it. */
async function pair(t: TestContext) {
  const store = new SqliteIncidents(commandDatabase(":memory:"), () => undefined), desk = sosDesk(store, { cities: [{ id: "hyderabad", center: { lat: 17.385, lng: 78.4867 } }], places: () => [] });
  const state = { down: false, alerts: [] as object[], calls: [] as number[], posts: 0 }, app = express();
  app.use((req, res, next) => { if (state.down) return void res.status(502).end(); if (req.path === "/api/v1/resident/sos") state.posts++; next(); });
  app.get("/api/v1/alerts", (req, res) => { assert.equal(req.query.in, "app"); res.json({ now: Date.now(), alerts: state.alerts }); });
  app.post("/api/v1/resident/call", express.json(), (req, res) => { state.calls.push(req.body.wish); res.json({}); });
  app.use(desk.router);
  const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
  const said: string[] = [], b = bridge("http://127.0.0.1:" + (server.address() as AddressInfo).port, { log: (x) => void said.push(x), every: 60 });
  t.after(() => { b.close(); server.closeAllConnections(); server.close(); });
  const until = async (ok: () => unknown, what: string) => { for (let i = 0; i < 160; i++) { if (ok()) return; await delay(25); } assert.fail(what); };
  const call = (id: number, more = {}) => encodeSos({ id, writtenAt: Date.now(), point: { lat: 17.3797, lng: 78.4947 }, accuracy: 8, people: 4, vulnerable: false, hazard: "flood", depth: "waist", where: "roof", safe: false, update: 0, hops: 1, ...more });
  const answer = (id: number) => b.sos.hex().flatMap((h) => decodeAnswers(fromHex(h)) ?? []).find((a) => a.id === id)?.answer;
  return { store, desk, state, b, said, until, call, answer };
}

test("a call heard by Bluetooth reaches the server with its name, and the answer goes back into the air", async (t) => {
  const { desk, b, until, call, answer, state } = await pair(t), [one, two] = encodeWho(5, { name: "Ravi Kumar", age: 34, needs: ["walk"] });
  assert.equal(b.sos.take(call(5), "bluetooth").result, "new"); assert.ok(b.sos.who(one)); b.sos.who(two);
  await until(() => desk.find(5)?.sos?.who?.name === "Ravi Kumar", "the name is on the server");
  assert.deepEqual([desk.find(5)!.sos!.ways, desk.find(5)!.sos!.hops], [["bluetooth"], 1], "the server knows how it was heard");
  await until(() => answer(5) === "received", "the phone hears that the desk has it");
  for (let i = 0; i < 30; i++) b.sos.take(call(5), "bluetooth");
  const before = state.posts; await delay(300); assert.ok(state.posts - before <= 1, "the same call is not sent again and again");
  assert.equal(b.sos.take(call(5, { update: 1, people: 6 }), "bluetooth").result, "updated");
  await until(() => desk.find(5)!.report.people === 6, "a change follows");
  assert.equal(b.sos.take(new Uint8Array(20), "bluetooth").result, "refused");
});
test("what was heard while the server was away is sent when it is back", async (t) => {
  const { desk, b, until, call, state, said } = await pair(t); state.down = true;
  b.sos.take(call(7), "bluetooth"); await until(() => said.some((x) => /does not answer/.test(x)), "it says so once"); await delay(200);
  assert.equal(said.filter((x) => /does not answer/.test(x)).length, 1); assert.equal(desk.find(7), null);
  state.down = false; await until(() => desk.find(7), "nothing is lost");
});
test("a voice message is put together here and sent in one piece", async (t) => {
  const { desk, store, b, until, call } = await pair(t), sound = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(500, 7)]), pieces = [0, 1, 2].map((n) => encodePiece({ id: 9, take: 0, total: 3, index: n, sound: sound.subarray(n * 200, (n + 1) * 200) }));
  assert.equal(b.sos.piece(pieces[2])!.have, 1); b.sos.piece(pieces[0]); // the pieces may come before the call itself
  assert.equal(b.sos.piece(pieces[1])!.first, true); b.sos.take(call(9), "bluetooth");
  await until(() => desk.find(9)?.sos?.voice, "the recording is on the server");
  assert.deepEqual(Buffer.from(store.db.prepare("SELECT clip FROM resident_audio").get()!.clip as Uint8Array), sound);
  await until(() => b.sos.piece(pieces[0])!.done, "the phone may stop");
});
test("warnings of the server go out by Bluetooth, and a wish for a call rings once", async (t) => {
  const { b, state, until } = await pair(t), w = { id: 77, hazard: "flood", level: 2, center: { lat: 17.3753, lng: 78.4983 }, km: 3.5, place: "Moosa Nagar", value: 6.4, test: true, sentAt: 1, until: Date.now() + 3600_000, update: 0 };
  state.alerts = [w]; const again = bridge("http://127.0.0.1:1", { log() {}, every: 9e6 }); t.after(() => again.close());
  await until(() => { void b.work(); return b.alerts.hex().length; }, "the warning is in the air");
  const sent = decodeWarning(fromHex(b.alerts.hex()[0]))!; assert.deepEqual([sent.id, sent.level, sent.hops, sent.km], [77, 2, 0, 3.5]);
  assert.equal(b.alerts.echo(Buffer.from(encodeWarning({ ...sent, hops: 1 })).toString("hex")), true);
  b.callMe(12); b.callMe(12); await until(() => state.calls.length, "it rings"); await delay(100); assert.deepEqual(state.calls, [12]);
});
