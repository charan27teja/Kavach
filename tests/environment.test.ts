import { test } from "node:test";
import assert from "node:assert/strict";
import { environmentMonitor, regions } from "../src/environment.ts";
import { operations } from "../src/operations.ts";
import { listen } from "./helpers/app.ts";

const hour = 3600000, now = Date.UTC(2026, 0, 1, 12);
const points = regions.map(r => ({ latitude: r.lat, longitude: r.lng }));
const weather = points.map(p => ({
  ...p, current_units: { temperature_2m: "°C", relative_humidity_2m: "%", wind_speed_10m: "km/h" },
  current: { time: now / 1000, temperature_2m: 24, relative_humidity_2m: 60, wind_speed_10m: 12 },
  hourly_units: { precipitation: "mm", wind_speed_10m: "km/h" },
  hourly: { time: Array.from({ length: 25 }, (_, i) => now / 1000 + 3600 * i), wind_speed_10m: Array.from({ length: 25 }, (_, i) => i), precipitation: [75, ...Array(24).fill(1)] },
}));
const river = points.map(p => ({
  ...p, daily_units: { river_discharge: "m³/s" },
  daily: { time: Array.from({ length: 10 }, (_, i) => i - 7).map(i => (now - 12 * hour + i * 24 * hour) / 1000), river_discharge: [4, 3, null, 2, 1, 0, 1, 0, 1, 2] },
}));
function quake(type: string, time: number, lat = 17.385) {
  return { properties: { type, time, mag: 3.7, place: "Fictional site" }, geometry: { coordinates: [78.4867, lat, 20] } };
}

test("each public provider refreshes once for all regions and only nearby catalog events count", async t => {
  const features = [quake("earthquake", now), quake("earthquake", now, 40),
    quake("earthquake", now - 25 * hour), quake("explosion", now)];
  const urls: string[] = [];
  const monitor = environmentMonitor(async url => {
    const host = new URL(String(url)).hostname;
    urls.push(host);
    return Response.json(host === "earthquake.usgs.gov" ? { metadata: { count: features.length, status: 200, generated: now }, features }
      : host === "api.open-meteo.com" ? weather : river);
  }, () => now);
  await Promise.all([monitor.refresh("weather"), monitor.refresh("river"), monitor.refresh("quakes")]);
  const app = operations({ file: ":memory:", exercise: true, environment: monitor.snapshot });
  t.after(() => app.locals.close());
  const base = await listen(app);
  const request = (region: string) => fetch(base + "/api/v1/environment/" + region, { headers: { "x-session-id": "1".repeat(32) } });
  const { feeds } = await (await request("hyderabad")).json();
  assert.equal(feeds.weather.data.forecastMm, 24);
  assert.deepEqual(feeds.river.data.dischargeM3s, [0, 1, 2]);
  assert.deepEqual(feeds.river.data.flow, river[0].daily.river_discharge);
  assert.equal(feeds.river.data.times[7], now - 12 * hour);
  assert.equal(feeds.weather.data.times[0], now + hour);
  assert.equal(feeds.weather.data.windSeries[23], 24);
  assert.deepEqual(feeds.weather.data.rainMm, Array(24).fill(1));
  assert.deepEqual(feeds.quakes.data.events[0].point, { lat: 17.385, lng: 78.4867 });
  assert.equal(feeds.quakes.data.count, 1);
  assert.equal(feeds.quakes.data.latest.km, 0);
  assert.equal((await (await request("guwahati")).json()).feeds.quakes.data.count, 0);
  assert.equal((await request("unknown")).status, 404);
  assert.deepEqual(urls.sort(), ["api.open-meteo.com", "earthquake.usgs.gov", "flood-api.open-meteo.com"]);
});

test("bad river data is isolated by city and stale weather disappears after an outage", async () => {
  let time = now;
  const monitor = environmentMonitor(async url => {
    if (time > now) throw Error("offline");
    if (String(url).includes("flood-api")) {
      const batch = structuredClone(river);
      batch[0].daily.river_discharge[7] = NaN; // JSON null must not become zero
      batch[2].daily_units.river_discharge = "ft³/s";
      return Response.json(batch);
    }
    return Response.json(weather);
  }, () => time);
  const read = (city = "hyderabad") => monitor.snapshot(city)!.feeds;
  assert.equal(read().weather.status, "loading");
  await monitor.refresh("weather");
  await monitor.refresh("river");
  assert.equal(read().river.status, "unavailable");
  assert.equal(read("alappuzha").river.status, "fresh");
  assert.equal(read("guwahati").river.status, "unavailable");
  time += 1000;
  await monitor.refresh("weather");
  assert.equal(read().weather.status, "cached");
  const cached = read().weather;
  assert.ok("received" in cached && cached.received === now);
  time += 2 * hour;
  assert.equal(read().weather.status, "unavailable");
  assert.equal("data" in read().weather, false);
});

test("stale or truncated earthquake feed cannot imply zero events", async () => {
  for (const [generated, count] of [[now - hour, 0], [now, 1]]) {
    const monitor = environmentMonitor(async () => Response.json({
      metadata: { generated, count, status: 200 }, features: [],
    }), () => now);
    await monitor.refresh("quakes");
    assert.equal(monitor.snapshot("hyderabad")!.feeds.quakes.status, "unavailable");
  }
});
