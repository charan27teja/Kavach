import { z } from "zod";

const feed = z.object({ features: z.array(z.object({ geometry: z.unknown().optional(), properties: z.object({
  eventtype: z.string(), eventname: z.string(), iscurrent: z.union([z.boolean(),z.enum(["true","false"])]),
  iso3: z.string().nullish(), affectedcountries: z.array(z.object({iso3:z.string().nullish()})).nullish(),
}) })) });

const geoPoint = z.object({
  type: z.literal("Point"),
  coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
});

export function cycloneMonitor(get = fetch, clock = Date.now) {
  let last: { names: string[], points: { name:string; lat:number; lng:number }[], at: number } | null = null;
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
      last = { names: [...new Set(active.map(f => f.properties.eventname))], points, at: clock() };
    } catch { /* Age out unavailable feeds independently of the drill. */ }
  }
  async function poll() {
    await refresh();
    if (running) timer = setTimeout(poll, 900000).unref();
  }
  return {
    refresh, snapshot: () => last && clock() - last.at < 1800000 ? last : null,
    start() { if (!running) { running = true; void poll(); } },
    stop() { running = false; clearTimeout(timer); },
  };
}
