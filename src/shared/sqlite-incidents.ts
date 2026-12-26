import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Incident } from "./contracts.ts";
import type { Entry, IncidentStore, WriteResult } from "./incident-store.ts";

// Exclusive to the local command exercise. Refuse operational and unknown databases.
const application = 0x4b564348;
export function commandDatabase(path: string) {
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE");
    const id = db.prepare("PRAGMA application_id").get()!.application_id;
    const version = db.prepare("PRAGMA user_version").get()!.user_version;
    if (id !== application && (id !== 0 || version !== 0 || db.prepare("SELECT 1 FROM sqlite_schema").get()))
      throw Error("Use a dedicated Pehara exercise database.");
    if (version !== 0 && version !== 1) throw Error("Unsupported exercise schema.");
    if (version === 0) db.exec(`
      CREATE TABLE incidents(
        id TEXT PRIMARY KEY, owner TEXT NOT NULL, receipt TEXT NOT NULL,
        revision INTEGER NOT NULL, snapshot TEXT NOT NULL, UNIQUE(owner,receipt));
      CREATE TABLE decisions(
        incident TEXT REFERENCES incidents(id), revision INTEGER NOT NULL,
        actor TEXT NOT NULL, at TEXT NOT NULL, action TEXT NOT NULL, snapshot TEXT NOT NULL,
        PRIMARY KEY(incident,revision));
      CREATE TABLE reservations(
        unit TEXT PRIMARY KEY, incident TEXT UNIQUE NOT NULL REFERENCES incidents(id));
      CREATE TABLE witnesses(
        witness TEXT PRIMARY KEY REFERENCES incidents(id), parent TEXT NOT NULL REFERENCES incidents(id),
        at TEXT NOT NULL, CHECK(witness <> parent));
      PRAGMA application_id=${application};
      PRAGMA user_version=1;
    `);
    db.exec(`CREATE TABLE IF NOT EXISTS resident_audio(
      incident TEXT PRIMARY KEY REFERENCES incidents(id) ON DELETE CASCADE,
      mime TEXT NOT NULL, clip BLOB NOT NULL)`);
    db.exec("COMMIT");
    return db;
  } catch (error) { db.close(); throw error; }
}

type Crew = { kind: string; capacity: number; paused: boolean; region?: string; equipment?: string };
export function unavailable(item: Incident, unit?: Crew) {
  if (!unit || unit.paused) return "Crew unavailable.";
  if (unit.region && unit.region !== item.report.region) return "Crew belongs to another region.";
  if (item.report.hazard === "fire" && unit.equipment !== "ladder") return "A fire engine with ladder crew is required.";
  if (item.report.hazard === "flood" && unit.kind !== "boat") return "A rescue boat is required.";
  if (item.report.hazard !== "flood" && unit.kind === "boat") return "Select a ground crew.";
  if (item.outstanding !== null && item.outstanding > unit.capacity) return "Insufficient crew capacity.";
}

export const decisionActor = new AsyncLocalStorage<string>();
const failure = (error: string): WriteResult => ({ ok: false, error });
function decode(row: Record<string,unknown>): Entry {
  return { owner: String(row.owner), incident: JSON.parse(String(row.snapshot)) };
}

export class SqliteIncidents implements IncidentStore {
  db: DatabaseSync;
  canDispatch?: (incident: Incident, unit: string) => boolean;
  crew: (id: string) => Crew | undefined;
  constructor(db: DatabaseSync, crew: (id: string) => Crew | undefined) {
    this.db = db;
    this.crew = crew;
  }
  transact<T>(run: () => T) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = run();
      this.db.exec("COMMIT");
      return result;
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
  links() {
    return this.db.prepare("SELECT witness,parent,at FROM witnesses").all() as { witness: string; parent: string; at: string }[];
  }
  private raw(id: string) {
    const row = this.db.prepare("SELECT owner,snapshot FROM incidents WHERE id=?").get(id);
    return row && decode(row);
  }
  // A witness keeps their own receipt, original evidence and location. Only share progress.
  private project(entry: Entry, parent?: Incident) {
    if (parent) {
      const { status, rescued, outstanding, accessBlocked } = parent;
      Object.assign(entry.incident, { status, rescued, outstanding, accessBlocked });
    }
    return entry;
  }
  get(id: string) {
    const entry = this.raw(id);
    const link = this.db.prepare("SELECT parent FROM witnesses WHERE witness=?").get(id);
    return entry && this.project(entry, link ? this.raw(String(link.parent))?.incident : undefined);
  }
  list() {
    const entries = this.db.prepare("SELECT owner,snapshot FROM incidents ORDER BY rowid").all().map(decode);
    const byId = new Map(entries.map(e => [e.incident.id,e.incident]));
    const parents = new Map(this.links().map(l => [String(l.witness),String(l.parent)]));
    return entries.map(e => this.project(e, byId.get(parents.get(e.incident.id) ?? "")));
  }
  private audit(item: Incident, action: string) {
    this.db.prepare("INSERT INTO decisions VALUES (?,?,?,?,?,?)").run(
      item.id, item.revision, decisionActor.getStore() ?? "exercise", item.events.at(-1)!.at,
      action, JSON.stringify({ ...item, events: item.events.slice(-1) }));
  }
  insert(owner: string, item: Incident, audio?: { mime: string; clip: Buffer }): WriteResult {
    return this.transact(() => {
      const receipt = item.report.clientReportId;
      if (item.simulation) {
        const prior = this.db.prepare(`SELECT receipt FROM incidents WHERE owner=?
          AND json_extract(snapshot,'$.simulation.deliveryId')=?`).get(owner, item.simulation.deliveryId);
        if (prior && prior.receipt !== receipt) return failure("Delivery already received. Retry with the original client report ID.");
      }
      const row = this.db.prepare("SELECT id FROM incidents WHERE owner=? AND receipt=?").get(owner,receipt);
      if (row) {
        const prior = this.get(String(row.id))!.incident;
        const oldReceipt = !prior.simulation && item.simulation?.deliveryId === receipt && !item.simulation.call;
        if (!isDeepStrictEqual(prior.report,item.report) || (!oldReceipt && !isDeepStrictEqual(prior.simulation,item.simulation)) || prior.resident?.grade !== item.resident?.grade ||
            prior.resident?.phone !== item.resident?.phone || prior.resident?.recording !== item.resident?.recording)
          return failure("Report ID already used for different content.");
        if (audio) {
          const saved = this.db.prepare("SELECT mime,clip FROM resident_audio WHERE incident=?").get(prior.id);
          if (!saved || saved.mime !== audio.mime || !audio.clip.equals(saved.clip as Uint8Array))
            return failure("This receipt already has another recording.");
        }
        return { ok: true, created: false, incident: prior };
      }
      this.db.prepare("INSERT INTO incidents VALUES (?,?,?,?,?)").run(item.id,owner,receipt,item.revision,JSON.stringify(item));
      if (audio) this.db.prepare("INSERT INTO resident_audio VALUES (?,?,?)").run(item.id,audio.mime,audio.clip);
      this.audit(item,"received");
      return { ok: true, created: true, incident: item };
    });
  }
  private save(item: Incident, action: string) {
    this.db.prepare("UPDATE incidents SET revision=?,snapshot=? WHERE id=?")
      .run(item.revision,JSON.stringify(item),item.id);
    this.audit(item,action);
  }
  commit(expected: number, next: Incident, action: string = next.status): WriteResult {
    return this.transact(() => {
      const item = this.raw(next.id)?.incident;
      if (!item || item.revision !== expected || next.revision !== expected+1)
        return failure("Case changed. Review the latest update.");
      if (item.resident?.withdrawnAt) return failure("Report withdrawn.");
      if (next.resident?.withdrawnAt && this.db.prepare("SELECT 1 FROM witnesses WHERE parent=?").get(item.id))
        return failure("This report now has other witnesses. Contact the desk.");
      if (this.db.prepare("SELECT 1 FROM witnesses WHERE witness=?").get(item.id))
        return failure("This witness is already linked. Open the primary case.");
      if (!isDeepStrictEqual(item.report,next.report) || item.receivedAt !== next.receivedAt)
        return failure("Original evidence cannot be changed.");
      if (next.unitId && !item.unitId) {
        if (this.canDispatch && !this.canDispatch(item, next.unitId)) return failure("Refresh the access review and choose an available crew.");
        const error = unavailable(item,this.crew(next.unitId));
        if (error) return failure(error);
        const reserved = this.db.prepare("INSERT INTO reservations VALUES (?,?) ON CONFLICT DO NOTHING")
          .run(next.unitId,next.id);
        if (!reserved.changes) return failure("Unit already assigned. Select a different crew.");
      }
      if (next.status === "rescued" && next.outstanding === 0)
        this.db.prepare("DELETE FROM reservations WHERE incident=?").run(next.id);
      this.save(next,action);
      return { ok: true, incident: next };
    });
  }
  link(parent: string, revision: number, witness: string, otherRevision: number): WriteResult {
    return this.transact(() => {
      const a = this.raw(parent)?.incident, b = this.raw(witness)?.incident;
      if (!a || !b || parent === witness || a.revision !== revision || b.revision !== otherRevision)
        return failure("Cases changed. Review both reports again.");
      if (a.resident?.withdrawnAt || b.resident?.withdrawnAt || a.report.region !== b.report.region || a.report.hazard !== b.report.hazard ||
          a.status === "rescued" || b.unitId || this.db.prepare(
            "SELECT 1 FROM witnesses WHERE witness IN (?,?) OR parent=?").get(parent,witness,witness))
        return failure("These cases cannot be linked.");
      const at = new Date().toISOString();
      this.db.prepare("INSERT INTO witnesses VALUES (?,?,?)").run(witness,parent,at);
      for (const item of [a,b]) {
        item.revision++;
        item.events.push({ ...item.events.at(-1)!, revision:item.revision, actor:"admin", action:"link", decisionBy:undefined, at });
        this.save(item,item === a ? "linked witness" : "linked to primary");
      }
      return { ok: true, incident:a };
    });
  }
  clear() {
    this.transact(() => this.db.exec("DELETE FROM witnesses; DELETE FROM reservations; DELETE FROM decisions; DELETE FROM incidents"));
  }
}
