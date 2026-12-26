import { readFileSync } from "node:fs";
import { z } from "zod";

const feed = z.object({ features: z.array(z.object({ geometry: z.unknown().optional(), properties: z.object({
  eventtype: z.string(), eventname: z.string(), iscurrent: z.union([z.boolean(),z.enum(["true","false"])]),
  iso3: z.string().nullish(), affectedcountries: z.array(z.object({iso3:z.string().nullish()})).nullish(),
  eventid: z.int().positive().optional(), episodeid: z.int().positive().optional(), alertlevel: z.string().optional(),
  severitydata: z.object({ severity: z.number() }).nullish(), fromdate: z.string().optional(), todate: z.string().optional(),
}) })) });
type Event = z.infer<typeof feed>["features"][number]["properties"];

// GDACS draws a storm the way the weather offices do: where it was, where it may go, the cone of uncertainty around that
// and how far winds of 60, 90 and 120 km/h reach.
const ring = z.array(z.tuple([z.number(), z.number()]).rest(z.number())).min(3);
const shapes = z.object({ features: z.array(z.object({ geometry: z.object({ type: z.string(), coordinates: z.unknown() }).nullish(),
  properties: z.object({ Class: z.string().nullish(), polygonlabel: z.string().nullish(), forecast: z.union([z.boolean(), z.string()]).nullish(), polygondate: z.string().nullish() }) })) });
export type Storm = { name: string; alert: string; windKmh: number | null; from: string; to: string;
  path: { lat: number; lng: number; at: number; forecast: boolean; kind: string | null }[]; cone: [number, number][] | null; zones: { kmh: number; ring: [number, number][] }[] };
const short = (v: number) => Math.round(v * 100) / 100;
/** Fewer corners, so that a page can draw it on a small map. */
function thin(points: number[][], most = 90): [number, number][] {
  const step = Math.max(1, Math.ceil(points.length / most));
  return points.filter((_, i) => i % step === 0).map(([lng, lat]) => [short(lng), short(lat)]);
}
export function readStorm(event: Event, input: unknown): Storm | null {
  const { features } = shapes.parse(input), from = event.fromdate ?? "", year = Number(from.slice(0, 4));
  const rings = features.flatMap(f => { const r = f.geometry?.type === "Polygon" && z.array(ring).min(1).safeParse(f.geometry.coordinates); return r && r.success ? [{ kind: f.properties.Class ?? "", label: f.properties.polygonlabel ?? "", ring: r.data[0] as number[][] }] : []; });
  const lines = features.flatMap(f => { const r = f.geometry?.type === "LineString" && z.array(z.tuple([z.number(), z.number()]).rest(z.number())).min(2).safeParse(f.geometry.coordinates); return r && r.success ? [{ label: f.properties.polygonlabel ?? null, forecast: String(f.properties.forecast) === "true", ends: r.data as number[][] }] : []; });
  const near = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.08;
  const path = rings.filter(r => r.kind.startsWith("Point_Polygon_Point_")).flatMap(r => {
    const when = /^(\d\d)\/(\d\d) (\d\d):(\d\d) UTC$/.exec(r.label);
    if (!when || !year) return [];
    const [, day, month, hour, minute] = when.map(Number), first = Number(from.slice(5, 7));
    const xs = r.ring.map(p => p[0]), ys = r.ring.map(p => p[1]), at = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const into = lines.find(l => near(l.ends.at(-1)!, at)), out = lines.find(l => near(l.ends[0], at));
    return [{ lng: short(at[0]), lat: short(at[1]), at: Date.UTC(year + (month < first ? 1 : 0), month - 1, day, hour, minute), forecast: !!into?.forecast, kind: into?.label ?? out?.label ?? null }];
  }).sort((a, b) => a.at - b.at);
  if (path.length < 2) return null;
  const cone = rings.find(r => r.kind === "Poly_Cones");
  return { name: event.eventname.replace(/-\d\d$/, "").toLowerCase().replace(/^./, c => c.toUpperCase()), alert: event.alertlevel ?? "", windKmh: event.severitydata ? Math.round(event.severitydata.severity) : null, from, to: event.todate ?? "",
    path, cone: cone ? thin(cone.ring) : null,
    zones: rings.flatMap(r => { const kmh = Number(/^(\d+) km\/h$/.exec(r.label)?.[1]); return kmh ? [{ kmh, ring: thin(r.ring) }] : []; }).sort((a, b) => a.kmh - b.kmh) };
}
/** The latest storms that touched India, so that the map has something true to show before the first answer. */
export const pastStorms: Storm[] = JSON.parse(readFileSync(new URL("../data/past-cyclones.json", import.meta.url), "utf8"));


const geoPoint = z.object({
  type: z.literal("Point"),
  coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
});

export function cycloneMonitor(get = fetch, clock = Date.now) {
  let last: { names: string[], points: { name:string; lat:number; lng:number }[], tracks: Storm[], at: number } | null = null;
  const drawn = new Map<string, Storm | null>(); // a new episode has a new number, so an old one never changes
  async function draw(p: Event): Promise<Storm | null> {
    if (!p.eventid || !p.episodeid) return null;
    const key = p.eventid + "/" + p.episodeid;
    if (!drawn.has(key)) try {
      const response = await get(`https://www.gdacs.org/gdacsapi/api/polygons/getgeometry?eventtype=TC&eventid=${p.eventid}&episodeid=${p.episodeid}`, {signal:AbortSignal.timeout(20000),redirect:"error"});
      if (!response.ok) return null;
      drawn.set(key, readStorm(p, await response.json()));
    } catch { return null; }
    return drawn.get(key) ?? null;
  }
  let previous: Storm | null = pastStorms.at(-1) ?? null;
  let timer: NodeJS.Timeout | undefined;
  let running = false;
  async function refresh() {
    try {
      const response = await get("https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC",
        {signal:AbortSignal.timeout(12000),redirect:"error"});
      if (!response.ok) return;
      const { features } = feed.parse(await response.json());
      const active = features.filter(({properties:p}) => p.eventtype === "TC" && String(p.iscurrent) === "true"
        && (p.iso3 === "IND" || p.affectedcountries?.some(c => c.iso3 === "IND")));
      const points = active.flatMap(f => {
        const point = geoPoint.safeParse(f.geometry);
        if (!point.success) return [];
        const [lng, lat] = point.data.coordinates;
        return [{ name: f.properties.eventname, lat, lng }];
      });
      const tracks = (await Promise.all(active.slice(0, 3).map(f => draw(f.properties)))).filter(s => s !== null);
      last = { names: [...new Set(active.map(f => f.properties.eventname))], points, tracks, at: clock() };
      // The storm before: the newest one of the list that touched India and is over.
      const over = features.map(f => f.properties).filter(p => p.eventtype === "TC" && String(p.iscurrent) !== "true" && (p.iso3 === "IND" || p.affectedcountries?.some(c => c.iso3 === "IND")) && p.todate).sort((a, b) => b.todate!.localeCompare(a.todate!))[0];
      if (over && (!previous || over.todate! > previous.to)) previous = (await draw(over)) ?? previous;
    } catch { /* Age out unavailable feeds independently of the drill. */ }
  }
  async function poll() {
    await refresh();
    if (running) timer = setTimeout(poll, 900000).unref();
  }
  return {
    refresh, snapshot: () => last && clock() - last.at < 1800000 ? last : null,
    /** The last storm that is over. It is history, never a warning. */
    before: () => previous,
    start() { if (!running) { running = true; void poll(); } },
    stop() { running = false; clearTimeout(timer); },
  };
}
