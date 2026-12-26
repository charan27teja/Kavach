// One report can need more than one crew. Each crew has a run of its own: how many people it takes, how far it is and
// how many it has brought out. The fields of the report itself stay the sum, so every older screen still reads right.
import type { Incident, Point } from "./contracts.ts";

export type Run = NonNullable<Incident["runs"]>[number];
const sum = (runs: Run[], of: (r: Run) => number) => runs.reduce((n, r) => n + of(r), 0);
const active = (i: Incident) => (i.runs ?? []).filter((r) => r.status !== "done");

/** The crews that are busy with this report. A crew that brought out everybody it could take is free again. */
export function crewsOf(i: Incident): string[] {
  if (i.status === "rescued") return [];
  return i.runs ? active(i).map((r) => r.unitId) : i.unitId ? [i.unitId] : [];
}
/** People who have no place on any crew yet. */
export function unseated(i: Incident): number {
  if (i.outstanding === null || i.status === "rescued") return 0;
  if (!i.runs) return i.unitId ? 0 : i.outstanding;
  return Math.max(0, i.outstanding - sum(active(i), (r) => r.seats - r.rescued));
}
/** The report always shows the sum of its runs. */
function settle(i: Incident) {
  const runs = i.runs!, now = active(i), lead = now[0];
  i.rescued = sum(runs, (r) => r.rescued);
  i.outstanding = i.report.people! - i.rescued;
  i.status = i.outstanding === 0 ? "rescued" : i.rescued || runs.some((r) => r.status === "in_progress") ? "in_progress" : runs.some((r) => r.status === "accepted") ? "accepted" : "assigned";
  i.accessBlocked = now.some((r) => r.accessBlocked);
  if (lead) Object.assign(i, { unitId: lead.unitId, lastPosition: lead.lastPosition });
  else if (i.outstanding) Object.assign(i, { unitId: null, lastPosition: null });
}
/** Gives each crew as many people as it can take. Returns why it cannot. */
export function addRuns(i: Incident, crews: { id: string; seats: number }[]): string | null {
  if (i.report.people === null) return "Ask for the number of people before sending more than one crew.";
  if (new Set(crews.map((c) => c.id)).size !== crews.length || crews.some((c) => crewsOf(i).includes(c.id))) return "This crew is already on its way.";
  // A single crew that was sent before takes everybody it has a place for.
  i.runs ??= i.unitId ? [{ unitId: i.unitId, seats: i.report.people, status: i.status as Run["status"], rescued: i.rescued, accessBlocked: i.accessBlocked, lastPosition: i.lastPosition }] : [];
  for (const { id, seats } of crews) {
    const left = i.outstanding! - sum(active(i), (r) => r.seats - r.rescued);
    if (left <= 0) return "Everybody already has a place.";
    i.runs.push({ unitId: id, seats: Math.min(seats, left), status: "assigned", rescued: 0, accessBlocked: false, lastPosition: null });
  }
  settle(i);
  return null;
}
export function acceptRun(i: Incident, unitId: string): string | null {
  const run = active(i).find((r) => r.unitId === unitId);
  if (run?.status !== "assigned") return "Expected an assignment.";
  run.status = "accepted";
  settle(i);
  return null;
}
export function advanceRun(i: Incident, unitId: string, to: { rescued: number; accessBlocked: boolean; position?: Point }, at: string): string | null {
  const run = active(i).find((r) => r.unitId === unitId);
  if (!run || run.status === "assigned") return "Expected an accepted, active assignment.";
  if (to.rescued < run.rescued || to.rescued > run.seats) return "Invalid cumulative rescue count.";
  Object.assign(run, { rescued: to.rescued, accessBlocked: to.accessBlocked, status: to.rescued === run.seats ? "done" : "in_progress", ...(to.position ? { lastPosition: { point: to.position, at } } : {}) });
  settle(i);
  return null;
}
/** The report as one crew sees it: only its own people, place and progress. */
export function viewOf(i: Incident, unitId: string): Incident {
  const run = i.runs?.findLast((r) => r.unitId === unitId);
  if (!run) return i;
  return { ...i, unitId, status: run.status === "done" ? "rescued" : run.status, rescued: run.rescued, outstanding: run.seats - run.rescued, accessBlocked: run.accessBlocked, lastPosition: run.lastPosition, report: { ...i.report, people: run.seats } };
}
