import express from "express";
import { z } from "zod";
import { dutyAlerts, defaultPolicy } from "./duty-alerts.ts";
import { practiceTransfers } from "./practice-transfers.ts";
import { rescueReview } from "./rescue-review.ts";
import { mountMobile } from "./mobile-access.ts";
import type { State } from "./operations.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
// @ts-expect-error Shared browser catalogue.
import { cityOf } from "../public/command-cities.js";

const seat = z.enum(["duty", "backup", "command", "state", "national"]);
type Seat = z.infer<typeof seat>;
export function coordination(store: SqliteIncidents, state: () => State, city: string,
  valid: (token: string) => boolean, policy = defaultPolicy) {
  const db = store.db;
  const province = cityOf(city).state.toLowerCase().replace(/[^a-z]+/g, "-");
  const alerts = dutyAlerts(store, city, policy);
  const transfers = practiceTransfers(store, state, city, province);
  // Event IDs are committed with the source update. Never put reports, tokens or contact fields in SSE.
  db.exec("CREATE TABLE IF NOT EXISTS coordination_events(seq INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT, audience TEXT)");
  for (const [table, topic, audience] of [
    ["incidents", "reports", "'city'"],
    ["duty_alerts", "alerts", "'city'"],
    ["desk_requests", "transfers", "CASE WHEN json_extract(NEW.body,'$.to')='national' THEN 'national' ELSE 'state' END"],
    ["practice_requests", "transfers", `CASE WHEN json_extract(NEW.body,'$.desk')='india' THEN 'national'
      WHEN json_array_length(NEW.body,'$.escalations')>0 THEN 'state' ELSE 'city' END`],
  ]) {
    for (const operation of ["INSERT","UPDATE"]) db.exec(`
      CREATE TRIGGER IF NOT EXISTS sync_${table}_${operation} AFTER ${operation} ON ${table}
      BEGIN INSERT INTO coordination_events(topic,audience) VALUES('${topic}',${audience}); END;`);
  }
  db.exec(`CREATE TRIGGER IF NOT EXISTS sync_incidents_delete AFTER DELETE ON incidents
    BEGIN INSERT INTO coordination_events(topic,audience) VALUES('reports','city'); END;
    CREATE TRIGGER IF NOT EXISTS sync_positions AFTER UPDATE ON incidents
    WHEN json_extract(NEW.snapshot,'$.lastPosition') IS NOT json_extract(OLD.snapshot,'$.lastPosition')
    BEGIN INSERT INTO coordination_events(topic,audience) VALUES('positions','city'); END;`);

  const router = express.Router();
  // A practice administrator may open different simulated seats in separate browser sessions.
  // Bind each seat once. Never accept a desk, actor or unit owner from an action payload.
  const seats = new Map<string, { seat: Seat; expires: number }>();
  const key = (res: express.Response) => res.locals.staff.auditId + "/" + res.locals.owner;
  router.post("/seat", (req, res) => {
    const body = z.strictObject({ seat }).parse(req.body);
    const id = key(res);
    const prior = seats.get(id);
    if (prior && prior.seat !== body.seat) return res.status(409).json({ error: "Open a separate practice session." });
    seats.set(id, { seat: body.seat, expires: res.locals.staff.until });
    res.json({ exercise: true, seat: body.seat });
  });
  router.use((_req, res, next) => {
    const selected = seats.get(key(res))?.seat;
    if (!selected) return res.status(403).json({ error: "Open a practice seat first." });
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
  const recommendations = rescueReview(store, city, state, router);
  const cursor = () => Number(db.prepare("SELECT COALESCE(MAX(seq),0) n FROM coordination_events").get()!.n);
  router.get("/", (_req, res) => {
    alerts.tick();
    const desk = res.locals.desk;
    const snapshot = store.transact(() => ({
      exercise: true, cursor: cursor(), desk, city, province, seat: res.locals.seat,
      warnings: desk === city ? alerts.list() : [],
      recommendations: desk === city ? recommendations() : [],
      reports: desk === city ? store.list().flatMap(({ incident: i }) =>
        i.report.region !== city || i.resident?.withdrawnAt || i.report.hazard === "fire" ? [] :
          [{ id: i.id, revision: i.revision, priority: i.report.priority, status: i.status, remaining: i.outstanding,
             unit: i.unitId, name: state().units.find(u => u.id === i.unitId)?.name, blocked: i.accessBlocked,
             position: i.lastPosition }]) : [],
      requests: transfers.list(desk), available: transfers.available(desk),
      reserves: transfers.reserves.snapshot(desk),
    }));
    res.json(snapshot);
  });

  const subscribers = new Set<() => void>();
  const streams = new Set<express.Response>();
  router.get("/live", (req, res) => {
    const start = z.coerce.number().int().nonnegative().parse(req.get("Last-Event-ID") ?? req.query.since ?? 0);
    let last = Math.min(start, cursor());
    const audience = res.locals.desk === city ? "city" : res.locals.seat;
    const token = res.locals.token;
    res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
    res.flushHeaders();
    res.write(": connected\n\n");
    let heartbeat = Date.now();
    function push() {
      if (!valid(token)) return void res.end();
      if (res.writableNeedDrain || res.writableEnded) return;
      const rows = db.prepare(`SELECT seq,topic FROM coordination_events WHERE seq>? AND
        (?='city' OR audience='national' OR audience=?) ORDER BY seq LIMIT 100`).all(last,audience,audience);
      for (const row of rows) {
        last = Number(row.seq);
        if (!res.write("id: " + last + "\ndata: " + JSON.stringify(row.topic) + "\n\n")) break;
      }
      if (Date.now() - heartbeat >= 15000) {
        heartbeat = Date.now();
        res.write(": heartbeat\n\n");
      }
    }
    subscribers.add(push);
    streams.add(res);
    res.on("close", () => { subscribers.delete(push); streams.delete(res); });
    push();
  });
  const timer = setInterval(() => {
    try {
      for (const [id, entry] of seats) if (entry.expires <= Date.now()) seats.delete(id);
      alerts.tick();
      for (const push of subscribers) push();
    } catch { console.error("Practice coordination refresh failed. Retrying."); }
  }, 500);
  timer.unref();
  return { router, close() { clearInterval(timer); for (const stream of streams) stream.end(); } };
}
