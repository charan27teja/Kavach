import { z } from "zod";
import { haversineKm } from "./geo.ts";

// Fixed public reference points. Never pass a device pin or a report to a provider.
export const regions = [
  { id: "hyderabad", lat: 17.385, lng: 78.4867 },
  { id: "alappuzha", lat: 9.4981, lng: 76.3388 },
  { id: "guwahati", lat: 26.1445, lng: 91.7362 },
];
const defaults = regions;
const minute = 60_000, hour = 60 * minute, day = 24 * hour;
const quakeKm = 500, quakeLimit = 5000;
// One request covers every region. Pad the outermost cities by the search radius.
function quakeBox(regions: typeof defaults) {
  const pad = quakeKm / 111 + 0.2, lats = regions.map(r => r.lat), lngs = regions.map(r => r.lng);
  const minlat = Math.min(...lats) - pad, maxlat = Math.max(...lats) + pad;
  const wide = pad / Math.cos(Math.max(Math.abs(minlat), Math.abs(maxlat)) * Math.PI / 180);
  return Object.entries({ minlat, maxlat, minlon: Math.min(...lngs) - wide, maxlon: Math.max(...lngs) + wide })
    .map(([key, v]) => key + "=" + v.toFixed(2)).join("&");
}
function endpoints(regions: typeof defaults, now: number) {
  const coords = "latitude=" + regions.map(r => r.lat).join(",") + "&longitude=" + regions.map(r => r.lng).join(",");
  return {
    weather: "https://api.open-meteo.com/v1/forecast?" + coords +
      "&current=temperature_2m,relative_humidity_2m,wind_speed_10m&hourly=precipitation,wind_speed_10m,wind_gusts_10m,temperature_2m,precipitation_probability&forecast_hours=25&timeformat=unixtime",
    river: "https://flood-api.open-meteo.com/v1/flood?" + coords +
      "&daily=river_discharge&past_days=7&forecast_days=3&timeformat=unixtime",
    quakes: "https://www.seismicportal.eu/fdsnws/event/1/query?format=json&" + quakeBox(regions) +
      "&starttime=" + new Date(now - 30 * day).toISOString().slice(0, 19) + "&limit=" + quakeLimit,
  };
}
const interval = { weather: 15 * minute, river: 6 * hour, quakes: 5 * minute };
const maxAge = { weather: 2 * hour, river: 24 * hour, quakes: 30 * minute };
const grid = z.object({ latitude: z.number(), longitude: z.number() });
const weather = grid.extend({
  current_units: z.object({ temperature_2m: z.literal("°C"), relative_humidity_2m: z.literal("%"), wind_speed_10m: z.literal("km/h") }),
  current: z.object({ time: z.int(), temperature_2m: z.number(), relative_humidity_2m: z.number().min(0).max(100), wind_speed_10m: z.number().nonnegative() }),
  hourly_units: z.object({ precipitation: z.literal("mm"), wind_speed_10m: z.literal("km/h"), wind_gusts_10m: z.literal("km/h"), temperature_2m: z.literal("°C"), precipitation_probability: z.literal("%") }),
  hourly: z.object({ time: z.int().array().length(25), precipitation: z.number().nonnegative().array().length(25), wind_speed_10m: z.number().nonnegative().array().length(25),
    wind_gusts_10m: z.number().nonnegative().nullable().array().length(25), temperature_2m: z.number().nullable().array().length(25), precipitation_probability: z.number().min(0).max(100).nullable().array().length(25) }),
});
const river = grid.extend({
  daily_units: z.object({ river_discharge: z.literal("m³/s") }),
  daily: z.object({ time: z.int().array().length(10), river_discharge: z.number().nonnegative().nullable().array().length(10) }),
});
const catalog = z.object({
  metadata: z.object({ count: z.int() }),
  features: z.array(z.object({ properties: z.object({
    evtype: z.string(), time: z.iso.datetime({ offset: true }), mag: z.number().nullable(), flynn_region: z.string().nullable(),
    lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180),
  }) })),
});
const placeName = (s: string) => s.toLowerCase().replace(/(^|[\s.(-])\p{L}/gu, c => c.toUpperCase());
type Source = keyof ReturnType<typeof endpoints>;
type Sample = { provider: "open-meteo" | "glofas" | "emsc"; at: number; data: object };
type State = { checked: number; received: number; failed: boolean; sample?: Sample };

function parse(source: Source, input: unknown, now: number, regions: typeof defaults): (Sample | undefined)[] {
  if (source === "quakes") {
    const { metadata, features } = catalog.parse(input);
    // EMSC sends no generation time. The Indian subcontinent has several listed quakes a day, so an
    // empty month or three silent days means a stalled catalogue, never a quiet city.
    const listed = features.map(f => ({ ...f.properties, at: Date.parse(f.properties.time) })).filter(p => p.at <= now);
    if (metadata.count !== features.length || features.length >= quakeLimit
      || !listed.some(p => now - p.at < 3 * day)) throw Error("Incomplete or stalled earthquake catalogue");
    return regions.map(region => {
      // Event codes: known and suspected earthquakes. Blasts and mine collapses are excluded.
      const month = listed.flatMap(p => {
        const point = { lat: p.lat, lng: p.lon }, km = haversineKm(region, point);
        return ["ke", "se"].includes(p.evtype) && km <= quakeKm ? [{ point, time: p.at, km: Math.round(km),
          magnitude: p.mag, place: p.flynn_region && placeName(p.flynn_region) }] : [];
      }).sort((a, b) => b.time - a.time);
      const events = month.filter(e => e.time >= now - day);
      return { provider: "emsc", at: now, data: { withinKm: quakeKm, events, count: events.length, latest: events[0] ?? null, last: month[0] ?? null } };
    });
  }
  if (!Array.isArray(input) || input.length !== regions.length) throw Error("Unexpected location count");
  return regions.map((region, i) => {
    const cell = grid.safeParse(input[i]);
    if (!cell.success || haversineKm(region, { lat: cell.data.latitude, lng: cell.data.longitude }) > 25) return;
    if (source === "weather") {
      const row = weather.safeParse(input[i]);
      if (!row.success) return;
      const { current, hourly } = row.data, at = current.time * 1000;
      // Hourly precipitation totals end at the timestamp. Exclude the previous hour.
      if (Math.abs(now - at) > hour || hourly.time.some((t, j) => t !== Math.floor(current.time / 3600) * 3600 + j * 3600)) return;
      const mm = hourly.precipitation.slice(1).reduce((a, b) => a + b, 0);
      return { provider: "open-meteo", at, data: {
        grid: cell.data, times: hourly.time.slice(1).map(t => t * 1000),
        rainMm: hourly.precipitation.slice(1), windSeries: hourly.wind_speed_10m.slice(1),
        gusts: hourly.wind_gusts_10m.slice(1), temperatures: hourly.temperature_2m.slice(1), rainChance: hourly.precipitation_probability.slice(1),
        temperatureC: current.temperature_2m, humidityPct: current.relative_humidity_2m,
        windKmh: current.wind_speed_10m, forecastMm: Math.round(mm * 10) / 10, forecastEnd: hourly.time[24] * 1000 } };
    }
    const row = river.safeParse(input[i]);
    if (!row.success) return;
    const { time, river_discharge } = row.data.daily, at = time[7] * 1000;
    if (river_discharge[7] === null || at > now || now - at >= 24 * hour
      || time.some((t, j) => t !== time[0] + j * 86400)) return;
    return { provider: "glofas", at, data: { grid: cell.data, dischargeM3s: river_discharge.slice(7),
      times: time.map(t => t * 1000), flow: river_discharge } };
  });
}

export function environmentMonitor(get = fetch, clock = Date.now, regions = defaults, offline = false) {
  const state = new Map<string, State>();
  const sources = Object.keys(interval) as Source[];
  const timers = new Map<Source, NodeJS.Timeout>();
  let running = false;
  async function refresh(source: Source) {
    if (offline) return;
    let samples: (Sample | undefined)[] = [];
    try {
      const response = await get(endpoints(regions, clock())[source], { signal: AbortSignal.timeout(9000), redirect: "error" });
      if (response.ok) samples = parse(source, await response.json(), clock(), regions);
    } catch { /* Each feed fails independently. Keep the prior receipt time. */ }
    const checked = clock();
    regions.forEach(({ id }, i) => {
      const key = id + source, old = state.get(key), sample = samples[i];
      state.set(key, sample ? { checked, received: checked, sample, failed: false }
        : { checked, received: old?.received ?? 0, sample: old?.sample, failed: true });
    });
  }
  async function poll(source: Source) {
    await refresh(source);
    if (running) {
      // A single grid with no mapped river must not cause repeated national queries.
      const retry = regions.every(r => state.get(r.id + source)?.failed);
      timers.set(source, setTimeout(() => void poll(source), retry ? Math.min(interval[source], 5 * minute) : interval[source]).unref());
    }
  }
  return {
    refresh,
    start() {
      if (running || offline) return;
      running = true;
      for (const source of sources) void poll(source);
    },
    stop() { running = false; for (const timer of timers.values()) clearTimeout(timer); },
    snapshot(region: string) {
      if (!regions.some(r => r.id === region)) return null;
      const now = clock();
      const feeds = Object.fromEntries(sources.map(source => {
        const record = state.get(region + source);
        if (!record) return [source, { status: offline ? "unavailable" : "loading" }];
        const { received, checked, sample, failed } = record;
        if (!sample || now - received >= maxAge[source] || now - sample.at >= maxAge[source])
          return [source, { status: "unavailable", checked }];
        return [source, { status: failed || now - received > interval[source] + minute ? "cached" : "fresh",
          checked, received, ...sample }];
      }));
      return { exercise: true, region, feeds };
    },
  };
}
