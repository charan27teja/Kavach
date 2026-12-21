import express from "express";
import { randomUUID } from "node:crypto";
import { MemoryIncidentStore, type IncidentStore, type Entry } from "./shared/incident-store.ts";
import { filters, reportInput, updateInput, hazards } from "./shared/contracts.ts";
import type { Incident, IncidentEvent, Queue } from "./shared/contracts.ts";

type Staff = { role: "admin" | "operator" | "super"; unitId?: string; city: string };


// One isolated exercise per app. No real notifications or operational resource changes.
// All checks and writes below are synchronous. A database implementation must do
// revision checks, unit reservation and event insertion in the same transaction.
export function exerciseApi(desk: string, unitExists: (id: string) => boolean,
  store: IncidentStore = new MemoryIncidentStore()) {
  const router = express.Router();
  function record(item: Incident, actor: IncidentEvent["actor"]) {
    item.events.push({
      revision: item.revision, status: item.status, at: new Date().toISOString(),
      actor, rescued: item.rescued, accessBlocked: item.accessBlocked,
    });
  }
  function visible(entry: Entry, res: express.Response) {
    const who: Staff | undefined = res.locals.staff;
    if (!who) return entry.owner === res.locals.owner;
    return who.city === desk && (who.role === "admin" ||
      (who.role === "operator" && who.unitId === entry.incident.unitId));
  }

  router.get("/hazards", (_req, res) => res.json({ exercise: true, hazards }));
  router.post("/reports", (req, res) => {
    const report = reportInput.parse(req.body);
    const owner: string = res.locals.owner;
    const item: Incident = {
      id: randomUUID(), exercise: true, report, receivedAt: new Date().toISOString(),
      status: "delivered", revision: 1, verifiedPoint: null, unitId: null, lastPosition: null,
      rescued: 0, outstanding: report.people, accessBlocked: false, events: [],
    };
    record(item, "resident");
    const result = store.insert(owner, item);
    if (!result.ok) return res.status(409).json({ error: result.error });
    res.status(result.created ? 201 : 200).json(result.incident);
  });
  router.get("/incidents", (req, res) => {
    const { region, hazard } = filters.parse(req.query);
    const incidents = Array.from(store.list())
      .filter(entry => visible(entry, res))
      .map(entry => entry.incident)
      .filter(({ report }) => (!region || report.region === region) && (!hazard || report.hazard === hazard));
    res.json({ exercise: true, incidents } satisfies Queue);
  });
  router.get("/incidents/:id", (req, res) => {
    const entry = store.get(req.params.id);
    if (!entry || !visible(entry, res)) return res.status(404).json({ error: "Incident not found." });
    res.json(entry.incident);
  });
  router.post("/incidents/:id/events", (req, res) => {
    const who: Staff | undefined = res.locals.staff;
    if (!who) return res.status(401).json({ error: "Staff login required." });
    const { revision, command } = updateInput.parse(req.body);
    const officerAction = command.action === "acknowledge" || command.action === "dispatch";
    if (who.city !== desk || who.role === "super" || (who.role === "admin") !== officerAction)
      return res.status(403).json({ error: "Wrong role or desk." });
    const entry = store.get(req.params.id);
    if (!entry || !visible(entry, res)) return res.status(404).json({ error: "Incident not found." });
    const item = structuredClone(entry.incident);
    const conflict = (error: string) => res.status(409).json({ error });
    if (revision !== item.revision) return conflict("Stale revision. Refresh the incident.");
    switch (command.action) {
      case "acknowledge":
        if (item.status !== "delivered") return conflict("Already acknowledged.");
        item.status = "acknowledged";
        break;
      case "dispatch":
        if (item.status !== "acknowledged") return conflict("Expected an acknowledged report.");
        if (!unitExists(command.unitId)) return res.status(404).json({ error: "Unknown unit." });
        item.unitId = command.unitId;
        item.verifiedPoint = command.verifiedPoint;
        item.status = "assigned";
        break;
      case "accept":
        if (item.status !== "assigned") return conflict("Expected an assignment.");
        item.status = "accepted";
        break;
      case "progress":
        if (item.status !== "accepted" && item.status !== "in_progress")
          return conflict("Expected an accepted, active assignment.");
        if (command.rescued < item.rescued || (item.report.people !== null && command.rescued > item.report.people))
          return conflict("Invalid cumulative rescue count.");
        item.rescued = command.rescued;
        item.outstanding = item.report.people === null ? null : item.report.people - item.rescued;
        item.accessBlocked = command.accessBlocked;
        if (command.position) item.lastPosition = { point: command.position, at: new Date().toISOString() };
        item.status = item.outstanding === 0 ? "rescued" : "in_progress";
        break;
    }
    item.revision++;
    record(item, who.role);
    const result = store.commit(revision, item);
    if (!result.ok) return conflict(result.error);
    res.json(result.incident);
  });
  return router;
}
