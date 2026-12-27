// How wet the ground of Hyderabad is. Rain brings a slope down when the ground is already full of water, so this says more
// about a landslide than the rain of tomorrow. NASA POWER publishes it for every day, about three days late, without a key:
// GWETTOP, the wetness of the top of the soil from 0 (dry) to 1 (full), and the rain of the day. One value stands for a
// square of about 50 km. Only the fixed middle of the city and dates are ever sent.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { z } from "zod";

const hour = 3600_000, day = 24 * hour;
const EVERY = 12 * hour, AGAIN = 30 * 60_000, SPAN = 45 * day;
const stamp = (t: number) => new Date(t).toISOString().slice(0, 10).replaceAll("-", "");
export const soilUrl = (now: number) => "https://power.larc.nasa.gov/api/temporal/daily/point?" + new URLSearchParams({ parameters: "GWETTOP,PRECTOTCORR", community: "AG", latitude: "17.4", longitude: "78.45", start: stamp(now - SPAN), end: stamp(now), format: "JSON" });
const daily = z.record(z.string().regex(/^\d{8}$/), z.number());
const answer = z.object({ header: z.object({ fill_value: z.number() }), properties: z.object({ parameter: z.object({ GWETTOP: daily, PRECTOTCORR: daily }) }) });
export type SoilDay = { at: number; wet: number; mm: number };
/** Oldest first. A day that is not measured yet carries a fill value and is left out, never filled in. */
export function readSoil(input: unknown, now: number): SoilDay[] | null {
  const read = answer.safeParse(input);
  if (!read.success) return null;
  const { GWETTOP: wet, PRECTOTCORR: rain } = read.data.properties.parameter;
  const list = Object.keys(wet).sort().map((d) => ({ at: Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6)), wet: wet[d], mm: rain[d] ?? -1 })).filter((d) => d.wet >= 0 && d.wet <= 1 && d.mm >= 0 && d.at <= now);
  return list.length ? list : null;
}
export function soilMonitor(get = fetch, clock = Date.now, file?: string) {
  let saved: { received: number; days: SoilDay[] } | null = null, tried = 0, timer: NodeJS.Timeout | undefined, running = false;
  if (file) try { saved = JSON.parse(readFileSync(file, "utf8")); } catch { /* The first start has no file. */ }
  async function look() {
    const now = clock();
    if (now - (saved?.received ?? 0) < EVERY || now - tried < AGAIN) return;
    tried = now;
    try {
      const response = await get(soilUrl(now), { signal: AbortSignal.timeout(45_000), redirect: "error" }), days = response.ok ? readSoil(await response.json(), now) : null;
      if (!days) return;
      saved = { received: now, days };
      if (file) { writeFileSync(file + ".new", JSON.stringify(saved)); renameSync(file + ".new", file); }
    } catch (error) { console.warn("The wetness of the ground was not read. " + (error as Error).message); }
  }
  async function turn() { await look(); if (running) timer = setTimeout(() => void turn(), AGAIN).unref(); }
  return { look, start() { if (!running) { running = true; void turn(); } }, stop() { running = false; clearTimeout(timer); }, snapshot: () => saved ? { days: saved.days } : null, seen: () => saved?.received ?? null };
}
export type Soil = ReturnType<typeof soilMonitor>;
