import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomBytes,randomUUID } from "node:crypto";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { coordination,loadWatch } from "../src/regional-desks.ts";
import { action,DeskStore } from "../src/shared/desk-store.ts";
import { SqliteIncidents,commandDatabase } from "../src/shared/sqlite-incidents.ts";
import { listen } from "./helpers/app.ts";

const state="state-telangana",city="hyderabad",country="national";
const request=(teams=4)=>({action:"ask" as const,id:randomUUID(),need:{teams,boats:0},reason:"Practice rescue",
  neededBy:new Date(Date.now()+3600000).toISOString()});
const approve=(id:string,units:string[],escalate=false)=>({action:"decide" as const,id,revision:1,units,escalate,reason:"Exercise review"});
const fixture=(t:TestContext)=>{
  const dir=mkdtempSync(join(tmpdir(),"z4-"));
  const options={file:join(dir,"desk.sqlite"),key:join(dir,"key")};
  const app=coordination(options);
  t.after(()=>{app.close();rmSync(dir,{recursive:true,force:true});});
  return {...app,options};
};
function client(base:string) {
  let auth="";
  const session=randomBytes(24).toString("hex");
  return async(path:string,body?:unknown,status=200)=>{
    const r=await fetch(base+path,{method:body?"POST":"GET",headers:{"x-session-id":session,
      "content-type":"application/json",authorization:auth},body:body?JSON.stringify(body):undefined});
    assert.equal(r.status,status,path+" expected "+status+" got "+r.status);
    if(!r.headers.get("content-type")?.includes("application/json")) return;
    const result=await r.json();
    if(result.token) auth="Bearer "+result.token;
    return result;
  };
}
const root="/api/coordination/";
test("warning replay is attributed, idempotent and scoped to the right state",async t=>{
  const {app,store}=fixture(t);
  const officer=client(await listen(app));
  await officer(root+"open",{desk:city});
  await officer(root+"watch",{});
  await officer(root+"watch",{});
  assert.equal(store.view(state).signals.length,1);
  assert.equal(store.view("state-maharashtra").signals.length,0);
  assert.equal(store.view(country).signals[0].source,"Kavach drill · Flood");
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM desk_signals WHERE kind='reading'").get()?.n,4);
  loadWatch(store,city,[{key:"jal",name:"Flood",level:"Normal",value:0,unit:"m",at:1758911666000,alert:null}]);
  assert.equal(store.view(country).signals.length,0);
});
const report=(details:string)=>({clientReportId:randomUUID(),region:city,hazard:"flood",channel:"app",
  people:6,landmark:"Practice quay",priority:"urgent",details});
test("practice intake is separate, role scopes hide originals and only explicitly shared summaries appear",async t=>{
  const {app,resident}=fixture(t);
  const publicUrl=await listen(resident), privateUrl=await listen(app);
  const send=client(publicUrl), a=client(privateUrl), b=client(privateUrl);
  for(const path of ["/admin","/coordination","/command.html","/api/command",root+"view","/api/practice/open"]) await send(path,undefined,404);
  await send(root+"open",{desk:state},404);
  await a(root+"view",undefined,401);
  const rejected=await fetch(privateUrl+"/admin",{headers:{"x-forwarded-for":"127.0.0.1"}});
  assert.equal(rejected.status,403);
  const r=report("Sensitive exercise text 9999999999");
  const one=await send("/api/v1/reports",r,201);
  assert.equal((await send("/api/v1/reports",r)).id,one.id);
  await send("/api/v1/reports",{...r,people:9},409);
  await send("/api/v1/reports",report("Second case"),201);
  await a(root+"open",{desk:city});
  await b(root+"open",{desk:state});
  assert.equal((await a(root+"view")).reports.length,2);
  assert.equal((await b(root+"view")).shared.length,0);
  await a(root+"actions",{...request(),share:one.id});
  const view=await b(root+"view");
  assert.equal(view.shared.length,1);
  assert.equal(view.totals[0].open,2);
  assert.doesNotMatch(JSON.stringify(view),/Sensitive|9999999999|Practice quay|Second case/);
  await b(root+"actions",request(),403);
  await a(root+"actions",{...request(),reason:"Phone 9876543210"},400);
  await a(root+"actions",approve(view.requests[0].request.id,[]),403);
});
test("partial grants forward only the shortfall, preserve identity and return units once",t=>{
  const {store:s}=fixture(t);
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
  const {app,store:s}=fixture(t);
  const base=await listen(app);
  const a=client(base),b=client(base);
  await a(root+"open",{desk:state});await b(root+"open",{desk:state});
  const x=request(), y=request();
  s.act(city,x);s.act(city,y);
  const unit=state+"-teams-1";
  await a(root+"actions",approve(x.id,[unit,unit]),409);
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
test("three multilingual witnesses count six once, unlink preserves original receipts and stale actions fail",async t=>{
  const {resident,store:s}=fixture(t);
  const send=client(await listen(resident));
  const [a,b,c]=await Promise.all(["Children on roof","छत पर बच्चे","డాబా మీద పిల్లలు"].map(x=>send("/api/v1/reports",report(x),201)));
  const first=s.view(city);
  assert.equal(first.matches?.length,3);
  assert.match(JSON.stringify(first.matches),/roof/);
  const link={action:"join" as const,parent:a.id,witness:b.id,revision:1,otherRevision:1};
  s.act(city,link);
  s.act(city,{...link,witness:c.id,revision:2});
  assert.equal(s.view(state).totals[0].waiting,6);
  assert.throws(()=>s.act(city,{...link,action:"separate"}));
  s.act(city,{...link,action:"separate",revision:3,otherRevision:2});
  assert.equal(s.view(city).totals[0].waiting,12);
  for(const item of [a,b,c]) assert.deepEqual(s.incidents.get(item.id)?.incident.report,item.report);
});
test("reopening recovers signals, requests, decisions and bookings without duplicating replay data",t=>{
  const {store:s,options}=fixture(t);
  const ask=request(1);
  s.act(city,ask);
  s.act(state,approve(ask.id,[state+"-teams-1"]));
  for(const kind of ["reading","warning"] as const) s.record({kind,id:"sample",region:city,revision:1,at:new Date().toISOString(),source:"Exercise",data:{level:"Watch"}});
  const db=commandDatabase(options.file);
  try {
    const reopened=new DeskStore(new SqliteIncidents(db,()=>undefined));
    assert.deepEqual(reopened.view(state),s.view(state));
    assert.equal(reopened.view(city).signals.length,13);
    assert.equal(reopened.view(state).signals.length,1);
    assert.equal(reopened.view(country).signals.length,1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM desk_signals").get()?.n,14);
  } finally {db.close();}
  assert.throws(()=>action.parse({...ask,from:country}));
});
