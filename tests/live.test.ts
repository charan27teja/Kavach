import { test } from "node:test";
import assert from "node:assert/strict";
import { operations } from "../src/operations.ts";
import { listen } from "./helpers/app.ts";
// @ts-expect-error Shared browser view model.
import { series, feedReader } from "../public/live-series.js";

test("monitoring is the default command page and exercises are explicit", async t => {
  const app = operations({ file: ":memory:", exercise: true, commandFile: ":memory:" });
  t.after(() => app.locals.close());
  const base = await listen(app);
  const page = async (path:string) => (await fetch(base + path)).text();
  const desk = await page("/admin");
  assert.match(desk, /src="\/command\.js"/);
  assert.match(desk, /data-mode="monitor"/);
  assert.doesNotMatch(desk, /id="simulation"/);
  assert.match(desk, /id="queueCount"/);
  for (const url of ["/", "/command", "/admin?hazard=jal", "/admin?practice=1&hazard=cyclone"])
    assert.equal(await page(url), desk);
  assert.equal((await fetch(base + "/live.html")).status, 404);
});

test("changing mode cancels pending feeds and discards late readings", async t => {
  const pending: { id: string; signal: AbortSignal; resolve:(snapshot: object) => void }[] = [];
  let renders = 0;
  const reader = feedReader((id: string, signal: AbortSignal) =>
    new Promise<object>(resolve => pending.push({id, signal, resolve})), () => renders++, () => false);
  t.after(() => reader.stop());
  const city = { id: "hyderabad" };
  const first = reader.start(city);
  reader.start(city);
  assert.equal(pending.length, 1);
  reader.stop();
  assert.ok(pending[0].signal.aborted);
  await reader.refresh();
  assert.equal(pending.length, 1);
  const second = reader.start({ id: "guwahati" });
  pending[1].resolve({landslideHistory: 6});
  await second;
  pending[0].resolve({landslideHistory: 25});
  await first;
  assert.equal(renders, 1);
  assert.equal(reader.feeds.landslide.archive, 6);
  reader.stop();
  assert.equal(reader.feeds.landslide.archive, undefined);
});

test("no exercise signal can fill a missing provider or imply zero events", () => {
  const view = series({ tracks: [{ key: "bhu", values: [95] }], feeds: {} });
  assert.equal(view.bhu.values, undefined);
  assert.equal(view.cyclone.bulletin, "India bulletin unavailable");
  assert.equal(view.landslide.feed.status, "unavailable");
  assert.equal(view.jal.value, "—");
  assert.equal(series(null).bhu.feed.status, "unavailable");
  assert.equal(series().bhu.feed.status, "loading");
});

test("earthquake bins account for the whole catalogue exactly once, including boundaries", () => {
  const hour = 3600000, at = 24 * hour;
  const view = (events: object[]) => series({ feeds: { quakes: {
    status: "fresh", at, data: { events, count: events.length },
  } } }).bhu;
  assert.deepEqual(view([]).values, Array(24).fill(0));
  const bins = view([0, hour, hour + 1, at].map(time => ({time}))).values;
  assert.deepEqual(bins, [2, 1, ...Array(21).fill(0), 1]);
});

test("the earthquake card keeps today's count separate from the last nearby event", () => {
  const view = (data: object) => series({ feeds: { quakes: { status: "fresh", at: Date.UTC(2026, 11, 26), data } } }).bhu;
  const last = { magnitude: 2.7, km: 332, time: Date.UTC(2026, 11, 19, 8), point: { lat: 15, lng: 76 } };
  const quiet = view({ withinKm: 500, events: [], count: 0, last });
  assert.equal(quiet.value, "0 events");
  assert.equal(quiet.label, "Within 500 km · past 24h");
  assert.equal(quiet.recent, "Last M 2.7, 332 km, 19 Dec");
  assert.ok(quiet.values.every((n: number) => n === 0));
  assert.equal(view({ withinKm: 500, events: [], count: 0, last: null }).recent, "None in 30 days");
  assert.equal(series().bhu.recent, undefined);
});

test("live panels preserve gaps, cached status, grid positions and independent metrics", () => {
  const grid = { latitude: 17.3, longitude: 78.4 };
  const view = series({ feeds: {
    river: { status: "cached", data: { grid, flow: [null, 0, 1], dischargeM3s: [0] } },
    weather: { status: "fresh", data: { grid, windKmh: 5, windSeries: [4, 5], forecastMm: 0, rainMm: [0, 0] } },
  }, storms: { names: [] } });
  assert.equal(view.jal.feed.status, "cached");
  assert.deepEqual(view.jal.values, [null, 0, 1]);
  assert.deepEqual(view.jal.point, {lat: 17.3, lng: 78.4});
  assert.deepEqual(view.cyclone.values, [4, 5]);
  assert.deepEqual(view.landslide.values, [0, 0]);
  assert.equal(view.jal.secondary.value, "0 mm");
  assert.equal(view.cyclone.bulletin, "No current India entries");
});

test("each exercise meter has an independent threshold, acknowledgment and reset", async () => {
  // @ts-expect-error Shared browser model.
  const { testMeters, profiles } = await import("../public/test-meters.js");
  const meters = testMeters();
  for (const { key, threshold, step } of profiles) {
    assert.equal(meters.get("hyderabad",key).value, 0);
    assert.equal(meters.set("hyderabad",key,threshold - step).active, false);
    assert.equal(meters.set("hyderabad",key,threshold).level, "Alert");
    assert.equal(meters.get("guwahati",key).active, false);
    meters.acknowledge("hyderabad",key);
    const high = meters.set("hyderabad",key,threshold * 1.5);
    assert.equal(high.acknowledged, true);
    assert.equal(high.level, "Emergency");
    for (const invalid of [-1, NaN, Infinity, threshold * 3])
      assert.throws(() => meters.set("hyderabad",key,invalid), RangeError);
  }
  assert.equal(meters.set("hyderabad","jal",0).active, false);
  assert.equal(meters.get("hyderabad","bhu").active, true);
  assert.equal(meters.set("hyderabad","jal",4).acknowledged,false);
  assert.equal(testMeters().get("hyderabad","bhu").active,false);
  // One step above zero is already a test, long before the limit.
  const fresh = testMeters();
  assert.equal(fresh.idle("hyderabad"), true);
  for (const { key, step } of profiles) {
    fresh.set("hyderabad", key, step);
    assert.equal(fresh.idle("hyderabad"), false);
    assert.equal(fresh.idle("guwahati"), true);
    fresh.set("hyderabad", key, 0);
    assert.equal(fresh.idle("hyderabad"), true);
  }
});

test("a threshold exercise isolates reports, links and busy crews by city and hazard", async () => {
  // @ts-expect-error Shared browser model.
  const { exerciseDesk } = await import("../public/test-meters.js");
  const snapshot = {
    incidents: [
      {id:"a",report:{region:"hyderabad",hazard:"flood"}},
      {id:"b",report:{region:"guwahati",hazard:"flood"}},
      {id:"c",report:{region:"hyderabad",hazard:"cyclone"},unitId:"busy",status:"assigned"},
    ],
    units: [{id:"busy",region:"hyderabad"},{id:"free",region:"hyderabad"},{id:"other",region:"guwahati"}],
    links: [{parent:"a",witness:"c"}],
  };
  const view = exerciseDesk(snapshot,"hyderabad","flood");
  assert.deepEqual(view.incidents,[snapshot.incidents[0]]);
  assert.deepEqual(view.units,[snapshot.units[1]]);
  assert.deepEqual(view.links,[]);
  assert.equal(snapshot.incidents.length,3);
});
