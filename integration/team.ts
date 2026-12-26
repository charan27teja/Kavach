import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { z } from "zod";
import { coordination, loadWatch, type ExerciseBridge } from "../src/coordination.ts";
import { directory, DeskError } from "../src/shared/desk-store.ts";
import { kavach } from "../src/kavach.ts";
import { contracts } from "../src/shared/intelligence.ts";
import { replay } from "../src/forecast.ts";
import { drill } from "../src/watch.ts";
import { environmentMonitor } from "../src/environment.ts";
import { cycloneMonitor } from "../src/cyclones.ts";
import { mountResidents } from "./residents.ts";
// @ts-expect-error Shared city catalogue has no declaration file.
import { cities } from "../public/command-cities.js";

type Settings={
  file:string;key:string;clock?:()=>number;get?:typeof fetch;reportPort?:number;
};
const cityIds=new Set(directory.map(c=>c.id));
const commandShell=readFileSync(new URL("../public/command.html",import.meta.url),"utf8")
  .replace('<div class="end">','<div class="end"><a id="supportDesk" class="soft" href="/coordination">Support</a>')
  .replace("</body>",`<script>
    document.getElementById("supportDesk").addEventListener("click",function(){
      this.href="/coordination"+location.search;
    });
  </script></body>`);
const ack=z.strictObject({id:z.string().min(1).max(180)});
const follow=z.strictObject({enabled:z.boolean()});

export function team(settings:Settings) {
  const now=settings.clock??Date.now;
  const points=cities.map(({id,center}:{id:string;center:{lat:number;lng:number}})=>({id,...center}));
  const environment=environmentMonitor(settings.get??fetch,now,points);
  const storms=cycloneMonitor(settings.get??fetch,now);
  const frames=replay().map(f=>f.zones.flatMap(zone=>zone.scenarios.map(raw=>({
    name:zone.name,point:zone.point,forecast:contracts.forecast.parse(raw)
  }))));
  const bridge:ExerciseBridge={
    command:options=>kavach({...options,environment,storms}),
    frames,
    validateRequest:request=>contracts.helpRequest.parse(request),
    attach(store,app,resident,api) {
      mountResidents(resident,store.incidents);
      app.get(["/admin","/command"],(_req,res)=>res.type("html").send(commandShell));
      const db=store.db;
      // drill_ack is created by the existing watch router. Sharing it makes receipts
      // visible on both desks without creating a second warning or posting to a provider.
      db.exec("CREATE TABLE IF NOT EXISTS coordination_watch(region TEXT PRIMARY KEY, enabled INTEGER NOT NULL)");
      const receipt=db.prepare("SELECT acknowledged FROM drill_ack WHERE id=?");
      const enabled=db.prepare("SELECT region FROM coordination_watch WHERE enabled=1");
      const set=db.prepare("INSERT INTO coordination_watch VALUES(?,?) ON CONFLICT(region) DO UPDATE SET enabled=excluded.enabled");
      const sampled=new Map<string,number>();
      function capture(city:string) {
        const time=now(), tick=Math.floor(time/5000);
        if(sampled.get(city)===tick) return;
        loadWatch(store,city,drill(city,time));
        sampled.set(city,tick);
      }
      // Follow a city when the officer actually opens its simulation. Read-only
      // environment calls and Live page views never initiate a practice watch.
      app.get("/api/command/watch/:region",(req,res,next)=>{
        const city=req.params.region;
        res.once("finish",()=>{
          if(res.statusCode===200 && cityIds.has(city)) set.run(city,1);
        });
        next();
      });
      function view(desk:string) {
        const watching=new Set(enabled.all().map(row=>String(row.region)));
        for(const city of watching) {
          const home=directory.find(c=>c.id===city)?.home;
          if(desk==="national" || city===desk || desk===home) capture(city);
        }
        const data=store.view(desk);
        const signals=data.signals.filter(s=>s.kind!=="warning" || watching.has(s.region)).map(s=>{
          if(s.kind!=="warning") return s;
          const acknowledged=receipt.get(s.data.alert)?.acknowledged??null;
          return {...s,data:{...s.data,acknowledged}};
        });
        return {...data,signals,watching:watching.has(desk),reportPort:settings.reportPort??3231};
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
        const {id}=ack.parse(req.body), at=now();
        if(!db.prepare("SELECT 1 FROM coordination_watch WHERE region=? AND enabled=1").get(city) ||
            !drill(city,at).some(t=>t.alert?.id===id))
          throw new DeskError(409,"This drill episode has ended. Refresh the desk.");
        db.prepare("INSERT OR IGNORE INTO drill_ack(id,acknowledged) VALUES(?,?)").run(id,at);
        res.json(view(city));
      });
      return view;
    }
  };
  const server=coordination({file:settings.file,key:settings.key},bridge);
  return {...server,environment,storms,
    startFeeds(){environment.start();storms.start();},
    close(){environment.stop();storms.stop();server.close();}
  };
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const port=z.coerce.number().int().min(1024).max(65535);
  const commandPort=port.parse(process.env.COORDINATION_PORT??3230);
  const reportPort=port.parse(process.env.REPORT_PORT??3231);
  if(commandPort===reportPort) throw Error("Choose two different ports.");
  const data=process.env.TEAM_DATA??"var/team";
  const desk=team({file:join(data,"exercise.sqlite"),key:join(data,"exercise.key"),reportPort});
  const servers=[desk.app.listen(commandPort,"127.0.0.1"),desk.resident.listen(reportPort,"127.0.0.1")];
  let stopping=false;
  function stop() {
    if(stopping) return;
    stopping=true;
    let pending=servers.length;
    for(const s of servers) s.close(()=>{if(!--pending) desk.close();});
  }
  for(const s of servers) s.on("error",error=>{console.error(error.message);process.exitCode=1;stop();});
  let ready=0;
  for(const server of servers) server.on("listening",()=>{
    if(++ready!==2 || stopping) return;
    console.log("Practice coordination http://127.0.0.1:"+commandPort+"/coordination");
    console.log("Monitoring http://127.0.0.1:"+commandPort+"/admin");
    console.log("Resident only http://127.0.0.1:"+reportPort+"/resident");
    if(process.env.TEAM_OFFLINE!=="1") desk.startFeeds();
  });
  process.on("SIGINT",stop);
  process.on("SIGTERM",stop);
}
