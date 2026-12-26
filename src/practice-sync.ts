import type { Request, Response } from "express";
import { z } from "zod";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
import { directory, states } from "./shared/desk-store.ts";

type Scope =
  | { role: "command" }
  | { role: "duty"; seat: string; region: string }
  | { role: "regional"; desk: string }
  | { role: "resident"; owner: string }
  | { role: "crew"; unit: string };

// Keep the original duty desk sequence across upgrades. Only topic and sequence
// leave the server. Routing keys are looked up again on replay, never sent.
export function practiceSync(store: SqliteIncidents, city: string) {
  const db = store.db;
  store.transact(() => {
    db.exec("CREATE TABLE IF NOT EXISTS coordination_events(seq INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT, audience TEXT)");
    const columns = db.prepare("PRAGMA table_info(coordination_events)").all();
    for (const column of ["region","incident","unit"]) {
      if (!columns.some(c => c.name === column)) db.exec("ALTER TABLE coordination_events ADD COLUMN " + column + " TEXT");
    }
    function trigger(table: string, topic: string, audience: string, region: string, incident = "NULL", unit = "NULL") {
      for (const op of ["INSERT","UPDATE"]) {
        const name = "sync_" + table + "_" + op;
        db.exec(`DROP TRIGGER IF EXISTS ${name};
          CREATE TRIGGER ${name} AFTER ${op} ON ${table} BEGIN
          INSERT INTO coordination_events(topic,audience,region,incident,unit)
          VALUES('${topic}',${audience},${region},${incident},${unit}); END;`);
      }
    }
    const area = "json_extract(NEW.snapshot,'$.report.region')";
    const crew = "json_extract(NEW.snapshot,'$.unitId')";
    trigger("incidents","reports","'city'",area,"NEW.id",crew);
    trigger("duty_alerts","alerts","'city'","json_extract(NEW.body,'$.warning.region')");
    trigger("desk_requests","transfers","CASE WHEN json_extract(NEW.body,'$.to')='national' THEN 'national' ELSE 'state' END",
      "json_extract(NEW.body,'$.destination')");
    trigger("practice_requests","transfers",`CASE WHEN json_array_length(NEW.body,'$.escalations')>=2 THEN 'national'
        WHEN json_array_length(NEW.body,'$.escalations')>0 THEN 'state' ELSE 'city' END`,
      "json_extract(NEW.body,'$.destination')");
    // When several crews work on one report, each of the others hears about it too.
    db.exec(`
      DROP TRIGGER IF EXISTS sync_incidents_crews;
      CREATE TRIGGER sync_incidents_crews AFTER UPDATE ON incidents WHEN json_array_length(NEW.snapshot,'$.runs')>1 BEGIN
        INSERT INTO coordination_events(topic,audience,region,incident,unit)
        SELECT DISTINCT 'reports','city',${area},NEW.id,json_extract(value,'$.unitId') FROM json_each(NEW.snapshot,'$.runs')
          WHERE json_extract(value,'$.unitId') IS NOT ${crew}; END;
      DROP TRIGGER IF EXISTS sync_incidents_delete;
      CREATE TRIGGER sync_incidents_delete AFTER DELETE ON incidents BEGIN
        INSERT INTO coordination_events(topic,audience,region) VALUES('reports','city',json_extract(OLD.snapshot,'$.report.region')); END;
      DROP TRIGGER IF EXISTS sync_positions;
      CREATE TRIGGER sync_positions AFTER UPDATE ON incidents
        WHEN json_extract(NEW.snapshot,'$.lastPosition') IS NOT json_extract(OLD.snapshot,'$.lastPosition') BEGIN
        INSERT INTO coordination_events(topic,audience,region,incident,unit) VALUES('positions','city',${area},NEW.id,${crew}); END;
      CREATE TRIGGER IF NOT EXISTS sync_job_status AFTER UPDATE OF status ON report_jobs
        WHEN NEW.status IS NOT OLD.status BEGIN
        INSERT INTO coordination_events(topic,audience,region)
          SELECT 'processing','city',json_extract(snapshot,'$.report.region') FROM incidents WHERE id=NEW.incident; END;
      CREATE TRIGGER IF NOT EXISTS sync_roster BEFORE INSERT ON rescue
        WHEN json_extract(NEW.snapshot,'$.units') IS NOT (SELECT json_extract(snapshot,'$.units') FROM rescue WHERE id=NEW.id) BEGIN
        INSERT INTO coordination_events(topic,audience,region)
        SELECT DISTINCT 'roster','city',json_extract(value,'$.region') FROM json_each(NEW.snapshot,'$.units'); END;
    `);
  });
  const cursor = () => Number(db.prepare("SELECT COALESCE(MAX(seq),0) n FROM coordination_events").get()!.n);
  const subscribers = new Set<() => void>();
  const streams = new Set<Response>();
  function filter(scope: Scope): [string, string[]] {
    switch(scope.role) {
      case "command": return ["1", []];
      case "resident": return [`e.incident IS NOT NULL AND EXISTS (
        SELECT 1 FROM incidents i WHERE i.owner=? AND (i.id=e.incident OR EXISTS
          (SELECT 1 FROM witnesses w WHERE w.parent=e.incident AND w.witness=i.id)))`, [scope.owner]];
      case "crew": return ["e.unit=? AND EXISTS (SELECT 1 FROM incidents i WHERE i.id=e.incident AND (json_extract(i.snapshot,'$.unitId')=e.unit OR EXISTS (SELECT 1 FROM json_each(i.snapshot,'$.runs') r WHERE json_extract(r.value,'$.unitId')=e.unit)))", [scope.unit]];
      case "duty": {
        if (scope.region !== city) return ["region=? AND topic='alerts'",[scope.region]];
        const desk = scope.seat;
        const audience = desk==="national" ? "audience='national'" : desk==="state" ? "audience IN ('state','national')" : "1";
        return ["(region IS NULL OR region=?) AND " + audience,[city]];
      }
      case "regional": {
        const regions = directory.filter(c=>scope.desk==="national" || scope.desk===c.id || scope.desk===c.home).map(c=>c.id);
        const aggregate = states.includes(scope.desk) || scope.desk==="national";
        const topics = aggregate ? "('reports','alerts','transfers','roster')" : "('reports','positions','alerts','transfers','roster','processing')";
        return ["region IN ("+regions.map(()=>"?").join(",")+") AND topic IN "+topics,regions];
      }
    }
  }
  function open(req: Request, res: Response, scope: Scope, valid: () => boolean) {
    const since = req.get("Last-Event-ID") ?? req.query.since;
    const start = z.coerce.number().int().nonnegative().safeParse(since ?? cursor());
    if (!start.success) return void res.status(400).json({error:"Invalid practice event cursor."});
    const [where, args] = filter(scope);
    const batch = db.prepare("SELECT seq,topic FROM coordination_events e WHERE seq>? AND "+where+" ORDER BY seq LIMIT 100");
    let last = Math.min(start.data,cursor()), heartbeat = Date.now();
    res.set({"Content-Type":"text/event-stream","Cache-Control":"no-store","X-Accel-Buffering":"no"});
    res.flushHeaders();
    res.write(": connected\n\n");
    function push() {
      if (res.destroyed || res.writableEnded) return;
      if (!valid()) return void res.end();
      if (res.writableNeedDrain) return;
      const end = cursor();
      if (end > last) {
        const rows = batch.all(last,...args);
        for (const row of rows) {
          last = Number(row.seq);
          if (!res.write("id: "+last+"\ndata: "+JSON.stringify(row.topic)+"\n\n")) return;
        }
        if (rows.length < 100) last = end;
      }
      if (Date.now()-heartbeat >= 15000) {
        heartbeat = Date.now();
        res.write(": heartbeat\n\n");
      }
    }
    subscribers.add(push);
    streams.add(res);
    res.on("close",()=>{ subscribers.delete(push); streams.delete(res); });
    push();
  }
  return { open, cursor, push() { for (const push of subscribers) push(); },
    close() { for (const stream of streams) stream.end(); subscribers.clear(); streams.clear(); } };
}
