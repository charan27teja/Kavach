import { replay } from "./forecast.ts";
import { readFileSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import type { Router } from "express";
// @ts-expect-error Shared browser city catalogue.
import { cityOf } from "../public/command-cities.js";

const history = JSON.parse(readFileSync(new URL("../data/landslide-history.json", import.meta.url), "utf8")).counts;

// Exercise-only units and cutoffs. Never turn provider observations into public warnings.
const profiles = [
  { key: "jal", name: "Flood", metric: "River rise", unit: "m", threshold: 4, offset: 7 },
  { key: "bhu", name: "Earthquake", metric: "Ground motion", unit: "mg", threshold: 80, offset: 42 },
  { key: "cyclone", name: "Cyclone", metric: "Wind gust", unit: "km/h", threshold: 90, offset: 69 },
  { key: "landslide", name: "Landslide", metric: "Slope movement", unit: "mm/h", threshold: 8, offset: 94 },
];
const interval = 5000;
export const limits = {watch:0.75, alert:1, emergency:1.2, clearSamples:3};
export function drill(region: string, now: number, config = limits) {
  if (!(config.watch > 0 && config.watch < config.alert && config.alert < config.emergency &&
    Number.isInteger(config.clearSamples) && config.clearSamples > 0 && config.clearSamples <= 10)) throw Error("Invalid exercise thresholds");
  const tick = Math.floor(now / interval);
  return profiles.map(profile => {
    const { offset, threshold, key } = profile;
    const sample = (t: number) => {
      const phase = ((t + offset) % 120 + 120) % 120;
      const pulse = Math.max(0, 1 - Math.abs(phase - 60) / 31);
      const wave = key === "bhu" ? 0.08 + 1.2 * pulse ** 3 + 0.06 * Math.cos(t * 7)
        : 0.45 + 0.79 * pulse + 0.055 * Math.sin(t * (key === "jal" ? 0.26 : 1.4));
      return Math.round(threshold * wave * 100) / 100;
    };
    const values = Array.from({length: 61}, (_, i) => sample(tick - 60 + i));
    const value = values[60];
    const limit = threshold * config.alert;
    let start = -1, clear = 0;
    values.forEach((v,i) => {
      if (v >= limit) {
        if (start < 0) start = i;
        clear = 0;
      } else if (++clear >= config.clearSamples) start = -1;
    });
    const level = value >= threshold * config.emergency ? "Emergency" : value >= limit ? "Alert"
      : start >= 0 ? "Recovery" : value >= threshold * config.watch ? "Watch" : "Normal";
    const since = (tick - 60 + start) * interval;
    return { ...profile, threshold:limit, values, value, level, at: tick * interval,
      alert: start < 0 ? null : { id: [region,key,since].join(":"), since, region, desk:region,
        severity:level, trigger:profile.metric, limit, observed:values[start], unit:profile.unit, exercise:true } };
  });
}

export function watchRoutes(router: Router, db: DatabaseSync, environment?: (region: string) => object | null) {
  db.exec("CREATE TABLE IF NOT EXISTS drill_ack (id TEXT PRIMARY KEY, acknowledged INTEGER NOT NULL)");
  const frames = replay();
  router.get("/replay/hyderabad", (_req,res) => res.json({ exercise:true, frames }));
  const receipt = db.prepare("SELECT acknowledged FROM drill_ack WHERE id=?");
  router.get("/watch/:region", (req, res) => {
    const region = req.params.region;
    if (!cityOf(region)) return res.status(404).json({error: "Unknown city"});
    const tracks = drill(region, Date.now()).map(track => ({ ...track,
      acknowledged: track.alert ? receipt.get(track.alert.id)?.acknowledged ?? null : null }));
    res.set("Cache-Control", "no-store").json({exercise: true, tracks, history: history[region], context: environment?.(region) ?? null});
  });
  router.post("/watch/:region/ack", (req, res) => {
    const region = req.params.region;
    const id = req.body?.id;
    if (!cityOf(region) || !id || !drill(region, Date.now()).some(t => t.alert?.id === id))
      return res.status(409).json({error: "This practice warning is no longer active."});
    db.prepare("INSERT OR IGNORE INTO drill_ack VALUES (?,?)").run(id, Date.now());
    res.json(receipt.get(id));
  });
}
