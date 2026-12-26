import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { environmentMonitor, regions } from "../src/environment.ts";
import { operations } from "../src/operations.ts";
import { listen } from "./helpers/app.ts";
// @ts-expect-error Browser code has no type file.
import { series } from "../public/live-series.js";
// @ts-expect-error Browser code has no type file.
import { outlook } from "../public/outlook.js";

const hour = 3600000, now = Date.UTC(2026, 0, 1, 12);
const points = regions.map(r => ({ latitude: r.lat, longitude: r.lng }));
const weather = points.map(p => ({
  ...p,
  hourly_units: { precipitation: "mm", wind_speed_10m: "km/h", wind_gusts_10m: "km/h", temperature_2m: "°C", precipitation_probability: "%", relative_humidity_2m: "%" },
  hourly: { time: Array.from({ length: 37 }, (_, i) => now / 1000 + 3600 * i), wind_speed_10m: Array.from({ length: 37 }, (_, i) => i), wind_gusts_10m: Array.from({ length: 37 }, (_, i) => i * 2), relative_humidity_2m: Array(37).fill(60), temperature_2m: Array(37).fill(24), precipitation_probability: [90, null, ...Array(35).fill(10)], precipitation: [75, ...Array(36).fill(1)] },
}));
const river = points.map(p => ({
  ...p, daily_units: { river_discharge: "m³/s" },
  daily: { time: Array.from({ length: 10 }, (_, i) => i - 7).map(i => (now - 12 * hour + i * 24 * hour) / 1000), river_discharge: [4, 3, null, 2, 1, 0, 1, 0, 1, 2] },
}));
function quake(evtype: string, time: number, lat = 17.385) {
  return { properties: { evtype, time: new Date(time).toISOString(), mag: 3.7, flynn_region: "FICTIONAL-SITE, INDIA", lat, lon: 78.4867 } };
}
const catalogue = (features: object[], count = features.length) => Response.json({ metadata: { count }, features });

test("each public provider refreshes once for all regions and only nearby catalog events count", async t => {
  // 21.8 is 491 km north and 22 is 513 km north of the city reference point.
  const features = [quake("ke", now), quake("se", now - hour, 21.8), quake("ke", now, 22), quake("ke", now, 40),
    quake("ke", now - 25 * hour), quake("kx", now), quake("ke", now + hour)];
  const urls: string[] = [];
  const monitor = environmentMonitor(async url => {
    const { hostname: host, searchParams } = new URL(String(url));
    urls.push(host);
    if (host === "www.seismicportal.eu") {
      assert.equal(searchParams.get("starttime"), "2025-12-02T12:00:00");
      // Every region needs its full search radius inside the one shared request.
      for (const r of regions) for (const [dLat, dLng] of [[4.5, 0], [-4.5, 0], [0, 4.5 / Math.cos(r.lat * Math.PI / 180)], [0, -4.5 / Math.cos(r.lat * Math.PI / 180)]]) {
        assert.ok(r.lat + dLat > Number(searchParams.get("minlat")) && r.lat + dLat < Number(searchParams.get("maxlat")));
        assert.ok(r.lng + dLng > Number(searchParams.get("minlon")) && r.lng + dLng < Number(searchParams.get("maxlon")));
      }
      return catalogue(features);
    }
    return Response.json(host === "api.open-meteo.com" ? weather : river);
  }, () => now);
  await Promise.all([monitor.refresh("weather"), monitor.refresh("river"), monitor.refresh("quakes")]);
  const app = operations({ file: ":memory:", exercise: true, environment: monitor.snapshot });
  t.after(() => app.locals.close());
  const base = await listen(app);
  const request = (region: string) => fetch(base + "/api/v1/environment/" + region, { headers: { "x-session-id": "1".repeat(32) } });
  const { feeds } = await (await request("hyderabad")).json();
  assert.equal(feeds.weather.provider, "open-meteo");
  assert.equal(feeds.river.provider, "glofas");
  assert.equal(feeds.weather.data.forecastMm, 24);
  assert.deepEqual(feeds.river.data.dischargeM3s, [0, 1, 2]);
  assert.deepEqual(feeds.river.data.flow, river[0].daily.river_discharge);
  assert.equal(feeds.river.data.times[7], now - 12 * hour);
  assert.equal(feeds.weather.data.times[0], now + hour);
  assert.equal(feeds.weather.data.windSeries[23], 24);
  assert.deepEqual(feeds.weather.data.rainMm, Array(24).fill(1));
  assert.equal(feeds.weather.data.gusts[23], 48);
  assert.equal(feeds.weather.data.temperatures.length, 24);
  assert.deepEqual(feeds.weather.data.rainChance.slice(0, 2), [null, 10], "the past hour is left out and a missing chance stays missing");
  assert.deepEqual(feeds.quakes.data.events[0].point, { lat: 17.385, lng: 78.4867 });
  assert.equal(feeds.quakes.data.count, 2);
  assert.equal(feeds.quakes.data.withinKm, 500);
  assert.equal(feeds.quakes.data.latest.km, 0);
  assert.equal(feeds.quakes.data.latest.place, "Fictional-Site, India");
  const distant = (await (await request("guwahati")).json()).feeds.quakes.data;
  assert.equal(distant.count, 0);
  assert.equal(distant.last, null);
  assert.equal((await request("unknown")).status, 404);
  assert.deepEqual(urls.sort(), ["api.open-meteo.com", "flood-api.open-meteo.com", "www.seismicportal.eu"]);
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
  assert.ok("provider" in cached && cached.provider === "open-meteo");
  assert.ok("received" in cached && cached.received === now);
  time += 5 * hour;
  assert.equal((read().weather as any).data.times[0], now + 6 * hour, "an older forecast still shows the next 24 hours, never the past");
  time += 7 * hour;
  assert.equal(read().weather.status, "unavailable");
  assert.equal("data" in read().weather, false);
});

test("empty, stalled, truncated or malformed earthquake lists cannot imply zero events", async () => {
  const recent = quake("ke", now - hour, 40);
  const undated = structuredClone(recent);
  undated.properties.time = "yesterday";
  for (const reply of [
    () => new Response(null, { status: 204 }), // EMSC's answer when nothing matches
    () => catalogue([]), () => catalogue([quake("ke", now - 73 * hour)]),
    () => catalogue([recent], 2), () => catalogue(Array(5000).fill(recent)), () => catalogue([undated]),
    () => new Response("busy", { status: 503 }),
  ]) {
    const monitor = environmentMonitor(async () => reply(), () => now);
    await monitor.refresh("quakes");
    assert.equal(monitor.snapshot("hyderabad")!.feeds.quakes.status, "unavailable");
  }
});

test("a quiet day still names the last nearby earthquake", async () => {
  const features = [quake("ke", now - hour, 40), quake("ke", now - 72 * hour, 19), quake("ke", now - 240 * hour)];
  const monitor = environmentMonitor(async () => catalogue(features), () => now);
  await monitor.refresh("quakes");
  const feed = monitor.snapshot("hyderabad")!.feeds.quakes as { status: string; data: { count: number; latest: null; last: { time: number; km: number } } };
  assert.equal(feed.status, "fresh");
  assert.equal(feed.data.count, 0);
  assert.equal(feed.data.latest, null);
  assert.deepEqual([feed.data.last.time, feed.data.last.km], [now - 72 * hour, 180]);
});

// The American forecast: one line for every 3 hours and every half degree.
const gfsHead = "time (UTC),latitude (degrees_north),longitude (degrees_east),ugrd10m (m s-1),vgrd10m (m s-1),pratesfc (kg m-2 s-1),tmp2m (K),rh2m (%)";
const half = (v: number) => Math.round(v * 2) / 2;
const gfs = (from: number, change = (row: (string | number)[], _step: number) => row) => [gfsHead, ...regions.flatMap(r => Array.from({ length: 14 }, (_, i) =>
  change([new Date(from + i * 3 * hour).toISOString().replace(".000", ""), half(r.lat).toFixed(1), half(r.lng).toFixed(1), 3, 4, i === 2 ? 0.001 : 0, 300.15, 55.4], i).join(",")))].join("\n");
const host = (url: unknown) => new URL(String(url)).hostname, primary = "api.open-meteo.com", second = "pae-paha.pacioos.hawaii.edu";

test("when the first weather service refuses, the American forecast takes its place and says so", async () => {
  const monitor = environmentMonitor((async (url: unknown) => host(url) === primary ? new Response("{}", { status: 429 }) : new Response(gfs(now))) as typeof fetch, () => now);
  await monitor.refresh("weather");
  const seen = monitor.snapshot("hyderabad")!, feed = seen.feeds.weather as any;
  assert.deepEqual([feed.status, feed.provider, feed.data.stepHours, feed.data.times.length], ["fresh", "noaa-gfs", 3, 8]);
  assert.deepEqual([feed.data.times[0], feed.data.forecastEnd], [now + 3 * hour, now + 24 * hour]);
  assert.deepEqual([feed.data.windKmh, feed.data.temperatureC, feed.data.humidityPct], [18, 27, 55]);
  assert.deepEqual([feed.data.rainMm.slice(0, 3), feed.data.forecastMm], [[0, 10.8, 0], 10.8], "a rate becomes the total of its 3 hours");
  const rows = series(seen), view = outlook(rows, now);
  assert.deepEqual([rows.cyclone.source, rows.landslide.source, rows.landslide.range], ["NOAA GFS", "NOAA GFS", "Next 24 hours, totals of 3 hours"]);
  assert.match(view.rain.detail, /11 mm in 3 hours$/);
  assert.equal(view.wind.detail, null, "this source has no gusts, so none are claimed");
});

test("a gap, a missing number or other units never become a calm forecast", async () => {
  const answers = [gfs(now, (row, i) => i === 5 ? row.with(3, "NaN") : row), gfs(now, (row, i) => i === 5 ? row.with(0, "2026-01-02T04:00:00Z") : row), gfs(now).replace("kg m-2 s-1", "mm/h"), gfs(now - 6 * hour), gfs(now + 3 * hour), gfsHead, "busy"];
  for (const text of answers) {
    const monitor = environmentMonitor((async (url: unknown) => host(url) === primary ? new Response("", { status: 503 }) : new Response(text)) as typeof fetch, () => now);
    await monitor.refresh("weather");
    assert.equal(monitor.snapshot("hyderabad")!.feeds.weather.status, "unavailable", text.slice(0, 40));
  }
});

test("a restart keeps the last forecast, and a service that refused is left alone until the next regular request", async t => {
  const dir = mkdtempSync(join(tmpdir(), "forecast-")), file = join(dir, "last.json");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let time = now, full = false, down = false;
  const asked: string[] = [];
  const get = async (url: unknown) => { asked.push(host(url));
    if (host(url) === second) return down ? new Response("", { status: 503 }) : new Response(gfs(Math.floor(time / (3 * hour)) * 3 * hour));
    return host(url) !== primary ? Response.json(river) : full ? Response.json({ error: true, reason: "Daily API request limit exceeded." }, { status: 429 }) : Response.json(weather); };
  const run = async () => { const m = environmentMonitor(get as typeof fetch, () => time, regions, false, file); m.start(); await new Promise(done => setTimeout(done, 60)); m.stop(); return m.snapshot("hyderabad")!.feeds.weather as any; };
  const calls = () => [primary, second].map(name => asked.filter(h => h === name).length);
  await run();
  time += 5 * hour;
  const before = environmentMonitor(get as typeof fetch, () => time, regions, false, file).snapshot("hyderabad")!.feeds.weather as any;
  assert.deepEqual([before.status, before.data.times[0]], ["fresh", time + hour], "the graph is there before anything is asked");
  await run();
  assert.deepEqual(calls(), [1, 0], "a restart asks nothing for six hours");
  time += 2 * hour; full = true;
  assert.equal((await run()).provider, "noaa-gfs");
  assert.deepEqual(calls(), [2, 1]);
  await run();
  assert.deepEqual(calls(), [2, 1]);
  time += 6 * hour; down = true;
  assert.deepEqual([(await run()).status, calls()], ["cached", [3, 2]], "the last forecast stays when both are silent");
  await run();
  assert.deepEqual(calls(), [3, 3], "only the service that did not refuse is asked again");
  time += 7 * hour;
  const seen = environmentMonitor(get as typeof fetch, () => time, regions, false, file).snapshot("hyderabad")!;
  assert.equal((seen.feeds.weather as any).reason, "limit");
  assert.deepEqual([series(seen).cyclone.feed.reason, series(seen).landslide.feed.reason], ["limit", "limit"]);
  writeFileSync(file, "{broken");
  assert.equal(environmentMonitor(get as typeof fetch, () => time, regions, false, file).snapshot("hyderabad")!.feeds.weather.status, "loading", "a damaged file is only a first start");
});
