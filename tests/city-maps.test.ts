import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cycloneMonitor, pastStorms, readStorm } from "../src/cyclones.ts";
// @ts-expect-error Browser code has no type file.
import { affected, closest, effect, inside, overall, risk, shapes, testStorm, underWater, useGround, useSlopes, zoneAt } from "../public/city-maps.js";
// @ts-expect-error Browser code has no type file.
import { series } from "../public/live-series.js";
// @ts-expect-error Browser code has no type file.
import { outlook } from "../public/outlook.js";
// @ts-expect-error Browser code has no type file.
import { contour, sample } from "../public/contours.js";
// @ts-expect-error Browser code has no type file.
import { readGrid } from "../public/musi-grid.js";
// @ts-expect-error Browser code has no type file.
import { cityOf } from "../public/command-cities.js";

const H = 36e5, now = Date.now(), city = cityOf("hyderabad"), day = Array.from({ length: 24 }, (_, i) => now + (i + 1) * H);
const quake = (magnitude: number, km: number, hours: number) => ({ point: { lat: 18, lng: 79 }, time: now - hours * H, km, magnitude, place: "Test" });
function feeds({ rain = 0, wind = 8, flow = Array(10).fill(10), events = [] as object[], tracks = [] as object[] } = {}) {
  const grid = { latitude: 17.375, longitude: 78.475 }, rainMm = Array(24).fill(rain / 24), windSeries = Array(24).fill(wind);
  const all = series({ stormBefore: pastStorms.at(-1), storms: { names: [], points: [], tracks, at: now }, around: [{ id: "hyderabad", mm: rain, kmh: wind }, { id: "srinagar", mm: 31.5, kmh: 9 }], feeds: {
    weather: { status: "fresh", provider: "open-meteo", at: now, received: now, data: { grid, times: day, rainMm, windSeries, gusts: windSeries, temperatures: Array(24).fill(25), rainChance: Array(24).fill(5), windKmh: wind, forecastMm: rain } },
    river: { status: "fresh", provider: "glofas", at: now, received: now, data: { grid, dischargeM3s: flow.slice(7), times: flow.map((_: number, i: number) => now + (i - 7) * 24 * H), flow } },
    quakes: { status: "fresh", at: now, received: now, data: { withinKm: 500, events, count: events.length, latest: events[0] ?? null, last: events[0] ?? null } } } });
  return { all, view: outlook(all, now) };
}
const card = (key: string, change: object) => { const { all, view } = feeds(change); return risk(key, all[key], city, view); };

test("each card says how serious the public reading is, and missing data is never called normal", () => {
  assert.deepEqual([card("jal", {}).text, card("cyclone", {}).text, card("landslide", {}).text, card("bhu", {}).text], ["Normal", "Normal", "Normal", "Quiet"]);
  assert.equal(card("landslide", { rain: 30 }).text, "Watch");
  assert.equal(card("landslide", { rain: 90 }).text, "Danger");
  assert.equal(card("cyclone", { wind: 45 }).text, "Watch");
  assert.equal(card("cyclone", { wind: 70 }).text, "Danger");
  assert.equal(card("jal", { flow: [10, 10, 10, 10, 10, 10, 10, 10, 60, 180] }).text, "Danger", "a river that is about to rise fast is not calm because yesterday was the same");
  assert.equal(card("bhu", { events: [quake(2.4, 400, 1), quake(6.4, 60, 5)] }).text, "Strong quake", "a small later one does not hide it");
  const none = series(null), view = outlook(none, now);
  for (const key of ["jal", "bhu", "cyclone", "landslide"]) assert.equal(risk(key, none[key], city, view).level, null, key);
  assert.deepEqual([overall(none, city, view).level, overall(none, city, view).text], [null, "No data"]);
  const bad = feeds({ rain: 90 });
  assert.equal(overall(bad.all, city, bad.view).level, 2);
});

test("real storm tracks are read with their cone and wind zones", async () => {
  const [arnab, murasu] = pastStorms;
  assert.deepEqual([arnab.name, murasu.name, murasu.windKmh], ["Arnab", "Murasu", 157]);
  assert.ok(murasu.cone!.length > 20 && murasu.zones.map((z) => z.kmh).join() === "60,90,120");
  assert.ok(murasu.path.some((p) => p.forecast) && murasu.path.every((p, i) => !i || p.at > murasu.path[i - 1].at));
  const near = closest(murasu, city.center);
  assert.ok(near.km > 20 && near.km < 200, String(near.km));
  assert.equal(readStorm({ eventtype: "TC", eventname: "X-26", iscurrent: true } as any, { features: [] }), null);
  // The feed names an active storm: its track is fetched once for each episode, by number and never by an address from the feed.
  const asked: string[] = [], event = { eventtype: "TC", eventname: "NILAM-26", iscurrent: "true", iso3: "IND", eventid: 77, episodeid: 3, alertlevel: "Red", severitydata: { severity: 120 }, fromdate: "2026-12-26T00:00:00", todate: "2026-12-27T00:00:00", url: { geometry: "https://example.org/bad" } };
  const point = (label: string, lng: number, n: number) => ({ geometry: { type: "Polygon", coordinates: [[[lng - 0.1, 14.9], [lng + 0.1, 14.9], [lng + 0.1, 15.1], [lng - 0.1, 15.1]]] }, properties: { Class: "Point_Polygon_Point_" + n, polygonlabel: label } });
  const monitor = cycloneMonitor((async (url: string) => { asked.push(String(url)); return Response.json(String(url).includes("getgeometry") ? { features: [point("26/12 00:00 UTC", 85, 0), point("26/12 12:00 UTC", 83, 1)] } : { features: [{ geometry: { type: "Point", coordinates: [83, 15] }, properties: event }] }); }) as any);
  await monitor.refresh(); await monitor.refresh();
  assert.deepEqual([monitor.snapshot()!.tracks[0].name, monitor.snapshot()!.tracks[0].path.length], ["Nilam", 2]);
  assert.ok(asked.every((u) => u.startsWith("https://www.gdacs.org/")) && asked.filter((u) => u.includes("getgeometry")).length === 1);
});

test("the map says how the city is affected", () => {
  const track = { ...pastStorms[1] }, { all, view } = feeds({ tracks: [track] });
  assert.match(effect("cyclone", all.cyclone, city), /^Murasu (may pass|passed) \d+ km from Hyderabad$/);
  assert.equal(risk("cyclone", all.cyclone, city, view).text, "Watch");
  const over = { ...track, zones: [{ kmh: 90, ring: [[77, 16], [80, 16], [80, 19], [77, 19]] }] }, hit = feeds({ tracks: [over] });
  assert.equal(zoneAt(over, city.center), 90);
  assert.equal(effect("cyclone", hit.all.cyclone, city), "Murasu: winds of 90 km/h reach Hyderabad");
  assert.equal(risk("cyclone", hit.all.cyclone, city, hit.view).text, "Danger");
  const calm = feeds({ events: [quake(2.4, 400, 1), quake(3.6, 210, 5)] });
  assert.equal(effect("cyclone", calm.all.cyclone, city), "No cyclone near India now", "the storm before is history");
  assert.equal(risk("cyclone", calm.all.cyclone, city, calm.view).text, "Normal");
  assert.equal(effect("bhu", calm.all.bhu, city), "M 3.6, 210 km from Hyderabad");
  assert.equal(effect("landslide", calm.all.landslide, city), "Hyderabad: 0 mm of rain in 24 hours");
  assert.ok(inside([[0, 0], [2, 0], [2, 2], [0, 2]], { lat: 1, lng: 1 }) && !inside([[0, 0], [2, 0], [2, 2], [0, 2]], { lat: 3, lng: 1 }));
});

test("the screens name no place far from the city", () => {
  const { all } = feeds({ events: [{ ...quake(3.6, 444, 3), place: "Chhattisgarh, India" }] }), rain = shapes("landslide", all.landslide, city), quakes = shapes("bhu", all.bhu, city);
  assert.deepEqual(rain.dots.map((d: any) => d.tip.split(" · ")[0]), ["Hyderabad"], "Srinagar is far away");
  assert.doesNotMatch(JSON.stringify([rain, quakes, effect("bhu", all.bhu, city), effect("landslide", all.landslide, city)]), /Srinagar|Chhattisgarh/);
  for (const name of ["live-trace.js", "command-monitor.js", "watch.js", "city-maps.js", "home.js", "live-series.js"]) assert.doesNotMatch(readFileSync(new URL("../public/" + name, import.meta.url), "utf8"), /Kandy|Sri Lanka|1,150/, name);
});

test("a test storm is marked, ends at the city and never changes the real level", () => {
  const storm = testStorm(city, 100), last = storm.path.at(-1), { all, view } = feeds();
  assert.ok(storm.test && Math.hypot(last.lat - city.center.lat, last.lng - city.center.lng) < 1e-9);
  assert.match(effect("cyclone", all.cyclone, city, 100), /^Test storm/);
  for (const key of ["jal", "bhu", "landslide"]) assert.match(effect(key, all[key], city, 5), /^Test/);
  assert.equal(risk("cyclone", all.cyclone, city, view).text, "Normal");
  assert.ok(shapes("cyclone", all.cyclone, city).areas.length === 0, "history has no cone");
  const weak = shapes("cyclone", all.cyclone, city, 20), strong = shapes("cyclone", all.cyclone, city, 100);
  assert.equal(weak.areas.length, 0, "a weak wind reaches no class");
  assert.deepEqual(strong.areas.filter((a: any) => !a.thin && !a.near).map((a: any) => a.edge), ["50 km/h", "62 km/h", "89 km/h", "118 km/h"]);
  for (const a of strong.areas) assert.ok(a.rings[0].length > 20, "smooth lines");
});

test("rising water follows the mapped ground of Hyderabad", () => {
  const file = readFileSync(new URL("../public/geo/musi.bin", import.meta.url)), grid = readGrid(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
  assert.deepEqual(underWater(grid, 3), { area: 0, wet: [], deep: [] });
  const low = underWater(grid, 5), high = underWater(grid, 8);
  assert.ok(high.area > low.area && high.wet.length >= low.wet.length && high.wet.length > 0, JSON.stringify([low, high]));
});

test("a contour encloses everything at least that strong, with holes", () => {
  const hill = (p: any) => Math.hypot(p.lng, p.lat), box = { west: -5, south: -5, east: 5, north: 5 };
  const [[outer, ...none]] = contour(sample(box, 41, 41, (p: any) => 10 - hill(p)), 7);
  assert.ok(none.length === 0 && outer.every(([x, y]: number[]) => Math.abs(Math.hypot(x, y) - 3) < 0.1));
  const ring = contour(sample(box, 41, 41, (p: any) => -Math.abs(hill(p) - 3)), -1);
  assert.deepEqual([ring.length, ring[0].length], [1, 2], "one ring with one hole");
  assert.equal(contour(sample(box, 5, 5, () => 0), 1).length, 0);
});

test("a disaster lists the places it reaches: from the sea to the city, and the areas inside it", () => {
  useGround(JSON.parse(readFileSync(new URL("../public/geo/ground-hyderabad.json", import.meta.url), "utf8")));
  const { all } = feeds(), storm = affected("cyclone", all.cyclone, city, 120), [way, home] = storm.groups;
  assert.ok(storm.test && /^Estimated/.test(storm.note));
  assert.equal(way.title, "On the way to Hyderabad");
  assert.ok(way.rows.length >= 4 && way.rows.every((r: any) => r.value >= 50));
  assert.ok(home.rows[0].value >= home.rows.at(-1).value && home.rows.some((r: any) => /Hills/.test(r.name)), "high ground catches more wind");
  const shake = affected("bhu", all.bhu, city, 100).groups[0];
  assert.ok(shake.rows[0].value > 92);
  for (const key of ["jal", "bhu", "cyclone", "landslide"]) assert.equal(affected(key, all[key], city), null, key + " reaches nothing on a quiet day");
  const wet = feeds({ rain: 80 }).all;
  assert.equal(affected("landslide", wet.landslide, city).groups[0].rows[0].name, "Hyderabad");
  useGround(null);
});


test("the slopes of Hyderabad are drawn where they are, and turn red with the rain that brings them down", () => {
  useSlopes(JSON.parse(readFileSync(new URL("../public/geo/slopes.json", import.meta.url), "utf8")));
  const { all, view } = feeds(), days = (wet: number) => ({ days: [{ at: Date.now() - 3 * 24 * H, wet, mm: 0 }] }), dry = { ...all.landslide, soil: days(0.29) }, soaked = { ...feeds({ rain: 66 }).all.landslide, soil: days(0.87) };
  const red = (row: object, value = 0) => shapes("landslide", row, city, value).areas.filter((a: any) => a.color === "#d3222a").length;
  assert.ok(shapes("landslide", dry, city).areas.length > 10, "steep ground is always marked");
  assert.deepEqual([red(dry), red(dry, 10)], [0, 0], "dry ground holds, also after a little rain");
  assert.ok(red(dry, 65) > 0 && red(dry, 130) > red(dry, 65) && red(soaked) > 0);
  assert.equal(effect("landslide", dry, city, 10), "Test: 10 mm of rain in a day, slopes hold");
  assert.match(effect("landslide", dry, city, 100), /^Test: 100 mm of rain in a day, \d+ slopes can slide$/);
  assert.equal(risk("landslide", { ...dry, soil: days(0.9) }, city, view).text, "Watch", "soaked ground is a warning before the rain");
  assert.equal(risk("landslide", soaked, city, view).text, "Danger");
  const names = shapes("landslide", dry, city).dots.map((d: any) => d.tip.split(" · ")[0]);
  assert.deepEqual(names, ["Bandlaguda", "Bachupally", "Banjara Hills"]);
  assert.equal(affected("landslide", dry, city, 100), null);
  useSlopes(null);
});
