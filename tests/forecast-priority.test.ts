import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Browser module shared by the two desks.
import { series } from "../public/live-series.js";
// @ts-expect-error Officer forecast.
import { outlook } from "../public/outlook.js";
// @ts-expect-error Resident forecast.
import { safety } from "../public/resident-outlook.js";

const now = Date.UTC(2026, 6, 2), hour = 3600000;
function forecast(high: boolean, status: string, local = false) {
  const flow = [...Array(8).fill(8), high ? 80 : 0, 8];
  return {
    river: { provider: local ? "kavach" : "glofas", status, data: {
      flow, dischargeM3s: flow.slice(7), times: flow.map((_, i) => now + (i - 7) * 24 * hour),
    } },
    weather: { provider: local ? "kavach" : "open-meteo", status, data: {
      times: Array.from({ length: 24 }, (_, i) => now + (i + 1) * hour),
      rainMm: Array(24).fill(high ? 4 : 0), forecastMm: high ? 96 : 0,
      windKmh: 8, windSeries: Array(24).fill(8), temperatures: Array(24).fill(25),
    } },
  };
}

test("both dashboards keep the provider forecast in either direction of disagreement", () => {
  for (const status of ["fresh", "cached"]) for (const high of [true, false]) {
    const feeds = forecast(high, status);
    const local = forecast(!high, "fresh", true);
    const view = series({ feeds, local });
    const officer = outlook(view, now);
    assert.equal(officer.river.value, high ? 80 : 0);
    assert.equal(officer.rain.value, high ? 96 : 0);
    assert.equal(officer.level, high ? 2 : 0);
    assert.equal(safety(view, now).level, officer.level);
    assert.equal(view.jal.feed.status, status);
  }
});

test("local or expired samples cannot fill gaps or masquerade as provider forecasts", () => {
  const local = forecast(true, "fresh", true);
  for (const feeds of [local, forecast(true, "unavailable"), {}]) {
    const view = series({ feeds, local });
    assert.equal(view.jal.values, undefined);
    assert.equal(view.jal.secondary.value, "—");
    assert.equal(outlook(view, now).river, null);
    assert.equal(safety(view, now).level, null);
  }
  const feeds = forecast(false, "fresh");
  const partial = series({ feeds: { ...feeds, river: local.river }, local });
  assert.equal(outlook(partial, now).rain.value, 0);
  assert.equal(outlook(partial, now).river, null);
  assert.equal(safety(partial, now).missing, true);
});
