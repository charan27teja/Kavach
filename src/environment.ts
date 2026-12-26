import { readFileSync, renameSync, writeFileSync } from "node:fs";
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
const HOURS = 37; // 24 hours, 12 hours of age, and the hour that has begun
/** The second weather service: the American global forecast (NOAA GFS), served by the Pacific Islands Ocean Observing
 *  System. No key, free to reuse. One value for every 3 hours and every half degree, about 55 km. */
const GFS = "https://pae-paha.pacioos.hawaii.edu/erddap/griddap/ncep_global.csvp?", GFS_STEP = 3;
const GFS_HEAD = "time (UTC),latitude (degrees_north),longitude (degrees_east),ugrd10m (m s-1),vgrd10m (m s-1),pratesfc (kg m-2 s-1),tmp2m (K),rh2m (%)";
const half = (v: number) => Math.round(v * 2) / 2;
function gfsUrl(regions: typeof defaults, now: number) {
  const lats = regions.map(r => half(r.lat)), lngs = regions.map(r => half(r.lng)), from = Math.floor(now / (GFS_STEP * hour)) * GFS_STEP * hour;
  const iso = (t: number) => new Date(t).toISOString().slice(0, 19) + "Z";
  const box = `[(${iso(from)}):1:(${iso(from + 39 * hour)})][(${Math.max(...lats)}):1:(${Math.min(...lats)})][(${Math.min(...lngs)}):1:(${Math.max(...lngs)})]`;
  return GFS + ["ugrd10m", "vgrd10m", "pratesfc", "tmp2m", "rh2m"].map(name => encodeURIComponent(name + box)).join(",");
}
function endpoints(regions: typeof defaults, now: number) {
  const coords = "latitude=" + regions.map(r => r.lat).join(",") + "&longitude=" + regions.map(r => r.lng).join(",");
  return {
    weather: "https://api.open-meteo.com/v1/forecast?" + coords +
      "&hourly=precipitation,wind_speed_10m,wind_gusts_10m,temperature_2m,precipitation_probability,relative_humidity_2m&forecast_hours=" + HOURS + "&timeformat=unixtime",
    river: "https://flood-api.open-meteo.com/v1/flood?" + coords +
      "&daily=river_discharge&past_days=7&forecast_days=3&timeformat=unixtime",
    quakes: "https://www.seismicportal.eu/fdsnws/event/1/query?format=json&" + quakeBox(regions) +
      "&starttime=" + new Date(now - 30 * day).toISOString().slice(0, 19) + "&limit=" + quakeLimit,
  };
}
// The free weather services allow a limited number of calls, and one request here covers every city. A forecast reaches
// far enough ahead that the desk can always show the next 24 hours until the following request, and one missed request.
const interval = { weather: 6 * hour, river: 6 * hour, quakes: 5 * minute };
const maxAge = { weather: 12 * hour, river: 24 * hour, quakes: 30 * minute };
const retryAfter = { weather: 30 * minute, river: 5 * minute, quakes: 5 * minute };
const grid = z.object({ latitude: z.number(), longitude: z.number() });
const series = <T extends z.ZodType>(item: T) => item.array().length(HOURS), sometimes = z.number().nullable();
const weather = grid.extend({
  hourly_units: z.object({ precipitation: z.literal("mm"), wind_speed_10m: z.literal("km/h"), wind_gusts_10m: z.literal("km/h"), temperature_2m: z.literal("°C"), precipitation_probability: z.literal("%"), relative_humidity_2m: z.literal("%") }),
  hourly: z.object({ time: series(z.int()), precipitation: series(z.number().nonnegative()), wind_speed_10m: series(z.number().nonnegative()), wind_gusts_10m: series(sometimes),
    temperature_2m: series(sometimes), precipitation_probability: series(sometimes), relative_humidity_2m: series(sometimes) }),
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
type Sample = { provider: "open-meteo" | "noaa-gfs" | "glofas" | "emsc"; at: number; data: object };
type State = { checked: number; received: number; failed: boolean; refused?: number; sample?: Sample };
/** Everything a weather service sent, from the hour or step that has begun. The desk shows the next 24 hours of it. */
type Weather = { grid: { latitude: number; longitude: number }; stepHours: number; times: number[]; rainMm: number[]; windSeries: number[];
  gusts: (number | null)[]; temperatures: (number | null)[]; rainChance: (number | null)[]; humidity: (number | null)[] };
const tenth = (v: number) => Math.round(v * 10) / 10;
function nextDay(all: Weather, now: number) {
  const from = all.times.findIndex(t => t > now), size = 24 / all.stepHours;
  if (from < 1 || from + size > all.times.length) return null;
  const take = <T>(list: T[]) => list.slice(from, from + size), rainMm = take(all.rainMm), times = take(all.times);
  return { grid: all.grid, stepHours: all.stepHours, times, rainMm, windSeries: take(all.windSeries), gusts: take(all.gusts), temperatures: take(all.temperatures), rainChance: take(all.rainChance),
    temperatureC: all.temperatures[from - 1], humidityPct: all.humidity[from - 1], windKmh: all.windSeries[from - 1],
    forecastMm: tenth(rainMm.reduce((a, b) => a + b, 0)), forecastEnd: times.at(-1)! };
}
function parseGfs(text: string, now: number, regions: typeof defaults): (Sample | undefined)[] {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  if (head !== GFS_HEAD) throw Error("Unexpected forecast columns");
  const wanted = new Set(regions.map(r => half(r.lat) + "," + half(r.lng))), cells = new Map<string, number[][]>();
  for (const line of lines) {
    const [time, lat, lng, ...rest] = line.split(","), key = +lat + "," + +lng;
    if (wanted.has(key)) cells.set(key, [...(cells.get(key) ?? []), [Date.parse(time), ...rest.map(Number)]]);
  }
  return regions.map(r => {
    const rows = cells.get(half(r.lat) + "," + half(r.lng)) ?? [], at = rows[0]?.[0];
    // A gap or a missing number leaves the city without a forecast. It is never filled in.
    if (rows.length < 36 / GFS_STEP + 1 || rows.flat().some(v => !Number.isFinite(v)) || rows.some((row, i) => row[0] !== at + i * GFS_STEP * hour) || at > now || now - at >= GFS_STEP * hour) return;
    const data: Weather = { grid: { latitude: half(r.lat), longitude: half(r.lng) }, stepHours: GFS_STEP, times: rows.map(row => row[0]),
      // The rain rate is a mean over the step that ends at this time.
      rainMm: rows.map(row => tenth(Math.max(0, row[3]) * GFS_STEP * 3600)), windSeries: rows.map(row => tenth(Math.hypot(row[1], row[2]) * 3.6)),
      temperatures: rows.map(row => tenth(row[4] - 273.15)), humidity: rows.map(row => Math.round(row[5])), gusts: rows.map(() => null), rainChance: rows.map(() => null) };
    return { provider: "noaa-gfs", at, data };
  });
}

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
      // Hourly precipitation totals end at the timestamp, so the hour that has begun is not part of the next 24.
      const { hourly } = row.data, at = hourly.time[0] * 1000;
      if (at > now || now - at >= 2 * hour || hourly.time.some((t, j) => t !== hourly.time[0] + j * 3600)) return;
      const data: Weather = { grid: cell.data, stepHours: 1, times: hourly.time.map(t => t * 1000), rainMm: hourly.precipitation, windSeries: hourly.wind_speed_10m,
        gusts: hourly.wind_gusts_10m, temperatures: hourly.temperature_2m, rainChance: hourly.precipitation_probability, humidity: hourly.relative_humidity_2m };
      return { provider: "open-meteo", at, data };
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

export function environmentMonitor(get = fetch, clock = Date.now, regions = defaults, offline = false, file?: string) {
  const state = new Map<string, State>();
  // What the last run received, so that a restart asks nothing it already knows. The age limits below still apply.
  if (file && !offline) try { for (const [key, value] of Object.entries(JSON.parse(readFileSync(file, "utf8")) as Record<string, State>)) if (value.checked <= clock() && (!key.endsWith("weather") || !value.sample || (value.sample.data as Weather).stepHours)) state.set(key, value); } catch { /* The first start has no file. */ }
  function keep() {
    if (!file) return;
    try { writeFileSync(file + ".new", JSON.stringify(Object.fromEntries(state))); renameSync(file + ".new", file); } catch (error) { console.warn("The last forecast was not saved. " + (error as Error).message); }
  }
  const sources = Object.keys(interval) as Source[];
  const timers = new Map<Source, NodeJS.Timeout>();
  let running = false;
  async function refresh(source: Source) {
    if (offline) return;
    let samples: (Sample | undefined)[] = [], refused = state.get(regions[0].id + source)?.refused;
    // A service that said its daily allowance is used up is left alone until the next regular request.
    if (!refused || clock() - refused >= interval[source] - hour) {
      refused = undefined;
      try {
        const response = await get(endpoints(regions, clock())[source], { signal: AbortSignal.timeout(9000), redirect: "error" });
        if (response.status === 429) refused = clock();
        if (response.ok) samples = parse(source, await response.json(), clock(), regions);
      } catch { /* Each feed fails independently. Keep the prior receipt time. */ }
    }
    if (source === "weather" && !samples.some(Boolean)) try {
      const response = await get(gfsUrl(regions, clock()), { signal: AbortSignal.timeout(45_000), redirect: "error" });
      if (response.ok) samples = parseGfs(await response.text(), clock(), regions);
    } catch { /* Both weather services failed. */ }
    const checked = clock();
    regions.forEach(({ id }, i) => {
      const key = id + source, old = state.get(key), sample = samples[i];
      state.set(key, sample ? { checked, received: checked, sample, failed: false, ...(refused ? { refused } : {}) }
        : { checked, received: old?.received ?? 0, sample: old?.sample, failed: true, ...(refused ? { refused } : {}) });
    });
    keep();
  }
  // A single grid with no mapped river must not cause repeated national queries.
  const lost = (source: Source) => regions.every(r => state.get(r.id + source)?.failed !== false);
  const later = (source: Source, ms: number) => void timers.set(source, setTimeout(() => void poll(source), ms).unref());
  async function poll(source: Source) {
    await refresh(source);
    if (running) later(source, lost(source) ? retryAfter[source] : interval[source]);
  }
  return {
    refresh,
    start() {
      if (running || offline) return;
      running = true;
      for (const source of sources) {
        const wait = lost(source) ? 0 : Math.min(...regions.map(r => state.get(r.id + source)?.checked ?? 0)) + interval[source] - clock();
        if (wait > 0) later(source, wait); else void poll(source);
      }
    },
    stop() { running = false; for (const timer of timers.values()) clearTimeout(timer); },
    snapshot(region: string) {
      if (!regions.some(r => r.id === region)) return null;
      const now = clock();
      const feeds = Object.fromEntries(sources.map(source => {
        const record = state.get(region + source);
        if (!record) return [source, { status: offline ? "unavailable" : "loading" }];
        const { received, checked, sample, failed, refused } = record;
        const data = sample && (source === "weather" ? nextDay(sample.data as Weather, now) : sample.data);
        if (!sample || !data || now - received >= maxAge[source] || now - sample.at >= maxAge[source] + (source === "weather" ? GFS_STEP * hour : 0))
          return [source, { status: "unavailable", checked, ...(refused ? { reason: "limit" } : {}) }];
        return [source, { status: failed || now - received > interval[source] + minute ? "cached" : "fresh",
          checked, received, ...sample, data }];
      }));
      return { exercise: true, region, feeds };
    },
    /** Rain and highest wind of the next 24 hours in every city, for one map of the country. */
    around() {
      const now = clock();
      return regions.flatMap(({ id }) => {
        const record = state.get(id + "weather"), all = record?.sample && now - record.received < maxAge.weather ? nextDay(record.sample.data as Weather, now) : null;
        return all ? [{ id, mm: all.forecastMm, kmh: Math.max(...all.windSeries) }] : [];
      });
    },
  };
}
