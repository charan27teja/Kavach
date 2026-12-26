import test, {type TestContext} from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listen } from "../tests/helpers/app.ts";
import { team } from "./team.ts";
import { contracts } from "../src/shared/intelligence.ts";
import { drill } from "../src/watch.ts";
import { replay } from "../src/forecast.ts";

const here="/api/coordination/";
const city="hyderabad",state="state-telangana";
function source(t:TestContext) {
  const dir=mkdtempSync(join(tmpdir(),"kavach-team-"));
  let at=Date.parse("2025-09-27T00:04:25+05:30");
  const open=()=>team({file:join(dir,"db.sqlite"),key:join(dir,"db.key"),clock:()=>at,
    get:async()=>{throw Error("Offline exercise");}});
  let server=open();
  t.after(()=>{server.close();rmSync(dir,{recursive:true,force:true});});
  return {get server(){return server;},now:()=>at,advance(){at+=250000;},restart(){server.close();server=open();}};
}
function client(url:string,session=randomUUID().replaceAll("-","")) {
  let token="";
  const headers=()=>({"x-session-id":session,authorization:"Bearer "+token,"content-type":"application/json"});
  async function get(path:string,body?:unknown,status=200) {
    const res=await fetch(url+path,{method:body?"POST":"GET",headers:headers(),body:body?JSON.stringify(body):undefined});
    const raw=await res.text();
    assert.equal(res.status,status,path+" "+raw.slice(0,120));
    if(!res.headers.get("content-type")?.includes("application/json")) return raw;
    const result=JSON.parse(raw);
    if(result.token) token=result.token;
    return result;
  }
  return {get,role:(desk:string)=>get(here+"open",{desk}),view:()=>get(here+"view"),
    act:(body:unknown,status=200)=>get(here+"actions",body,status)};
}
const report=()=>({report:{clientReportId:randomUUID(),hazard:"flood",region:city,channel:"app",people:6,
  landmark:"Exercise pier",priority:"urgent",details:"Fictional children on the roof"},grade:2,phone:"0000000000"});

test("a resident receipt reaches both officer desks and survives a restart without granting staff privileges",async t=>{
  const setup=source(t);
  const publicUrl=await listen(setup.server.resident),url=await listen(setup.server.app);
  const user=client(publicUrl,"b".repeat(32)), stranger=client(publicUrl), local=client(url),officer=client(url);
  const html=await user.get("/resident");
  assert.doesNotMatch(html,/href="\/admin"|tel:/);
  assert.match(html,/class="emergency"/);
  const sw=readFileSync(new URL("../public/resident-sw.js",import.meta.url),"utf8");
  const files=sw.match(/const files = new Set\(\x60([^\x60]+)\x60/)![1].trim().split(/\s+/);
  for(const path of [...files,"vendor/maplibre/maplibre-gl-worker.mjs","vendor/maplibre/maplibre-gl-shared.mjs"]) {
    const asset=await fetch(publicUrl+"/"+path);
    assert.equal(asset.status,200,path);
    await asset.arrayBuffer();
  }
  for(const path of ["/admin","/command","/command.html","/coordination","/api/command","/api/v1/inbox","/api/v1/environment/hyderabad"]) await user.get(path,undefined,404);
  await user.get("/api/practice/open",{},404);
  await user.get(here+"open",{desk:city},404);
  const body=report();
  const saved=await user.get("/api/v1/resident/reports",body,201);
  assert.equal((await user.get("/api/v1/resident/reports",body)).id,saved.id);
  assert.equal((await stranger.get("/api/v1/incidents")).incidents.length,0);
  await user.get("/api/v1/incidents/"+saved.id+"/events",{revision:1,command:{action:"acknowledge"}},404);
  await local.role(city);
  assert.equal((await local.view()).reports[0].id,saved.id);
  await officer.get("/api/practice/open",{});
  assert.equal((await officer.get("/api/command")).incidents[0].id,saved.id);
  await officer.get("/api/v1/incidents/"+saved.id+"/events",{revision:1,command:{action:"acknowledge"}});
  setup.restart();
  const reconnected=client(await listen(setup.server.resident),"b".repeat(32));
  const receipt=await reconnected.get("/api/v1/incidents/"+saved.id);
  assert.equal(receipt.status,"acknowledged");
  assert.equal(receipt.events.at(-1).decisionBy,undefined);
});

test("late resident pins inform review without rewriting evidence, and withdrawals leave the active totals",async t=>{
  const {server}=source(t);
  const user=client(await listen(server.resident)),local=client(await listen(server.app));
  await local.role(city);
  const first=await user.get("/api/v1/resident/reports",report(),201);
  const second=report();
  second.report.landmark="Another exercise pier";
  const point={lat:17.378,lng:78.486};
  await user.get("/api/v1/resident/reports",{...second,report:{...second.report,point}},201);
  assert.equal((await local.view()).matches.length,0);
  const change="/api/v1/resident/"+first.id+"/changes";
  await user.get(change,{action:"locate",point});
  const view=await local.view();
  assert.equal(view.matches.length,1);
  assert.equal(view.reports.find((r:any)=>r.id===first.id).verifiedPoint,null);
  assert.equal(server.store.incidents.get(first.id)!.incident.report.point,undefined);
  await user.get(change,{action:"withdraw"});
  assert.equal((await local.view()).totals[0].open,1);
});

test("all four simulation presets reach the city review queue", async t=>{
  const {server}=source(t), local=client(await listen(server.app));
  await local.role(city);
  for(const [kavach,hazard] of Object.entries({jal:"flood",bhu:"earthquake",cyclone:"cyclone",landslide:"landslide"})) {
    await local.get("/api/practice/fill",{city,kavach});
    assert.ok((await local.view()).reports.some((row:any)=>row.report.hazard===hazard),hazard);
  }
});

test("published forecast scenarios and drill episodes share IDs, with live provider outages kept separate",async t=>{
  const setup=source(t), desk=setup.server, url=await listen(desk.app);
  // The command watch reads the system clock directly. Both clients must see the same episode.
  t.mock.method(Date,"now",setup.now);
  const local=client(url), stateOfficer=client(url), officer=client(url);
  await local.role(city);await stateOfficer.role(state);
  await desk.environment.refresh("weather");
  const snapshot=await local.get("/api/v1/environment/hyderabad");
  assert.equal(snapshot.feeds.weather.status,"unavailable");
  const before=await local.view();
  assert.equal(before.watching,false);
  assert.equal(before.signals.length,24);
  for(const f of replay()) for(const zone of f.zones) for(const scenario of zone.scenarios) {
    const found=before.signals.find((s:any)=>s.data.forecast.area===scenario.area &&
      s.at===scenario.issuedAt && s.data.forecast.gates_m3s===scenario.gates_m3s);
    assert.deepEqual(contracts.forecast.parse(found.data.forecast),scenario);
  }
  const first=await local.get(here+"watch",{enabled:true});
  const id=drill(city,setup.now()).find(t=>t.key==="jal")!.alert!.id;
  assert.equal(first.signals.find((s:any)=>s.kind==="warning").data.alert,id);
  assert.equal((await stateOfficer.view()).signals[0].data.alert,id);
  await stateOfficer.get(here+"ack",{id},403);
  await local.get(here+"ack",{id});
  await local.get(here+"ack",{id});
  assert.equal(desk.store.db.prepare("SELECT COUNT(*) AS n FROM drill_ack WHERE id=?").get(id)?.n,1);
  await officer.get("/api/practice/open",{});
  const visible=(await officer.get("/api/command/watch/hyderabad")).tracks;
  assert.ok(visible.some((track:any)=>track.alert?.id===id&&track.acknowledged));
  setup.advance();
  await local.get(here+"ack",{id},409);
  await local.get(here+"watch",{enabled:false});
  assert.equal((await stateOfficer.view()).signals.length,0);
});

test("state shortfall uses the shared schema, survives restart and appears only once in city and national queues",async t=>{
  const setup=source(t),url=await listen(setup.server.app);
  const a=client(url),b=client(url),c=client(url);
  await a.role(city);await b.role(state);await c.role("national");
  const publicUser=client(await listen(setup.server.resident));
  const saved=await publicUser.get("/api/v1/resident/reports",report(),201);
  const id=randomUUID();
  await a.act({action:"ask",id,need:{boats:0,teams:4},reason:"Exercise only",share:saved.id,
    neededBy:new Date(Date.now()+3600000).toISOString()});
  assert.equal((await b.view()).shared[0].id,saved.id);
  assert.doesNotMatch(JSON.stringify(await b.view()),/Fictional children|0000000000|Exercise pier/);
  const grant={action:"decide",id,revision:1,units:[state+"-teams-1",state+"-teams-2"],reason:"Two teams available",escalate:true};
  await b.act(grant);
  await b.act(grant,409);
  const nation=await c.view();
  assert.equal(nation.shared.length,0);
  assert.equal(nation.requests.length,1);
  const child=nation.requests[0];
  assert.equal(child.parent,id);
  assert.equal(contracts.helpRequest.parse(child.request).need.teams,2);
  await c.act({...grant,id:child.request.id,units:["national-teams-1","national-teams-2"],escalate:false});
  setup.restart();
  const again=client(await listen(setup.server.app));
  await again.role(city);
  const result=await again.view();
  assert.equal(result.requests.length,2);
  assert.equal(new Set(result.units.map((u:any)=>u.id)).size,4);
  for(const entry of result.requests) assert.equal(contracts.helpRequest.parse(entry.request).status,"approved");
  assert.equal(result.requests.find((e:any)=>e.parent===id).request.id,child.request.id);
});
