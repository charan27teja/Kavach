// How close a report is to ground that is known to be dangerous. Only what we have on file counts: the places in Hyderabad
// that flooded before, each with its source in data/hyderabad.json, and the steep ground of our own height map.
import { readFileSync } from "node:fs";
import { loadCity } from "./city.ts";
import { CONFIG } from "./config.ts";
import { haversineKm } from "./geo.ts";
import type { Hazard } from "./shared/contracts.ts";

type Spot = { lat: number; lng: number };
export type Prone = (p: Spot) => { points: number; near: string };
type Ground = { west: number; south: number; step: number; cols: number; rows: number; steep: number[] };
let ground: Ground | null = null;

/** Nothing for a city or a disaster without such a map, so that the officer never sees a guess. */
export function proneIn(region: string, hazard: Hazard): Prone | undefined {
  if (region !== "hyderabad") return undefined;
  const [inside, close, near] = CONFIG.PRONE_POINTS;
  if (hazard === "flood") {
    const floods = loadCity().floods;
    return (p) => {
      const [best] = floods.map((f) => ({ f, km: Math.max(0, haversineKm(p, f) - f.radius / 1000) })).sort((a, b) => a.km - b.km || b.f.date.localeCompare(a.f.date)), name = best.f.name + " (" + best.f.date.slice(0, 4) + ")";
      return { points: best.km === 0 ? inside : best.km <= 1 ? close : best.km <= 3 ? near : 0, near: best.km === 0 ? "Inside an area that flooded before: " + name : best.km.toFixed(1) + " km from an area that flooded before: " + name };
    };
  }
  if (hazard === "landslide") return ({ lat, lng }) => {
    ground ??= JSON.parse(readFileSync(new URL("../public/geo/ground-hyderabad.json", import.meta.url), "utf8")) as Ground;
    const i = Math.round((lng - ground.west) / ground.step), j = Math.round((lat - ground.south) / ground.step);
    if (i < 0 || j < 0 || i >= ground.cols || j >= ground.rows) return { points: 0, near: "Outside our height map" };
    const degrees = ground.steep[j * ground.cols + i] / 10;
    return { points: degrees >= 8 ? inside : degrees >= 5 ? close : degrees >= 3 ? near : 0, near: "Slopes of up to " + degrees.toFixed(0) + "° around this place" };
  };
  return undefined;
}
