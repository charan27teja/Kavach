import { randomUUID } from "node:crypto";
import type { Incident, ReportInput } from "./shared/contracts.ts";

/** The client receipt survives a retry. Only the server chooses the incident ID and initial state. */
export function practiceReport(report: ReportInput, at = new Date().toISOString()): Incident {
  return {
    id: randomUUID(), exercise: true, report, receivedAt: at, revision: 1, status: "delivered",
    verifiedPoint: null, unitId: null, lastPosition: null, rescued: 0, outstanding: report.people, accessBlocked: false,
    events: [{ at, action: "submit", unitId: null, actor: "resident", status: "delivered", revision: 1,
      rescued: 0, accessBlocked: false }],
  };
}
