import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { type Danger, decodeWarning, encodeWarning, type Warning } from "../src/alert-packet.ts";
import { mobileAccess } from "../src/mobile-access.ts";
import { pehara } from "../src/pehara.ts";
import { decodeSos, decodeWish, fromHex, toHex } from "../src/sos-packet.ts";

Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });
const session = (c: string) => c.repeat(48);
async function desk(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "pehara-alerts-")), at = { now: Date.UTC(2026, 11, 27, 3) }, app = pehara({ file: join(dir, "desk.sqlite"), key: join(dir, "key"), clock: () => at.now });
  const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
  const port = (server.address() as AddressInfo).port, base = "http://127.0.0.1:" + port;
  t.after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); app.locals.incidents.db.close(); rmSync(dir, { recursive: true, force: true }); });
  const call = async (path: string, body?: unknown, headers: Record<string, string> = {}) => { const r = await fetch(base + "/api/" + path, { method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined, headers: { "content-type": "application/json", "x-session-id": session("a"), ...headers } }); return { status: r.status, body: await r.json().catch(() => null) as any }; };
  const { body: { token } } = await call("practice/open", {});
  return { app, at, base, call, officer: (path: string, body?: unknown) => call("command/" + path, body, { authorization: "Bearer " + token }) };
}
const flood = { hazard: "flood", level: 2, center: { lat: 17.3753, lng: 78.4983 }, km: 3.5, place: "Moosa Nagar and Chaderghat", value: 6.4, test: false, hours: 6 };

test("a warning is the same 20 bytes on the desk and in the app", () => {
  for (const line of readFileSync(new URL("../data/alert-vectors.txt", import.meta.url), "utf8").split("\n").filter((l) => l && !l.startsWith("#"))) {
    const [hex, now, id, until, lat, lng, km, hazard, level, tested, value, hops, update] = line.split("|");
    const w: Warning = { id: +id, until: +until, center: { lat: +lat, lng: +lng }, km: +km, hazard: hazard as Danger, level: +level as Warning["level"], test: tested === "1", value: value ? +value : null, hops: +hops, update: +update };
    assert.deepEqual(decodeWarning(fromHex(hex), +now), w);
    assert.equal(toHex(encodeWarning(w)), hex);
    assert.equal(hex.length, 40);
    assert.equal(decodeSos(fromHex(hex)), null, "an older app does not take it for a call for help");
    assert.equal(decodeWish(fromHex(hex)), null);
    const broken = fromHex(hex); broken[14] ^= 1;
    assert.equal(decodeWarning(broken, +now), null);
    const further = fromHex(hex); further[17] = (further[17] & 15) | 0x90; // phones on the way only change the number of phones
    assert.equal(decodeWarning(further, +now)?.hops, 9);
  }
});

test("only an officer can warn, and every phone can read it", async (t) => {
  const d = await desk(t);
  assert.deepEqual((await d.call("v1/alerts")).body.alerts, []);
  assert.ok([401, 403].includes((await d.call("command/warnings", flood)).status), "nobody else can send one");
  assert.equal((await d.officer("warnings", { ...flood, km: 9000 })).status, 400);
  const sent = (await d.officer("warnings", flood)).body;
  assert.equal(sent.level, 2);
  const [a] = (await d.call("v1/alerts")).body.alerts;
  assert.deepEqual([a.hazard, a.place, a.km, a.until - d.at.now], ["flood", "Moosa Nagar and Chaderghat", 3.5, 6 * 3600_000]);
  for (const who of ["b", "b", "c"]) await d.call("v1/alerts", undefined, { "x-session-id": session(who) });
  assert.equal((await d.call("v1/alerts?in=app", undefined, { "x-session-id": session("9") })).body.alerts.length, 1, "the page inside the app gets it, and is not a phone of its own");
  const { app: { locals: { alerts } } } = d;
  const [hex] = alerts.hex();
  assert.equal(decodeWarning(fromHex(hex), d.at.now)?.id, sent.id);
  const passed = fromHex(hex); passed[17] |= 0x10;
  assert.equal(alerts.echo(hex), true);
  assert.equal((await d.officer("warnings")).body.warnings[0].phones.nearby, false, "our own broadcast proves nothing");
  assert.equal(alerts.echo(toHex(passed)), true);
  for (let i = 0; i < 20; i++) alerts.echo(toHex(passed)); // the same phone under twenty addresses
  assert.equal(alerts.echo("4b11"), false);
  assert.deepEqual((await d.officer("warnings")).body.warnings[0].phones, { online: 3, nearby: true });
});

test("a change keeps its number, an end is still said for an hour, and time ends it by itself", async (t) => {
  const d = await desk(t), first = (await d.officer("warnings", flood)).body, next = (await d.officer("warnings", { ...flood, level: 1, km: 5 })).body;
  assert.deepEqual([next.id, next.update, next.level], [first.id, 1, 1]);
  const trial = (await d.officer("warnings", { ...flood, test: true })).body;
  assert.notEqual(trial.id, first.id, "a test never replaces a real warning");
  const over = (await d.officer("warnings/" + first.id + "/end", {})).body;
  assert.deepEqual([over.level, over.update], [0, 2]);
  assert.equal((await d.call("v1/alerts")).body.alerts.length, 2);
  d.at.now += 61 * 60_000;
  assert.deepEqual((await d.call("v1/alerts")).body.alerts.map((a: { id: number }) => a.id), [trial.id]);
  d.at.now += 6 * 3600_000;
  assert.deepEqual([(await d.call("v1/alerts")).body.alerts, d.app.locals.alerts.hex()], [[], []]);
  assert.equal((await d.officer("warnings/" + trial.id + "/end", {})).status, 404);
});

test("the entrance for phones gives warnings and public readings, and nothing of the desk", async (t) => {
  const d = await desk(t), origin = "http://127.0.0.1:41999", phones = mobileAccess(d.app, origin, async () => "none").app.listen(0, "127.0.0.1");
  await new Promise((r) => phones.once("listening", r));
  t.after(() => { phones.closeAllConnections(); phones.close(); });
  const { request } = await import("node:http"), get = (path: string, method = "GET") => new Promise<number>((done, fail) => request({ host: "127.0.0.1", port: (phones.address() as AddressInfo).port, path, method, headers: { host: "127.0.0.1:41999", "x-session-id": session("d") } }, (r) => { r.resume(); done(r.statusCode!); }).on("error", fail).end());
  assert.equal(await get("/api/v1/alerts"), 200);
  assert.equal(await get("/api/v1/sky"), 200);
  for (const path of ["/danger-view.js", "/danger.js", "/city-maps.js", "/scenery.js", "/danger-view.css", "/geo/ground-hyderabad.json", "/geo/sky/india.webp"]) assert.equal(await get(path), 200, path);
  for (const path of ["/api/command", "/api/command/warnings", "/command.js", "/warn-phones.js", "/api/v1/seismograph"]) assert.equal(await get(path), 404, path);
  assert.equal(await get("/api/command/warnings", "POST"), 404);
});

test("the map page loads only files that work without internet", () => {
  const read = (f: string) => readFileSync(new URL("../public/" + f, import.meta.url), "utf8"), kept = read("resident-sw.js"), seen = new Set<string>(), open = ["resident.js"];
  while (open.length) { const f = open.pop()!; if (seen.has(f)) continue; seen.add(f); assert.match(kept, new RegExp("\\b" + f.replace(/[.]/g, "\\.") + "\\b"), f + " is missing in the offline bundle"); for (const [, n] of read(f).matchAll(/from "\.\/([\w/-]+\.js)"/g)) open.push(f.includes("/") ? f.slice(0, f.lastIndexOf("/") + 1) + n : n); }
});

test("nobody is called safe without a place, and the nearest edge counts", async () => {
  const at = new URL("../public/danger.js", import.meta.url).href, { verdict, placed, steps } = await import(at), warn = new URL("../public/warn-phones.js", import.meta.url).href;
  const w = { ...flood, id: 1, until: 0, update: 0 }, inside = { lat: 17.376, lng: 78.499 }, far = { lat: 17.45585, lng: 78.66667 };
  assert.equal(verdict([w], null).ask, true);
  assert.doesNotMatch(verdict([w], null).title, /safe|outside/i);
  assert.equal(verdict([w], inside).inside, true);
  assert.match(verdict([w], far).title, /outside/);
  assert.ok(Math.abs(placed(w, far).km - 16.6) < 0.6);
  assert.equal(verdict([{ ...w, level: 0 }], inside).level, 0);
  for (const hazard of ["flood", "cyclone", "earthquake", "landslide"]) for (const level of [1, 2]) assert.ok(steps[hazard][level].length >= 3);
  const { kmOf, stepOf, reachedText } = await import(warn);
  for (const km of [0.5, 3.5, 45, 300]) assert.ok(Math.abs(kmOf(stepOf(km)) - km) / km < 0.05, km + "");
  assert.equal(reachedText({ online: 2, nearby: true }), "2 phones by internet, phones pass it on by Bluetooth");
});
