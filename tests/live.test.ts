import { test } from "node:test";
import assert from "node:assert/strict";
import { operations } from "../src/operations.ts";
import { listen } from "./helpers/app.ts";
// @ts-expect-error Shared browser view model.
import { series } from "../public/live-series.js";

test("monitoring is the default command page and exercises are explicit", async t => {
  const app = operations({ file: ":memory:", exercise: true, commandFile: ":memory:" });
  t.after(() => app.locals.close());
  const base = await listen(app);
  const page = async (path:string) => (await fetch(base + path)).text();
  assert.match(await page("/admin"), /src="\/live.js"/);
  assert.doesNotMatch(await page("/admin?hazard=jal"), /src="\/command.js"/);
  assert.match(await page("/admin?practice=1&hazard=cyclone"), /src="\/command.js"/);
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
