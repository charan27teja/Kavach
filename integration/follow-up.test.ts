import test from "node:test";
import assert from "node:assert/strict";
import {fixture, client, report, city, dutyPath} from "./practice-fixture.ts";
import {drill} from "../src/watch.ts";
// @ts-expect-error The duty page shares this browser module with the rehearsal.
import {exerciseEnvelope,sendDelivery} from "../public/practice-delivery.js";

test("S03 · closed desks follow only enabled drills and resume without duplicate attempts", async t=>{
  t.mock.timers.enable({apis:["setInterval"]});
  const f=await fixture(t);
  const nextEpisode=600_000;
  const routeId=()=>drill(city,f.now()).find(r=>r.alert && r.level!=="Recovery")!.alert!.id;
  t.mock.timers.tick(5000);
  assert.equal(f.server.duty.alerts.list().length,0);
  const support=await f.regional();
  await support.request("support/watch",{enabled:true});
  const first=routeId();
  assert.equal(f.server.duty.alerts.status(first)?.attempts,1);
  f.advance(nextEpisode);
  const id=routeId();
  assert.notEqual(first,id);
  t.mock.timers.tick(5000);
  assert.equal(f.server.duty.alerts.status(id)?.attempts,1);
  assert.equal(f.server.duty.alerts.list("pune").length,0);
  f.advance(6000);
  t.mock.timers.tick(500);
  assert.equal(f.server.duty.alerts.status(id)?.recipient,"backup");
  const backup=await f.officer("backup"), path=dutyPath+"/notifications/"+encodeURIComponent(id);
  await backup.request(path,{action:"delivered"});
  f.advance(100);
  await backup.request(path,{action:"acknowledge"});
  const history=f.server.duty.alerts.list().find(n=>n.warning.id===id)!.history;
  f.advance(nextEpisode-6100);
  const reboot=await f.restart();
  assert.equal(reboot.server.duty.alerts.status(routeId())?.attempts,1);
  assert.deepEqual(reboot.server.duty.alerts.list().find(n=>n.warning.id===id)!.history,history);
  const reopened=await reboot.regional();
  await reopened.request("support/watch",{enabled:false});
  f.advance(nextEpisode);
  t.mock.timers.tick(5000);
  assert.equal(reboot.server.duty.alerts.status(routeId()),undefined);
});

test("S07 · support reconnects from its snapshot cursor, filtering other cities and replayed reports",async t=>{
  const f=await fixture(t), support=client(f.origin), resident=client(f.mobile);
  await support.request("support/live",undefined,401);
  await resident.request("support/live",undefined,404);
  await support.request("support/open",{desk:city});
  const current=await support.request("support/view");
  const first=await support.stream("support/live",current.cursor);
  await first.close();
  const other=report();
  other.report.region="pune";
  await resident.request("v1/resident/reports",other,201);
  const skipped=f.cursor();
  const input=report(), saved=await resident.request("v1/resident/reports",input,201);
  await resident.request("v1/resident/reports",input);
  const stream=await support.stream("support/live",current.cursor);
  try {
    const event=await stream.next();
    assert.equal(event?.topic,"reports");
    assert.ok(event!.id>skipped);
    const view=await support.request("support/view");
    assert.equal(view.reports.length,1);
    assert.equal(view.reports[0].id,saved.id);
    assert.equal(view.recommendations[0].id,saved.id);
    assert.equal(view.totals[0].waiting,6);
  } finally {await stream.close();}
});

test("S06 · officer simulations reject invalid sources and preserve one original across lost responses and restart",async t=>{
  const f=await fixture(t), officer=await f.officer(), path="command/intake/deliveries";
  const details="Practice roof pickup near the bridge";
  const packet=(channel:string)=>exerciseEnvelope(channel,details,4,"delivery-77");
  const sms=packet("sms");
  await client(f.mobile).request(path,sms,404);
  await client(f.origin).request(path,sms,401);
  await (await f.officer("state")).request(path,sms,403);
  await officer.request(path,{...sms,simulated:false},400);
  await officer.request(path,{...sms,source:{...sms.source,sender:"exercise-chat"}},400);
  await officer.request(path,{...sms,deliveryId:""},400);
  await officer.request(path,{...sms,source:{...sms.source,call:{seconds:3,interrupted:true}}},400);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM incidents").get()?.n,0);
  const saved=new Map();
  for(const channel of ["sms","telegram","phone"]) {
    const payload=packet(channel);
    const attempts:number[]=[];
    const receipt=await sendDelivery(payload,async(route:string,body:unknown)=>{
      assert.equal(route,path);
      const result=await officer.request(route,body,attempts.length===1?201:200);
      if(attempts.length===1) {
        saved.set(channel,result.incident.id);
        throw Error("Lost the response after storage");
      }
      return result;
    },(n:number)=>attempts.push(n),async()=>{});
    assert.deepEqual(attempts,[1,2]);
    assert.equal(receipt.duplicate,true);
    assert.equal(receipt.incident.id,saved.get(channel));
    assert.equal(receipt.incident.report.details,details);
    assert.equal(receipt.incident.simulation.sender,payload.source.sender);
    assert.equal(receipt.incident.report.channel,channel==="phone"?"voice":channel);
    if(channel==="phone") assert.deepEqual(receipt.incident.simulation.call,{seconds:12,interrupted:true});
  }
  assert.equal(new Set(saved.values()).size,3);
  const again=await f.restart(), next=await again.officer();
  const copies=await Promise.all([next.request(path,sms),next.request(path,sms)]);
  assert.ok(copies.every(r=>r.duplicate && r.incident.id===saved.get("sms")));
  await next.request(path,{...sms,source:{...sms.source,text:"Changed"}},409);
  const phone=packet("phone");
  await next.request(path,{...phone,source:{...phone.source,call:{interrupted:false,seconds:25}}},409);
  for(const table of ["incidents","decisions","report_jobs"])
    assert.equal(again.db.prepare("SELECT COUNT(*) n FROM "+table).get()?.n,3);
  assert.deepEqual((await next.request("command/intake")).providers,{phone:"simulated",sms:"simulated",telegram:"simulated"});
});

test("S06 · bounded retry distinguishes permanent rejection, outage and a mismatched receipt",async()=>{
  const payload=exerciseEnvelope("telegram","Synthetic",null,"update-1");
  for(const status of [400,401,403,409,429,503,0]) {
    const attempts:number[]=[];
    await assert.rejects(sendDelivery(payload,async()=>{
      if(status) throw Object.assign(Error("Unavailable"),{status});
      return {simulated:true,incident:{id:"other",simulation:{deliveryId:"update-2",channel:"telegram"}}};
    },(n:number)=>attempts.push(n),async()=>{}));
    assert.deepEqual(attempts,status && status<429?[1]:[1,2,3]);
  }
});
