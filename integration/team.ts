import type { Response } from "express";
import { decisionActor } from "../src/shared/sqlite-incidents.ts";
import type { defaultPolicy } from "../src/duty-alerts.ts";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { z } from "zod";
import { coordination, loadWatch, type ExerciseBridge } from "../src/regional-desks.ts";
import type { coordination as dutyCoordination } from "../src/coordination.ts";
import { startMobile } from "../src/mobile-access.ts";
import { practiceReaders } from "../src/ai/practice-readers.ts";
import type { PracticeReaders } from "../src/report-queue.ts";
import { directory, DeskError } from "../src/shared/desk-store.ts";
import { pehara } from "../src/pehara.ts";
import { contracts } from "../src/shared/intelligence.ts";
import { replay } from "../src/forecast.ts";
import { drill } from "../src/watch.ts";
import { environmentMonitor } from "../src/environment.ts";
import { cycloneMonitor } from "../src/cyclones.ts";
import { seismograph } from "../src/seismograph.ts";
import { mountResidents } from "./residents.ts";
// @ts-expect-error Shared city catalogue has no declaration file.
import { cities } from "../public/command-cities.js";

type Settings={
  file:string;key:string;clock?:()=>number;alertPolicy?:typeof defaultPolicy;get?:typeof fetch;reportPort?:number; readers?:PracticeReaders; offline?:boolean;
};
const cityIds=new Set(directory.map(c=>c.id));
const shell=readFileSync(new URL("../public/command.html",import.meta.url),"utf8");
const ack=z.strictObject({id:z.string().min(1).max(180),action:z.enum(["delivered","acknowledge"]).default("acknowledge")});
const follow=z.strictObject({enabled:z.boolean()});

export function team(settings:Settings) {
  const now=settings.clock??Date.now;
  let watchTimer: ReturnType<typeof setInterval> | undefined;
  const points=cities.map(({id,center}:{id:string;center:{lat:number;lng:number}})=>({id,...center}));
  const environment=environmentMonitor(settings.get??fetch,now,points,settings.offline);
  const storms=cycloneMonitor(settings.get??fetch,now);
  const ground=settings.offline===false && !settings.get ? seismograph() : undefined;
  const frames=replay().map(f=>f.zones.flatMap(zone=>zone.scenarios.map(raw=>({
    name:zone.name,point:zone.point,forecast:contracts.forecast.parse(raw)
  }))));
  const bridge:ExerciseBridge={
    offline:settings.offline,
    command:options=>pehara({...options,environment,storms,ground,practiceReaders:settings.readers,practiceClock:now,alertPolicy:settings.alertPolicy}),
    frames,
    attach(store,app,resident,api,command) {
      const duty:ReturnType<typeof dutyCoordination>=command.locals.coordination;
      command.locals.regional = true;
      mountResidents(resident,command);
      const commandShell=shell.replace('<body ', '<body data-team="true" data-offline="'+!!settings.offline+'" ');
      app.get(["/","/admin","/command","/command.html"],(_req,res)=>res.type("html").send(commandShell));
      app.post("/api/command/clear",(_req,res)=>res.status(403).json({error:"Shared practice reports cannot be reset from this desk."}));
      const db=store.db;
      // drill_ack is created by the existing watch router. Sharing it makes receipts
      // visible on both desks without creating a second warning or posting to a provider.
      db.exec("CREATE TABLE IF NOT EXISTS coordination_watch(region TEXT PRIMARY KEY, enabled INTEGER NOT NULL)");
      const receipt=db.prepare("SELECT acknowledged FROM drill_ack WHERE id=?");
      const enabled=db.prepare("SELECT region FROM coordination_watch WHERE enabled=1");
      const set=db.prepare("INSERT INTO coordination_watch VALUES(?,?) ON CONFLICT(region) DO UPDATE SET enabled=excluded.enabled");
      const sampled=new Map<string,number>();
      function routeDrill(tracks:ReturnType<typeof drill>) {
        for(const track of tracks) if(track.alert && track.level!=="Recovery") duty.alerts.route(track.alert);
      }
      // Only follow explicitly enabled simulations. While desks are closed, save
      // new episodes, not an unbounded archive of five-second synthetic readings.
      function sampleFollowed() {
        const time=now();
        let regions;
        try { regions=enabled.all(); }
        catch { console.error("Practice watch list unavailable. Retrying next sample."); return; }
        for(const row of regions) {
          const city=String(row.region);
          if(!cityIds.has(city) || sampled.get(city)===Math.floor(time/5000)) continue;
          try { routeDrill(drill(city,time)); }
          catch { console.error("Practice warning unavailable. Retrying next sample."); }
        }
      }
      sampleFollowed();
      watchTimer=setInterval(sampleFollowed,5000);
      watchTimer.unref();
      function capture(city:string,time=now()) {
        const tick=Math.floor(time/5000);
        if(sampled.get(city)===tick) return;
        const tracks=drill(city,time);
        loadWatch(store,city,tracks);
        routeDrill(tracks);
        sampled.set(city,tick);
      }
      // Follow a city when the officer actually opens its simulation. Read-only
      // environment calls and Live page views never initiate a practice watch.
      command.locals.practiceWatch = {
        now,
        follow(city:string,time:number) {
          if(cityIds.has(city)) { set.run(city,1); capture(city,time); duty.alerts.tick(); }
        },
        status:duty.alerts.status,
        receive(city:string,id:string,res:Response,action:unknown) {
          const bound=duty.seatFor(res);
          if(bound && (bound.seat!=="duty" || bound.region!==city)) return false;
          if(action!=="delivered" && action!=="acknowledge") return false;
          return duty.alerts.receive(id,city,"duty",action,res.locals.staff.auditId);
        },
      };
      function view(desk:string) {
        const watching=new Set(enabled.all().map(row=>String(row.region)));
        for(const city of watching) {
          const home=directory.find(c=>c.id===city)?.home;
          if(desk==="national" || city===desk || desk===home) capture(city);
        }
        duty.alerts.tick();
        const data=store.view(desk);
        const signals=data.signals.filter(s=>s.kind!=="warning" || watching.has(s.region)).map(s=>{
          if(s.kind!=="warning") return s;
          const acknowledged=receipt.get(s.data.alert)?.acknowledged??null;
          return {...s,data:{...s.data,acknowledged,...duty.alerts.status(s.data.alert)}};
        });
        const review = cityIds.has(desk) ? duty.review.summaries(desk) : undefined;
        if (review && data.reports) {
          const order = new Map(review.map((item,index)=>[item.id,index]));
          data.reports.sort((a,b)=>(order.get(a.id) ?? Infinity)-(order.get(b.id) ?? Infinity));
        }
        return {...data,offline:!!settings.offline,cursor:duty.live.cursor(),processing:cityIds.has(desk)?command.locals.reviewState(desk):undefined,
          recommendations:review,
          signals,watching:watching.has(desk),reportPort:settings.reportPort??3231,
          resident:command.locals.mobile ? new URL(command.locals.mobile.info.resident).origin : null,
          residentOrigin: command.locals.mobile ? new URL(command.locals.mobile.info.resident).origin : undefined};
      }
      api.post("/watch",(req,res)=>{
        const city=res.locals.desk;
        if(!cityIds.has(city)) throw new DeskError(403,"Only a city desk can operate its drill.");
        const {enabled}=follow.parse(req.body);
        set.run(city,Number(enabled));
        res.json(view(city));
      });
      api.post("/ack",(req,res)=>{
        const city=res.locals.desk;
        if(!cityIds.has(city)) throw new DeskError(403,"Only the city duty officer can acknowledge.");
        const {id,action}=ack.parse(req.body), at=now();
        if(!db.prepare("SELECT 1 FROM coordination_watch WHERE region=? AND enabled=1").get(city) ||
            !drill(city,at).some(t=>t.alert?.id===id))
          throw new DeskError(409,"This drill episode has ended. Refresh the desk.");
        if(!duty.alerts.receive(id,city,"duty",action,decisionActor.getStore() ?? "city"))
          throw new DeskError(409,"Check the current warning and its recipient.");
        res.json(view(city));
      });
      return view;
    }
  };
  const server=coordination({file:settings.file,key:settings.key},bridge);
  return {...server,environment,storms,
    startFeeds(){if(!settings.offline){environment.start();storms.start();}},
    close(){clearInterval(watchTimer);ground?.stop();environment.stop();storms.stop();server.close();}
  };
}

export function startTeam(){
  const port=z.coerce.number().int().min(1024).max(65535);
  const commandPort=port.parse(process.env.COORDINATION_PORT??3230);
  const reportPort=port.parse(process.env.REPORT_PORT??3231);
  if(commandPort===reportPort) throw Error("Choose two different ports.");
  const data=process.env.TEAM_DATA??"var/team";
  const offline=process.env.TEAM_OFFLINE!=="0";
  const desk=team({file:join(data,"exercise.sqlite"),key:join(data,"exercise.key"),reportPort,offline,
    readers:practiceReaders(offline ? { PEHARA_LOCAL_CHAT_URL:process.env.PEHARA_LOCAL_CHAT_URL,
      PEHARA_LOCAL_MODEL:process.env.PEHARA_LOCAL_MODEL } : process.env)});
  const phone=startMobile(desk.command,commandPort,{...process.env,
    PEHARA_PHONE_ORIGIN:process.env.PEHARA_PHONE_ORIGIN||"http://127.0.0.1:"+reportPort});
  const servers=[desk.app.listen(commandPort,"127.0.0.1"),phone];
  let stopping=false;
  function stop() {
    if(stopping) return;
    stopping=true;
    let pending=servers.length;
    for(const s of servers) {
      s.close(()=>{if(!--pending) desk.close();});
      s.closeAllConnections();
    }
  }
  for(const s of servers) s.on("error",error=>{console.error(error.message);process.exitCode=1;stop();});
  let ready=0;
  for(const server of servers) server.on("listening",()=>{
    if(++ready!==2 || stopping) return;
    console.log("Practice coordination http://127.0.0.1:"+commandPort+"/coordination");
    console.log("Monitoring http://127.0.0.1:"+commandPort+"/admin");
    if(!offline) desk.startFeeds();
    else console.log("Offline rehearsal. External environmental feeds are disabled.");
  });
  process.on("SIGINT",stop);
  process.on("SIGTERM",stop);
}

if(process.argv[1]===fileURLToPath(import.meta.url)) startTeam();
