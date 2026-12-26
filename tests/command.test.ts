import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { operations } from "../src/operations.ts";
import { listen } from "./helpers/app.ts";
import type { Incident } from "../src/shared/contracts.ts";

const token = () => randomBytes(18).toString("hex");
const point = {lat:17.385,lng:78.4867};
test("exercise recovers cases, witnesses, receipts, unit locks and the officer decision log", async t => {
  const dir = mkdtempSync(join(tmpdir(),"command-"));
  const file = join(dir,"test.sqlite");
  const open = () => operations({ file:":memory:", commandFile:file, exercise:true, localSetup:true });
  let app = open();
  t.after(() => {app.locals.close(); rmSync(dir,{recursive:true,force:true});});
  let base = await listen(app);
  function client() {
    let auth = "";
    const session = token();
    return async (path:string, body?:unknown, expected=200) => {
      const r = await fetch(base+"/api/"+path,{method:body?"POST":"GET",
        headers:{"x-session-id":session,"content-type":"application/json",authorization:auth},
        body:body?JSON.stringify(body):undefined});
      const data = await r.json();
      assert.equal(r.status,expected,path+" "+(data.error??""));
      if (data.token) auth = "Bearer "+data.token;
      return data;
    };
  }
  const admin = client(), crew = client(), resident = client(), witness = client();
  const login = {role:"admin",password:token()}, officer = {role:"operator",name:"Ladder 2",password:token()};
  await admin("login",{...login,setup:true});
  await resident("command",undefined,401);
  const unit = {region:"hyderabad",equipment:"ladder",kind:"team",point,capacity:8};
  await admin("units",{...unit,name:officer.name,password:officer.password},201);
  await admin("units",{...unit,name:"Small",capacity:2,password:token()},201);
  await admin("units",{...unit,name:"Search",equipment:"boat",kind:"boat",password:token()},201);
  const [large,small,wrong] = (await admin("command")).units;
  assert.ok(!("auth" in large));
  const report = {point,region:"hyderabad",hazard:"fire",details:"Five upstairs",people:5,
    priority:"critical",channel:"app",clientReportId:randomUUID()};
  const a:Incident = await resident("v1/reports",report,201);
  const b:Incident = await witness("v1/reports",{...report,channel:"telegram",details:"Same family"},201);
  const c:Incident = await resident("v1/reports",{...report,clientReportId:randomUUID()},201);
  const path = (i:Incident) => "v1/incidents/"+i.id+"/events";
  const pair = {parent:a.id,witness:b.id,revision:1,otherRevision:1};
  await resident("command/link",pair,401);
  await admin("command/link",pair);
  await admin("command/link",pair,409);
  const pending = (await admin("v1/inbox")).sos.map((entry: { incidentId: string }) => entry.incidentId);
  assert.deepEqual(new Set(pending), new Set([a.id, c.id]), "linked witnesses do not trigger separate escalation");
  const ack = (revision:number) => ({revision,command:{action:"acknowledge"}});
  await admin(path(b),ack(2),409);
  await admin(path(a),ack(1),409);
  await admin(path(a),ack(2));
  await admin(path(c),ack(1));
  const assign = (revision:number,unitId:string) => ({revision,command:{action:"dispatch",unitId,verifiedPoint:point}});
  await admin(path(a),assign(3,small.id),409);
  await admin(path(a),assign(3,wrong.id),409);
  await admin(path(a),assign(3,large.id));
  await crew("login",officer);
  await crew("command",undefined,403);
  await crew(path(a),{revision:4,command:{action:"accept"}});
  const update = (revision:number,rescued:number) => ({revision,command:{action:"progress",rescued,accessBlocked:false,position:point}});
  await crew(path(a),update(5,3));
  app.locals.close();
  app=open();
  base=await listen(app);
  await admin("command",undefined,401);
  await admin("login",login);
  await crew("login",officer);
  const before = await admin("command");
  assert.equal(before.links.length,1);
  assert.equal(before.incidents.length,3);
  const saved = await resident("v1/reports",report);
  assert.equal(saved.id,a.id);
  assert.equal(saved.events.length,6);
  assert.equal(saved.outstanding,2);
  const copy = await witness("v1/incidents/"+b.id);
  assert.equal(copy.outstanding,2);
  assert.equal(copy.report.details,"Same family");
  await witness("v1/incidents/"+a.id,undefined,404);
  await resident("v1/reports",{...report,people:7},409);
  await admin(path(c),assign(2,large.id),409);
  await crew(path(a),update(6,5));
  await admin(path(c),assign(2,large.id));
  await admin("command/clear",{confirm:"CLEAR",version:before.version},409);
  const db = new DatabaseSync(file,{readOnly:true});
  assert.equal(db.prepare("SELECT COUNT(*) n FROM decisions WHERE incident=?").get(a.id)?.n,7);
  db.close();
  await admin("command/clear",{confirm:"CLEAR",version:(await admin("command")).version});
  assert.deepEqual((await admin("command")).incidents,[]);
  assert.throws(()=>operations({file}),/Exercise data/);
});

test("command exercise refuses an operational database and any external integrations", t => {
  const dir=mkdtempSync(join(tmpdir(),"command-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,"real.sqlite");
  operations({file}).locals.close();
  assert.throws(()=>operations({file:":memory:",exercise:true,commandFile:file}),/dedicated/);
  assert.throws(()=>operations({file:":memory:",exercise:true,commandFile:file,remoteAdmin:true}),/isolated/);
});
