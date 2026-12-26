import { isDeepStrictEqual } from "node:util";
import type { DispatchReview, Incident } from "./contracts.ts";

export type Entry = { owner: string; incident: Incident };
export type WriteResult =
  | { ok: true; incident: Incident; created?: boolean }
  | { ok: false; error: string };

// #4: Replace this implementation behind the interface. Keep receipt uniqueness,
// revision checks, event storage and exclusive unit reservation transactional.
export interface IncidentStore {
  list(): Iterable<Entry>;
  links?(): { witness: string }[];
  /** How many people a crew takes. Without it a report gets one crew only. */
  seats?(id: string): number | undefined;
  get(id: string): Entry | undefined;
  insert(owner: string, incident: Incident): WriteResult;
  commit(expectedRevision: number, next: Incident, action?: string, review?: DispatchReview): WriteResult;
}

export class MemoryIncidentStore implements IncidentStore {
  private entries = new Map<string, Entry>();
  private receipts = new Map<string, string>();
  private busy = new Map<string, string>();

  list() { return this.entries.values(); }
  get(id: string) { return this.entries.get(id); }

  insert(owner: string, incident: Incident): WriteResult {
    const key = owner + ":" + incident.report.clientReportId;
    const id = this.receipts.get(key);
    if (id) {
      const prior = this.entries.get(id)!.incident;
      if (!isDeepStrictEqual(prior.report, incident.report))
        return { ok: false, error: "This report ID already has different content." };
      return { ok: true, incident: prior, created: false };
    }
    this.entries.set(incident.id, { owner, incident });
    this.receipts.set(key, incident.id);
    return { ok: true, incident, created: true };
  }

  commit(expectedRevision: number, next: Incident): WriteResult {
    const entry = this.entries.get(next.id);
    if (!entry || entry.incident.revision !== expectedRevision || next.revision !== expectedRevision + 1)
      return { ok: false, error: "Stale revision. Refresh the incident." };
    if (next.unitId) {
      const current = this.busy.get(next.unitId);
      if (current && current !== next.id) return { ok: false, error: "Unit already assigned." };
      if (next.status === "rescued") this.busy.delete(next.unitId);
      else this.busy.set(next.unitId, next.id);
    }
    this.entries.set(next.id, { owner: entry.owner, incident: next });
    return { ok: true, incident: next };
  }
}
