import test from "node:test";
import assert from "node:assert/strict";
import { drill } from "../src/watch.ts";
import { replay, scenarioDepths, summarize } from "../src/forecast.ts";
import { cycloneMonitor } from "../src/cyclones.ts";
import { forecast } from "../src/shared/intelligence.ts";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { watchRoutes } from "../src/watch.ts";
import { once } from "node:events";

test("practice episodes survive repeated crossings and separate after recovery", () => {
  const cycle = Array.from({length:241}, (_,i) => drill("hyderabad", i*5000));
  for (let j=0;j<4;j++) {
    const rows=cycle.map(t=>t[j]);
    assert.ok(rows.every(t=>t.values.length===61 && t.value===t.values.at(-1)));
    assert.ok(rows.some(t=>t.level==="Recovery"));
    const peak = rows.findIndex(t=>t.level==="Emergency");
    assert.ok(peak>=0);
    assert.notEqual(rows[peak].alert?.id,rows[peak+120].alert?.id);
    for (let i=1;i<rows.length;i++) {
      const a=rows[i-1].alert,b=rows[i].alert;
      if (a && b) assert.equal(a.id,b.id);
    }
  }
});

test("Hyderabad replay has deterministic, separately labelled scenarios",()=>{
  const frames=replay();
  assert.deepEqual(frames,replay());
  // The Musi flooded the city on the night of 26 to 27 September. Guard against a one-day shift.
  assert.deepEqual(frames.map(f=>f.flowM3s),[84.7,148.28,164.96,159.32]);
  assert.equal(frames.reduce((a,b)=>b.flowM3s>a.flowM3s?b:a).date,"2025-09-27");
  assert.equal(frames[2].rainMm,10.5);
  const f=frames[2].zones[0].scenarios;
  assert.equal(f[0].step,"get-ready");
  assert.equal(f[1].step,"evacuate");
  assert.equal(f[1].validRuns,51);
  assert.ok(frames[2].zones.some(z=>z.scenarios[1].step!=="evacuate"));
  assert.throws(()=>scenarioDepths(2,0,850,true));
  assert.deepEqual(summarize([1,null,0]),{validRuns:2,chanceWaist:0.5,chanceKnee:0.5});
  assert.equal(summarize([null]).chanceWaist,null);
  assert.throws(()=>forecast.parse({...f[1],runs:[null],validRuns:0,chanceWaist:null}));
});

test("only current Indian tropical cyclones appear and cached results expire",async()=>{
  let clock=0;
  const features=[["true","IND","A"],["false","IND","B"],["true","BRA","C"]].map(([iscurrent,iso3,eventname])=>
    ({geometry:{type:"Point", coordinates:[88.5,16]}, properties:{eventtype:"TC",iscurrent,iso3,eventname}}));
  const feed=cycloneMonitor(async()=>Response.json({features}),()=>clock);
  await feed.refresh();
  assert.deepEqual(feed.snapshot()?.names,["A"]);
  assert.deepEqual(feed.snapshot()?.points,[{name:"A",lat:16,lng:88.5}]);
  clock=1800000;
  assert.equal(feed.snapshot(),null);
});

test("acknowledgments are idempotent and isolated by city and episode",async t=>{
  const db=new DatabaseSync(":memory:");
  const router=express.Router();
  watchRoutes(router,db);
  const server=express().use(express.json(),router).listen(0,"127.0.0.1");
  t.after(()=>{server.close();db.close();});
  await once(server,"listening");
  const address=server.address();
  assert.ok(address && typeof address==="object");
  const base="http://127.0.0.1:"+address.port+"/watch/";
  t.mock.method(Date,"now",()=>1700000000000 + (53-1700000000000/5000%120)*5000);
  const track=async()=> (await (await fetch(base+"hyderabad")).json()).tracks[0];
  const id=(await track()).alert.id;
  const ack=(city:string)=>fetch(base+city+"/ack",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
  assert.equal((await ack("delhi")).status,409);
  assert.equal((await ack("hyderabad")).status,200);
  assert.equal((await ack("hyderabad")).status,200);
  assert.ok((await track()).acknowledged);
  assert.equal(db.prepare("SELECT count(*) n FROM drill_ack").get()?.n,1);
});
