import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomBytes,randomUUID } from "node:crypto";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { environmentMonitor } from "../src/environment.ts";
import { replay } from "../src/forecast.ts";
import { kavach } from "../src/kavach.ts";
import { mobileAccess } from "../src/mobile-access.ts";
import { action,DeskStore } from "../src/shared/desk-store.ts";
import { contracts } from "../src/shared/intelligence.ts";
import { SqliteIncidents,commandDatabase } from "../src/shared/sqlite-incidents.ts";
import { loadWatch } from "../src/support-desk.ts";
import { drill } from "../src/watch.ts";
import { listen } from "./helpers/app.ts";

const state="state-telangana",city="hyderabad",country="national",root="/api/support/";
const request=(teams=4)=>({action:"ask" as const,id:randomUUID(),need:{teams,boats:0},reason:"Practice rescue",
  neededBy:new Date(Date.now()+3600000).toISOString()});
const approve=(id:string,units:string[],escalate=false)=>({action:"decide" as const,id,revision:1,units,escalate,reason:"Exercise review"});
/** The whole control room with its separate entry for residents, on a database that can be reopened. */
async function fixture(t:TestContext) {
  const dir=mkdtempSync(join(tmpdir(),"kavach-support-"));
  let at=Date.parse("2025-09-27T00:04:25+05:30");
  const environment=environmentMonitor(async()=>{throw Error("Offline exercise");},()=>at,[{id:city,lat:17.38,lng:78.48}]);
  const options={file:join(dir,"desk.sqlite"),key:join(dir,"key"),clock:()=>at,environment};
  async function open() {
    const app=kavach(options), phone=express();
    const url=await listen(app), publicUrl=await listen(phone);
    phone.use((app.locals.mobile=mobileAccess(app,publicUrl,async()=>"")).app);
    return {app,url,publicUrl,store:app.locals.support as DeskStore};
  }
  let now=await open();
  t.after(()=>{now.app.locals.close();rmSync(dir,{recursive:true,force:true});});
  return {options,environment,clock:()=>at,advance(){at+=250000;},get now(){return now;},
    async restart(){now.app.locals.close();now=await open();return now;}};
}
function client(url:string,session=randomBytes(24).toString("hex")) {
  let token="";
  async function call(path:string,body?:unknown,status=200) {
    const res=await fetch(url+path,{method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,
      headers:{"x-session-id":session,"content-type":"application/json",...(token?{authorization:"Bearer "+token}:{})}});
    const raw=await res.text();
    assert.equal(res.status,status,path+" "+raw.slice(0,140));
    if(!res.headers.get("content-type")?.includes("application/json")) return raw;
    const result=JSON.parse(raw);
    if(result.token) token=result.token;
    return result;
  }
  return Object.assign(call,{role:(desk:string)=>call(root+"open",{desk}),view:()=>call(root+"view"),
    act:(body:unknown,status=200)=>call(root+"actions",body,status)});
}
const report=(details="Fictional children on the roof",people=6)=>({report:{clientReportId:randomUUID(),hazard:"flood",region:city,channel:"app",people,
  landmark:"Exercise pier",priority:"urgent",details},grade:2,phone:"0000000000"});
const send="/api/v1/resident/reports";

test("officer desks open only on this computer and never on the entry for residents",async t=>{
  const {now}=await fixture(t), user=client(now.publicUrl), local=client(now.url);
  assert.match(await user("/resident"),/Resident assistance/);
  for(const path of ["/admin","/command","/command.html","/support","/support.html","/coordination.html",root+"view","/api/command","/api/v1/inbox"]) await user(path,undefined,404);
  await user("/api/practice/open",{},404);
  await user(root+"open",{desk:city},404);
  await local(root+"view",undefined,401);
  assert.match(await local("/support"),/Support desks/);
  for(const headers of [{"x-forwarded-for":"127.0.0.1"},{origin:"https://example.org"}] as Record<string,string>[])
    assert.equal((await fetch(now.url+"/support",{headers})).status,403);
});

test("a resident receipt reaches the city desk and the control room, and survives a restart",async t=>{
  const setup=await fixture(t), session="b".repeat(32);
  const user=client(setup.now.publicUrl,session),stranger=client(setup.now.publicUrl),local=client(setup.now.url),officer=client(setup.now.url);
  const body=report(), saved=await user(send,body,201);
  assert.equal((await user(send,body)).id,saved.id);
  await user(send,{...body,report:{...body.report,people:9}},409);
  assert.equal((await stranger("/api/v1/incidents")).incidents.length,0);
  await local.role(city);
  assert.equal((await local.view()).reports[0].id,saved.id);
  await officer("/api/practice/open",{});
  assert.equal((await officer("/api/command")).incidents[0].id,saved.id);
  await officer("/api/v1/incidents/"+saved.id+"/events",{revision:1,command:{action:"acknowledge"}});
  const again=await setup.restart();
  const receipt=(await client(again.publicUrl,session)("/api/v1/incidents")).incidents[0];
  assert.equal(receipt.status,"acknowledged");
  assert.equal(receipt.events.at(-1).decisionBy,undefined);
});

test("roles hide the originals, and the state sees only a summary that was shared",async t=>{
  const {now}=await fixture(t), user=client(now.publicUrl), a=client(now.url), b=client(now.url);
  const one=await user(send,report("Sensitive exercise text 9999999999"),201);
  await user(send,report("Second case"),201);
  await a.role(city);await b.role(state);
  assert.equal((await a.view()).reports.length,2);
  assert.equal((await b.view()).shared.length,0);
  await a.act({...request(),share:one.id});
  const view=await b.view();
  assert.equal(view.shared.length,1);
  assert.equal(view.totals.find((c:any)=>c.id===city).open,2);
  assert.doesNotMatch(JSON.stringify(view),/Sensitive|9999999999|Exercise pier|Second case|0000000000/);
  await b.act(request(),403);
  await a.act({...request(),reason:"Phone 9876543210"},400);
  await a.act(approve(view.requests[0].request.id,[]),403);
});

test("a late pin helps the review without rewriting evidence, and a withdrawn report leaves the totals",async t=>{
  const {now}=await fixture(t), user=client(now.publicUrl), local=client(now.url);
  await local.role(city);
  const first=await user(send,report(),201), second=report(), point={lat:17.378,lng:78.486};
  second.report.landmark="Another exercise pier";
  await user(send,{...second,report:{...second.report,point}},201);
  assert.equal((await local.view()).matches.length,0);
  const change="/api/v1/resident/"+first.id+"/changes";
  await user(change,{action:"locate",point});
  const view=await local.view();
  assert.equal(view.matches.length,1);
  assert.equal(view.reports.find((r:any)=>r.id===first.id).verifiedPoint,null);
  assert.equal(now.store.incidents.get(first.id)!.incident.report.point,undefined);
  await user(change,{action:"withdraw"});
  assert.equal((await local.view()).totals[0].open,1);
});

test("three multilingual witnesses count six once, separating keeps every original and stale actions fail",async t=>{
  const {now}=await fixture(t), {store:s}=now, user=client(now.publicUrl);
  const [a,b,c]=await Promise.all(["Children on roof","छत पर बच्चे","డాబా మీద పిల్లలు"].map(x=>user(send,report(x),201)));
  const original=new Map([a,b,c].map(i=>[i.id,s.incidents.get(i.id)!.incident.report]));
  const first=s.view(city);
  assert.equal(first.matches?.length,3);
  assert.match(JSON.stringify(first.matches),/roof/);
  const link={action:"join" as const,parent:a.id,witness:b.id,revision:1,otherRevision:1};
  s.act(city,link);
  s.act(city,{...link,witness:c.id,revision:2});
  const waiting=()=>s.view(state).totals.find(x=>x.id===city)!.waiting;
  assert.equal(waiting(),6);
  assert.throws(()=>s.act(city,{...link,action:"separate"}));
  s.act(city,{...link,action:"separate",revision:3,otherRevision:2});
  assert.equal(waiting(),12);
  for(const [id,r] of original) assert.deepEqual(s.incidents.get(id)?.incident.report,r);
});

test("all four practice hazards reach the city review queue",async t=>{
  const {now}=await fixture(t), local=client(now.url);
  await local.role(city);
  for(const [shield,hazard] of Object.entries({jal:"flood",bhu:"earthquake",cyclone:"cyclone",landslide:"landslide"})) {
    await local("/api/practice/fill",{city,kavach:shield});
    assert.ok((await local.view()).reports.some((r:any)=>r.report.hazard===hazard),hazard);
  }
});

test("forecasts and drill episodes keep their IDs on every desk, apart from live provider outages",async t=>{
  const setup=await fixture(t), {url,store}=setup.now;
  t.mock.method(Date,"now",setup.clock); // the control room reads the system clock
  const local=client(url),stateOfficer=client(url),officer=client(url);
  await local.role(city);await stateOfficer.role(state);
  await setup.environment.refresh("weather");
  assert.equal((await local("/api/v1/environment/hyderabad")).feeds.weather.status,"unavailable");
  const before=await local.view();
  assert.equal(before.watching,false);
  assert.equal(before.signals.length,24);
  for(const f of replay()) for(const zone of f.zones) for(const scenario of zone.scenarios) {
    const found=before.signals.find((s:any)=>s.data.forecast.area===scenario.area&&s.at===scenario.issuedAt&&s.data.forecast.gates_m3s===scenario.gates_m3s);
    assert.deepEqual(contracts.forecast.parse(found.data.forecast),scenario);
  }
  const first=await local(root+"watch",{enabled:true}), id=drill(city,setup.clock()).find(t=>t.key==="jal")!.alert!.id;
  assert.equal(first.signals.find((s:any)=>s.kind==="warning").data.alert,id);
  assert.equal((await stateOfficer.view()).signals[0].data.alert,id);
  await stateOfficer(root+"ack",{id},403);
  await local(root+"ack",{id});await local(root+"ack",{id});
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM drill_ack WHERE id=?").get(id)?.n,1);
  await officer("/api/practice/open",{});
  const {tracks}=await officer("/api/command/watch/hyderabad");
  assert.ok(tracks.some((track:any)=>track.alert?.id===id&&track.acknowledged));
  setup.advance();
  await local(root+"ack",{id},409);
  await local(root+"watch",{enabled:false});
  assert.equal((await stateOfficer.view()).signals.length,0);
  assert.throws(()=>loadWatch(store,city,[{key:"jal",name:"Flood",level:"Alert",value:5,unit:"m",at:1,alert:{id:"x",region:"pune"}}]));
});

test("a shortfall asked through Sriram's city desk arrives here once, with the same request ID",async t=>{
  const {now}=await fixture(t), duty=client(now.url), b=client(now.url);
  await duty("/api/practice/open",{});
  await duty("/api/command/coordination/seat",{seat:"duty"});
  const id=randomUUID();
  await duty("/api/command/coordination/help-requests",{id,kind:"team",quantity:3,urgency:"critical",reason:"Practice shortfall",neededBy:new Date(Date.now()+3600000).toISOString()});
  await duty("/api/command/coordination/help-requests/"+id,{revision:1,action:"reserve"});
  await b.role(state);
  const {requests}=await b.view();
  assert.equal(requests.length,1);
  assert.equal(requests[0].request.id,id);
  assert.equal(requests[0].request.need.teams,3);
  await b.act(approve(id,[state+"-teams-1"],true));
  assert.equal(now.store.view(country).requests[0].request.need.teams,2);
  await duty("/api/command/coordination/help-requests/"+id,{revision:1,action:"reserve"},409);
});

test("partial grants forward only the shortfall, preserve identity and return units once",async t=>{
  const {store:s}=(await fixture(t)).now;
  const r=request();
  s.act(city,r);
  const grant=approve(r.id,[state+"-teams-1",state+"-teams-2"],true);
  s.act(state,grant);
  assert.throws(()=>s.act(state,grant));
  const national=s.view(country);
  assert.equal(national.requests.length,1);
  const child=national.requests[0];
  assert.equal(child.parent,r.id);
  assert.deepEqual(child.request.need,{teams:2,boats:0});
  const unit="national-teams-1";
  const amended=approve(child.request.id,[unit]);
  s.act(country,amended);
  assert.throws(()=>s.act(country,amended));
  assert.equal(s.view(city).requests[0].request.units[0],unit);
  const change=(status:"en-route"|"arrived"|"returned",revision:number)=>({action:"move" as const,id:child.request.id,revision,status});
  assert.throws(()=>s.act(country,change("arrived",2)));
  s.act(country,change("en-route",2));
  s.act(country,change("arrived",3));
  assert.equal(s.view(city).units.find(u=>u.id===unit)?.current,city);
  assert.throws(()=>s.act(city,change("returned",4)));
  s.act(country,change("returned",4));
  assert.equal(s.view(country).units.find(u=>u.id===unit)?.booking,null);
  assert.equal(s.view(country).history.length,5);
  assert.throws(()=>s.db.exec("DELETE FROM desk_history"));
});
test("concurrent officers cannot double book a team, and invalid batches roll back",async t=>{
  const {url:base,store:s}=(await fixture(t)).now;
  const a=client(base),b=client(base);
  await a.role(state);await b.role(state);
  const x=request(), y=request();
  s.act(city,x);s.act(city,y);
  const unit=state+"-teams-1";
  await a.act(approve(x.id,[unit,unit]),409);
  assert.equal(s.view(state).units.filter(u=>u.booking).length,0);
  const issue=async(id:string)=>{
    const idHeader=randomBytes(24).toString("hex");
    const headers={"x-session-id":idHeader,"content-type":"application/json"};
    const {token}=await (await fetch(base+root+"open",{method:"POST",headers,body:JSON.stringify({desk:state})})).json();
    return (await fetch(base+root+"actions",{method:"POST",headers:{...headers,authorization:"Bearer "+token},
      body:JSON.stringify(approve(id,[unit]))})).status;
  };
  assert.deepEqual((await Promise.all([issue(x.id),issue(y.id)])).sort(),[200,409]);
  assert.equal(s.view(state).units.filter(u=>u.booking).length,1);
});
test("reopening recovers signals, requests, decisions and bookings without repeating the replay",async t=>{
  const setup=await fixture(t), {store:s}=setup.now, ask=request(1);
  s.act(city,ask);
  s.act(state,approve(ask.id,[state+"-teams-1"]));
  for(const kind of ["reading","warning"] as const) s.record({kind,id:"sample",region:city,revision:1,at:new Date().toISOString(),source:"Exercise",data:{level:"Watch"}});
  const db=commandDatabase(setup.options.file);
  try {
    const reopened=new DeskStore(new SqliteIncidents(db,()=>undefined));
    assert.deepEqual(reopened.view(state),s.view(state));
    assert.equal(reopened.view(state).signals.length,1);
    assert.equal(reopened.view(country).signals.length,1);
  } finally {db.close();}
  const count=(d:DeskStore)=>d.db.prepare("SELECT COUNT(*) AS n FROM desk_signals").get()?.n;
  assert.equal(count(s),26);
  assert.equal(count((await setup.restart()).store),26);
  assert.equal(setup.now.store.view(city).requests[0].request.status,"approved");
  assert.throws(()=>action.parse({...ask,from:country}));
});
