import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request as plain } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kavach } from "../src/kavach.ts";
import { reportInput } from "../src/shared/contracts.ts";
// @ts-expect-error Browser code has no type file.
import { feet, kavachs, kit, layers, placeModel, priorities, shieldFor, shields, sources, unfit } from "../public/hazards.js";
// @ts-expect-error Browser code has no type file.
import { cities, cityOf } from "../public/command-cities.js";
// @ts-expect-error Browser code has no type file.
import { scene } from "../public/practice.js";
// @ts-expect-error Browser code has no type file.
import { along, length, metres, route } from "../public/command-route.js";

const read = (path: string) => readFileSync(new URL("../public/" + path, import.meta.url), "utf8");
const there = (path: string) => assert.ok(existsSync(new URL("../public/" + path, import.meta.url)), path + " is missing");
const practice = JSON.parse(read("kavach/practice.json")), places = JSON.parse(read("kavach/places.json"));
const scenes = cities.flatMap((city: any) => shields.map((key: string) => ({ city, key, ...scene(city, key, places, practice.cities) })));

test("every large city can wear every Kavach, and the documented ones have their own", () => {
  assert.ok(cities.length >= 50);
  assert.equal(new Set(cities.map((c: any) => c.id)).size, cities.length);
  assert.equal(cityOf("hyderabad").kavach, "jal");
  assert.equal(cityOf("delhi").kavach, "", "nothing is claimed without a documented flood or earthquake");
  assert.equal(cityOf("bhuj").kavach, "bhu");
  assert.equal(cityOf("atlantis"), undefined);
  const drawn = read("kavach/cities/portraits.svg") + read("cities.svg");
  for (const c of cities) {
    assert.ok(["", ...shields].includes(c.kavach), c.id);
    assert.ok(c.center.lat > 8 && c.center.lat < 35 && c.center.lng > 68 && c.center.lng < 97, c.id + " is not in India");
    assert.ok(!c.kavach === !c.why && c.why.length < 80, c.id + " needs one short reason for its shield");
    assert.ok(drawn.includes(`id="${c.id}"`), c.id + " has no landmark");
  }
  assert.deepEqual(["flood", "fire", "earthquake", "landslide"].map(shieldFor), ["jal", undefined, "bhu", undefined]);
});

test("every Kavach has its logo, 3D models and icons", () => {
  for (const key of ["kavach", ...Object.keys(kavachs)]) there(`kavach/marks/${key}.svg`);
  for (const k of Object.values(kavachs) as any[]) for (const name of [...k.tale, k.ride]) there(`kavach/models/large/${name}.webp`);
  const models = [...Object.values(kit).map((k: any) => k.model), ...["shelter", "station", "ground", "hospital"].map(placeModel), "closure", "epicentre"];
  for (const name of models) { there(`kavach/models/${name}.webp`); assert.ok(feet[name], name + " has no foot, so its marker would drift"); }
  assert.equal(new Set(Object.values(priorities).map((p: any) => p.icon)).size, 3, "every level needs its own icon");
  const sprites = read("kavach/glyphs.svg") + read("icons.svg"), code = ["command", "command-map", "command-directory", "command-dash"].map((n) => read(n + ".js")).join("");
  const used = [...code.matchAll(/icon\("(\w+)"/g)].map((m) => m[1]);
  const named = [...Object.values(layers), ...Object.values(priorities), ...Object.values(sources), ...Object.values(kit), ...Object.values(kavachs).map((k: any) => k.map)].map((x: any) => x.icon);
  for (const id of new Set([...used, ...named])) assert.ok(sprites.includes(`id="${id}"`), `icon ${id} is missing`);
});

test("each map names a distinct hazard and gives every legend level its own SVG", () => {
  const icons = read("icons.svg");
  const used = new Set<string>();
  for (const key of shields) {
    const { map } = kavachs[key];
    assert.equal(map.stepIcons.length, map.steps.length, map.name);
    for (const symbol of [map.icon, ...map.stepIcons]) {
      assert.ok(icons.includes(`<symbol id="${symbol}"`), `missing ${symbol}`);
      assert.ok(!used.has(symbol), `duplicate map symbol ${symbol}`);
      used.add(symbol);
    }
  }
});

test("every way a report can come in has its own name and icon", () => {
  assert.deepEqual(Object.keys(sources).sort(), [...reportInput.shape.channel.options].sort());
  assert.equal(new Set(Object.values(sources).map((s: any) => s.icon)).size, Object.keys(sources).length);
  for (const { city, key, reports } of scenes) assert.ok(new Set(reports.map((r: any) => r.report.channel)).size >= 3, city.id + " " + key + " needs reports from several sources");
});

test("a crew that cannot do the job is never offered", () => {
  const boat = { kind: "boat", equipment: "boat", capacity: 8 }, engine = { kind: "team", equipment: "ladder", capacity: 8 }, search = { kind: "team", equipment: "ground", capacity: 8 };
  assert.equal(unfit({ hazard: "other" }, 5, search, false), "");
  assert.equal(unfit({ hazard: "flood" }, 5, engine, false), "Needs a boat");
  assert.equal(unfit({ hazard: "earthquake" }, 5, boat, false), "Needs a ground crew");
  assert.equal(unfit({ hazard: "earthquake" }, 9, engine, false), "Only 8 places");
  assert.equal(unfit({ hazard: "earthquake" }, null, engine, true), "Already out");
});

test("every city has a made-up scene for every Kavach", () => {
  assert.match(practice.note, /Fictional/);
  const names: string[] = [], ids: string[] = [];
  for (const { city, key, reports, crews, places: spots, closures, quakes } of scenes) {
    const at = city.id + " " + key, k = kavachs[key];
    for (const { report, grade } of reports) {
      assert.equal(report.hazard, k.hazard, at);
      assert.equal(report.region, city.id);
      assert.ok(grade >= 0 && grade <= k.map.steps.length, at);
      assert.ok(!/\{n\}|null|undefined/.test(report.details), at + ": " + report.details);
      ids.push(report.clientReportId);
    }
    const now = reports.filter((r: any) => !r.later);
    assert.ok(now.length >= 4 && reports.length > now.length, at + " needs reports now and later");
    assert.ok(now.some((r: any) => !r.report.point), at + ": one report must show how a missing location looks");
    assert.ok(crews.length >= 2 && crews.every((x: any) => crews.length && x.capacity > 0), at);
    for (const { report } of reports) assert.ok(crews.some((x: any) => !unfit(report, report.people, x, false)), at + ": nobody can take " + report.details);
    for (const p of [...reports.map((r: any) => r.report), ...crews, ...spots, ...closures]) if (p.point) assert.ok(metres(p.point, city.center) < 30000, (p.name ?? p.landmark) + " is outside " + city.id);
    assert.equal(quakes?.length ?? 0, key === "bhu" ? 1 : 0, at);
    names.push(...crews.map((x: any) => x.name));
  }
  assert.equal(new Set(names).size, names.length, "crew names are the sign-in, so they must differ");
  assert.equal(new Set(ids).size, ids.length);
});

test("the server and the page make the same scene", async () => {
  const again = await import("../public/practice.js?again" as string);
  for (const { city, key, ...made } of scenes) assert.deepEqual(JSON.parse(JSON.stringify(again.scene(city, key, places, practice.cities))), JSON.parse(JSON.stringify(made)));
});

test("a crew follows the streets, and says so when they do not connect", () => {
  const at = (x: number, y: number) => [77.2 + x / 97700, 28.6 + y / 110574], p = (x: number, y: number) => ({ lng: at(x, y)[0], lat: at(x, y)[1] });
  const streets = [[at(0, 0), at(600, 0)], [at(600, -200), at(600, 500)], [at(0, 900), at(300, 900)]];
  const way = route(streets, p(0, 5), p(600, 500));
  assert.ok(Math.abs(length(way) - 1100) < 60, "around the corner, not across the block");
  assert.ok(way.some((q: any) => metres(q, p(600, 0)) < 40));
  assert.equal(route(streets, p(0, 0), p(0, 900)), null);
  const half = along(way, length(way) / 2);
  assert.ok(Math.abs(length(half.rest) - length(way) / 2) < 1);
});

// ---------- The practice server ----------
const dir = mkdtempSync(join(tmpdir(), "kavach-")), session = "a".repeat(32);
let server: import("node:http").Server, base = "";
before(async () => {
  server = await new Promise((ready) => { const s = kavach({ file: join(dir, "x.sqlite"), key: join(dir, "x.key") }).listen(0, "127.0.0.1", () => ready(s)); });
  base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
});
after(() => { server.closeAllConnections(); server.close(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold the file. */ } });
async function api(path: string, body?: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(base + "/api/" + path, { method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined, headers: { "content-type": "application/json", "x-session-id": session, ...headers } });
  return { status: response.status, data: await response.json() as any };
}

test("the desk opens without a passphrase, only for this computer and this page", async () => {
  assert.equal((await api("practice/open", {}, { origin: "https://example.com" })).status, 403);
  assert.equal((await api("practice/open", {}, { "x-forwarded-for": "203.0.113.9" })).status, 403);
  assert.equal((await api("practice/open", {}, { "x-session-id": "short" })).status, 400);
  assert.equal((await api("practice/open")).status, 405);
  assert.equal((await api("practice/open", { crew: "Nobody" })).status, 404);
  const foreign = await new Promise((done) => plain(base + "/api/practice/open", { method: "POST", headers: { host: "kavach.example", "content-type": "application/json", "x-session-id": session } }, (r) => { r.resume(); done(r.statusCode); }).end("{}"));
  assert.equal(foreign, 403, "another host name must not open it");
  assert.equal((await api("command")).status, 401, "the desk itself still wants a sign-in");
  assert.equal((await api("practice/open", {})).status, 200);
});

test("a desk is filled once for each city and Kavach, and never before somebody opens it", async () => {
  const token = (await api("practice/open", {})).data.token, auth = { authorization: "Bearer " + token }, desk = async () => (await api("command", undefined, auth)).data;
  const of = (id: string, key: string) => scenes.find((s: any) => s.city.id === id && s.key === key), first = (s: any) => s.reports.filter((r: any) => !r.later).length;
  assert.equal((await desk()).incidents.length, 0);
  assert.equal((await api("practice/fill", { city: "atlantis", kavach: "jal" })).status, 400);
  assert.equal((await api("practice/fill", { city: "surat", kavach: "vayu" })).status, 400);
  // A quiet desk has its crews and nothing else. Its reports wait for a test.
  assert.equal((await api("practice/fill", { city: "surat", kavach: "jal", only: "reports" })).status, 400);
  assert.equal((await api("practice/fill", { city: "surat", kavach: "jal", only: "crews" })).data.left, of("surat", "jal").reports.length);
  assert.equal((await desk()).incidents.length, 0);
  assert.equal((await desk()).units.length, of("surat", "jal").crews.length);
  const both = await Promise.all([api("practice/fill", { city: "surat", kavach: "jal" }), api("practice/fill", { city: "surat", kavach: "jal" })]);
  assert.deepEqual(both.map((r) => r.status), [200, 200]);
  const flood = of("surat", "jal"), quake = of("surat", "bhu");
  let now = await desk();
  assert.equal(now.incidents.length, first(flood));
  assert.deepEqual(now.units.map((u: any) => u.name).sort(), flood.crews.map((c: any) => c.name).sort());
  assert.equal((await api("practice/fill", { city: "surat", kavach: "bhu" })).status, 200);
  now = await desk();
  assert.equal(now.incidents.filter((i: any) => i.report.hazard === "flood").length, first(flood), "another Kavach leaves the first one alone");
  assert.equal(now.incidents.filter((i: any) => i.report.hazard === "earthquake").length, first(quake));
  assert.equal((await api("practice/fill", { city: "surat", kavach: "jal", next: true })).data.left, flood.reports.length - first(flood) - 1);
  assert.equal((await desk()).incidents.length, first(flood) + first(quake) + 1);
});

test("a finished test leaves the desk with a record, frees its crews and never takes a resident's report", async () => {
  const auth = { authorization: "Bearer " + (await api("practice/open", {})).data.token }, where = { city: "nagpur", kavach: "jal" };
  const desk = async () => { const d = (await api("command", undefined, auth)).data; return { ...d, incidents: d.incidents.filter((i: any) => i.report.region === "nagpur"), tests: d.tests.filter((t: any) => t.region === "nagpur") }; };
  await api("practice/fill", where);
  const before = await desk(), madeUp = before.incidents.length, trapped = before.incidents.find((i: any) => i.report.point && i.report.people);
  assert.ok(madeUp > 3);
  // A crew is on its way to a made-up report, and a resident's report was joined to it.
  const sent = await api("v1/resident/reports", { report: { clientReportId: crypto.randomUUID(), region: "nagpur", hazard: "flood", channel: "app",
    details: "Practice resident", priority: "critical", people: 3, landmark: "Library", point: { lat: 21.14, lng: 79.08 } }, grade: 3 });
  const unit = before.units.find((u: any) => u.region === "nagpur" && u.capacity >= trapped.report.people);
  const step = async (revision: number, command: object) => api("v1/incidents/" + trapped.id + "/events", { revision, command }, auth);
  assert.equal((await step(1, { action: "acknowledge" })).status, 200);
  assert.equal((await step(2, { action: "dispatch", unitId: unit.id, verifiedPoint: trapped.report.point })).status, 200);
  assert.equal((await api("command/link", { parent: trapped.id, revision: 3, witness: sent.data.id, otherRevision: 1 }, auth)).status, 200);

  const second = { "x-session-id": "e".repeat(32) };
  assert.equal((await api("practice/keep", where, second)).status, 200);
  assert.equal((await api("practice/end", where)).data.ended, false, "another window still runs this test");
  assert.equal((await desk()).incidents.length, madeUp + 1);
  // The resident page learns only which tests run, never who runs them or what was reported.
  const publicly = { "x-session-id": "f".repeat(32) };
  assert.deepEqual((await api("v1/tests/nagpur", undefined, publicly)).data, { exercise: true, running: ["jal"] });
  assert.deepEqual((await api("v1/tests/jaipur", undefined, publicly)).data.running, []);
  assert.equal((await api("v1/tests/atlantis", undefined, publicly)).status, 404);
  assert.equal((await api("practice/leave", {}, second)).status, 200);
  assert.deepEqual((await api("v1/tests/nagpur", undefined, publicly)).data.running, []);
  assert.equal((await api("practice/end", where)).data.ended, true, "the other window closed");

  const after = await desk();
  assert.deepEqual(after.incidents.map((i: any) => i.id), [sent.data.id]);
  assert.equal(after.incidents[0].outstanding, 3);
  assert.equal(after.links.some((l: any) => l.witness === sent.data.id), false, "the resident's report is open again");
  assert.equal(after.tests.length, 1);
  assert.equal(after.tests[0].reports, madeUp);
  assert.equal(after.tests[0].people, before.incidents.reduce((n: number, i: any) => n + (i.report.people ?? 0), 0));
  assert.equal(after.tests[0].items.some((i: any) => i.place === "Library"), false);
  assert.equal((await api("practice/end", where)).data.ended, false, "nothing is left to end");
  // Going live in one window ends the test in every window, until somebody starts a new one.
  const started = Date.now() - 1000;
  assert.equal((await api("practice/fill", { ...where, next: true, since: started }, second)).data.stopped, undefined);
  assert.equal((await api("practice/end", { ...where, all: true })).data.ended, true);
  assert.equal((await api("practice/keep", { ...where, since: started }, second)).data.stopped, true);
  assert.equal((await api("practice/fill", { ...where, next: true, since: started }, second)).data.stopped, true);
  assert.equal((await desk()).incidents.length, 1);
  assert.equal((await api("practice/keep", { ...where, since: Date.now() + 1 }, second)).data.stopped, false);
  await api("practice/leave", {}, second);
  // The same crew and the same scene are ready for the next test.
  const [real] = after.incidents, go = (revision: number, command: object) => api("v1/incidents/" + real.id + "/events", { revision, command }, auth);
  assert.equal((await go(real.revision, { action: "acknowledge" })).status, 200);
  assert.equal((await go(real.revision + 1, { action: "dispatch", unitId: unit.id, verifiedPoint: real.report.point })).status, 200);
  await api("practice/fill", { ...where, next: true });
  assert.equal((await desk()).incidents.length, 2);
  assert.equal((await api("command/archive", { region: "nagpur", hazard: "flood", receipts: [real.report.clientReportId] }, auth)).data.test, null, "a resident's report cannot be archived");
  assert.equal((await api("command/archive", { region: "nagpur", hazard: "flood", receipts: [real.report.clientReportId] })).status, 401);
});

test("residents get their own receipts and the same practice desk receives all five hazards", async () => {
  const html = await (await fetch(base + "/resident")).text();
  assert.match(html, /resident\.js/);
  const staff = { authorization: "Bearer " + (await api("practice/open", {})).data.token };
  const other = { "x-session-id": "c".repeat(32) };
  const desk = async () => (await api("command", undefined, staff)).data.incidents;
  for (const hazard of ["flood","earthquake","cyclone","landslide"]) {
    const report = { clientReportId: crypto.randomUUID(), region: "hyderabad", hazard, channel: "app",
      details: "Practice at the library", priority: "urgent", people: 2 };
    const payload = { report, grade: 2 };
    const created = await api("v1/resident/reports", payload);
    assert.equal(created.status, 201);
    const id = created.data.id;
    const inInbox = async () => (await api("v1/inbox", undefined, staff)).data.sos
      .some((entry: { incidentId: string }) => entry.incidentId === id);
    assert.ok(await inInbox());
    assert.equal((await api("v1/resident/reports", payload)).data.id, id);
    assert.equal((await api("v1/resident/reports", { ...payload, grade: 3 })).status, 409);
    assert.equal((await api("v1/incidents/" + id, undefined, other)).status, 404);
    const endpoint = "v1/resident/" + id + "/changes";
    const point = { lat: 17.37, lng: 78.48 };
    const late = await api(endpoint, { action: "locate", point });
    assert.deepEqual(late.data.resident.addedPoint, point);
    assert.equal(late.data.report.point, undefined);
    assert.equal((await api(endpoint, { action: "remind" })).status, 200);
    assert.equal((await api(endpoint, { action: "remind" })).status, 409);
    const entry = (await desk()).find((i: any) => i.id === id);
    assert.equal(entry.resident.grade, 2);
    assert.ok(entry.resident.remindedAt);
    assert.equal((await api(endpoint, { action: "withdraw" })).status, 200);
    assert.equal(await inInbox(), false, "withdrawn reports stop escalating");
    assert.ok(!(await desk()).some((i: any) => i.id === id));
    assert.equal((await api("v1/incidents/" + id + "/events",
      {revision: entry.revision + 1, command: { action: "acknowledge" }}, staff)).status, 409);
  }
});

test("a voice attachment is saved once and only available to its resident and desk", async () => {
  const report = { clientReportId: crypto.randomUUID(), region: "hyderabad", hazard: "earthquake", channel: "voice",
    details: "Practice observation", priority: "standard", people: null };
  const payload = { report, grade: 1, audio: { mime: "audio/webm", data: "GkXfow==" } };
  assert.equal((await api("v1/resident/reports", {report, grade:1})).status, 400);
  const created = await api("v1/resident/reports", payload);
  assert.equal(created.status, 201);
  assert.equal(created.data.resident.recording, true);
  assert.equal((await api("v1/resident/reports", payload)).data.id, created.data.id);
  const url = base + "/api/v1/resident/" + created.data.id + "/audio";
  const owner = await fetch(url, { headers: { "x-session-id": session } });
  assert.equal(owner.headers.get("content-type"), "audio/webm");
  assert.equal(Buffer.from(await owner.arrayBuffer()).toString("base64"), payload.audio.data);
  const other = { "x-session-id": "d".repeat(32) };
  assert.equal((await fetch(url, { headers: other })).status, 404);
  const auth = "Bearer " + (await api("practice/open", {})).data.token;
  assert.equal((await fetch(url, { headers: { ...other, authorization: auth } })).status, 200);
  assert.equal((await api("v1/resident/reports", { ...payload, audio: { ...payload.audio, data:"YWJj" } })).status,409);
});

test("monitoring is officer-only and all four cards open hazard-specific reports",async()=>{
  assert.equal((await api("command/watch/hyderabad")).status,401);
  const auth = {authorization:"Bearer "+(await api("practice/open",{})).data.token};
  assert.equal((await api("command/watch/unknown",undefined,auth)).status,404);
  const {data}=await api("command/watch/hyderabad",undefined,auth);
  assert.equal(data.history,4);
  assert.deepEqual(data.tracks.map((t:any)=>t.key),["jal","bhu","cyclone","landslide"]);
  for(const kavach of ["jal","bhu","cyclone","landslide"]) {
    const response=await api("practice/fill",{city:"hyderabad",kavach},auth);
    assert.equal(response.status,200,JSON.stringify(response.data));
  }
  const desk=(await api("command",undefined,auth)).data;
  for(const hazard of ["flood","earthquake","cyclone","landslide"]) {
    assert.ok(desk.incidents.some((i:any)=>i.report.region==="hyderabad" && i.report.hazard===hazard),hazard);
  }
  assert.equal((await api("command/replay/hyderabad",undefined,auth)).data.frames.length,4);
});
