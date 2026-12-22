import type { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import type { Incident } from "./contracts.ts";
import type { Entry, IncidentStore, WriteResult } from "./incident-store.ts";

type Row = { owner: string; body: string };
function decode(row: Row): Entry {
  return { owner: row.owner, incident: JSON.parse(row.body) as Incident };
}

// Use the desk's SQLite connection. Each conditional write includes the entire
// history and the exclusive reservation, so a losing update changes neither.
export class SqliteIncidentStore implements IncidentStore {
  private db: DatabaseSync;
  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec([
      "CREATE TABLE IF NOT EXISTS exercise_incidents (",
      "id TEXT PRIMARY KEY, owner TEXT NOT NULL, receipt TEXT NOT NULL,",
      "revision INTEGER NOT NULL, reserved TEXT UNIQUE, body TEXT NOT NULL,",
      "UNIQUE(owner, receipt)) STRICT",
    ].join(" "));
  }
  *list() {
    for (const row of this.db.prepare("SELECT owner, body FROM exercise_incidents ORDER BY rowid").iterate())
      yield decode(row as Row);
  }
  get(id: string) {
    const row = this.db.prepare("SELECT owner, body FROM exercise_incidents WHERE id=?").get(id);
    return row && decode(row as Row);
  }
  reserved(unit: string) {
    return !!this.db.prepare("SELECT id FROM exercise_incidents WHERE reserved=?").get(unit);
  }
  insert(owner: string, item: Incident): WriteResult {
    const receipt = item.report.clientReportId;
    const change = this.db.prepare("INSERT INTO exercise_incidents (id,owner,receipt,revision,body) VALUES (?,?,?,?,?) " +
      "ON CONFLICT(owner,receipt) DO NOTHING").run(item.id, owner, receipt, 1, JSON.stringify(item));
    if (change.changes) return { ok: true, incident: item, created: true };
    const row = this.db.prepare("SELECT owner, body FROM exercise_incidents WHERE owner=? AND receipt=?").get(owner, receipt);
    const prior = decode(row as Row).incident;
    return isDeepStrictEqual(prior.report, item.report)
      ? { ok: true, incident: prior, created: false }
      : { ok: false, error: "This report ID already has different content." };
  }
  commit(expected: number, next: Incident): WriteResult {
    const stale = { ok: false, error: "Stale revision. Refresh the incident." } as const;
    if (next.revision !== expected + 1) return stale;
    const unit = next.status === "rescued" ? null : next.unitId;
    const change = this.db.prepare("UPDATE exercise_incidents SET revision=?, reserved=?, body=? " +
      "WHERE id=? AND revision=? AND NOT EXISTS (SELECT 1 FROM exercise_incidents WHERE reserved=? AND id<>?)")
      .run(next.revision, unit, JSON.stringify(next), next.id, expected, unit, next.id);
    if (change.changes) return { ok: true, incident: next };
    if (this.get(next.id)?.incident.revision !== expected) return stale;
    return { ok: false, error: "Unit already assigned." };
  }
}
