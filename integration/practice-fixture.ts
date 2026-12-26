import {type TestContext} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import express from "express";
import {team} from "./team.ts";
import {mobileAccess} from "../src/mobile-access.ts";
import {listen} from "../tests/helpers/app.ts";

const dutyPath = "command/coordination";
const city = "hyderabad", state = "state-telangana";
const point = {lat:17.38,lng:78.48};
const session = () => randomUUID().replaceAll("-","");
const report = () => ({grade:3, report:{clientReportId:randomUUID(),region:city,channel:"app",hazard:"flood",
  details:"Fictional roof pickup",priority:"urgent",people:6,point}});

function client(origin:string, sid=session(), device?:string) {
  let token="";
  const headers=()=>({"x-session-id":sid,"content-type":"application/json",
    ...(token?{authorization:"Bearer "+token}:{}),...(device?{"x-crew-device":device}:{})});
  const url=(path:string)=>origin+(path==="pair"?"/pair":"/api/"+path);
  async function request(path:string, body?:unknown, expected=200) {
    const response=await fetch(url(path),{headers:headers(),method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,
      signal:AbortSignal.timeout(6000)});
    const text=await response.text();
    assert.equal(response.status,expected,path+" "+text.slice(0,110));
    const result=response.headers.get("content-type")?.includes("json")?JSON.parse(text):text;
    if(result?.token) token=result.token;
    return result;
  }
  async function stream(path:string, since:number) {
    const response=await fetch(url(path+"?since=0"),{headers:{...headers(),"Last-Event-ID":String(since)},
      signal:AbortSignal.timeout(7000)});
    assert.equal(response.status,200,path);
    assert.match(response.headers.get("content-type")!,/^text\/event-stream/);
    const reader=response.body!.pipeThrough(new TextDecoderStream()).getReader();
    let pending="", last=since;
    async function next() {
      while(true) {
        const end=pending.indexOf("\n\n");
        if(end>=0) {
          const frame=pending.slice(0,end);
          pending=pending.slice(end+2);
          if(frame.startsWith(":")) continue;
          const match=/^id: (\d+)\ndata: "(reports|positions|roster|transfers|processing|alerts)"$/.exec(frame);
          assert.ok(match,"Streams carry only a stable ID and topic");
          const id=Number(match[1]);
          assert.ok(id>last,"Duplicate or out-of-order event");
          last=id;
          return {id,topic:match[2]};
        }
        const chunk=await reader.read();
        if(chunk.done) return null;
        pending+=chunk.value;
      }
    }
    return {next,close:()=>reader.cancel()};
  }
  return {request,stream,view:()=>request("coordination/view"),desk:()=>request(dutyPath),
    role:(desk:string)=>request("coordination/open",{desk})};
}

async function fixture(t:TestContext) {
  const dir=mkdtempSync(join(tmpdir(),"pehara-p0-"));
  let now=Date.parse("2025-09-27T00:04:25+05:30");
  let calls=0;
  async function boot() {
    const server=team({file:join(dir,"exercise.sqlite"),key:join(dir,"exercise.key"),offline:true,
      clock:()=>now, get:async()=>{calls++; throw Error("No provider access");},
      alertPolicy:{retryMs:2000,backupMs:6000,commandMs:12000,attempts:2}});
    const origin=await listen(server.app);
    const phone=express(), mobile=await listen(phone);
    const access=mobileAccess(server.command,mobile,async crew=>
      (await client(origin).request("practice/open",{crew})).token,()=>now);
    phone.use(access.app);
    server.command.locals.mobile=access;
    async function officer(seat="duty",region=city) {
      const user=client(origin);
      await user.request("practice/open",{});
      await user.request(dutyPath+"/seat",{seat,region});
      return user;
    }
    async function regional(desk=city) {
      const user=client(origin);
      await user.role(desk);
      return user;
    }
    return {server,db:server.store.db,origin,mobile,officer,regional,
      cursor:()=>server.duty.live.cursor(),advance:(ms:number)=>{now+=ms;},now:()=>now};
  }
  let running=await boot();
  t.after(()=>{
    running.server.close();
    rmSync(dir,{recursive:true,force:true});
    assert.equal(calls,0);
  });
  return { ...running, restart:async()=>{running.server.close();running=await boot();return running;} };
}

export {fixture,client,session,report,city,state,point,dutyPath};
