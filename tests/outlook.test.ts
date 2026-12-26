import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Shared browser rules.
import { outlook, outlookLine, whenText } from "../public/outlook.js";

const hour = 3600000, now = Date.UTC(2026, 11, 26, 5), times = Array.from({ length: 24 }, (_, i) => now + (i + 1) * hour); // 10:30 in India
const flat = (v: number) => Array(24).fill(v), put = (v: number, at: number, peak: number) => flat(v).with(at, peak);
const fresh = { status: "fresh" };
const river = { feed: fresh, values: [8, 8, 8, 8, 8, 8, 8, 8, 9, 7], times: Array.from({ length: 10 }, (_, i) => now + (i - 7) * 24 * hour) };
const feeds = (change: object = {}, jal: object = river) => ({ jal, ahead: { feed: fresh, times, rain: flat(0), chance: flat(3), wind: put(8, 5, 12.3), gusts: put(20, 6, 33), temperature: put(20, 3, 29.4), ...change } });

test("the outlook gives the highest point and its time in India", () => {
  const view = outlook(feeds(), now);
  assert.equal(view.summary, "Calm. Nothing is expected to come near its limit");
  assert.deepEqual([view.rain.value, view.rain.words, view.rain.chance, view.rain.detail], [0, "No rain expected", 3, null]);
  assert.equal(outlookLine("cyclone", view, now), "Next 24 h: up to 12 km/h at 4:30 pm");
  assert.equal(view.wind.detail, "Gusts up to 33 km/h at 5:30 pm");
  assert.equal(view.temperature.value, 29.4);
  assert.equal(outlookLine("jal", view, now), "Tomorrow: 9 m³/s · 0 mm rain");
  assert.equal(outlookLine("landslide", view, now), "Next 24 h: highest chance of rain 3%");
  assert.equal(outlookLine("bhu", view, now), null, "the earthquake card shows readings without an outlook line");
  assert.equal(whenText(times[20], now), "tomorrow at 7:30 am");
});

test("rain is added up against the daily limit and danger is named with its time", () => {
  const heavy = outlook(feeds({ rain: put(2, 15, 30) }), now);
  assert.equal(heavy.rain.value, 76);
  assert.deepEqual([heavy.rain.line[0], heavy.rain.line.at(-1)], [2, 76]);
  assert.equal(heavy.level, 2);
  assert.equal(heavy.summary, "Danger possible: heavy rain");
  assert.equal(heavy.rain.detail, "Heaviest tomorrow at 2:30 am, 30 mm in an hour");
  assert.equal(outlook(feeds({ wind: put(8, 5, 70) }), now).summary, "Danger possible: cyclonic storm strength at 4:30 pm");
  assert.equal(outlook(feeds({ rain: flat(1) }), now).summary, "Keep an eye on: moderate rain");
  assert.match(outlook(feeds({}, { ...river, values: [8, 8, 8, 8, 8, 8, 8, 9, 60, 40] }), now).summary, /river rising fast/);
});

test("a missing forecast is never shown as calm", () => {
  const none = outlook({ jal: { feed: { status: "unavailable" } }, ahead: { feed: { status: "unavailable" } } }, now);
  assert.deepEqual([none.rain, none.wind, none.temperature, none.river], [null, null, null, null]);
  assert.equal(none.summary, "No forecast right now");
  assert.equal(outlookLine("cyclone", none, now), null);
  assert.equal(outlookLine("bhu", none, now), null);
  const part = outlook(feeds({ rain: put(0, 4, NaN) }), now);
  assert.equal(part.rain, null, "a total with a missing hour would be too low");
  assert.equal(part.summary, "Calm so far. Part of the forecast is missing");
  assert.equal(outlook(feeds({ chance: flat(NaN) }), now).rain.chance, null);
});
