import type { Router } from "express";
import { z } from "zod";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
import { unavailable } from "./shared/sqlite-incidents.ts";
import type { State } from "./operations.ts";

const review = z.strictObject({
  revision: z.int().positive(), mobility: z.boolean(), rising: z.boolean(), blocked: z.boolean(),
});
const reject = z.strictObject({ revision: z.int().positive(), unit: z.string().min(1) });

export function reviewBlocks(store: SqliteIncidents, incident: string, revision: number, unit: string) {
  const rows = store.db.prepare("SELECT kind,body FROM practice_reviews WHERE incident=? AND revision=? ORDER BY seq DESC")
    .all(incident, revision);
  const assessment = rows.find(r => r.kind === "assessment");
  return (assessment && JSON.parse(String(assessment.body)).blocked) ||
    rows.some(r => r.kind === "reject" && JSON.parse(String(r.body)).unit === unit);
}

export function rescueReview(store: SqliteIncidents, city: string, state: () => State, router: Router) {
  const db = store.db;
  db.exec(`CREATE TABLE IF NOT EXISTS practice_reviews(
    seq INTEGER PRIMARY KEY, incident TEXT REFERENCES incidents(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL, actor TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS review_lookup ON practice_reviews(incident,revision);
    CREATE TRIGGER IF NOT EXISTS sync_reviews AFTER INSERT ON practice_reviews
      BEGIN INSERT INTO coordination_events(topic,audience) VALUES('reports','city'); END;`);
  for (const kind of ["assessment", "reject"]) {
    router.post("/reports/:id/" + kind, (req,res) => {
      if (res.locals.desk !== city) return res.sendStatus(403);
      const input = kind === "assessment" ? review.parse(req.body) : reject.parse(req.body);
      const written = store.transact(() => {
        const item = store.get(String(req.params.id))?.incident;
        if (!item || item.report.region !== city || item.unitId || item.resident?.withdrawnAt ||
          item.revision !== input.revision || item.status !== "acknowledged") return false;
        db.prepare("INSERT INTO practice_reviews(incident,revision,actor,at,kind,body) VALUES(?,?,?,?,?,?)")
          .run(item.id,item.revision,res.locals.staff.auditId,Date.now(),kind,JSON.stringify(input));
        return true;
      });
      if (!written) return res.status(409).json({ error: "Refresh this report before reviewing it." });
      res.json({ exercise: true, saved: true });
    });
  }

  return () => {
    const linked = new Set(store.links().map(l => l.witness));
    const busy = new Set(db.prepare("SELECT unit FROM reservations UNION SELECT unit FROM practice_loans").all().map(r => r.unit));
    const units = state().units.filter(u => u.city === city && u.region === city && !busy.has(u.id) &&
      !u.demo && !u.paused && !u.stops.length && !u.aboard.length);
    const ranks = { critical: 3, urgent: 2, standard: 1 };
    return store.list().flatMap(({incident: i}) => {
      const r = i.report;
      if (linked.has(i.id) || r.region !== city || i.resident?.withdrawnAt || i.unitId ||
          !["flood","earthquake","cyclone","landslide"].includes(r.hazard)) return [];
      const rows = db.prepare("SELECT kind,body FROM practice_reviews WHERE incident=? AND revision=? ORDER BY seq DESC")
        .all(i.id, i.revision);
      const evidence = rows.find(e => e.kind === "assessment");
      const flags = evidence ? review.parse(JSON.parse(String(evidence.body))) : null;
      const rejected = new Set(rows.filter(e => e.kind === "reject").map(e => JSON.parse(String(e.body)).unit));
      const pin = r.point ?? i.resident?.addedPoint;
      const reason = i.status === "delivered" ? "Acknowledge the original before reviewing crews."
        : !pin ? "Confirm a location with the resident first." : i.outstanding === null ? "Headcount needs confirmation."
        : i.accessBlocked || flags?.blocked ? "Access blocked. Check another route." : null;
      const choices = reason ? [] : units.filter(u => !rejected.has(u.id) && !unavailable(i,u) &&
        u.equipment === (r.hazard === "flood" ? "boat" : "ground"))
        .sort((a,b) => a.capacity - b.capacity || a.name.localeCompare(b.name))
        .map(({id,name,capacity}) => ({id,name,capacity}));
      const score = { danger: ranks[r.priority], people: i.outstanding ?? 0, mobility: Number(!!flags?.mobility),
        rising: Number(!!flags?.rising), waiting: Math.max(0,Math.floor((Date.now() - Date.parse(i.receivedAt))/60000)) };
      return [{ id: i.id, revision: i.revision, status: i.status, priority: r.priority, people: i.outstanding,
        details: r.details, landmark: r.landmark, simulation: i.simulation, pin, flags, score, choices, reason, receivedAt: i.receivedAt }];
    }).sort((a,b) => b.score.danger-a.score.danger || b.score.people-a.score.people ||
      b.score.mobility-a.score.mobility || b.score.rising-a.score.rising || a.receivedAt.localeCompare(b.receivedAt));
  };
}
