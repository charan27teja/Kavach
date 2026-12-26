// A silent area is no report: nobody called. The officer can turn it into a case, so that a crew goes and looks.
import express from "express";
import { z } from "zod";
import { haversineKm } from "./geo.ts";
import { practiceReport } from "./practice-report.ts";
import { randomUUID } from "node:crypto";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";

const OWNER = "silent-areas";
const input = z.strictObject({ point: z.strictObject({ lat: z.number().min(17).max(17.8), lng: z.number().min(78).max(79) }), homes: z.int().min(1).max(50_000), expected: z.number().min(0).max(10_000), level: z.number().min(0).max(12) });
export function silentDesk(store: SqliteIncidents, o: { beside: (point: { lat: number; lng: number }) => string; clock?: () => number }) {
  const router = express.Router(); // mounted behind the officer check of the desk
  router.post("/", (req, res) => {
    const { point, homes, expected, level } = input.parse(req.body);
    const before = store.list().find(({ owner, incident: i }) => owner === OWNER && i.status !== "rescued" && i.report.point && haversineKm(i.report.point, point) < 0.4);
    if (before) return res.json({ id: before.incident.id, known: true });
    const item = practiceReport({ clientReportId: randomUUID(), region: "hyderabad", hazard: "flood", channel: "field", priority: "urgent", people: null, point, landmark: ("Silent area, " + o.beside(point).replace(/^Near/, "near")).slice(0, 160),
      details: "Nobody has called from here. About " + homes + " buildings stand in the water if the river is " + level.toFixed(1) + " m above normal, and about " + Math.round(expected) + " calls were expected. The network may be down. Go and look." }, new Date((o.clock ?? Date.now)()).toISOString());
    const done = store.insert(OWNER, item);
    if (!done.ok) return res.status(409).json({ error: done.error });
    res.json({ id: done.incident.id, known: false });
  });
  return { router };
}
