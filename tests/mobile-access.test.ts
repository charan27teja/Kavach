import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { mobileAccess } from "../src/mobile-access.ts";
import { pehara } from "../src/pehara.ts";

test("S05: phone listener isolates officer routes, preserves receipts and pairs one crew once", async t => {
  const dir = mkdtempSync(join(tmpdir(), "pehara-phone-"));
  const desk = pehara({ file: join(dir,"mobile.sqlite"), key: join(dir,"mobile.key") });
  const phone = express();
  const a = desk.listen(0,"127.0.0.1"), b = phone.listen(0,"127.0.0.1");
  t.after(() => {
    for (const s of [a,b]) { s.closeAllConnections(); s.close(); }
    desk.locals.close();
    rmSync(dir,{recursive:true,force:true});
  });
  await Promise.all([once(a,"listening"),once(b,"listening")]);
  const origin = (s: typeof a) => {
    const addr = s.address();
    assert.ok(addr && typeof addr === "object");
    return "http://127.0.0.1:" + addr.port;
  };
  const browser = randomUUID().replaceAll("-","");
  const headers = { "content-type":"application/json","x-session-id":browser };
  let auth = "", now = Date.now();
  async function api(path:string, body?:unknown, expected = 200) {
    const r = await fetch(origin(a)+"/api/"+path, {headers:{...headers,authorization:auth},method:body?"POST":"GET",
      body:body ? JSON.stringify(body) : undefined});
    assert.equal(r.status,expected,path);
    return r.json();
  }
  auth = "Bearer " + (await api("practice/open",{})).token;
  const access = mobileAccess(desk, origin(b), async crew => (await api("practice/open",{crew})).token, () => now);
  phone.use(access.app);
  desk.locals.mobile = access;
  const get = (path:string, extra = {}) => fetch(origin(b)+path,{headers:{...headers,...extra}});
  const post = (path:string, body:unknown, extra = {}) => fetch(origin(b)+path,{method:"POST",headers:{...headers,...extra},body:JSON.stringify(body)});
  const root = "command/coordination";
  await api(root+"/seat",{seat:"duty"});
  assert.equal((await api(root+"/mobile")).loopback,true);
  const state = { ...headers, "x-session-id":"3".repeat(32), authorization:auth };
  await fetch(origin(a)+"/api/"+root+"/seat",{method:"POST",headers:state,body:JSON.stringify({seat:"state"})});
  for (const method of ["GET","POST"])
    assert.equal((await fetch(origin(a)+"/api/"+root+"/mobile",{method,headers:state})).status,403);
  assert.doesNotMatch(await (await get("/resident")).text(),/href="(?:tel:|\/admin)/);
  const bundle = /new Set\(`([^`]+)`/.exec(await (await get("/resident-sw.js")).text());
  assert.ok(bundle);
  for (const module of ["maplibre-gl.mjs","maplibre-gl-worker.mjs"]) {
    assert.ok(bundle[1].includes("vendor/maplibre/"+module));
    const asset = await get("/vendor/maplibre/"+module);
    assert.equal(asset.status,200);
    assert.match(asset.headers.get("content-type") ?? "",/javascript/);
    await asset.body?.cancel();
  }
  for (const asset of bundle[1].trim().split(/\s+/)) {
    const response = await get("/"+asset);
    assert.equal(response.status,200,asset);
    await response.body?.cancel();
  }
  for (const path of ["/admin","/coordination.html","/api/command","/api/command/coordination","/api/v1/inbox","/api/login"])
    assert.equal((await get(path,{authorization:auth})).status,404,path);
  assert.equal((await post("/api/practice/open",{})).status,404);
  assert.equal((await get("/resident",{origin:"https://unrelated.example"})).status,403);
  for (const path of ["/resident","/resident-sw.js","/resident.webmanifest","/resident.js","/crew-practice.html","/pehara/marks/jal.svg"])
    assert.equal((await get(path)).status,200,path);
  const point = {lat:17.38,lng:78.48};
  const payload = { grade:2,report:{ region:"hyderabad",channel:"app",hazard:"flood",priority:"urgent",
    people:4,point,details:"Practice bridge",clientReportId:randomUUID() } };
  const item = await (await post("/api/v1/resident/reports",payload)).json();
  assert.equal((await (await post("/api/v1/resident/reports",payload)).json()).id,item.id);
  const other = {"x-session-id":"2".repeat(32), authorization:auth};
  assert.deepEqual((await (await get("/api/v1/incidents",other)).json()).incidents,[]);
  await post("/api/v1/resident/reports",{...payload,report:{...payload.report,clientReportId:randomUUID()}},other);
  const { name } = await api("practice/unit",{kind:"boat",region:"hyderabad"});
  await api(root+"/mobile",{name},404);
  const unitId = (await api("command")).units[0].id;
  const path = "v1/incidents/"+item.id+"/events";
  await api(path,{revision:1,command:{action:"acknowledge"}});
  await api(path,{revision:2,command:{action:"dispatch",unitId,verifiedPoint:point}});
  const code = async () => new URL((await api(root+"/mobile",{name})).address).hash.slice(6);
  const old = await code();
  now += 120001;
  assert.equal((await post("/pair",{code:old})).status,403);
  const active = await code();
  const link = await (await post("/pair",{code:active})).json();
  assert.equal((await post("/pair",{code:active})).status,403);
  const crew = {"x-crew-device":link.key};
  const tasks = await (await get("/api/v1/incidents",crew)).json();
  assert.deepEqual(tasks.incidents.map((i:{id:string})=>i.id),[item.id]);
  assert.equal((await post("/api/"+path,{revision:3,command:{action:"accept"}},crew)).status,200);
  assert.equal((await post("/api/"+path,{revision:4,command:{action:"progress",rescued:2,accessBlocked:false}},crew)).status,200);
  assert.equal((await (await get("/api/v1/incidents")).json()).incidents[0].outstanding,2);
  assert.equal((await post("/api/v1/resident/reports",payload,crew)).status,403);
  const secure = mobileAccess(desk,"https://practice.example",async()=> "");
  assert.match(secure.info.qr!,/^data:image/);
  assert.match(secure.pair(name).qr!,/^data:image/);
  assert.throws(() => mobileAccess(desk,"http://practice.example",async()=> ""));
});
