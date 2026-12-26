import { z } from "zod";

const feed = z.object({ features: z.array(z.object({ properties: z.object({
  eventtype: z.string(), eventname: z.string(), iscurrent: z.union([z.boolean(),z.enum(["true","false"])]),
  iso3: z.string().nullish(), affectedcountries: z.array(z.object({iso3:z.string().nullish()})).nullish(),
}) })) });

export function cycloneMonitor(get = fetch, clock = Date.now) {
  let last: { names: string[], at: number } | null = null;
  let timer: NodeJS.Timeout | undefined;
  let running = false;
  async function refresh() {
    try {
      const response = await get("https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC",
        {signal:AbortSignal.timeout(12000),redirect:"error"});
      if (!response.ok) return;
      const { features } = feed.parse(await response.json());
      const names = features.map(f => f.properties).filter(p => p.eventtype === "TC" && String(p.iscurrent) === "true"
        && (p.iso3 === "IND" || p.affectedcountries?.some(c => c.iso3 === "IND"))).map(p => p.eventname);
      last = { names: [...new Set(names)], at: clock() };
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
