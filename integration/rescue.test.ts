import test, {type TestContext} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {fixture,client,report,city,state,point,dutyPath} from "./practice-fixture.ts";
import {suggestion} from "../src/shared/intelligence.ts";
// @ts-expect-error Same browser adapter as the admin, regional and duty pages.
import {breakdown,dispatch,explanation,reconcile,reviewFields} from "../public/rescue-review.js";

const events = (id:string) => "v1/incidents/"+id+"/events";
const assess = (item:any, flags={}) => ({...reviewFields(item),mobility:false,rising:false,blocked:false,...flags});
const send = (item:any, unit=item.choices[0].id) => ({revision:item.revision,command:dispatch(unit,point,item)});
const ids = (items:any[]) => items.map(i=>i.id);
async function setup(t:TestContext) {
  const f=await fixture(t), duty=await f.officer(), admin=client(f.origin), user=client(f.mobile), regional=await f.regional();
  await admin.request("practice/open",{});
  const unit=async (name:string,capacity=8,region=city,equipment="boat")=>{
    await admin.request("units",{name,capacity,point,region,equipment,kind:equipment==="boat"?"boat":"team",password:randomUUID()},201);
    return (await admin.request("command")).units.find((u:any)=>u.name===name).id as string;
  };
  async function submit(patch:object={},resident=false) {
    const input={...report().report,...patch};
    const saved=resident ? await user.request("v1/resident/reports",{report:input,grade:3},201)
      : await user.request("v1/reports",input,201);
    await admin.request(events(saved.id),{revision:1,command:{action:"acknowledge"}});
    return saved.id as string;
  }
  const rows=async()=> (await admin.request("command")).recommendations;
  const find=async(id:string)=>(await rows()).find((i:any)=>i.id===id);
  return {...f,duty,admin,user,regional,regionalRole:f.regional,unit,submit,find,rows};
}

test("S02 · duty, admin and city use one ordered queue and keep officer evidence local",async t=>{
  const f=await setup(t);
  const oldest=await f.submit(), newer=await f.submit(), worse=await f.submit(), mobility=await f.submit();
  const larger=await f.submit({people:7}), danger=await f.submit({priority:"critical",people:1});
  const unknown=await f.submit({people:null}), other=await f.submit({region:"mumbai"});
  const before=f.cursor(), stream=await f.regional.stream("coordination/live",before);
  const item=await f.find(mobility);
  await f.duty.request(dutyPath+"/reports/"+mobility+"/assessment",assess(item,{mobility:true}));
  // The asynchronous ingestion worker may publish job progress between the
  // subscription and assessment. Match the actual review event by sequence.
  const seq=f.db.prepare("SELECT seq FROM coordination_events WHERE seq>? AND topic='reports' AND region=?").get(before,city)?.seq;
  assert.ok(seq);
  let event=await stream.next();
  while (event?.topic==="processing") event=await stream.next();
  assert.deepEqual(event,{id:seq,topic:"reports"});
  await stream.close();
  await f.admin.request("command/reports/"+worse+"/assessment",assess(await f.find(worse),{rising:true}));
  const rank=[danger,larger,mobility,worse,oldest,newer,unknown];
  const regional=await f.regional.view(), duty=await f.duty.desk();
  assert.deepEqual(ids(regional.reports),rank);
  assert.deepEqual(ids(regional.recommendations),rank);
  assert.deepEqual(ids(duty.recommendations),rank);
  const admin=(await f.rows()).filter((i:any)=>i.region===city);
  assert.deepEqual(ids(admin),rank);
  assert.deepEqual(admin.map((i:any)=>i.reviewId),duty.recommendations.map((i:any)=>i.reviewId));
  assert.equal(admin[2].score.mobility,1);
  assert.equal(admin[3].score.rising,1);
  assert.match(breakdown(admin.at(-1)),/People unknown/);
  assert.match(admin.at(-1).reason,/Headcount/);
  assert.equal(admin.at(-1).suggestion,null);
  assert.ok(!JSON.stringify(regional).includes(other));
  for (const target of [state,"national"]) {
    const upper=await (await f.regionalRole(target)).view();
    assert.ok(!("recommendations" in upper || "reports" in upper));
    assert.ok(!JSON.stringify(upper).includes(mobility));
  }
  const higher=await f.officer("state");
  await higher.request(dutyPath+"/reports/"+mobility+"/assessment",assess(item),403);
  await f.user.request("command/reports/"+mobility+"/assessment",assess(item),404);
  assert.equal((await f.user.request("v1/incidents/"+mobility)).score,undefined);
});

test("S02 · four hazards, capability, capacity, region, rejection, access and officer decisions",async t=>{
  const f=await setup(t);
  const small=await f.unit("Small",2), one=await f.unit("One",6), two=await f.unit("Two",7), three=await f.unit("Three",8);
  const team=await f.unit("Ground",8,city,"ground"), ladder=await f.unit("Ladder",8,city,"ladder");
  const remote=await f.unit("Elsewhere",8,"mumbai");
  const id=await f.submit({},true);
  const path="command/reports/"+id+"/", item=await f.find(id);
  assert.deepEqual(ids(item.choices),[one,two,three]);
  assert.equal(suggestion.parse(item.suggestion).unit,one);
  assert.match(explanation(item),/One.*6 places/);
  assert.deepEqual(ids((await f.regional.view()).recommendations[0].choices),[one,two,three]);
  assert.deepEqual(ids((await f.duty.desk()).recommendations[0].choices),[one,two,three]);
  for (const invalid of [small,team,remote,ladder]) await f.admin.request(events(id),send(item,invalid),409);
  await f.admin.request(path+"reject",{...reviewFields(item),unit:remote},409);
  const refusal={...reviewFields(item),unit:one};
  await f.duty.request(dutyPath+"/reports/"+id+"/reject",refusal);
  await f.admin.request(path+"reject",refusal,409);
  const second=await f.find(id);
  assert.deepEqual(ids(second.choices),[two,three]);
  await f.admin.request(events(id),send(item,two),409);
  await f.admin.request(events(id),send(second,one),409);
  await f.admin.request(path+"assessment",assess(second,{blocked:true}));
  await f.admin.request(path+"assessment",assess(second),409);
  await f.user.request("v1/resident/"+id+"/changes",{action:"remind"});
  const blocked=await f.find(id);
  assert.equal(blocked.revision,3);
  assert.equal(blocked.choices.length,0);
  await f.admin.request(events(id),{revision:3,command:{action:"dispatch",unitId:two,verifiedPoint:point}},409);
  await f.admin.request(path+"assessment",assess(blocked,{mobility:true}));
  const active=await f.find(id);
  assert.deepEqual(ids(active.choices),[two,three]);
  assert.match(active.suggestion.evidence.join(" "),/mobility/);
  const invalid=send(active);
  invalid.command.review.accessConfirmed=false;
  await f.admin.request(events(id),invalid,400);
  await f.admin.request(events(id),send(active,three));
  await f.admin.request(events(id),send(active,three),409);
  const log=f.db.prepare("SELECT kind,body FROM practice_reviews WHERE incident=? ORDER BY seq").all(id);
  assert.deepEqual(log.map(r=>r.kind),["reject","assessment","assessment","changed"]);
  const decision=JSON.parse(String(log.at(-1)!.body));
  assert.equal(suggestion.parse(decision.suggestion).answer,"changed");
  assert.equal(decision.unit,three);
  assert.equal((await f.user.request("v1/incidents/"+id)).unitId,three);
  for(const hazard of ["landslide","earthquake","cyclone"]) {
    const target=await f.submit({hazard}), match=await f.find(target);
    assert.deepEqual(ids(match.choices),[team]);
    await f.admin.request(events(target),{revision:2,command:{action:"dispatch",unitId:ladder,verifiedPoint:point}},409);
  }
  const mumbai=await f.submit({region:"mumbai"});
  const local=await f.find(mumbai);
  assert.deepEqual(ids(local.choices),[remote]);
  const localDesk=await f.regionalRole("mumbai");
  assert.equal((await localDesk.view()).recommendations[0].reviewId,local.reviewId);
  await f.duty.request(dutyPath+"/reports/"+mumbai+"/assessment",assess(local),409);
  await f.duty.request(events(mumbai),send(local),403);
  assert.ok(!(await f.duty.request("command")).recommendations.some((r:any)=>r.id===mumbai));
  await f.admin.request(events(mumbai),send(local));
  assert.equal((await localDesk.view()).recommendations.length,0);
});

test("S02 · an intervening loan invalidates the old choice and offers a replacement without dispatch",async t=>{
  const f=await setup(t);
  const first=await f.unit("First",6), next=await f.unit("Second",8), id=await f.submit();
  const old=await f.find(id), draft=reconcile({},old,point);
  assert.equal(draft.unit,first);
  draft.sure=true;
  assert.equal(reconcile(draft,{...old,score:{...old.score,waiting:99}},point),draft);
  const request={id:randomUUID(),quantity:1,kind:"boat",urgency:"urgent",
    reason:"Practice transfer",neededBy:new Date(Date.now()+3600000).toISOString()};
  await f.duty.request(dutyPath+"/help-requests",request);
  await f.duty.request(dutyPath+"/help-requests/"+request.id,{revision:1,action:"approve",units:[first]});
  await f.admin.request(events(id),send(old),409);
  const offered=await f.find(id);
  assert.equal(offered.suggestion.unit,next);
  assert.equal((await f.duty.desk()).recommendations[0].suggestion.unit,next);
  assert.equal((await f.regional.view()).recommendations[0].suggestion.unit,next);
  const refreshed=reconcile(draft,offered,point);
  assert.equal(refreshed.unit,"");
  assert.equal(refreshed.sure,false);
  assert.equal((await f.user.request("v1/incidents/"+id)).unitId,null);
  assert.equal(f.db.prepare("SELECT * FROM reservations").all().length,0);
  const restarted=await f.restart();
  const duty=await restarted.officer();
  const current=(await duty.desk()).recommendations[0];
  assert.equal(current.reviewId,offered.reviewId);
  await duty.request(events(id),send(current));
  assert.equal(restarted.db.prepare("SELECT unit FROM reservations").get()!.unit,next);
  assert.equal(restarted.db.prepare("SELECT kind FROM practice_reviews WHERE incident=?").get(id)!.kind,"approved");
});

test("S02 · simultaneous decisions and failed audit writes cannot double book or partly save",async t=>{
  const f=await setup(t);
  const one=await f.unit("Only crew");
  const ids=await Promise.all([f.submit(),f.submit()]);
  const [a,b]=await Promise.all(ids.map(f.find));
  f.db.exec("CREATE TEMP TRIGGER stop_review BEFORE INSERT ON practice_reviews BEGIN SELECT RAISE(ABORT,'Practice audit failure'); END");
  await f.admin.request(events(a.id),send(a),500);
  assert.equal(f.db.prepare("SELECT unit FROM reservations").get(),undefined);
  assert.equal((await f.find(a.id)).reviewId,a.reviewId);
  f.db.exec("DROP TRIGGER stop_review");
  const attempt=async (item:any)=>{
    const sid=randomUUID().replaceAll("-","");
    const call=async (path:string,body:unknown,token="")=>fetch(f.origin+"/api/"+path,{method:"POST",
      headers:{"content-type":"application/json","x-session-id":sid,authorization:"Bearer "+token},body:JSON.stringify(body)});
    const {token}=await (await call("practice/open",{})).json() as {token:string};
    return (await call(events(item.id),send(item),token)).status;
  };
  assert.deepEqual((await Promise.all([attempt(a),attempt(b)])).sort(),[200,409]);
  assert.deepEqual(f.db.prepare("SELECT unit FROM reservations").all().map(r=>r.unit),[one]);
  assert.equal(f.db.prepare("SELECT * FROM practice_reviews WHERE kind='approved'").all().length,1);
  const pending=(await f.rows());
  assert.equal(pending.length,1);
  assert.equal(pending[0].suggestion.action,"request-help");
  assert.equal(pending[0].choices.length,0);
  assert.equal((await f.regional.view()).requests.length,0);
});

test("S02 · missing pins require verification, linked witnesses and withdrawals leave ranking",async t=>{
  const f=await setup(t);
  const unit=await f.unit("Local");
  const a=await f.submit({point:undefined},true), b=await f.submit({},true);
  const missing=await f.find(a);
  assert.equal(missing.suggestion.action,"ask-location");
  assert.equal(missing.choices.length,0);
  assert.deepEqual(ids(missing.manualChoices),[unit]);
  await f.user.request("v1/resident/"+a+"/changes",{action:"locate",point});
  const located=await f.find(a);
  assert.equal(located.suggestion.unit,unit);
  await f.admin.request("command/link",{parent:a,witness:b,revision:3,otherRevision:2});
  assert.deepEqual(ids(await f.rows()),[a]);
  assert.deepEqual(ids((await f.regional.view()).recommendations),[a]);
  await f.admin.request(events(a),send(located),409);
  await f.admin.request("command/reports/"+b+"/assessment",assess({...located,revision:3}),409);
  const c=await f.submit({point:undefined},true);
  await f.user.request("v1/resident/"+c+"/changes",{action:"withdraw"});
  assert.deepEqual(ids((await f.duty.desk()).recommendations),[a]);
  const d=await f.submit({point:undefined},true);
  await f.admin.request(events(d),send(await f.find(d),unit));
  const saved=await f.user.request("v1/incidents/"+d);
  assert.deepEqual(saved.verifiedPoint,point);
  assert.equal(saved.report.point,undefined);
});

test("a group too big for one crew gets several through the same officer review",async t=>{
  const f=await setup(t);
  const big=await f.unit("Large",12), small=await f.unit("Small",8), spare=await f.unit("Spare",6);
  const id=await f.submit({people:20,priority:"critical"}), item=await f.find(id);
  assert.deepEqual([ids(item.choices),new Set(ids(item.team)),new Set(item.together)],[[],new Set([big,small,spare]),new Set([big,small])]);
  assert.match(explanation(item),/needs 2 crews together/);
  assert.doesNotThrow(()=>suggestion.parse(item.suggestion));
  assert.equal(item.suggestion.action,"send");
  const team=(units:string[],from=item)=>({revision:from.revision,command:{...dispatch(units[0],point,from),more:units.slice(1)}});
  // A rejected crew cannot come back as one of several, and an old review no longer counts.
  await f.admin.request("command/reports/"+id+"/reject",{...reviewFields(item),unit:spare});
  const now=await f.find(id);
  assert.deepEqual(now.rejected,[spare]);
  await f.admin.request(events(id),team([big,small]),409);
  await f.admin.request(events(id),team([big,small,spare],now),409);
  assert.equal(f.db.prepare("SELECT unit FROM reservations").all().length,0);
  const sent=await f.admin.request(events(id),team([big,small],now));
  assert.deepEqual(sent.runs.map((r:any)=>[r.unitId,r.seats]),[[big,12],[small,8]]);
  assert.deepEqual(new Set(f.db.prepare("SELECT unit FROM reservations").all().map(r=>r.unit)),new Set([big,small]));
  const saved=f.db.prepare("SELECT kind,body FROM practice_reviews WHERE incident=? ORDER BY seq DESC").all(id);
  assert.deepEqual([saved.length,saved[0].kind,JSON.parse(String(saved[0].body)).units.length],[2,"approved",2],"one decision is kept for the whole team");
  assert.deepEqual((await f.duty.desk()).reports.map((r:any)=>[r.name,r.remaining]),[["Large",12],["Small",8]]);
  const told=f.db.prepare("SELECT DISTINCT unit FROM coordination_events WHERE incident=? AND unit IS NOT NULL").all(id).map(r=>r.unit);
  assert.deepEqual(new Set(told),new Set([big,small]),"every crew hears about its report");
});
