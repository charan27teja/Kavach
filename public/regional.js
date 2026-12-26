import {h} from "./dom.js";
import {practiceSync} from "./practice-sync.js";
import {reviewLines} from "./rescue-review.js";
import {hazards,renderMap,closeMap} from "./coordination-map.js";

const $=id=>document.getElementById(id);
let stopSync;
const session=crypto.randomUUID().replaceAll("-","");
const select=$("cities"), editor=$("editor"), frame=$("frame");
const btn=(text,onclick,cls="")=>h("button",{type:"button",class:cls,onclick},text);
const field=(label,input)=>h("label",{},label,input);
const sum=(list,get)=>list.reduce((n,x)=>n+get(x),0);
const format=s=>new Date(s).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"})+" IST";
const codes={flood:"jal",earthquake:"bhu",cyclone:"cyclone",landslide:"landslide"};
const initial=new URLSearchParams(location.search);
let level="City", token, directory=[], data, kind=Object.keys(codes).find(k=>codes[k]===initial.get("hazard"))??"flood", busy=false, integrated=false;
const town=()=>directory.find(c=>c.id===select.value);
const label=id=>directory.find(c=>c.id===id)?.name??directory.find(c=>c.home===id)?.state??"National";
const notice=text=>{$("message").hidden=!text;$("message").textContent=text;};
const failed=()=>notice("Map unavailable. The report and support queues are still available.");
async function request(path,body) {
  const response=await fetch("/api/"+path,{cache:"no-store",signal:AbortSignal.timeout(10000),method:body?"POST":"GET",headers:{"x-session-id":session,
    "content-type":"application/json",...(token?{authorization:"Bearer "+token}:{})},body:body&&JSON.stringify(body)});
  const result=await response.json();
  if(!response.ok) throw Object.assign(Error(result.error??"Refresh to try again."),{status:response.status});
  return result;
}
async function run(task) {
  if(busy) return;
  busy=true;
  select.disabled=true;
  notice("");
  try {await task();}
  catch(e) {
    const target=editor.querySelector("output");
    if(editor.open && target) target.textContent=e.message;
    else notice(e.message+" Displayed data may be stale.");
  } finally {busy=false;select.disabled=false;}
}
async function openRole(next) {
  const id=next==="City"?select.value||initial.get("city")||"hyderabad":next==="State"?town().home:"national";
  stopSync?.();
  const login=await request("coordination/open",{desk:id});
  token=login.token;
  integrated=login.integrated;
  directory=login.directory;
  const updated=await request("coordination/view");
  if(!select.options.length) {
    select.replaceChildren(...directory.map(c=>h("option",{value:c.id},c.name)));
    select.value=id;
  }
  data=updated;
  level=next;
  draw();
  stopSync=practiceSync({path:"/api/coordination/live",since:data.cursor,pollMs:5000,
    headers:()=>({"x-session-id":session,authorization:"Bearer "+token}),
    status:text=>{$("syncStatus").textContent=text;},
    reload:refreshView});
}
function mutate(body) {
  return run(async()=>{
    data=await request("coordination/actions",body);
    editor.close();
    draw();
    notice("Saved to the exercise log.");
  });
}
function edit(title,contents,submit,confirmed) {
  const output=h("output",{role:"alert"});
  const form=h("form",{onsubmit:e=>{e.preventDefault();confirmed(new FormData(form),output);}},
    h("h2",{id:"formTitle"},title),...contents,output,
    h("div",{class:"actions"},btn("Cancel",()=>editor.close()),h("button",{class:"primary"},submit)));
  editor.replaceChildren(form);
  editor.showModal();
}
function note() {
  return field("Reason · omit contact details",h("textarea",{name:"reason",minlength:3,maxlength:240,required:true,rows:2}));
}
function ask() {
  const id=crypto.randomUUID();
  const count=(name,n)=>field(name,h("input",{type:"number",name,value:String(n),min:0,max:100,required:true}));
  edit("Request support from "+town().state,[
    h("div",{class:"counts"},count("Teams",4),count("Boats",0)),
    field("Urgency",h("select",{name:"urgency"},...["standard","urgent","critical"].map(value=>h("option",{value},value)))),
    field("Needed within",h("select",{name:"minutes"},...[30,60,120,240].map(n=>h("option",{value:n},n+" minutes")))),
    note(),field("Share a case summary with the state",h("select",{name:"share"},h("option",{value:""},"No case shared"),
      ...data.reports.filter(i=>i.status!=="rescued").map(i=>h("option",{value:i.id},i.report.hazard+" · "+i.id.slice(0,8))))),
    h("small",{},"Only the case ID, hazard, urgency, group size and status are shared.")],"Send request",(f,out)=>{
      const need={teams:Number(f.get("Teams")),boats:Number(f.get("Boats"))};
      if(!need.teams&&!need.boats) return out.textContent="Request at least one unit.";
      mutate({action:"ask",id,need,neededBy:new Date(Date.now()+Number(f.get("minutes"))*60000).toISOString(),
        urgency:f.get("urgency"),reason:f.get("reason"),...(f.get("share")?{share:f.get("share")}:{})});
    });
}
const quantity=n=>[n.teams&&n.teams+" teams",n.boats&&n.boats+" boats"].filter(Boolean).join(" · ");
function decide(r) {
  const pool=data.units.filter(u=>u.home===data.desk&&!u.booking&&r.need[u.kind]);
  const warning=h("p",{role:"status"});
  const choices=pool.map(u=>h("label",{class:"pick"},h("input",{type:"checkbox",name:"unit",value:u.id}),u.id));
  const up=h("input",{type:"checkbox",name:"up"});
  const tally=()=>{
    const left={...r.need};
    const selected=pool.filter((u,i)=>choices[i].firstChild.checked);
    selected.forEach(u=>left[u.kind]--);
    const invalid=left.teams<0||left.boats<0;
    warning.textContent=invalid?"Select no more than the request.":selected.length+" granted · "+(quantity(left)?quantity(left)+" remaining":"No shortfall");
    up.disabled=invalid||!(left.teams+left.boats);
    if(up.disabled) up.checked=false;
    return invalid;
  };
  choices.forEach(c=>c.onchange=tally);
  tally();
  edit("Review "+label(r.destination)+" request",[
    h("p",{},quantity(r.need)+" · "+r.reason),h("div",{class:"pool"},...(choices.length?choices:["No free matching units."])),
    warning,level==="State"&&h("label",{class:"pick"},up,"Send only the shortfall to national"),
    note(),h("small",{},"To decline, select no units and explain why.")],"Record decision",(f,out)=>{
      if(tally()) return out.textContent="Too many units selected.";
      mutate({action:"decide",id:r.id,revision:r.revision,units:f.getAll("unit"),reason:f.get("reason"),escalate:up.checked});
    });
}
function row({request:r,parent,shared,urgency}) {
  const next={approved:"en-route","en-route":"arrived",arrived:"returned"}[r.status];
  const item=data.shared.find(i=>i.id===shared);
  const control=r.to===data.desk && (r.status==="asked"?btn("Review request",()=>decide(r),"primary"):
    next&&btn("Mark "+next,()=>mutate({action:"move",id:r.id,revision:r.revision,status:next})));
  return h("article",{},h("div",{class:"bar compact"},h("h3",{},label(r.from)+" → "+label(r.to)),h("span",{class:"status"},r.status)),
    h("b",{},quantity(r.need)+" for "+label(r.destination)),h("small",{},urgency?urgency+" · ":"","Needed by "+format(r.neededBy)),
    h("p",{},r.reason),item&&h("p",{},"Shared case "+item.id.slice(0,8)+" · "+item.hazard+" · "+item.priority+" · "+(item.people??"Unknown")+" people · "+item.status),
    h("strong",{},r.units.length+" granted"),r.units.length>0&&h("p",{},r.units.join(", ")),
    h("details",{},h("summary",{},"History · "+r.id.slice(0,8)),h("small",{},"Request "+r.id),
      parent&&h("small",{},"Shortfall from "+parent),
      ...data.history.filter(e=>e.request===r.id).map(e=>h("p",{},format(e.at)+" · "+label(e.desk)+" · "+e.status+" · "+e.reason))),
    control);
}
function review() {
  const ranked=new Map(data.recommendations?.map(item=>[item.id,item]));
  function rescue(i) {
    return reviewLines(ranked.get(i.id)).map(line=>h("small",{},line));
  }
  const rows=[...data.matches,...data.links].map(pair=>{
    const a=data.reports.find(i=>i.id===pair.parent),b=data.reports.find(i=>i.id===pair.witness);
    if(!a||!b) return null;
    const undo=!!pair.at;
    const text=i=>h("p",{},h("b",{},i.report.channel+" · "+(i.report.people??"?")+" people · "+(i.report.landmark??"Unknown place"))," — ",i.report.details);
    return h("article",{},h("h3",{},undo?"Linked reports":"Possible match"),text(a),text(b),
      !undo&&h("small",{},pair.evidence.join(" · ")),!undo&&h("strong",{},pair.doubts.join(" · ")),
      btn(undo?"Separate reports":"Join under first report",()=>mutate({action:undo?"separate":"join",parent:a.id,witness:b.id,revision:a.revision,otherRevision:b.revision})));
  });
  $("review").replaceChildren(h("div",{class:"bar"},h("h2",{},"Report review"),h("a",{id:"reviewLink",href:$("monitor").href},"Open city control room ↗")),
    h("div",{class:"grid"},...(rows.length?rows.filter(Boolean):[h("small",{},"No potential matches or linked reports.")])),
    ...data.reports.map(i=>h("details",{class:"original"},h("summary",{},i.report.hazard+" · "+i.report.channel+" · "+(i.report.landmark??"No landmark")+" · "+i.id.slice(0,8)),
      h("p",{},i.report.details),h("small",{},format(i.receivedAt)+" · "+i.status+" · "+(i.outstanding??"Unknown")+" waiting",
        data.processing?.[i.id]?.status==="manual" && " · Manual review"),rescue(i))));
}
function layers() {
  $("hazards").replaceChildren(...Object.entries(hazards).map(([id,[name]])=>{
    const button=btn(name,()=>{kind=id;layers();});
    button.setAttribute("aria-pressed",String(kind===id));
    return button;
  }));
  frame.hidden=kind!=="flood" || !frame.options.length;
  $("releaseControl").hidden=!integrated || frame.hidden;
  $("monitor").href="/admin?"+new URLSearchParams({city:data.desk,hazard:codes[kind]});
  if($("reviewLink")) $("reviewLink").href=$("monitor").href;
  if(integrated) {
    const quick=kind==="cyclone"||kind==="landslide";
    const route=quick?"/quick?":"/resident?";
    const params=new URLSearchParams({city:data.desk,...(quick?{hazard:kind}:{kavach:codes[kind]})});
    $("residentLink").href=(data.residentOrigin || "http://127.0.0.1:"+data.reportPort)+route+params;
  }
  const release=$("release").checked?850:0;
  const signals=data.signals.filter(s=>s.kind!=="forecast" || !integrated || s.data.forecast.gates_m3s===release);
  renderMap({...data,signals},kind,frame.value,failed).catch(failed);
}
function episode(s) {
  const ack=s.data.acknowledged;
  const city=level==="City" && s.region===data.desk;
  return h("div",{class:"episode"},h("div",{},
    h("b",{},label(s.region)+" · "+s.source+" · "+s.data.level),
    h("small",{},format(s.at)+" · "+(integrated?"Simulation":"Replay")),
    s.data.alert&&h("small",{},s.data.alert)),
    s.data.delivered && h("small",{},"Delivered "+format(s.data.delivered)),
    ack?h("small",{},"Acknowledged "+format(ack)):
      s.data.recipient && s.data.recipient!=="duty"?h("small",{},"With "+s.data.recipient+" desk"):
      integrated && city && s.data.recipient && h("div",{class:"controls"},
        !s.data.delivered && btn("Confirm delivery",()=>receipt("delivered")),
        btn("Acknowledge",()=>receipt("acknowledge"))));
  function receipt(action) {
    return run(async()=>{
      data=await request("coordination/ack",{id:s.data.alert,action});
      draw();notice(action==="delivered"?"Practice delivery confirmed.":"Practice warning acknowledged.");
    });
  }
}
function summary() {
  const groups=new Map();
  for(const c of data.totals) {
    const id=level==="National"?c.home:c.id;
    if(!groups.has(id)) groups.set(id,{open:0,free:0,waiting:0,unknown:0,pending:0});
    const g=groups.get(id);
    for(const k of ["open","free","waiting","unknown"]) g[k]+=c[k];
    g.pending+=data.requests.filter(({request:r})=>r.destination===c.id&&r.to===data.desk&&r.status==="asked").length;
  }
  const list=[...groups].sort(([,a],[,b])=>b.pending-a.pending||b.open-a.open);
  const places=level==="National"?"State":"City";
  const reserve=data.units.filter(u=>u.home===data.desk);
  $("summary").replaceChildren(h("div",{class:"split reports"},
    h("div",{class:"table"},h("table",{},h("thead",{},h("tr",{},...[places,"Open","Waiting","Free crews","Requests"].map(x=>h("th",{},x)))),
      h("tbody",{},...list.map(([id,g])=>h("tr",{},h("th",{},label(id)),h("td",{},g.open),h("td",{},g.waiting+(g.unknown?" + ?":"")),h("td",{},g.free),h("td",{},g.pending)))))),
    h("div",{},h("h3",{},"Reserve units"),...["teams","boats"].map(k=>{
      const pool=reserve.filter(u=>u.kind===k),free=pool.filter(u=>!u.booking).length;
      return h("div",{class:"reserve"},h("strong",{},free+" of "+pool.length+" "+k+" available"),h("meter",{min:0,max:pool.length,value:String(free)}));
    }),h("h3",{},"Practice warnings"),...(data.signals.length?data.signals.map(episode):[h("p",{},"No active warnings.")]))));
}
function draw() {
  const city=level==="City";
  $("monitor").hidden=!city;
  $("duty").hidden=!integrated || (!city && town()?.id!=="hyderabad");
  $("duty").href="/coordination.html?"+new URLSearchParams(city?{seat:"duty",region:data.desk}:{seat:level.toLowerCase()});
  $("duty").textContent=city?(data.desk==="hyderabad"?"Duty & dispatch":"Officer alerts"):"Transfer desk";
  $("residentLink").hidden=!integrated||!city;
  // Keep keyboard focus on role controls while new drill samples arrive.
  const roles=$("roles");
  if (!roles.childElementCount) {
    for(const name of ["City","State","National"]) roles.append(btn(name,()=>run(()=>openRole(name))));
  }
  for(const control of roles.children) control.setAttribute("aria-pressed",String(level===control.textContent));
  select.hidden=level==="National";
  $("tier").textContent=level+" command centre";
  $("title").textContent=level==="National"?"India":label(data.desk);
  const warnings=data.signals.filter(s=>s.kind==="warning");
  const pending=data.requests.filter(({request:r})=>r.status==="asked"&&(city||r.to===data.desk));
  const metrics=[["Open cases",sum(data.totals,c=>c.open)],["People waiting",sum(data.totals,c=>c.waiting)+(data.totals.some(c=>c.unknown)?" + ?":"")],
    [city?"Free crews":"Free reserve units",city?data.totals[0].free:data.units.filter(u=>u.home===data.desk&&!u.booking).length],
    ["Drill warnings",warnings.length],["Pending requests",pending.length]];
  $("metrics").replaceChildren(...metrics.map(([name,n])=>h("div",{},h("strong",{},String(n)),h("small",{},name))));
  $("city").hidden=$("ask").hidden=!city;
  $("queue").replaceChildren(...(data.requests.length?data.requests.map(row):[h("p",{},"No support requests yet.")]));
  const expanded=new Set(Array.from($("review").querySelectorAll("details[open]"),el=>el.firstChild.textContent));
  $("review").replaceChildren();
  $("summary").replaceChildren();
  if(city) {
    const previous=frame.value;
    const dates=[...new Set(data.signals.filter(s=>s.kind==="forecast").map(s=>s.at))].sort();
    frame.replaceChildren(...dates.map(d=>h("option",{value:d},"Replay · "+format(d))));
    frame.value=dates.includes(previous)?previous:dates.at(-2)??dates[0]??"";
    layers();
    review();
    for(const item of $("review").querySelectorAll("details")) {
      if(expanded.has(item.firstChild.textContent)) item.open=true;
    }
    const fill=btn("Load practice reports",()=>run(async()=>{
      if(!integrated&&!["flood","earthquake"].includes(kind)) return;
      await request("practice/fill",{city:data.desk,kavach:codes[kind]});
      data=await request("coordination/view");draw();
    }));
    const alert=btn(integrated?(data.watching?"Stop following drill":"Follow city drill"):"Replay warning",()=>run(async()=>{
      data=await request("coordination/watch",integrated?{enabled:!data.watching}:{});draw();
    }));
    $("summary").append(h("div",{class:"bar compact"},h("div",{class:"controls"},fill,(integrated||data.desk==="hyderabad")&&alert),
      h("small",{},integrated?"Four simulated signals · Replay is independent of the drill.":"Reports available for floods and earthquakes.")),
      ...warnings.map(episode));
    const sync=()=>{fill.disabled=!integrated&&!["flood","earthquake"].includes(kind);};
    sync();
    $("hazards").onclick=sync;
  } else {
    closeMap();
    $("zones").replaceChildren();
    editor.replaceChildren();
    summary();
  }
}
$("ask").onclick=ask;
select.onchange=()=>run(()=>openRole(level));
frame.onchange=layers;
$("release").onchange=layers;
$("refresh").onclick=()=>run(()=>openRole(level));
run(async()=>{
  await openRole("City");
  const tier=initial.get("tier");
  if(tier==="State" || tier==="National") await openRole(tier);
});
// Leave an open decision and its original revision intact. The server checks
// that revision again on submit, even if the connection was interrupted.
editor.addEventListener("close",()=>{if(!busy) void refreshView().catch(()=>notice("Refresh to reconnect."));});
async function refreshView() {
  if(!data || busy || editor.open) return false;
  const before=data;
  let current;
  try { current=await request("coordination/view"); }
  catch(error) {
    if(error.status!==401 || busy || editor.open || before!==data) throw error;
    const restored=await request("coordination/open",{desk:before.desk});
    if(busy || before!==data || restored.desk!==before.desk) return false;
    token=restored.token;
    current=await request("coordination/view");
  }
  if(busy || editor.open || before!==data || current.desk!==before.desk) return false;
  if(JSON.stringify(before)!==JSON.stringify(current)) {
    data=current;
    draw();
  }
}
