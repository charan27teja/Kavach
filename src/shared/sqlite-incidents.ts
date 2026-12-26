import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import type { DispatchReview, Incident } from "./contracts.ts";
import { crewsOf } from "./crews.ts";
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
        unit TEXT PRIMARY KEY, incident TEXT NOT NULL REFERENCES incidents(id));
      CREATE TABLE witnesses(
        witness TEXT PRIMARY KEY REFERENCES incidents(id), parent TEXT NOT NULL REFERENCES incidents(id),
        at TEXT NOT NULL, CHECK(witness <> parent));
      PRAGMA application_id=${application};
      PRAGMA user_version=1;
    `);
    // Older files allowed one crew for each report. A crew still serves one report at a time.
    if (/UNIQUE/i.test(String(db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name='reservations'").get()?.sql))) db.exec(`
      CREATE TABLE reservations_several(unit TEXT PRIMARY KEY, incident TEXT NOT NULL REFERENCES incidents(id));
      INSERT INTO reservations_several SELECT unit,incident FROM reservations;
      DROP TABLE reservations;
      ALTER TABLE reservations_several RENAME TO reservations;`);
    db.exec(`CREATE TABLE IF NOT EXISTS resident_audio(
      incident TEXT PRIMARY KEY REFERENCES incidents(id) ON DELETE CASCADE,
      mime TEXT NOT NULL, clip BLOB NOT NULL)`);
    db.exec(`CREATE TABLE IF NOT EXISTS past_tests(
      id INTEGER PRIMARY KEY, region TEXT NOT NULL, hazard TEXT NOT NULL,
      summary TEXT NOT NULL, snapshot TEXT NOT NULL)`);
    db.exec("COMMIT");
    return db;
  } catch (error) { db.close(); throw error; }
}

/** What stays on the desk of a finished test. The full reports are kept beside it in the database. */
export type PastTest = { id: number; region: string; hazard: string; startedAt: string; endedAt: string;
  reports: number; people: number; rescued: number;
  items: { place: string | null; priority: string; people: number | null; rescued: number; status: string }[] };
type Crew = { kind: string; capacity: number; paused: boolean; region?: string; equipment?: string };
export function unavailable(item: Incident, unit?: Crew, partly = false) {
  if (!unit || unit.paused) return "Crew unavailable.";
  if (unit.region && unit.region !== item.report.region) return "Crew belongs to another region.";
  if (item.report.hazard === "flood" && unit.kind !== "boat") return "A rescue boat is required.";
  if (item.report.hazard !== "flood" && unit.kind === "boat") return "Select a ground crew.";
  if (!partly && item.outstanding !== null && item.outstanding > unit.capacity) return "Insufficient crew capacity.";
}

export const decisionActor = new AsyncLocalStorage<string>();
const failure = (error: string): WriteResult => ({ ok: false, error });
function decode(row: Record<string,unknown>): Entry {
  return { owner: String(row.owner), incident: JSON.parse(String(row.snapshot)) };
}

export class SqliteIncidents implements IncidentStore {
  db: DatabaseSync;
  checkDispatch?: (incident: Incident, next: Incident, review?: DispatchReview) =>
    { error: string } | { record?: () => void };
  crew: (id: string) => Crew | undefined;
  /** How many people a crew can take. A store that knows this can send several crews to one report. */
  seats = (id: string) => this.crew(id)?.capacity;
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
  commit(expected: number, next: Incident, action: string = next.status, review?: DispatchReview): WriteResult {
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
      const before = crewsOf(item), after = crewsOf(next), added = after.filter(unit => !before.includes(unit));
      const checked = added.length ? this.checkDispatch?.(item, next, review) : undefined;
      if (checked && "error" in checked) return failure(checked.error);
      for (const unit of added) {
        const error = unavailable(item,this.crew(unit),!!next.runs);
        if (error) return failure(error);
        const reserved = this.db.prepare("INSERT INTO reservations VALUES (?,?) ON CONFLICT DO NOTHING")
          .run(unit,next.id);
        if (!reserved.changes) return failure("Unit already assigned. Select a different crew.");
      }
      checked?.record?.();
      // A crew that finished its share can help somebody else, while the others go on.
      for (const unit of before) if (next.runs && !after.includes(unit))
        this.db.prepare("DELETE FROM reservations WHERE unit=? AND incident=?").run(unit,next.id);
      if (next.status === "rescued" && next.outstanding === 0)
        this.db.prepare("DELETE FROM reservations WHERE incident=?").run(next.id);
      this.save(next,action);
      return { ok: true, incident: next };
    });
  }
  /** A fuller report from the same person takes the place of one that nobody has reviewed yet. Messages joined to it move along. */
  replace(owner: string, old: Incident, next: Incident): WriteResult {
    return this.transact(() => {
      const entry = this.raw(old.id), item = entry?.incident;
      if (!item || entry.owner !== owner || item.revision !== old.revision || item.status !== "delivered" || item.unitId || item.resident?.withdrawnAt ||
          this.db.prepare("SELECT 1 FROM witnesses WHERE witness=?").get(old.id)) return failure("Report already reviewed.");
      const at = new Date().toISOString();
      this.db.prepare("INSERT INTO incidents VALUES (?,?,?,?,?)").run(next.id,owner,next.report.clientReportId,next.revision,JSON.stringify(next));
      this.audit(next,"received");
      this.db.prepare("UPDATE witnesses SET parent=? WHERE parent=?").run(next.id,old.id);
      item.resident = { grade: 0, ...item.resident, withdrawnAt: at };
      item.revision++;
      item.events.push({ ...item.events.at(-1)!, revision: item.revision, actor: "resident", action: "withdraw", decisionBy: undefined, at });
      this.save(item,"replaced by a fuller report");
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
  /** Takes the made-up reports of a finished test off the desk, frees their crews and keeps a record.
   *  A report a resident sent is never touched. If it was joined to a made-up one, it is open again. */
  archive(region: string, hazard: string, receipts: string[], fixtureOwner: string) {
    return this.transact(() => {
      const wanted = new Set(receipts), joined = new Set(this.links().map(l => l.witness));
      const items = this.list().filter(e => e.owner === fixtureOwner).map(e => e.incident).filter(i => !i.resident &&
        i.report.region === region && i.report.hazard === hazard && wanted.has(i.report.clientReportId));
      if (!items.length) return null;
      const counted = items.filter(i => !joined.has(i.id));
      const summary = {
        startedAt: items.map(i => i.receivedAt).sort()[0], endedAt: new Date().toISOString(), reports: items.length,
        people: counted.reduce((n, i) => n + (i.report.people ?? 0), 0), rescued: counted.reduce((n, i) => n + i.rescued, 0),
        items: counted.map(({ report, rescued, status }) => ({ place: report.landmark ?? null, priority: report.priority, people: report.people, rescued, status })),
      };
      this.db.prepare("INSERT INTO past_tests(region,hazard,summary,snapshot) VALUES (?,?,?,?)")
        .run(region, hazard, JSON.stringify(summary), JSON.stringify(items));
      for (const { id } of items) {
        this.db.prepare("DELETE FROM witnesses WHERE witness=? OR parent=?").run(id, id);
        for (const table of ["reservations", "decisions", "resident_audio"]) this.db.prepare(`DELETE FROM ${table} WHERE incident=?`).run(id);
        this.db.prepare("DELETE FROM incidents WHERE id=?").run(id);
      }
      return summary;
    });
  }
  pastTests(limit = 30): PastTest[] {
    return this.db.prepare("SELECT id,region,hazard,summary FROM past_tests ORDER BY id DESC LIMIT ?").all(limit)
      .map(({ summary, ...row }) => ({ ...row, ...JSON.parse(String(summary)) }) as PastTest);
  }
  clear() {
    this.transact(() => this.db.exec("DELETE FROM past_tests; DELETE FROM witnesses; DELETE FROM reservations; DELETE FROM decisions; DELETE FROM incidents"));
  }
}
