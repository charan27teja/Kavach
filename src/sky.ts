// The sky over the Monitoring map: clouds as the weather satellite Meteosat saw them, and the wind and rain of the
// American global forecast (NOAA GFS). Each request covers the whole region. No city, report or person is ever sent.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const minute = 60_000, hour = 60 * minute;
/** West, south, east, north. The same extent as public/geo/sky/india.webp. */
export const EXTENT = [50, -8, 110, 42] as const;
const PAST = 12, WIDTH = 1300;
/** Pictures are used once they are an hour old. From then on EUMETSAT gives them to everybody without a licence of their own. */
const AGE = hour + 10 * minute;
const GFS = "https://pae-paha.pacioos.hawaii.edu/erddap/griddap/ncep_global.csv0?", STEP = 3 * hour, STEPS = 11;
const WIND_EVERY = 6 * hour, WIND_AGE = 12 * hour, LOOK = 10 * minute;

const across = (lng: number) => lng * Math.PI / 180 * 6378137, up = (lat: number) => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 6378137;
const iso = (t: number) => new Date(t).toISOString().slice(0, 19) + "Z";
export function cloudUrl(at: number) {
  const box = [across(EXTENT[0]), up(EXTENT[1]), across(EXTENT[2]), up(EXTENT[3])];
  return "https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers=msg_iodc:ir108&styles=&crs=EPSG:3857&format=image/jpeg&bbox=" + box.map(v => v.toFixed(0)).join(",")
    + "&width=" + WIDTH + "&height=" + Math.round(WIDTH * (box[3] - box[1]) / (box[2] - box[0])) + "&time=" + iso(at);
}
export function windUrl(from: number) {
  const box = `[(${iso(from)}):1:(${iso(from + (STEPS - 1) * STEP)})][(${EXTENT[3]}):2:(${EXTENT[1]})][(${EXTENT[0]}):2:(${EXTENT[2]})]`;
  return GFS + ["ugrd10m", "vgrd10m", "pratesfc"].map(name => encodeURIComponent(name + box)).join(",");
}

/** One value for every degree, row by row from the north-west. Wind in fifths of a metre per second, rain in tenths of a millimetre for each step. */
export type Wind = { from: number; step: number; steps: number; cols: number; rows: number; west: number; north: number; u: number[][]; v: number[][]; rain: number[][]; received: number };
/** Null when anything is missing or out of order. A gap is never filled in. */
export function readWind(text: string, from: number, received: number): Wind | null {
  const cols = EXTENT[2] - EXTENT[0] + 1, rows = EXTENT[3] - EXTENT[1] + 1, lines = text.trim().split("\n");
  if (lines.length !== cols * rows * STEPS) return null;
  const make = () => Array.from({ length: STEPS }, () => new Array<number>(cols * rows)), u = make(), v = make(), rain = make();
  for (let n = 0; n < lines.length; n++) {
    const [time, lat, lng, x, y, rate] = lines[n].split(","), t = Math.floor(n / (cols * rows)), cell = n % (cols * rows);
    if (Date.parse(time) !== from + t * STEP || +lat !== EXTENT[3] - Math.floor(cell / cols) || +lng !== EXTENT[0] + cell % cols || ![x, y, rate].every(value => value !== undefined && Number.isFinite(+value))) return null;
    u[t][cell] = Math.round(+x * 5); v[t][cell] = Math.round(+y * 5); rain[t][cell] = Math.round(Math.max(0, +rate) * STEP / 1000 * 10);
  }
  return { from, step: STEP, steps: STEPS, cols, rows, west: EXTENT[0], north: EXTENT[3], u, v, rain, received };
}

/** `folder` keeps what was received, so that a restart asks for nothing it already has. */
export function skyMonitor(get = fetch, clock = Date.now, folder?: string) {
  const pictures = new Map<number, Buffer>();
  let wind: Wind | null = null, windTried = 0, timer: NodeJS.Timeout | undefined, running = false, busy = false;
  const file = (name: string) => join(folder!, name), name = (at: number) => iso(at).replace(/:/g, "") + ".jpg";
  if (folder) try {
    mkdirSync(folder, { recursive: true });
    for (const entry of readdirSync(folder)) {
      const m = /^(\d{4}-\d\d-\d\dT\d\d)0000Z\.jpg$/.exec(entry);
      if (m) pictures.set(Date.parse(m[1] + ":00:00Z"), readFileSync(file(entry)));
    }
    wind = JSON.parse(readFileSync(file("wind.json"), "utf8"));
  } catch { /* The first start has nothing saved. */ }
  /** The full hours that should be here, the newest first. */
  const wanted = () => { const newest = Math.floor((clock() - AGE) / hour) * hour; return Array.from({ length: PAST + 1 }, (_, i) => newest - i * hour); };
  function forget() {
    const oldest = clock() - (PAST + 3) * hour;
    for (const at of pictures.keys()) if (at < oldest) { pictures.delete(at); if (folder) rmSync(file(name(at)), { force: true }); }
  }
  async function look() {
    if (busy) return;
    busy = true;
    try {
      forget();
      const [newest, ...earlier] = wanted();
      await clouds([newest]);
      await blow();
      await clouds(earlier); // only the time bar needs these
    } catch (error) { console.warn("The sky pictures were not saved. " + (error as Error).message); }
    finally { busy = false; }
  }
  async function clouds(times: number[]) {
    for (const at of times) {
      if (pictures.has(at)) continue;
      try {
        const response = await get(cloudUrl(at), { signal: AbortSignal.timeout(30_000), redirect: "error" });
        const data = Buffer.from(await response.arrayBuffer());
        // An hour without a picture is answered with an error text or an empty black image.
        if (!response.ok || !/^image\/jpeg/.test(response.headers.get("content-type") ?? "") || data[0] !== 0xff || data.length < 20_000) continue;
        pictures.set(at, data);
        if (folder) writeFileSync(file(name(at)), data);
      } catch { return; } // The service is not answering. Try again at the next look.
    }
  }
  async function blow() {
    if ((!wind || clock() - wind.received >= WIND_EVERY) && clock() - windTried >= 30 * minute) {
      windTried = clock();
      try {
        const from = Math.floor(clock() / STEP) * STEP, response = await get(windUrl(from), { signal: AbortSignal.timeout(50_000), redirect: "error" });
        const next = response.ok ? readWind(await response.text(), from, clock()) : null;
        if (next) { wind = next; if (folder) writeFileSync(file("wind.json"), JSON.stringify(next)); }
      } catch { /* Keep the last forecast until it is too old. */ }
    }
  }
  async function turn() { await look(); if (running) timer = setTimeout(() => void turn(), LOOK).unref(); }
  return {
    look,
    start() { if (!running) { running = true; void turn(); } },
    stop() { running = false; clearTimeout(timer); },
    picture: (at: number) => pictures.get(at) ?? null,
    /** The hours with a picture, the oldest first. The page always shows when a picture was taken. */
    clouds() { const from = clock() - (PAST + 3) * hour; return [...pictures.keys()].filter(at => at >= from).sort((a, b) => a - b); },
    wind: () => wind && clock() - wind.received < WIND_AGE ? wind : null,
  };
}
export type Sky = ReturnType<typeof skyMonitor>;
