import { watchRoutes } from "./watch.ts";
import express from "express";
import { z } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { hazard, region, reportInput } from "./shared/contracts.ts";
import type { State } from "./operations.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
import type { Entry } from "./shared/incident-store.ts";

export type DeskView = { entries: Entry[]; links: { witness: string; parent: string }[]; units: { id: string; name: string; kind: "boat" | "team"; capacity: number; paused: boolean; point: { lat: number; lng: number }; region?: string; equipment?: string }[] };
export type Advise = (region: string, view: DeskView) => object | null;

const link = z.strictObject({ parent:z.uuid(), revision:z.int().positive(), witness:z.uuid(), otherRevision:z.int().positive() });

export function commandApi(store: SqliteIncidents, desk: string, state: () => State, environment?: (region: string) => object | null, advice?: Advise) {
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
  const version = () => createHash("sha256").update(JSON.stringify(
    store.db.prepare("SELECT id,revision FROM incidents ORDER BY id").all())).digest("hex");
  router.get("/", (_req,res) => {
    const units = state().units.filter(u=>u.city===desk).map(({ id,name,kind,capacity,paused,point,measured,region,equipment }) =>
      ({ id,name,kind,capacity,paused,point,measured,region,equipment }));
    res.json({ exercise:true, version:version(), units, links:store.links(), tests:store.pastTests(),
      incidents:store.list().map(e => e.incident).filter(i => !i.resident?.withdrawnAt) });
  });
  // Who could go next. It never sends anybody: the officer does.
  router.get("/advice/:region", (req,res) => {
    const found = region.safeParse(req.params.region);
    if (!found.success) return res.status(404).json({error:"Unknown region."});
    const entries = store.list().filter(e => e.incident.report.region === found.data && !e.incident.resident?.withdrawnAt);
    const units = state().units.filter(u => u.city === desk && u.region === found.data).map(({id,name,kind,capacity,paused,point,region,equipment}) => ({id,name,kind,capacity,paused,point,region,equipment}));
    res.set("Cache-Control","no-store").json(advice?.(found.data,{entries,links:store.links(),units}) ?? {on:false,suggestions:[],checks:[]});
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
    res.json({ test:store.archive(input.region,input.hazard,input.receipts) });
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
