import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connections, probe, PHONE_SILENT, type Sources } from "../src/connections.ts";
import { pehara } from "../src/pehara.ts";
import { listen } from "./helpers/app.ts";
// @ts-expect-error a plain browser module
import { ago, moved, verdict } from "../public/connections.js";

const now = Date.UTC(2026, 11, 27, 6), MINUTE = 60_000;
function desk(t: { after(run: () => void): void }) {
  const dir = mkdtempSync(join(tmpdir(), "pehara-wired-")), app = pehara({ file: join(dir, "a.sqlite"), key: join(dir, "a.key") });
  t.after(() => { app.locals.incidents.db.close(); rmSync(dir, { recursive: true, force: true }); });
  return app;
}

test("each connection says what really happened, and silence is not called connected", (t) => {
  const app = desk(t), of = (s: Sources) => Object.fromEntries(connections(app.locals.incidents, () => s, () => now).rows().map((r) => [r.id, r]));
  const sms = (phone: number, more = {}) => of({ lines: () => [{ via: "sms", state: "on", note: "", seen: now - 5000, phone, ...more }] }).sms;
  assert.deepEqual([sms(now - 4 * MINUTE).state, sms(now - 4 * MINUTE).note], ["on", "The SMS phone is online"]);
  assert.deepEqual([sms(now - PHONE_SILENT - 10 * MINUTE).state, sms(now - PHONE_SILENT - 10 * MINUTE).note], ["down", "The SMS phone was last online 60 min ago"], "the service answers, but nobody would get a text");
  assert.equal(sms(now, { note: "Replies are waiting. Open SMS Gate on the phone" }).note, "Replies are waiting. Open SMS Gate on the phone");
  const none = of({ server: true });
  assert.deepEqual([none.sms.state, none.call.state, none.social.state, none.gemini.state, none.relay.note], ["off", "off", "off", "off", "Phones with internet pass it on"]);
  const data = of({ feeds: () => ({ feeds: { weather: { status: "cached", received: now - 9 * 3600_000 }, quakes: { status: "unavailable" } }, storms: null }), river: () => ({ gauge: [{ at: now - 40 * 3600_000, m: 1.22 }], lakes: null, seen: { gauge: now, lakes: null } }) });
  assert.deepEqual([data.weather.state, data.quakes.state, data.storms.state, data.gauge.state, data.lakes.state], ["wait", "down", "wait", "wait", "wait"], "an old reading is not live");
  assert.doesNotMatch(JSON.stringify([none, data]), /\+91|http|token|secret/i);
});

test("one sentence sums it up, and a line that is switched off is not called connected", () => {
  const row = (id: string, state: string, group = "people") => ({ id, name: id.toUpperCase(), state, group, seen: 5, last: 5 });
  const all = [row("sms", "on"), row("call", "on"), row("gauge", "on", "data"), row("relay", "off"), row("gemma", "off", "minds")];
  assert.deepEqual(verdict(all), { level: 0, on: 3, of: 3, text: "Everything is connected" }, "two of them may be off on purpose");
  assert.deepEqual(verdict([row("sms", "off"), ...all.slice(1)]), { level: 1, on: 2, of: 3, text: "SMS is switched off" });
  assert.deepEqual(verdict([row("sms", "off"), row("call", "off"), ...all.slice(2)]).text, "2 connections are switched off");
  assert.deepEqual(verdict([row("sms", "down"), row("call", "off"), ...all.slice(2)]), { level: 2, on: 1, of: 3, text: "SMS is not connected" }, "a fault comes before a switch");
  assert.equal(verdict([...all, row("quakes", "down", "data")]).level, 1);
  const before = new Map(all.map((r) => [r.id, r]));
  assert.deepEqual(moved(all, before), [], "no light runs along a line where nothing happened");
  assert.deepEqual(moved([{ ...all[0], last: 9 }, { ...all[2], last: 9 }, { ...all[3], last: 9 }], before), [{ id: "sms", news: true }, { id: "gauge", news: false }]);
  assert.deepEqual([ago(0, now), ago(now - 3000, now), ago(now - 40_000, now), ago(now - 26 * MINUTE, now), ago(now - 72 * 3600_000, now)], ["", "just now", "40 s ago", "26 min ago", "3 days ago"]);
});

test("a service is asked now and then, and its answer decides", async () => {
  let at = now, asked = 0, answer: () => Promise<boolean> = async () => true;
  const p = probe(async () => { asked++; return answer(); }, 1000, { off: "", on: "yes", down: "no" }, () => at), next = async () => { p.state(); await new Promise((done) => setTimeout(done, 5)); return p.state(); };
  assert.deepEqual([(await next()).state, (await next()).note, asked], ["on", "yes", 1]);
  at += 1500; answer = async () => { throw Error("gone"); };
  assert.deepEqual([(await next()).state, asked], ["down", 2]);
  assert.equal(probe(null, 1, { off: "No key", on: "", down: "" }).state().note, "No key");
});

test("only officers see the connections, and open phones are counted without a trace", async (t) => {
  const app = desk(t), base = await listen(app), session = "ab".repeat(16);
  const get = (path: string, headers: Record<string, string> = {}, body?: object) => fetch(base + path, { method: body ? "POST" : "GET", body: body && JSON.stringify(body), headers: { "content-type": "application/json", "x-session-id": session, ...headers } });
  assert.equal((await get("/api/command/connections")).status, 401);
  for (const phone of ["1", "2", "2"]) await get("/api/v1/alerts", { "x-session-id": phone.repeat(32) });
  const { token } = await (await get("/api/practice/open", {}, {})).json(), rows = (await (await get("/api/command/connections", { authorization: "Bearer " + token })).json()).rows as { id: string; note: string; last: number | null }[];
  assert.equal(rows.find((r) => r.id === "app")!.note, "2 phones open now");
  assert.ok(!JSON.stringify(rows).includes("2".repeat(32)));
});
