import express from "express";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { kavach } from "./kavach.ts";
import { exerciseApi } from "./exercise-api.ts";
import { point, region, reportInput } from "./shared/contracts.ts";
import { action, DeskError, DeskStore, directory, validDesk } from "./shared/desk-store.ts";
import { decisionActor } from "./shared/sqlite-incidents.ts";
import type { coordination as dutyCoordination } from "./coordination.ts";

const localFile=(path:string)=>fileURLToPath(new URL("../"+path,import.meta.url));
const session=(r:express.Request)=>r.get("x-session-id")??"";
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
const open=z.strictObject({desk:region.refine(validDesk)});
const zone=z.object({name:z.string(),point,forecast:z.object({
  exercise:z.literal(true),revision:z.int().positive(),area:region,region:z.literal("hyderabad"),
  source:z.string(),issuedAt:z.iso.datetime({offset:true}),mode:z.literal("replay"),unit:z.literal("m"),
  runs:z.array(z.number().nonnegative().nullable()),exposed:z.int().nullable(),step:z.string()
}).passthrough()});

// A validated, offline copy of Teja's no-release practice replay. No live warnings.
export function loadReplay(store:DeskStore, frames:unknown) {
  const rows=zone.array().array().parse(frames);
  store.incidents.transact(()=>{
    for(const row of rows.flat()) {
      const f=row.forecast;
      const release=f.gates_m3s;
      store.record({kind:"forecast",id:f.area+"-"+f.issuedAt+(release?"-"+release:""),region:f.region,revision:f.revision,
        at:f.issuedAt,source:f.source,data:row});
    }
  });
}
const track=z.object({
  key:region,name:z.string(),level:z.string(),at:z.int().positive(),unit:z.string(),value:z.number(),
  alert:z.object({id:z.string(),region,exercise:z.literal(true)}).nullable()
});
// Consume the exercise tracks only. Provider context must never become a drill alert.
export function loadWatch(store:DeskStore,city:string,tracks:unknown) {
  const rows=track.array().parse(tracks);
  store.incidents.transact(()=>{
    for(const row of rows) {
      if(row.alert && row.alert.region!==city) throw new DeskError(400,"Wrong exercise region.");
      const fields={id:row.key,region:city,at:new Date(row.at).toISOString(),revision:row.at,source:"Kavach drill · "+row.name};
      store.record({...fields,kind:"reading",data:{unit:row.unit,value:row.value}});
      store.record({...fields,kind:"warning",data:{active:!!row.alert,level:row.level,alert:row.alert?.id??null}});
    }
  });
}
const errors:express.ErrorRequestHandler=(error,_req,res,_next)=>{
  const status=error instanceof DeskError ? error.status : error instanceof z.ZodError ? 400 :
    [400,413].includes(error.status) ? error.status : 500;
  res.status(status).json({error:error instanceof DeskError ? error.message : status===400 ?
    "Check the fields. Leave phone numbers and email addresses out of shared notes." : "Could not process this exercise request."});
};
function headers(req:express.Request,res:express.Response,next:express.NextFunction) {
  res.set({"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"});
  if(!/^[a-f0-9]{32,64}$/.test(session(req))) return res.status(400).json({error:"Start a new session."});
  if(req.method==="POST" && !req.is("application/json")) return res.sendStatus(415);
  next();
}
export type ExerciseBridge={
  offline?: boolean;
  command:typeof kavach;
  frames:unknown;
  attach:(store:DeskStore,app:express.Express,resident:express.Express,api:express.Router,command:express.Express)=>(
    desk:string)=>ReturnType<DeskStore["view"]>;
};
export function coordination(options:{file:string;key:string},bridge?:ExerciseBridge) {
  const command=(bridge?.command??kavach)({...options,regional:true});
  // The duty desk owns this connection and the transaction boundary for every reservation.
  const duty:ReturnType<typeof dutyCoordination>=command.locals.coordination;
  const store=duty.reserves.desks;
  loadReplay(store,bridge?.frames??JSON.parse(readFileSync(localFile("data/desk-replay.json"),"utf8")));
  const app=express(), resident=express();
  const sessions=new Map<string,{desk:string;owner:string;until:number}>();
  app.use((req,res,next)=>{
    if(!["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress??"") ||
      !["localhost","127.0.0.1"].includes(req.hostname) || req.get("x-forwarded-for") || req.get("forwarded") ||
      (req.get("origin") && req.get("origin")!=="http://"+req.get("host"))) return res.sendStatus(403);
    res.set("X-Frame-Options","DENY");
    if (bridge?.offline) res.set("Content-Security-Policy","connect-src 'self' blob: data:; img-src 'self' blob: data:; font-src 'self' data:");
    next();
  });
  app.get(bridge?["/coordination"]:["/","/coordination"],(_req,res)=>res.sendFile(localFile("public/regional.html")));
  const api=express.Router();
  api.use(headers,express.json({limit:"8kb"}));
  // Local role rehearsal. The resident listener never mounts this router or the command app.
  api.post("/open",(req,res)=>{
    const {desk}=open.parse(req.body);
    const token=randomBytes(32).toString("hex");
    const owner=digest(session(req));
    for(const [key,s] of sessions) if(s.until<Date.now() || s.owner===owner) sessions.delete(key);
    sessions.set(token,{desk,owner,until:Date.now()+3600000});
    res.json({token,desk,directory,integrated:!!bridge});
  });
  api.use((req,res,next)=>{
    const token=req.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]??"";
    const s=sessions.get(token);
    if(!s || s.owner!==digest(session(req)) || s.until<Date.now()) return res.status(401).json({error:"Reopen the practice desk."});
    res.locals.desk=s.desk;
    res.locals.authorized=()=>sessions.get(token)===s && s.until>Date.now();
    decisionActor.run(s.desk+"-"+s.owner.slice(0,12),next);
  });

  const view=bridge?.attach(store,app,resident,api,command)??((desk:string)=>store.view(desk));
  api.get("/live",(req,res)=>duty.live.open(req,res,{role:"regional",desk:res.locals.desk},res.locals.authorized));
  api.get("/view",(_req,res)=>res.json(view(res.locals.desk)));
  if(!bridge) api.post("/watch",(_req,res)=>{
    if(res.locals.desk!=="hyderabad") return res.sendStatus(403);
    loadWatch(store,"hyderabad",JSON.parse(readFileSync(localFile("data/desk-watch.json"),"utf8")));
    res.json(view(res.locals.desk));
  });
  api.post("/actions",(req,res)=>{
    store.act(res.locals.desk,action.parse(req.body));
    res.json(view(res.locals.desk));
  });
  if (bridge) app.get("/support",(_req,res)=>res.sendFile(localFile("public/support.html")));
  else app.get("/support",(_req,res)=>res.redirect("/coordination"));
  app.use(bridge ? ["/api/coordination","/api/support"] : ["/api/coordination"],api,errors);
  app.use(command);

  if (!bridge) {
  resident.use("/api",headers,(req,res,next)=>{
    res.locals.owner=digest("practice:"+session(req));
    decisionActor.run(res.locals.owner,next);
  });
  resident.get("/",(_req,res)=>res.sendFile(localFile("public/practice-report.html")));
  resident.get("/practice-report.js",(_req,res)=>res.sendFile(localFile("public/practice-report.js")));
  resident.use("/api/v1",express.json({limit:"8kb"}),(req:express.Request,res:express.Response,next:express.NextFunction)=>{
    if(req.method!=="POST" || req.path!=="/reports") return res.sendStatus(404);
    const report=reportInput.parse(req.body);
    if(report.channel!=="app" || !directory.some(c=>c.id===report.region)) return res.sendStatus(400);
    next();
  },exerciseApi("hyderabad",()=>false,store.incidents),errors);
  resident.use(errors);
  }
  return {app,resident,store,command,duty,close(){command.locals.close();}};
}

if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const desk=coordination({file:"var/regional.sqlite",key:"var/regional.key"});
  const port=Number(process.env.COORDINATION_PORT??3220);
  const intake=Number(process.env.REPORT_PORT??3221);
  desk.app.listen(port,"127.0.0.1",()=>console.log("Practice desks http://127.0.0.1:"+port+"/coordination"));
  desk.resident.listen(intake,"127.0.0.1",()=>console.log("Practice reports only http://127.0.0.1:"+intake+"/"));
}
