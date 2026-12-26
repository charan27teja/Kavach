import test from "node:test";
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {fixture,report,session} from "./practice-fixture.ts";
import {readFileSync} from "node:fs";

test("S01/S05 · offline voice and quick submissions survive reopening, lost responses, restart and simultaneous retries",async t=>{
  const f=await fixture(t), sid=session();
  let mobile=f.mobile;
  const rows=new Map<string,{id:string,payload:any}>(), navigator={onLine:false};
  const source=readFileSync(new URL("../public/resident-client.js",import.meta.url),"utf8")
    .replace(/^import .*$/m,"").replaceAll("export ","")+"\n;({pending,deliver})";
  const statuses:number[]=[];
  function reopen() {
    return runInNewContext(source,{
      localStorage:{kavachReporter:sid},exerciseClient(){},AbortSignal,navigator,
      indexedDB:{open(){
        const handle={onsuccess(){},result:{close(){},transaction(){
          const tx={oncomplete(){},objectStore:()=>({
            put(row:{id:string,payload:any}){rows.set(row.id,structuredClone(row));return {};},
            delete(id:string){rows.delete(id);return {};},
            getAll(){return {result:structuredClone([...rows.values()])};}
          })};
          queueMicrotask(()=>tx.oncomplete());
          return tx;
        }}};
        queueMicrotask(()=>handle.onsuccess());
        return handle;
      }},
      fetch:async(path:string,options:RequestInit)=>{
        assert.ok(navigator.onLine);
        const response=await fetch(mobile+path,options);
        statuses.push(response.status);
        if(response.status===201) {
          const receipt=await response.json();
          if(path.endsWith("/resident/reports")) throw Error("Connection dropped after commit");
          return Response.json({report:receipt.report}); // incomplete receipt
        }
        return response;
      },
    });
  }
  const sample=report();
  const voice={...sample,report:{...sample.report,channel:"voice"},audio:{mime:"audio/webm",data:"AQIDBA=="}};
  const quick={quick:true,report:{...report().report,hazard:"cyclone",people:3}};
  const first=reopen();
  for(const message of [voice,quick]) assert.equal(await first.deliver(message),null);
  assert.equal(rows.size,2);
  assert.deepEqual(statuses,[]);
  f.advance(86_400_000);
  navigator.onLine=true;
  const second=reopen();
  for(const saved of await second.pending()) assert.equal(await second.deliver(saved.payload,true),null);
  assert.equal(rows.size,2);
  assert.deepEqual(statuses,[201,201]);
  const reboot=await f.restart();
  mobile=reboot.mobile;
  await Promise.all([reopen(),reopen()].map(async tab=>{
    for(const saved of await tab.pending()) {
      const receipt=await tab.deliver(saved.payload,true);
      assert.equal(receipt.report.clientReportId,saved.id);
    }
  }));
  assert.deepEqual(statuses,[201,201,200,200,200,200]);
  assert.equal(rows.size,0);
  const view=await (await reboot.regional()).view();
  assert.equal(view.reports.length,2);
  assert.equal(view.totals[0].waiting,9);
  assert.equal(reboot.db.prepare("SELECT COUNT(*) n FROM report_jobs").get()?.n,2);
  const audio=reboot.db.prepare("SELECT clip FROM resident_audio").all();
  assert.equal(audio.length,1);
  assert.deepEqual(Array.from(audio[0].clip as Uint8Array),[1,2,3,4]);
});

test("S05 · quick and crew reopen independently without caching pair codes, tasks or API traffic",async t=>{
  const {mobile}=await fixture(t);
  const script=await (await fetch(mobile+"/mobile-shell.js")).text();
  for(const page of ["/quick","/crew-practice.html"]) {
    const handlers:Record<string,(event:object)=>void>={};
    const cached=new Map<string,string>();
    const cache={async addAll(requests:Request[]){
      for(const request of requests) {
        const url=new URL(request.url);
        assert.equal(url.origin,mobile);
        assert.equal(url.search+url.hash,"");
        assert.ok(!url.pathname.startsWith("/api/"));
        const response=await fetch(request);
        assert.equal(response.status,200,url.pathname);
        cached.set(url.pathname,await response.text());
      }
    }};
    runInNewContext(script,{
      self:{location:{origin:mobile},registration:{scope:mobile+page},skipWaiting(){},
        addEventListener(name:string,fn:typeof handlers[string]){handlers[name]=fn;}},
      caches:{open:()=>cache,match:(path:string)=>cached.get(path)},
      Request:class extends Request {constructor(path:string){super(mobile+path);}},
      URL,AbortSignal,Response,fetch:async()=>{throw Error("offline");}
    });
    let install:Promise<void>|undefined;
    handlers.install({waitUntil(p:Promise<void>){install=p;}});
    await install;
    for(const [path,source] of cached) {
      if(!path.endsWith(".js")) continue;
      for(const [,name] of source.matchAll(/(?:from |import\()["'](\.\/.+?\.js)["']/g))
        assert.ok(cached.has(new URL(name,mobile+path).pathname),path+" needs "+name);
    }
    function offline(path:string,mode="navigate",method="GET") {
      let reply:Promise<string>|undefined;
      handlers.fetch({request:{url:mobile+path,mode,method},respondWith(p:Promise<string>){reply=p;}});
      return reply;
    }
    assert.match((await offline(page+"?city=pune"))!,page==="/quick"?/Send a practice report/:/Crew simulation/);
    assert.equal(offline(page==="/quick"?"/crew-practice.html":"/quick"),undefined);
    assert.equal(offline("/api/v1/incidents","cors"),undefined);
    assert.equal(offline("/pair","cors","POST"),undefined);
    assert.equal(offline("/admin"),undefined);
    if(page!=="/quick") {
      const manifest=JSON.parse(cached.get("/crew.webmanifest")!);
      assert.equal(manifest.start_url,page);
      assert.equal(manifest.scope,page);
      assert.doesNotMatch(JSON.stringify(manifest),/pair=|name=/);
    }
  }
});

test("S05 · installed crew page accepts only a same-origin, single-use pairing link",async()=>{
  const code=readFileSync(new URL("../public/crew-practice.js",import.meta.url),"utf8")
    .replace(/^import .*$/gm,"").replace("void start();","start()");
  const nodes:Record<string,any>={status:{},error:{},tasks:{replaceChildren(){}}};
  const origin="https://phone.invalid:9443",path="/crew-practice.html",hash="#pair="+"a".repeat(48);
  let next="",reloaded=false;
  await runInNewContext(code,{
    location:{origin,pathname:path,search:"",hash:"",reload:()=>{reloaded=true;}},
    history:{replaceState(_state:unknown,_title:string,url:string){next=url;}},
    document:{getElementById:(key:string)=>nodes[key]},sessionStorage:{},URL,URLSearchParams,crypto,
    exerciseClient:()=>({}),h:(tag:string)=>nodes[tag]={},
  });
  function submit(value:string) {
    nodes.input.value=value;
    nodes.form.onsubmit({preventDefault(){}});
    assert.equal(nodes.input.value,"");
  }
  for(const link of ["invalid",origin+"/admin"+hash,origin+path+"?name=unit"+hash,
      "https://other.invalid"+path+hash,origin+path+"#pair=short"]) {
    submit(link);
    assert.equal(reloaded,false);
    assert.equal(next,"");
  }
  submit(origin+path+hash);
  assert.equal(next,path+hash);
  assert.equal(reloaded,true);
});
