import express from "express";
import { z } from "zod";
import { practiceSync } from "./practice-sync.ts";
import { dutyAlerts, defaultPolicy } from "./duty-alerts.ts";
import { practiceTransfers } from "./practice-transfers.ts";
import { rescueReview } from "./rescue-review.ts";
import { mountMobile } from "./mobile-access.ts";
import type { State } from "./operations.ts";
import { crewsOf, viewOf } from "./shared/crews.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
// @ts-expect-error Shared browser catalogue.
import { cityOf } from "../public/command-cities.js";

const seat = z.enum(["duty", "backup", "command", "state", "national"]);
type Seat = z.infer<typeof seat>;
export function coordination(store: SqliteIncidents, state: () => State, city: string,
  valid: (token: string) => boolean, policy = defaultPolicy, clock?: () => number) {
  const db = store.db;
  const province = cityOf(city).state.toLowerCase().replace(/[^a-z]+/g, "-");
  const alerts = dutyAlerts(store, city, policy, clock);
  const transfers = practiceTransfers(store, state, city, province);
  const live = practiceSync(store, city);
  const router = express.Router();
  // A practice administrator may open different simulated seats in separate browser sessions.
  // Bind each seat once. Never accept a desk, actor or unit owner from an action payload.
  const seats = new Map<string, { seat: Seat; region: string; expires: number }>();
  const key = (res: express.Response) => res.locals.staff.auditId + "/" + res.locals.owner;
  router.post("/seat", (req, res) => {
    const body = z.strictObject({ seat, region:z.string().optional() }).parse(req.body);
    const region = body.region ?? city;
    if (region !== city && (!req.app.locals.regional || !cityOf(region) || body.seat==="state" || body.seat==="national"))
      return res.status(403).json({error:"Select a city warning desk."});
    const id = key(res);
    const prior = seats.get(id);
    if (prior && (prior.seat !== body.seat || prior.region !== region)) return res.status(409).json({ error: "Open a separate practice session." });
    seats.set(id, { seat: body.seat, region, expires: res.locals.staff.until });
    res.json({ exercise: true, seat: body.seat });
  });
  router.use((req, res, next) => {
    const bound = seats.get(key(res));
    if (!bound) return res.status(403).json({ error: "Open a practice seat first." });
    const selected = bound.seat;
    res.locals.alertRegion = bound.region;
    if (bound.region !== city && !["/","/live"].includes(req.path) && !req.path.startsWith("/notifications/"))
      return res.status(403).json({error:"This desk handles city warnings only."});
    res.locals.seat = selected;
    res.locals.desk = selected === "state" ? province : selected === "national" ? "india" : city;
    next();
  });
  alerts.mount(router);
  mountMobile(router, city, name => {
    const crew = state().units.find(u => u.name === name && u.city === city);
    return !!crew && !!db.prepare("SELECT 1 FROM reservations WHERE unit=?").get(crew.id);
  });
  transfers.mount(router);
  const review = rescueReview(store, city, state);
  review.mount(router, res => res.locals.desk === city ? city : null);
  const cursor = live.cursor;
  router.get("/", (req, res) => {
    alerts.tick();
    const region = res.locals.alertRegion;
    if (region !== city) return res.json({exercise:true, regional:true, warningsOnly:true,
      seat:res.locals.seat, city:region, name:cityOf(region).name, desk:region, cursor:cursor(), warnings:alerts.list(region)});
    const desk = res.locals.desk;
    const snapshot = store.transact(() => ({
      exercise: true, regional: !!req.app.locals.regional, cursor: cursor(), desk, city, province, seat: res.locals.seat,
      warnings: desk === city ? alerts.list() : [],
      processing: desk === city ? req.app.locals.reviewState?.(city) : undefined,
      recommendations: desk === city ? review.list(city) : [],
      reports: desk === city ? store.list().flatMap(({ incident: i }) =>
        i.report.region !== city || i.resident?.withdrawnAt || i.report.hazard === "fire" ? [] :
          (i.runs && crewsOf(i).length ? crewsOf(i).map(unit => viewOf(i, unit)) : [i]).map(i => // one line for each crew
          ({ id: i.id, revision: i.revision, priority: i.report.priority, status: i.status, remaining: i.outstanding,
             unit: i.unitId, name: state().units.find(u => u.id === i.unitId)?.name, blocked: i.accessBlocked,
             position: i.lastPosition }))) : [],
      requests: transfers.list(desk), available: transfers.available(desk),
      reserves: transfers.reserves.snapshot(desk),
    }));
    res.json(snapshot);
  });

  router.get("/live", (req,res) => {
    const token = res.locals.token;
    live.open(req,res,{role:"duty",seat:res.locals.seat,region:res.locals.alertRegion},()=>valid(token));
  });
  const timer = setInterval(() => {
    try {
      for (const [id, entry] of seats) if (entry.expires <= Date.now()) seats.delete(id);
      alerts.tick();
      live.push();
    } catch { console.error("Practice coordination refresh failed. Retrying."); }
  }, 500);
  timer.unref();
  return { router, alerts, city, live, review, seatFor: (res: express.Response) => seats.get(key(res)), reserves: transfers.reserves, close() {
    clearInterval(timer);
    live.close();
  }};
}
