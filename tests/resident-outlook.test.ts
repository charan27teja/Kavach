import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Shared browser rules.
import { advice, safety } from "../public/resident-outlook.js";
// @ts-expect-error Shared browser rules.
import { series } from "../public/live-series.js";

const hour = 3600000, now = Date.UTC(2026, 11, 26, 5), times = Array.from({ length: 24 }, (_, i) => now + (i + 1) * hour), flat = (v: number) => Array(24).fill(v);
const grid = { latitude: 17, longitude: 78 };
const snapshot = (change: object = {}, flow = [8, 8, 8, 8, 8, 8, 8, 8, 8, 8]) => ({ feeds: {
  weather: { status: "fresh", at: now, received: now, data: { grid, times, rainMm: flat(0), windSeries: flat(8), gusts: flat(20), temperatures: flat(24).with(3, 28.4).with(18, 19.6), rainChance: flat(4), windKmh: 8, forecastMm: 0, ...change } },
  river: { status: "fresh", at: now, received: now, data: { grid, dischargeM3s: flow.slice(7), flow, times: flow.map((_, i) => now + (i - 7) * 24 * hour) } } } });
const tell = (...a: Parameters<typeof snapshot>) => safety(series(snapshot(...a)), now);

test("a calm day says so, with facts and how to be ready", () => {
  assert.deepEqual(tell(), { level: 0, title: "Calm for the next 24 hours", coming: [], facts: [["Rain", "0 mm"], ["Wind", "Up to 8 km/h"], ["Temperature", "20–28 °C"]], topics: ["ready"], missing: false });
});
test("danger names what is coming, when, and the advice that fits", () => {
  const rain = tell({ rainMm: flat(2).with(15, 30) });
  assert.equal(rain.title, "Danger possible in the next 24 hours");
  assert.deepEqual(rain.coming, ["Heavy rain expected, 76 mm in 24 hours. Heaviest tomorrow at 2:30 am, 30 mm in an hour"]);
  assert.deepEqual(rain.topics, ["water"]);
  const both = tell({ rainMm: flat(1), windSeries: flat(8).with(5, 70) });
  assert.deepEqual(both.topics, ["water", "wind"]);
  assert.match(both.coming[1], /Cyclonic storm strength, up to 70 km\/h at 4:30 pm/);
  assert.deepEqual(tell({}, [8, 8, 8, 8, 8, 8, 8, 9, 60, 40]).coming, ["River rising fast"]);
  for (const list of Object.values(advice) as string[][]) assert.ok(list.length === 3 && list.every(t => t.length < 70));
});
test("residents are never told it is calm without a forecast", () => {
  const none = safety(series(null), now);
  assert.deepEqual([none.level, none.title], [null, "No forecast right now"]);
  const partial = tell({ rainMm: flat(0).with(2, NaN) });
  assert.match(partial.title, /part of the forecast is missing/);
  assert.deepEqual(partial.facts[0], ["Rain", "Unknown"]);
});
