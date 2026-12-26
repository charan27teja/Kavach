import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Shared browser rules.
import { plainWords } from "../public/plain-words.js";

const feed = { status: "fresh" };
const say = (key: string, row: object) => plainWords(key, { feed, ...row });

test("rain and wind follow the published limits exactly", () => {
  const rain = (amount: number) => say("landslide", { amount }).text;
  assert.deepEqual([0, 0.1, 2.4, 2.5, 15.5, 15.6, 64.4, 64.5, 115.5, 115.6, 204.4, 204.5].map(rain), ["No rain expected", "Very light rain expected", "Very light rain expected",
    "Light rain expected", "Light rain expected", "Moderate rain expected", "Moderate rain expected", "Heavy rain expected", "Heavy rain expected", "Very heavy rain expected", "Very heavy rain expected", "Extremely heavy rain expected"]);
  const wind = (amount: number, values = [amount]) => say("cyclone", { amount, values }).text;
  assert.deepEqual([8.4, 38.9, 39, 61.9, 62, 88.9, 89].map(v => wind(v)), ["Calm", "Breezy", "Strong wind", "Strong wind", "Cyclonic storm strength", "Cyclonic storm strength", "Severe storm strength"]);
  assert.equal(wind(12, [12, 70, 30]), "Calm now · cyclonic storm strength expected");
  assert.equal(say("cyclone", { amount: 12, values: [12, 70] }).level, 2);
});

test("river words describe the amount and the direction, never the season", () => {
  const river = (values: (number | null)[]) => say("jal", { values });
  assert.deepEqual(river([0.06, 0.06, 0.06, 0.06, 0.06, 0.06, 0.06, 0.05, 0.05, 0.06]), { text: "Almost no flow · steady", level: 0 });
  assert.equal(river([0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.4, 0.4, 0.4]).text, "Almost no flow · steady", "a tiny rise is not a rising river");
  assert.deepEqual(river([8, 8, 8, 8, 8, 8, 8, 9, 14, 13]), { text: "Low flow · rising", level: 1 });
  assert.deepEqual(river([8, 8, 8, 8, 8, 8, 8, 12, 60, 40]), { text: "Low flow · rising fast", level: 2 });
  assert.equal(river([90, 90, 80, 80, 70, 70, 60, 30, 25, 20]).text, "Strong flow · falling");
  assert.deepEqual(river([150, 150, 150, 150, 150, 150, 150, 150, 150, 150]), { text: "Very strong flow · steady", level: 2 });
  assert.equal(river([null, null, null, null, null, null, null, 5, null, null]).text, "Low flow");
  assert.equal(river([1, 1, 1, 1, 1, 1, 1, null, 3, 3]), null);
});

test("earthquake words use the strongest event, and missing data is never called quiet", () => {
  const events = (...sizes: (number | null)[]) => say("bhu", { events: sizes.map(magnitude => ({ magnitude })) }).text;
  assert.equal(events(), "Quiet · none nearby today");
  assert.equal(events(2.4), "Strongest M 2.4, too small to feel");
  assert.equal(events(2.1, 4.6, null), "Strongest M 4.6, can be felt near its centre");
  assert.equal(events(5.5), "Strongest M 5.5, slight damage near its centre");
  assert.equal(events(null), "Size not known yet");
  for (const status of ["loading", "unavailable"]) for (const key of ["jal", "bhu", "cyclone", "landslide"])
    assert.equal(plainWords(key, { feed: { status }, amount: 0, values: Array(10).fill(0), events: [] }), null);
  assert.equal(say("bhu", {}), null);
  assert.equal(say("cyclone", {}), null);
  assert.equal(say("other", {}), null);
});
