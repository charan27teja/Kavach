import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error plain browser module
import { Track } from "../public/tracks.js";
// @ts-expect-error plain browser module
import { ahead, clip, headingAt, locate, metresAt, planTrip, pointAt, project, straight, timeAt, unit, unproject, words } from "../public/roads.js";

// A made-up town around one spot. Distances in metres, x to the east and y to the south.
const here = { lat: 17.4, lng: 78.45 }, zero = project(here), size = unit(here.lat);
const spot = (x: number, y: number) => unproject({ x: zero.x + x / size, y: zero.y + y / size });
const street = (points: number[][], more = {}) => ({ points: points.map(([x, y]) => [zero.x + x / size, zero.y + y / size]), kind: "secondary", oneway: 0, level: 0, bridge: false, ramp: false, shut: false, ...more });
const near = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not within ${by} of ${b}`);

test("a trip follows the streets, turns at the crossing and names the street", () => {
  const lines = [street([[-400, 0], [400, 0]]), street([[0, -400], [0, 400]])], names = [{ points: street([[0, -400], [0, 400]]).points, name: "Tank Road", kind: "secondary" }];
  const trip = planTrip({ lines, names }, spot(-300, 0), spot(0, -300));
  near(trip.total, 600, 12, "length");
  assert.deepEqual(trip.steps.map((s: any) => s.kind), ["left", "arrive"]);
  assert.equal(trip.steps[0].name, "Tank Road");
  near(trip.steps[0].at, 300, 8, "the turn");
  const next = ahead(trip, 100);
  assert.equal(words(next.step), "Turn left");
  near(next.metres, 200, 8, "metres to the turn");
  near(headingAt(trip, 100), 90, 2, "heading east");
  near(((headingAt(trip, 500) + 540) % 360) - 180, 0, 2, "heading north");
});

test("the heading never jumps, not even in a corner", () => {
  const trip = planTrip({ lines: [street([[-300, 0], [0, 0], [0, -300]])], names: [] }, spot(-280, 0), spot(0, -280));
  for (let s = 1, was = headingAt(trip, 0.5); s < trip.total; s += 0.5) { const now = headingAt(trip, s), by = Math.abs(((now - was + 540) % 360) - 180); assert.ok(by < 12, `jump of ${by} degrees at ${s} m`); was = now; }
  assert.deepEqual(trip.steps.map((s: any) => s.kind), ["arrive"].length === trip.steps.length ? ["arrive"] : ["left", "arrive"]);
});

test("one-way streets are respected, unless there is no other way", () => {
  const block = [street([[0, 0], [200, 0]], { oneway: -1 }), street([[0, 0], [0, 200]]), street([[0, 200], [200, 200]]), street([[200, 200], [200, 0]])];
  const round = planTrip({ lines: block, names: [] }, spot(0, 20), spot(200, 20));
  near(round.total, 560, 14, "the way around");
  assert.equal(round.against, false);
  const only = planTrip({ lines: [block[0]], names: [] }, spot(20, 0), spot(180, 0));
  near(only.total, 160, 4, "the only way");
  assert.equal(only.against, true);
});

test("a bridge does not meet the street below it", () => {
  const lines = [street([[-300, 0], [300, 0]]), street([[0, -300], [0, 300]], { level: 11, bridge: true }), street([[300, 0], [300, 300], [0, 300]])];
  near(planTrip({ lines, names: [] }, spot(-200, 0), spot(0, 200)).total, 500 + 300 + 300 + 100, 30, "around, not through the bridge");
  assert.equal(planTrip({ lines: lines.slice(0, 2), names: [] }, spot(-200, 0), { ...spot(0, 250) })?.steps.some((s: any) => s.kind === "right") ?? false, false);
});

test("a blocked street is avoided", () => {
  const lines = [street([[0, 0], [300, 0]]), street([[0, 0], [0, 200], [300, 200], [300, 0]])];
  near(planTrip({ lines, names: [] }, spot(0, 0), spot(300, 0)).total, 300, 8, "straight");
  near(planTrip({ lines, names: [] }, spot(0, 0), spot(300, 0), [spot(150, 0)]).total, 700, 24, "around the block");
});

test("places without a street nearby have no trip", () => {
  assert.equal(planTrip({ lines: [street([[0, 0], [300, 0]])], names: [] }, spot(0, 0), spot(9000, 9000)), null);
  assert.equal(planTrip({ lines: [], names: [] }, spot(0, 0), spot(100, 0)), null);
});

test("time, distance and place agree, and vehicles slow down for a corner", () => {
  const trip = planTrip({ lines: [street([[-400, 0], [0, 0], [0, -400]])], names: [] }, spot(-390, 0), spot(0, -390));
  for (const s of [0, 40, 399, trip.total]) near(metresAt(trip, timeAt(trip, s)), s, 1, "there and back");
  const speed = (s: number) => 4 / (timeAt(trip, s + 2) - timeAt(trip, s - 2)), corner = trip.total / 2;
  assert.ok(speed(corner) < speed(corner - 150) * 0.75, `corner ${speed(corner)} m/s, street ${speed(corner - 150)} m/s`);
  assert.ok(speed(200) * 3.6 < 38);
  const at = locate(trip, pointAt(trip, 250));
  near(at.s, 250, 2, "found again");
  assert.ok(at.off < 1);
  assert.ok(locate(trip, spot(-200, 60)).off > 50);
});

test("lines are cut at the edge of their tile", () => {
  assert.deepEqual(clip([[-10, 50], [50, 50]], 100), [[[0, 50], [50, 50]]]);
  assert.deepEqual(clip([[50, 50], [150, 50], [150, 60], [50, 60]], 100), [[[50, 50], [100, 50]], [[100, 60], [50, 60]]]);
  assert.deepEqual(clip([[-10, -10], [-5, 200]], 100), []);
});

const run = () => planTrip({ lines: [street([[-900, 0], [900, 0]])], names: [] }, spot(-880, 0), spot(880, 0));
test("a crew that drives itself keeps time, changes speed without a jump and can stop", () => {
  const trip = run(), t = new Track(trip, { now: 0 });
  near(t.read(30_000).s, metresAt(trip, 30), 0.5, "half a minute");
  t.tempo(6, 30_000);
  near(t.read(30_000).s, metresAt(trip, 30), 0.5, "no jump");
  near(t.read(35_000).s, metresAt(trip, 60), 0.5, "six times as fast");
  t.hold(true, 35_000);
  assert.equal(t.read(60_000).s, t.read(35_000).s);
  assert.equal(t.read(60_000).moving, false);
  t.hold(false, 60_000);
  assert.ok(t.read(61_000).s > t.read(60_000).s);
  assert.equal(t.read(9e6).done, true);
  near(t.left(35_000).seconds, trip.seconds - 60, 1, "time left");
});

test("a crew that reports its position is followed smoothly and never backwards", () => {
  const trip = run(), t = new Track(trip, { driven: false, now: 0 });
  let was = 0;
  for (let i = 1; i <= 12; i++) {
    const s = i * 60, wobble = i % 2 ? 6 : -6, p = pointAt(trip, s), now = i * 3000;
    assert.equal(t.fix({ lat: p.lat + wobble / 110574, lng: p.lng }, 1_000_000 + now, now), true);
    for (let k = 0; k < 30; k++) { const at = t.read(now + k * 100).s; assert.ok(at >= was - 0.01, "backwards"); assert.ok(at - was < 12, "jump of " + (at - was)); was = at; }
  }
  near(was, 12 * 60, 90, "close to the last report");
  assert.equal(t.fix(spot(0, 300), 2_000_000, 40_000), false, "far from the way");
  const quiet = t.read(60_000).s;
  assert.equal(t.read(90_000).s, quiet, "waits when nothing is heard");
});

test("without streets the trip is a straight line and says so", () => {
  const trip = straight(spot(0, 0), spot(300, 400));
  near(trip.total, 500, 2, "length");
  assert.equal(trip.straight, true);
  near(pointAt(trip, 500).lat, spot(300, 400).lat, 1e-6, "the end");
});
