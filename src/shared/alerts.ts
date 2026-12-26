import { z } from "zod";
import { hazard, region, type Incident } from "./contracts.ts";

const text = z.string().trim().min(1).max(160);
const bulletin = z.strictObject({
  id: text, region, hazard, headline: z.string().trim().min(1).max(500),
  source: text, issuedAt: z.iso.datetime({ offset: true }), expiresAt: z.iso.datetime({ offset: true }),
  severity: z.enum(["moderate", "severe", "extreme"]),
}).refine(b => Date.parse(b.issuedAt) < Date.parse(b.expiresAt), "Invalid validity period.");

export type Bulletin = z.infer<typeof bulletin>;
export type Alert = Bulletin & { mode: "live" | "cached" | "exercise"; receivedAt: string };
export type Escalation = { backupMs: number; commandMs: number };
export type SOS = { incidentId: string; revision: number; hazard: Incident["report"]["hazard"];
  region: string; priority: "critical" | "urgent"; receivedAt: string; target: "duty" | "backup" | "command" };

export const drillPolicy: Escalation = { backupMs: 60_000, commandMs: 180_000 };

// The delivered incident itself is the pending notification. No extra write or
// scheduled job can be lost between receiving an SOS and making it visible.
export function pendingSOS(items: Iterable<Incident>, now: number, policy: Escalation): SOS[] {
  const rows: SOS[] = [];
  for (const item of items) {
    const { priority, hazard, region } = item.report;
    if (item.resident?.withdrawnAt || item.status !== "delivered" || priority === "standard") continue;
    const waited = now - Date.parse(item.receivedAt);
    const target = waited >= policy.commandMs ? "command" : waited >= policy.backupMs ? "backup" : "duty";
    rows.push({ incidentId: item.id, revision: item.revision, receivedAt: item.receivedAt, target, priority, region, hazard });
  }
  return rows.sort((a, b) => a.priority === b.priority
    ? Date.parse(a.receivedAt) - Date.parse(b.receivedAt) : a.priority === "critical" ? -1 : 1);
}

// Adapters receive normalized bulletins from a server-controlled integration.
// Never accept a mode, URL or credentials from the browser.
export class AlertFeed {
  private rows = new Map<string, Alert>();
  private clock: () => number;
  constructor(clock = Date.now) { this.clock = clock; }
  private put(input: unknown, mode: Alert["mode"]) {
    const b = bulletin.parse(input), now = this.clock();
    if (Date.parse(b.issuedAt) > now || Date.parse(b.expiresAt) <= now) return;
    const key = JSON.stringify([mode === "exercise", b.source, b.id]);
    const old = this.rows.get(key);
    if (old && Date.parse(old.issuedAt) > Date.parse(b.issuedAt)) return;
    this.rows.set(key, { ...b, mode, receivedAt: new Date(now).toISOString() });
  }
  exercise(input: unknown) { this.put(input, "exercise"); }
  // Successful refresh replaces this provider's batch, including cancellations
  // represented by absence. Invalid or failed batches retain unexpired cache.
  async refresh(source: string, read: () => Promise<unknown>) {
    try {
      const batch = bulletin.array().max(1000).parse(await read());
      if (batch.some(b => b.source !== source || Date.parse(b.issuedAt) > this.clock()))
        throw Error("Unexpected source or timestamp.");
      for (const [key, row] of this.rows)
        if (row.source === source && row.mode !== "exercise") this.rows.delete(key);
      for (const b of batch) this.put(b, "live");
      return true;
    } catch {
      for (const row of this.rows.values())
        if (row.source === source && row.mode === "live") row.mode = "cached";
      return false;
    }
  }
  list() {
    const now = this.clock();
    for (const [key, row] of this.rows) {
      if (Date.parse(row.expiresAt) <= now) this.rows.delete(key);
      else if (row.mode === "live" && now - Date.parse(row.receivedAt) >= 300_000) row.mode = "cached";
    }
    return Array.from(this.rows.values(), item => ({ ...item }));
  }
}
