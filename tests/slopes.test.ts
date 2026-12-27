import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readSoil, soilMonitor, soilUrl } from "../src/soil.ts";
// @ts-expect-error Browser code has no type file.
import { afterRain, limitAngle, loose, slopeLevel, slopePlan, slopesChecked, slopeState, soilNow, steepGround } from "../public/slopes.js";

const DAY = 864e5, slopes = JSON.parse(readFileSync(new URL("../public/geo/slopes.json", import.meta.url), "utf8")), ids = (p: { steps: { id: string }[] }) => p.steps.map((s) => s.id);
const reply = (wet: Record<string, number>, rain: Record<string, number>) => ({ header: { fill_value: -999 }, properties: { parameter: { GWETTOP: wet, PRECTOTCORR: rain } } });
const now = Date.UTC(2026, 11, 26, 20);

test("the wetness is read day by day, and a day that is not measured yet is left out", () => {
  const list = readSoil(reply({ "20261223": 0.29, "20261222": 0.3, "20261224": -999 }, { "20261223": 0, "20261222": 1.5, "20261224": -999 }), now)!;
  assert.deepEqual(list, [{ at: Date.UTC(2026, 11, 22), wet: 0.3, mm: 1.5 }, { at: Date.UTC(2026, 11, 23), wet: 0.29, mm: 0 }]);
  assert.equal(readSoil(reply({ "20261224": -999 }, { "20261224": -999 }), now), null);
  assert.equal(readSoil({ messages: ["busy"] }, now), null);
  assert.equal(readSoil(reply({ "20261223": 29 }, { "20261223": 0 }), now), null, "a share is never more than 1");
  assert.match(soilUrl(now), /^https:\/\/power\.larc\.nasa\.gov\/.*latitude=17\.4&longitude=78\.45&start=20261111&end=20261226/);
});

test("NASA is asked twice a day at most, and an old answer stays when it does not reply", async () => {
  let at = now, asked = 0, up = true;
  const monitor = soilMonitor((async () => { asked++; return up ? Response.json(reply({ "20261223": 0.29 }, { "20261223": 0 })) : new Response("", { status: 503 }); }) as typeof fetch, () => at);
  assert.equal(monitor.snapshot(), null);
  await monitor.look(); await monitor.look();
  assert.equal(asked, 1);
  at += 13 * 3600_000; up = false;
  await monitor.look(); await monitor.look();
  assert.equal(asked, 2, "no hurry after a failure");
  assert.equal(monitor.snapshot()!.days[0].wet, 0.29);
});

test("the limits fit the days on which slopes and walls came down", () => {
  assert.equal(slopeLevel(0.87, 65.7), 2, "13 October 2020, Bandlaguda");
  assert.equal(slopeLevel(0.81, 23.2), 1, "2 October 2017, the day before Banjara Hills");
  assert.equal(slopeLevel(0.29, 0), 0, "a dry December");
  assert.equal(slopeLevel(0.9, 0), 1, "full ground alone is a reason to look");
  assert.equal(slopeLevel(null, 80), 2, "without a reading of the ground the rain still counts");
});

test("rain fills the ground, and full ground gives way on gentler slopes", () => {
  assert.equal(afterRain(0.4, 0), 0.4);
  assert.ok(Math.abs(afterRain(0.87, 65.7) - 0.97) < 0.015, "as NASA measured it in 2020: " + afterRain(0.87, 65.7));
  assert.ok(afterRain(0.3, 500) <= 1);
  assert.ok(Math.round(limitAngle(0)) === 28 && limitAngle(1) > 14 && limitAngle(1) < 15);
  const counts = [0.29, 0.6, 0.8, 0.97].map((w) => loose(slopes, w).length);
  assert.equal(counts[0], 0, "nothing slides on dry ground");
  assert.ok(counts.every((n, i) => !i || n > counts[i - 1]), counts.join());
  const place = slopes.places[0], area = (deg: number) => steepGround(place, deg).length;
  assert.ok(area(12) > 0 && area(40) === 0);
});

test("the state says what is known, and an old reading is never called calm", () => {
  const soil = (wet: number, days = 3) => ({ days: Array.from({ length: 10 }, (_, i) => ({ at: now - (days + 9 - i) * DAY, wet, mm: 1 })) });
  assert.deepEqual([slopeState(soil(0.29), 0, now).value, slopeState(soil(0.29), 0, now).text, slopeState(soil(0.29), 0, now).level], ["29% wet", "Ground is dry, slopes hold", 0]);
  assert.equal(slopeState(soil(0.87), 66, now).text, "Heavy rain on soaked ground");
  assert.equal(slopeState(soil(0.2), 80, now).text, "Heavy rain is coming");
  assert.equal(slopeState(soil(0.2, 20), null, now).level, null);
  assert.equal(slopeState(null, 0, now), null);
  assert.equal(soilNow(soil(0.5), now).week, 7);
});

test("the plan checks first, and moves families only in danger and only where the ground can slide", () => {
  assert.deepEqual(slopePlan({ level: 0, wet: 0.3, mm: 0, slopes }).steps, []);
  const watch = slopePlan({ level: 1, wet: 0.86, mm: 0, slopes }), danger = slopePlan({ level: 2, wet: 0.87, mm: 66, slopes });
  assert.ok(watch.steps.every((s: { kind: string }) => s.kind !== "clear"));
  assert.equal(danger.steps[0].id, "slope:stop");
  const moved = danger.steps.filter((s: { kind: string }) => s.kind === "clear");
  assert.equal(moved.length, loose(slopes, afterRain(0.87, 66)).length);
  assert.match(moved[0].why, /^Take them to .+, \d+(\.\d)? km away on flat ground\.$/);
  for (const id of ids(danger)) assert.match(id, /^[a-z]+:[a-z0-9-]{1,120}$/, "the desk can keep a tick for it");
  const last = slopes.places.find((p: { name: string }) => moved.at(-1).title.endsWith(p.name)), called = slopePlan({ level: 2, wet: 0.87, mm: 66, slopes, reports: ["a", "b", "b"].map((who) => ({ who, point: last })) });
  assert.ok(ids(called).indexOf(moved.at(-1).id) < ids(danger).indexOf(moved.at(-1).id), "reports move a slope up");
  assert.equal(slopesChecked(called), "2 reports from beside these slopes confirm this.");
});

test("every place on the list is in the city, steep, and has flat ground near by", () => {
  assert.ok(slopes.places.length >= 10 && slopes.houses > 5000);
  for (const p of slopes.places) { assert.ok(p.deg >= 12 && p.houses >= 80 && p.hall.name && p.hall.km < 5, p.name); assert.equal(p.ground.at.length, p.ground.cols * p.ground.rows); }
  assert.deepEqual(slopes.places.map((p: { deg: number }) => p.deg), slopes.places.map((p: { deg: number }) => p.deg).sort((a: number, b: number) => b - a));
  for (const p of slopes.past) assert.match(p.source, /^https:\/\//);
});
