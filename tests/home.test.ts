import test from "node:test";
import assert from "node:assert/strict";

// The page module also builds the cards, so it needs the few names a browser has.
Object.assign(globalThis, { document: { createElementNS: () => ({}), createElement: () => ({}) }, matchMedia: () => ({ matches: false }) });
// @ts-expect-error browser module without types
const { course, marks, measured, moment } = await import("../public/home.js");

const at = (min: number) => new Date(Date.UTC(2026, 11, 26, 6, min)).toISOString(), T = (min: number) => Date.parse(at(min));
const event = (min: number, status: string, unitId: string | null = null, rescued = 0) => ({ at: at(min), status, unitId, rescued });
const cases = [
  { receivedAt: at(0), outstanding: 0, rescued: 5, report: { people: 5 }, events: [event(0, "delivered"), event(4, "acknowledged"), event(6, "assigned", "b1"), event(20, "in_progress", "b1", 2), event(30, "rescued", "b1", 5)] },
  { receivedAt: at(10), outstanding: 7, rescued: 0, report: { people: 7 }, events: [event(10, "delivered")] },
  { receivedAt: at(12), outstanding: null, rescued: 0, report: { people: null }, events: [event(12, "delivered")] },
];

test("the chart on the first screen counts people by what had happened until then", () => {
  assert.deepEqual(moment(cases, T(-1)), { none: 0, sent: 0, safe: 0 });
  assert.deepEqual(moment(cases, T(5)), { none: 5, sent: 0, safe: 0 });
  assert.deepEqual(moment(cases, T(12)), { none: 7, sent: 5, safe: 0 }, "a report without a number counts for nobody");
  assert.deepEqual(moment(cases, T(21)), { none: 7, sent: 3, safe: 2 });
  assert.deepEqual(moment(cases, T(31)), { none: 7, sent: 0, safe: 5 });
});

test("the chart ends now, starts before the first report and is empty without reports", () => {
  const run = course(cases, T(40));
  assert.equal(run.steps.at(-1).at, T(40));
  assert.ok(run.start < T(0));
  assert.deepEqual({ ...run.steps[0], at: 0 }, { at: 0, none: 0, sent: 0, safe: 0 });
  assert.equal(course([], T(40)), null);
  assert.equal(course(cases, T(40) + 25 * 3600_000), null, "older than a day");
  const ticks = marks(run.start, run.end, 7);
  assert.ok(ticks.length >= 3 && ticks.length <= 8);
  assert.ok(ticks.every((t: number) => t % 300_000 === 0));
});

test("the landslide card speaks about the slopes, and about the rain only when nobody measured the ground", () => {
  const now = T(0), soil = (wet: number, age = 1) => ({ days: [{ at: now - age * 864e5, wet, mm: 0 }] }), said = (row: object) => { const m = measured("landslide", row, now); return m && [m.value, m.text, m.level]; };
  assert.deepEqual(said({ soil: soil(0.29), amount: 0 }), ["29% wet", "Ground is dry, slopes hold", 0]);
  assert.deepEqual(said({ soil: soil(0.87), amount: 70 }), ["87% wet", "Heavy rain on soaked ground", 2]);
  assert.equal(said({ soil: null, amount: 0 }), null, "another city: the forecast speaks");
  assert.equal(said({ soil: soil(0.3, 30), amount: null }), null, "an old reading alone is no answer");
  assert.equal(measured("cyclone", { amount: 6 }, now), null);
});
