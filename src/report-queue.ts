import { randomUUID } from "node:crypto";
import type { AiGateway } from "./ai/gateway.ts";
import { readForReview } from "./ai/report-reader.ts";
import { askPlace } from "./ai/text-model.ts";
import type { Incident } from "./shared/contracts.ts";
import { reading, type Reading } from "./shared/intelligence.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";

type Saved = Pick<Incident, "id" | "revision" | "report">;
type Model = "local" | "gemini";
type TextReading = Omit<Reading, "by"> & { by: "local"; model: string };
type Result = Reading | TextReading;
export interface PracticeReaders {
  // A hosted Z01 adapter must have explicit sharing permission on every call.
  local?: {
    location: "device" | "hosted";
    model?: string;
    ready?: () => Promise<boolean>;
    read: (saved: Saved, signal: AbortSignal) => Promise<TextReading | "complex">;
  };
  // Existing on-device T06 adapter, until all callers migrate.
  qwen?: (saved: Saved, signal: AbortSignal) => Promise<Reading | "complex">;
  gemini?: Pick<AiGateway, "generateJson">;
  // No external processing by default, including for audio. Checked again for every attempt.
  canShare?: (incident: string, revision: number, audio: boolean, reader: Model) => boolean;
}

function validate(output: Result | "complex"): Result {
  if (output !== "complex" && output.by === "local") {
    const { model, by, ...fields } = output;
    if (typeof model !== "string" || !model.trim() || model.length > 100) throw Error("Missing model name");
    // T06 still restricts by. Reuse its content checks without persisting a false provider name.
    const checked = reading.parse({ ...fields, by: "rules" });
    return { ...checked, by, model };
  }
  return reading.parse(output);
}

const maxAttempts = 3;
const timeoutMs = 30_000;
type Job = { incident: string; revision: number; model: Model; attempts: number; claim: string };

// Separate from officer decisions. An insert, its evidence and the job commit or roll back together.
// Existing cases predate consent for processing, so leave them for manual review.
function install(store: SqliteIncidents) {
  store.transact(() => store.db.exec(`
    CREATE TABLE IF NOT EXISTS report_jobs (
      incident TEXT PRIMARY KEY REFERENCES incidents(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL, model TEXT NOT NULL, status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL DEFAULT 0,
      claim TEXT, reason TEXT, result TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS report_due ON report_jobs(status,due);
    DROP TRIGGER IF EXISTS queue_new_report;
    CREATE TRIGGER queue_new_report AFTER INSERT ON incidents BEGIN
      INSERT INTO report_jobs(incident,revision,model,status)
        VALUES (NEW.id,NEW.revision,
          CASE WHEN json_extract(NEW.snapshot,'$.report.channel')='voice' THEN 'gemini' ELSE 'local' END,
          'pending');
    END;
    INSERT OR IGNORE INTO report_jobs(incident,revision,model,status,reason)
      SELECT id,revision,CASE WHEN json_extract(snapshot,'$.report.channel')='voice'
        THEN 'gemini' ELSE 'local' END,'manual','existing-report' FROM incidents;
    UPDATE report_jobs SET model='local' WHERE model='qwen';
  `));
}

export function reportQueue(store: SqliteIncidents, readers: PracticeReaders = {}) {
  install(store);
  const db = store.db;
  let stopped = false, busy = false;
  let active: AbortController | undefined;

  function claim(): Job | undefined {
    // A crashed worker loses its lease. Late completions must match the current claim.
    const now = Date.now();
    return db.prepare(`UPDATE report_jobs SET status='running',claim=?,due=?,attempts=attempts+1
      WHERE incident=(SELECT incident FROM report_jobs
        WHERE status IN ('pending','retry','running') AND due<=? ORDER BY due,rowid LIMIT 1)
      RETURNING incident,revision,model,attempts,claim`)
      .get(randomUUID(), now + timeoutMs + 5000, now) as Job | undefined;
  }

  function finish(job: Job, status: "retry" | "manual" | "read" | "pending", reason: string | null,
    result?: Result, model = job.model) {
    if (stopped) return;
    const current = store.get(job.incident)?.incident;
    if (!current || current.revision !== job.revision || current.resident?.withdrawnAt || current.status === "rescued") {
      status = "manual";
      reason = "case-changed";
      result = undefined;
    }
    const due = status === "retry" ? Date.now() + 1000 * 2 ** (job.attempts - 1) : 0;
    db.prepare(`UPDATE report_jobs SET status=?,reason=?,result=?,model=?,attempts=?,due=?,claim=NULL
      WHERE incident=? AND claim=?`).run(status, reason, result ? JSON.stringify(result) : null, model,
      model === job.model ? job.attempts : 0, due, job.incident, job.claim);
  }

  async function processJob(job: Job) {
    const item = store.get(job.incident)?.incident;
    if (!item || item.revision !== job.revision || item.resident?.withdrawnAt || item.status === "rescued")
      return finish(job, "manual", "case-changed");
    if (job.attempts > maxAttempts) return finish(job, "manual", "interrupted");
    const saved: Saved = { id: item.id, revision: item.revision, report: structuredClone(item.report) };
    const controller = active = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const own = readers.local; // the settings may change while it reads
    try {
      let work: Promise<Result | "complex">;
      if (job.model === "local") {
        if (own) {
          if (own.location !== "device" && readers.canShare?.(item.id, item.revision, false, "local") !== true)
            return finish(job, "manual", "permission-required");
          if (own.location !== "device") {
            delete saved.report.point;
            delete saved.report.landmark;
          }
          work = own.read(saved, controller.signal);
        } else if (readers.qwen) work = readers.qwen(saved, controller.signal);
        else if (readers.gemini) return finish(job, "pending", null, undefined, "gemini");
        else return finish(job, "manual", "reader-disabled", await readForReview(saved, null));
      } else {
        // A transcript is text. Without Gemini our own model reads it, but nobody guesses at a recording.
        if (!readers.gemini && own && item.report.channel === "voice" && !item.resident?.recording) return finish(job, "pending", null, undefined, "local");
        if (!readers.gemini) return finish(job, "manual", "reader-disabled", await readForReview(saved, null));
        const audio = !!item.resident?.recording;
        if (readers.canShare?.(item.id, item.revision, audio, "gemini") !== true)
          return finish(job, "manual", "permission-required");
        const file = audio && db.prepare("SELECT mime,clip FROM resident_audio WHERE incident=?").get(item.id);
        if (audio && !file) return finish(job, "manual", "missing-recording");
        work = readForReview(saved, readers.gemini, file ? {
          type: "audio", mime_type: String(file.mime), data: Buffer.from(file.clip as Uint8Array).toString("base64"),
        } : undefined);
      }
      const timeout = new Promise<never>((_, reject) => {
        controller.signal.addEventListener("abort", () => reject(Error("Interrupted")), { once: true });
        timer = setTimeout(() => controller.abort(), timeoutMs);
        timer.unref();
      });
      const output = await Promise.race([work, timeout]);
      if (job.model === "local" && output === "complex") // a transcript would come straight back here without Gemini
        return !readers.gemini && item.report.channel === "voice" ? finish(job, "manual", "reader-disabled", await readForReview(saved, null))
          : finish(job, "pending", null, undefined, "gemini");
      const result = validate(output);
      // The place never left this computer, so it is put back here and not asked for again.
      if (job.model === "local" && own?.location === "hosted") {
        result.place = item.report.landmark ?? result.place ?? (item.report.point ? "Pinned on the map" : null);
        if (result.place) result.doubts = result.doubts.filter(d => d !== askPlace);
      }
      // Teja's reader returns a rules fallback on provider failure. Never treat it as a successful model call.
      if (result.by === "rules") throw Error("Reader unavailable");
      const provider = job.model === "local" && !own ? "qwen" : job.model;
      if (result.by !== provider || result.incident !== item.id || result.revision !== item.revision ||
          result.original !== item.report.details || result.channel !== item.report.channel || result.hazard !== item.report.hazard)
        return finish(job, "manual", "mismatched-reading");
      const conflict = result.priority !== item.report.priority ||
        (item.report.people !== null && result.people !== item.report.people);
      if (conflict || result.doubts.length) return finish(job, "manual", "needs-confirmation", result);
      finish(job, "read", null, result);
    } catch {
      if (stopped) return;
      if (job.model === "local" && readers.gemini) return finish(job, "pending", "reader-failed", undefined, "gemini");
      if (job.attempts < maxAttempts) return finish(job, "retry", "reader-failed");
      finish(job, "manual", "reader-failed", await readForReview(item, null));
    } finally {
      clearTimeout(timer);
      active = undefined;
    }
  }

  async function tick() {
    if (busy || stopped) return;
    busy = true;
    try {
      // Bound each batch so new submissions and desk reads get a turn.
      for (let i = 0; i < 16 && !stopped; i++) {
        const job = claim();
        if (!job) break;
        await processJob(job);
      }
    } catch {
      // A busy database or interrupted transaction leaves work recoverable by lease.
      console.error("Practice report worker interrupted. Retrying queued work.");
    } finally { busy = false; }
  }
  const interval = setInterval(tick, 250);
  interval.unref();

  return {
    // Officer lists need the current review state, never the raw model output.
    summary(region?:string) {
      const rows = db.prepare(`SELECT j.incident, j.attempts,
          CASE WHEN i.revision<>j.revision THEN 'manual' ELSE j.status END AS status,
          CASE WHEN i.revision<>j.revision THEN 'case-changed' ELSE j.reason END AS reason
        FROM report_jobs j JOIN incidents i ON i.id=j.incident
        WHERE json_extract(i.snapshot,'$.status')='delivered'
          AND json_extract(i.snapshot,'$.resident.withdrawnAt') IS NULL
          AND (? IS NULL OR json_extract(i.snapshot,'$.report.region')=?)`).all(region ?? null, region ?? null);
      return Object.fromEntries(rows.map(({incident,...job})=>[String(incident),job]));
    },
    /** Which model reads text here, and whether it answers right now. */
    async reader() {
      const { model, location, ready } = readers.local ?? {};
      return readers.local ? { model: model ?? "Local model", location, online: ready ? await ready() : null,
        allowed: location === "device" || readers.canShare?.("", 0, false, "local") === true } : null;
    },
    /** Every reading so far. The original text cannot change, so a reading stays true when the case moves on. */
    readings() {
      return db.prepare(`SELECT j.incident,j.status,j.reason,j.result FROM report_jobs j JOIN incidents i ON i.id=j.incident
        WHERE json_extract(i.snapshot,'$.resident.withdrawnAt') IS NULL`).all().map(row => {
        const r = row.result ? JSON.parse(String(row.result)) as Result : null;
        return { incident: String(row.incident), status: String(row.status), reason: row.reason as string | null,
          reading: r && r.by !== "rules" ? { by: r.by, model: "model" in r ? r.model : null, seconds: r.seconds, about: r.about, people: r.people,
            place: r.place, priority: r.priority, language: r.language, english: r.english, doubts: r.doubts } : null };
      });
    },
    close() {
      stopped = true;
      clearInterval(interval);
      active?.abort();
    },
    manual() {
      return db.prepare(`SELECT j.incident,i.revision,j.model,j.attempts,
        CASE WHEN i.revision<>j.revision THEN 'case-changed' ELSE j.reason END AS reason
        FROM report_jobs j JOIN incidents i ON i.id=j.incident
        WHERE (j.status='manual' OR i.revision<>j.revision)
          AND json_extract(i.snapshot,'$.resident.withdrawnAt') IS NULL
          AND json_extract(i.snapshot,'$.status')='delivered'
        ORDER BY CASE json_extract(i.snapshot,'$.report.priority')
          WHEN 'critical' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END, i.rowid`).all();
    },
    status(id: string) {
      const row = db.prepare(`SELECT revision,model,status,attempts,reason,result FROM report_jobs WHERE incident=?`).get(id);
      const current = store.get(id)?.incident;
      if (!row || !current || current.resident?.withdrawnAt) return;
      const stale = current.revision !== row.revision;
      return { exercise: true, incident: id, revision: current.revision, model: row.model, attempts: row.attempts,
        status: stale ? "manual" : row.status, reason: stale ? "case-changed" : row.reason,
        reading: !stale && row.result ? JSON.parse(String(row.result)) as Result : null };
    },
    retry(id: string, revision: number) {
      return store.transact(() => {
        const item = store.get(id)?.incident;
        if (!item || item.resident?.withdrawnAt || item.status === "rescued" || item.revision !== revision) return false;
        return !!db.prepare(`UPDATE report_jobs SET revision=?,status='pending',attempts=0,due=0,
          result=NULL,reason=NULL,claim=NULL WHERE incident=? AND (status='manual' OR revision<>?)`)
          .run(revision, id, revision).changes;
      });
    },
  };
}
