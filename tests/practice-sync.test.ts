import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {setImmediate as flush} from "node:timers/promises";
import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Browser shared event labels.
import {incidentTimeline} from "../public/exercise-client.js";

const code = (name:string) => readFileSync(new URL("../public/"+name+".js", import.meta.url),"utf8")
  .replace(/^import .*$/gm,"").replaceAll("export ","");

test("S07 · standalone support polls without opening an unsupported stream or reporting a late online state",async()=>{
  const window=new EventTarget(),navigator={onLine:true},labels:string[]=[];
  let poll=()=>{},finish=()=>{},calls=0;
  const start=runInNewContext(code("practice-sync")+"\npracticeSync",{
    window,navigator,document:{hidden:false},clearTimeout,clearInterval(){},
    setInterval(fn:()=>void){poll=fn;},fetch(){calls++;},
  });
  const stop=start({path:null,status:(label:string)=>labels.push(label),
    reload:()=>new Promise<void>(resolve=>{finish=resolve;})});
  assert.equal(labels.at(-1),"Polling");
  poll();
  navigator.onLine=false;
  window.dispatchEvent(new Event("offline"));
  finish();
  await flush();
  assert.equal(labels.at(-1),"Offline · retrying");
  assert.equal(calls,0);
  stop();
});

test("S07 browser transport falls back, deduplicates fragments, renews auth, resumes and cancels on mode exit",async()=>{
  const window=new EventTarget(), document={hidden:false}, navigator={onLine:true};
  const timers=new Map<number,()=>void>();
  const requests:Record<string,string>[]=[], reads:string[][]=[], labels:string[]=[];
  let poll: (()=>void)|undefined, channel:ReadableStreamDefaultController<Uint8Array>|undefined;
  let auth="old";
  const start=runInNewContext(code("practice-sync")+"\npracticeSync",{
    navigator,window,document,AbortController,TextDecoderStream,
    setInterval:(fn:()=>void)=>{poll=fn;return 1;},clearInterval:()=>{poll=undefined;},
    setTimeout:(fn:()=>void,ms:number)=>{timers.set(ms,fn);return ms;},clearTimeout:(ms:number)=>timers.delete(ms),
    fetch:async(_path:string,{headers,signal}:{headers:Record<string,string>;signal:AbortSignal})=>{
      requests.push(headers);
      if(requests.length===1) return new Response("expired",{status:401});
      const body=new ReadableStream<Uint8Array>({start(controller){
        channel=controller;
        signal.addEventListener("abort",()=>controller.close(),{once:true});
      }});
      return new Response(body,{headers:{"content-type":"text/event-stream"}});
    }
  });
  const stop=start({path:"/api/test/live",since:5,headers:()=>({authorization:auth}),
    status:(label:string)=>labels.push(label),reload:async(topics:Set<string>)=>{reads.push([...topics]);auth="renewed";}});
  await flush();
  assert.equal(labels.at(-1),"Polling");
  poll!();await flush();
  assert.deepEqual(reads.at(-1),["poll"]);
  timers.get(4000)!();await flush();
  assert.equal(requests[1].authorization,"renewed");
  assert.equal(labels.at(-1),"Connected");
  const push=(text:string)=>channel!.enqueue(new TextEncoder().encode(text));
  push('id: 6\r\ndata: "rep');push('orts"\r\n\r\nid: 6\ndata: "reports"\n\n');
  await flush();
  assert.equal(reads.filter(r=>r.includes("reports")).length,1);
  timers.get(35000)!();await flush();
  assert.equal(labels.at(-1),"Polling");
  navigator.onLine=false;window.dispatchEvent(new Event("offline"));
  assert.equal(labels.at(-1),"Offline · retrying");
  navigator.onLine=true;window.dispatchEvent(new Event("online"));
  await flush();
  assert.equal(requests.at(-1)!["Last-Event-ID"],"6");
  assert.equal(labels.at(-1),"Connected");
  assert.ok(reads.filter(r=>r.includes("reconnect")).length>=3);
  const count=reads.length;
  push('id: 6\ndata: "reports"\n\n'); await flush();
  assert.equal(reads.length,count);
  stop();await flush();
  window.dispatchEvent(new Event("online"));
  assert.equal(poll,undefined);
  assert.equal(timers.size,0);
  assert.equal(requests.length,3);
});

test("S05/S07 crew browser pairs at the device endpoint and uses the same device for snapshot and stream",async()=>{
  const ui=new Map<string,{textContent:string}>();
  const calls:string[]=[],headers:Record<string,string>[]=[];
  const device="synthetic-key";
  let stream: {path:string;headers:()=>Record<string,string>}|undefined;
  const render=runInNewContext(code("crew-practice").replace("void start();","start()"),{
    location:{search:"",hash:"#pair=test",pathname:"/crew-practice.html"},history:{replaceState(){}},
    sessionStorage:{removeItem(){}},URLSearchParams,crypto,AbortSignal,
    document:{getElementById(id:string){if(!ui.has(id)) ui.set(id,{textContent:""});return ui.get(id);}},
    h(){},mount(){},practiceSync:(config:typeof stream)=>{stream=config;},
    exerciseClient:({request}:{request:(path:string)=>unknown})=>({queue:()=>request("v1/incidents")}),
    fetch:async(path:string,opts:{headers:Record<string,string>})=>{
      calls.push(path);headers.push({...opts.headers});
      return path==="/pair"?Response.json({key:device,name:"Test boat"}):Response.json({incidents:[]});
    }
  });
  await render;
  assert.deepEqual(calls,["/pair","/api/v1/incidents"]);
  assert.equal(headers[1]["x-crew-device"],device);
  assert.equal(stream?.path,"/api/v1/live");
  assert.equal(stream?.headers()["x-crew-device"],device);
  assert.equal(stream?.headers().authorization,undefined);
});

test("S07 · crew arrival is an explicit practice action which preserves headcount and stops after expiry",async()=>{
  const nodes:Record<string,any>={crew:{},status:{},error:{},tasks:{replaceChildren(){this.cleared=true;}}};
  const buttons=new Map<string,()=>Promise<void>>();
  const updates:unknown[]=[];
  let expired=false, stopped=false, refresh:()=>Promise<void>=async()=>{};
  const item={id:"exercise",revision:6,events:[],status:"in_progress",accessBlocked:false,
    report:{details:"Synthetic rescue"},verifiedPoint:{lat:17.38,lng:78.48},rescued:1,outstanding:3};
  const ui=runInNewContext(code("crew-practice").replace("void start();","start()"),{
    location:{search:"",hash:"",pathname:"/crew-practice.html"},sessionStorage:{crewSession:JSON.stringify({key:"test",name:"Test boat"}),removeItem(){}},
    URLSearchParams,crypto,AbortSignal,incidentTimeline,document:{getElementById:(id:string)=>nodes[id]},
    h:(name:string,attrs:Record<string,any>,text:string)=>{if(name==="button") buttons.set(text,attrs.onclick);return {};},
    mount:(_node:unknown,_key:string,build:()=>unknown)=>build(),
    practiceSync:(config:{reload:()=>Promise<void>})=>{refresh=config.reload;return ()=>{stopped=true;};},
    exerciseClient:({request}:{request:(path:string)=>unknown})=>({queue:()=>request("v1/incidents"),
      update:(_item:unknown,command:unknown)=>updates.push(JSON.parse(JSON.stringify(command)))}),
    fetch:async()=>expired?new Response("",{status:401}):Response.json({incidents:[item]})
  });
  await ui;
  assert.equal(updates.length,0);
  await buttons.get("Report arrival at practice pin")!();
  assert.deepEqual(updates,[{action:"progress",position:item.verifiedPoint,rescued:1,accessBlocked:false}]);
  expired=true;
  await assert.rejects(refresh());
  assert.equal(stopped,true);
  assert.equal(nodes.tasks.cleared,true);
  assert.equal(nodes.status.textContent,"Pairing required");
});
