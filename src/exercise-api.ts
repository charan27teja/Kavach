import { readForReview } from "./ai/report-reader.ts";
import type { AiGateway } from "./ai/gateway.ts";
import express from "express";
import { AlertFeed, drillPolicy, pendingSOS, type Escalation } from "./shared/alerts.ts";
import { practiceReport } from "./practice-report.ts";
import { MemoryIncidentStore, type IncidentStore, type Entry } from "./shared/incident-store.ts";
import { filters, reportInput, updateInput, hazards } from "./shared/contracts.ts";
import { acceptRun, addRuns, advanceRun, viewOf } from "./shared/crews.ts";
import type { Incident, IncidentEvent, Queue } from "./shared/contracts.ts";

type Staff = { role: "admin" | "operator" | "super"; unitId?: string; city: string; auditId: string };


// One isolated exercise per app. No real notifications or operational resource changes.
// All checks and writes below are synchronous. A database implementation must do
// revision checks, unit reservation and event insertion in the same transaction.
export function exerciseApi(desk: string, unitExists: (id: string) => boolean,
  store: IncidentStore = new MemoryIncidentStore(), alerts = new AlertFeed(),
  policy: Escalation = drillPolicy, clock = Date.now, reader: AiGateway | null = null) {
  if (!(Number.isSafeInteger(policy.backupMs) && Number.isSafeInteger(policy.commandMs)
      && policy.backupMs > 0 && policy.commandMs > policy.backupMs)) throw Error("Invalid escalation policy.");
  const router = express.Router();
  const timestamp = () => new Date(clock()).toISOString();
  function record(item: Incident, actor: IncidentEvent["actor"], action: IncidentEvent["action"], decisionBy?: string, unitId = item.unitId) {
    item.events.push({
      revision: item.revision, status: item.status, at: timestamp(),
      actor, action, unitId, ...(decisionBy ? { decisionBy } : {}), rescued: item.rescued, accessBlocked: item.accessBlocked,
    });
  }
  function project(item: Incident, res: express.Response) {
    if (res.locals.staff?.role === "admin") return item;
    // A crew sees its own share of the people, never the plans of the others.
    const own = res.locals.staff?.role === "operator" ? viewOf(item, res.locals.staff.unitId) : item, { runs, ...seen } = own;
    // Only the officer calls back. The resident sees the own number.
    if (res.locals.staff && seen.resident?.phone) seen.resident = { ...seen.resident, phone: undefined };
    return { ...seen, events: item.events.map(({ decisionBy, ...event }) => event) };
  }
  function visible(entry: Entry, res: express.Response) {
    const who: Staff | undefined = res.locals.staff;
    if (!who) return entry.owner === res.locals.owner;
    return who.city === desk && (who.role === "admin" ||
      (who.role === "operator" && !!who.unitId && (who.unitId === entry.incident.unitId || !!entry.incident.runs?.some((r) => r.unitId === who.unitId))));
  }

  /** Several crews for one report. Only a desk that knows how many people each crew takes can do this. */
  function send(item: Incident, units: string[]): string | null {
    if (!store.seats) return "This desk sends one crew to each report.";
    return addRuns(item, units.map((id) => ({ id, seats: store.seats!(id) ?? 0 })));
  }
  router.get("/hazards", (_req, res) => res.json({ exercise: true, hazards }));
  router.get("/inbox", (req, res) => {
    const who: Staff | undefined = res.locals.staff;
    if (!who) return res.status(401).json({ error: "Staff login required." });
    if (who.city !== desk || who.role !== "admin") return res.status(403).json({ error: "Officer access required." });
    const { region, hazard } = filters.parse(req.query);
    const matches = (r: { region: string; hazard: string }) =>
      (!region || r.region === region) && (!hazard || r.hazard === hazard);
    const witnesses = new Set(store.links?.().map(link => link.witness));
    const items = Array.from(store.list(), entry => entry.incident)
      .filter(i => !witnesses.has(i.id) && matches(i.report));
    res.json({ exercise: true, sos: pendingSOS(items, clock(), policy), alerts: alerts.list().filter(matches) });
  });
  router.post("/reports", (req, res) => {
    const report = reportInput.parse(req.body);
    const owner: string = res.locals.owner;
    const item = practiceReport(report, timestamp());
    const result = store.insert(owner, item);
    if (!result.ok) return res.status(409).json({ error: result.error });
    res.status(result.created ? 201 : 200).json(project(result.incident, res));
  });
  router.get("/incidents", (req, res) => {
    const { region, hazard } = filters.parse(req.query);
    const incidents = Array.from(store.list())
      .filter(entry => visible(entry, res))
      .map(entry => project(entry.incident, res))
      .filter(({ report }) => (!region || report.region === region) && (!hazard || report.hazard === hazard));
    res.json({ exercise: true, incidents } satisfies Queue);
  });
  router.get("/incidents/:id", (req, res) => {
    const entry = store.get(req.params.id);
    if (!entry || !visible(entry, res)) return res.status(404).json({ error: "Incident not found." });
    res.json(project(entry.incident, res));
  });
  router.post("/incidents/:id/reading", async (req,res) => {
    const who: Staff | undefined = res.locals.staff;
    if (!who || who.city !== desk || who.role !== "admin")
      return res.status(who ? 403 : 401).json({error:"Officer access required."});
    const entry = store.get(req.params.id);
    if (!entry || entry.incident.resident?.withdrawnAt) return res.status(404).json({error:"Incident not found."});
    const item = structuredClone(entry.incident);
    if (item.revision !== req.body?.revision) return res.status(409).json({error:"Stale revision."});
    const result = await readForReview(item, req.body?.sharePracticeText === true ? reader : null);
    if (store.get(item.id)?.incident.revision !== result.revision)
      return res.status(409).json({error:"Report changed during review."});
    res.set("Cache-Control","no-store").json(result);
  });
  router.post("/incidents/:id/events", (req, res) => {
    const who: Staff | undefined = res.locals.staff;
    if (!who) return res.status(401).json({ error: "Staff login required." });
    const { revision, command } = updateInput.parse(req.body);
    const officerAction = command.action === "acknowledge" || command.action === "dispatch" || command.action === "reinforce";
    if (who.city !== desk || who.role === "super" || (who.role === "admin") !== officerAction)
      return res.status(403).json({ error: "Wrong role or desk." });
    const entry = store.get(req.params.id);
    if (!entry || !visible(entry, res)) return res.status(404).json({ error: "Incident not found." });
    const item = structuredClone(entry.incident);
    if (officerAction && res.locals.officerRegion && item.report.region !== res.locals.officerRegion)
      return res.status(403).json({error:"Use the officer desk for this city."});
    const conflict = (error: string) => res.status(409).json({ error });
    if (revision !== item.revision) return conflict("Stale revision. Refresh the incident.");
    switch (command.action) {
      case "acknowledge":
        if (item.status !== "delivered") return conflict("Already acknowledged.");
        item.status = "acknowledged";
        break;
      case "dispatch":
        if (item.status !== "acknowledged") return conflict("Expected an acknowledged report.");
        if (![command.unitId, ...(command.more ?? [])].every(unitExists)) return command.review
          ? conflict("The crew is no longer available. Review the current choices.")
          : res.status(404).json({ error: "Unknown unit." });
        item.verifiedPoint = command.verifiedPoint;
        if (command.more && (command.more.length || (item.outstanding ?? 0) > (store.seats?.(command.unitId) ?? Infinity))) {
          const no = send(item, [command.unitId, ...command.more]);
          if (no) return conflict(no);
          break;
        }
        item.unitId = command.unitId;
        item.status = "assigned";
        break;
      case "reinforce": {
        if (!["assigned", "accepted", "in_progress"].includes(item.status)) return conflict("Expected a report that a crew is working on.");
        if (!command.units.every(unitExists)) return res.status(404).json({ error: "Unknown unit." });
        const no = send(item, command.units);
        if (no) return conflict(no);
        break;
      }
      case "accept":
        if (item.runs) {
          const no = acceptRun(item, who.unitId!);
          if (no) return conflict(no);
          break;
        }
        if (item.status !== "assigned") return conflict("Expected an assignment.");
        item.status = "accepted";
        break;
      case "progress":
        if (item.runs) {
          const no = advanceRun(item, who.unitId!, command, timestamp());
          if (no) return conflict(no);
          break;
        }
        if (item.status !== "accepted" && item.status !== "in_progress")
          return conflict("Expected an accepted, active assignment.");
        if (command.rescued < item.rescued || (item.report.people !== null && command.rescued > item.report.people))
          return conflict("Invalid cumulative rescue count.");
        item.rescued = command.rescued;
        item.outstanding = item.report.people === null ? null : item.report.people - item.rescued;
        item.accessBlocked = command.accessBlocked;
        if (command.position) item.lastPosition = { point: command.position, at: timestamp() };
        item.status = item.outstanding === 0 ? "rescued" : "in_progress";
        break;
    }
    item.revision++;
    record(item, who.role, command.action, who.auditId, who.role === "operator" && item.runs ? who.unitId! : command.action === "reinforce" ? command.units[0] : item.unitId);
    const result = store.commit(revision, item, undefined, command.action === "dispatch" ? command.review : undefined);
    if (!result.ok) return conflict(result.error);
    res.json(project(result.incident, res));
  });
  return router;
}
