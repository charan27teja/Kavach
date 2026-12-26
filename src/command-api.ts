import { watchRoutes } from "./watch.ts";
import express from "express";
import { z } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { hazard, region, reportInput } from "./shared/contracts.ts";
import type { State } from "./operations.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";

const link = z.strictObject({ parent:z.uuid(), revision:z.int().positive(), witness:z.uuid(), otherRevision:z.int().positive() });

export function commandApi(store: SqliteIncidents, desk: string, state: () => State, environment?: (region: string) => object | null) {
  const router = express.Router();
  const [fire,flood,quake] = reportInput.array().parse(JSON.parse(
    readFileSync(new URL("../data/exercise-reports.json",import.meta.url),"utf8")));
  const samples = reportInput.array().parse([fire,flood,quake,
    {...fire,channel:"telegram",clientReportId:"a54cd888-22f0-4325-b351-cac79ac7e204",
      details:"Exercise: the same family of five is upstairs on floor four.",point:undefined},
    {...flood,region:"hyderabad",landmark:"Musi footbridge",point:{lat:17.379,lng:78.503},channel:"sms",
      clientReportId:"a54cd888-22f0-4325-b351-cac79ac7e205"},
    {...quake,region:"hyderabad",landmark:"North market",people:2,hazard:"industrial_accident",
      details:"Exercise: two workers report a leak in the loading area.",point:{lat:17.405,lng:78.473},
      clientReportId:"a54cd888-22f0-4325-b351-cac79ac7e206"}
  ].map(r=>JSON.parse(JSON.stringify(r))));
  router.use((_req,res,next) => {
    const who = res.locals.staff;
    if (!who || who.role !== "admin" || who.city !== desk)
      return res.status(who ? 403 : 401).json({error:"Sign in as the exercise administrator."});
    next();
  });
  watchRoutes(router, store.db, environment);
  router.get("/team-entry", (req,res) => {
    const entry = req.app.locals.mobile?.info.resident;
    res.json({origin: entry ? new URL(entry).origin : null});
  });
  const version = () => createHash("sha256").update(JSON.stringify(
    store.db.prepare("SELECT id,revision FROM incidents ORDER BY id").all())).digest("hex");
  router.get("/", (req,res) => {
    const loans = new Set(store.db.prepare("SELECT unit FROM practice_loans").all().map(row=>row.unit));
    const units = state().units.filter(u=>u.city===desk).map(({ id,name,kind,capacity,paused,point,measured,region,equipment }) =>
      ({ id,name,kind,capacity,paused,point,measured,region,equipment, ...(loans.has(id) ? {onLoan:true} : {}) }));
    const incidents = store.list().map(e => e.incident).filter(i => !i.resident?.withdrawnAt);
    res.json({ exercise:true, tests:store.pastTests(), cursor:req.app.locals.coordination?.live.cursor(), version:version(), units, links:store.links(),
      processing:req.app.locals.reviewState?.(),
      recommendations:req.app.locals.coordination?.review.summaries(res.locals.officerRegion,incidents), incidents });
  });
  router.post("/link", (req,res) => {
    const {parent,revision,witness,otherRevision} = link.parse(req.body);
    const result = store.link(parent,revision,witness,otherRevision);
    if (!result.ok) return res.status(409).json({error:result.error});
    res.json(result.incident);
  });
  // Ends a test. Only the listed made-up reports leave the desk.
  router.post("/archive", (req,res) => {
    const input = z.strictObject({ region, hazard, receipts:z.uuid().array().min(1).max(100) }).parse(req.body);
    const owner = req.app.locals.fixtureOwner;
    res.json({ test:owner ? store.archive(input.region,input.hazard,input.receipts,owner) : null });
  });
  router.post("/samples", (_req,res) => {
    for (const report of samples) {
      const at=new Date().toISOString();
      const result=store.insert("exercise-fixtures",{
        id:randomUUID(),exercise:true,report,receivedAt:at,revision:1,status:"delivered",
        verifiedPoint:null,unitId:null,lastPosition:null,rescued:0,outstanding:report.people,accessBlocked:false,
        events:[{at,action:"submit",unitId:null,actor:"resident",status:"delivered",revision:1,rescued:0,accessBlocked:false}]
      });
      if(!result.ok) return res.status(409).json({error:result.error});
    }
    res.json({ok:true});
  });
  router.post("/clear", (req,res) => {
    const input = z.strictObject({ version:z.string(), confirm:z.literal("CLEAR") }).parse(req.body);
    if (input.version !== version()) return res.status(409).json({error:"Queue changed. Review before clearing."});
    store.clear();
    res.json({ok:true});
  });
  return router;
}
