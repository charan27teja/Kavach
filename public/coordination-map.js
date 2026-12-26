import {h} from "./dom.js";
import {cityOf} from "./command-cities.js";

export const hazards = {
  flood:["Flood","#1059b6","Median depth · metres"],
  earthquake:["Earthquake","#a14e12","Impact rings · simulated ground motion"],
  cyclone:["Cyclone","#6538a7","Track · wind speed by hour"],
  landslide:["Landslide","#986300","Slope zones · movement per hour"]
};
const sample={
  earthquake:[["Golconda",17.383,78.402,"108 mg",28],["Mehdipatnam",17.395,78.44,"82 mg",17],["Abids",17.39,78.475,"44 mg",8]],
  cyclone:[["T + 0 h",17.35,78.545,"96 km/h",24],["T + 1 h",17.379,78.486,"103 km/h",38],["T + 2 h",17.411,78.43,"87 km/h",11]],
  landslide:[["Jubilee Hills",17.432,78.407,"11 mm/h",12],["Banjara Hills",17.416,78.441,"8 mm/h",7]]
};
export function model(data,kind,at) {
  if(data.desk!=="hyderabad") return [];
  if(kind!=="flood") return sample[kind].map(([name,lat,lng,value,buildings],i)=>({
    id:kind+i,name,point:{lat,lng},value,detail:buildings+" buildings in the drill"
  }));
  return data.signals.filter(s=>s.kind==="forecast" && s.at===at).map(({data:{name,point,forecast:f}})=>{
    const runs=f.runs.filter(r=>r!==null).sort((a,b)=>a-b);
    const depth=runs.length?(runs[Math.floor(runs.length/2)]+runs[Math.floor((runs.length-1)/2)])/2:null;
    return {id:f.area,name,point,value:depth===null?"Unknown":depth.toFixed(2)+" m",
      detail:f.exposed===null?"Exposure unknown":f.exposed+" exposed in scenario",depth};
  }).sort((a,b)=>(b.depth??-1)-(a.depth??-1));
}
function boundary(point,radius,kind) {
  return Array.from({length:49},(_,i)=>{
    const a=Math.PI*i/24;
    const r=radius*(kind==="landslide"?1+0.19*Math.sin(3*a):1);
    return {lat:point.lat+r*Math.sin(a)/110574,lng:point.lng+r*Math.cos(a)/106200};
  });
}
export function geometry(zones,kind) {
  const color=hazards[kind][1];
  if(kind==="cyclone") return zones.length?[{color,points:zones.map(z=>z.point)}]:[];
  return zones.flatMap((z,i)=>{
    const radii=kind==="earthquake"?[450,820]:kind==="landslide"?[580]:z.depth>0?[200+300*z.depth]:[];
    return radii.map(r=>({key:kind+i+"-"+r,color,points:boundary(z.point,r,kind)}));
  });
}
let ready, generation=0, previous="", resize;
export function closeMap() {
  ++generation;
  resize?.disconnect();
  previous="";
  ready?.then(map=>map.pins([],[])).catch(()=>{});
}
export async function renderMap(data,kind,at,failed) {
  const seq=++generation, zones=model(data,kind,at);
  const [name,color,key]=hazards[kind], box=document.querySelector("#zones");
  const city=cityOf(data.desk);
  const focus=p=>ready.then(map=>map.focus(p,16)).catch(failed);
  const reports=data.reports.filter(i=>i.report.hazard===kind && i.status!=="rescued" && !data.links.some(l=>l.witness===i.id));
  const located=reports.filter(i=>i.verifiedPoint||i.report.point);
  const crews=data.crews.filter(u=>u.point);
  box.style.setProperty("--tone",color);
  box.replaceChildren(h("h2",{},name+" exercise"),h("div",{class:"key"},key),
    ...zones.map(z=>h("button",{class:"zone","data-area":z.id,onclick:()=>focus(z.point)},
      h("span",{},z.name,h("small",{},z.detail)),h("strong",{},z.value))),
    ...(!zones.length?[h("p",{},"No exercise zones for this city.")]:[]),
    h("small",{},zones.length?(kind==="flood"?"Synthetic depth scenarios · Hyderabad replay · illustrative boundaries":"Kavach simulation · illustrative zones and exposure"):"Showing confirmed and reported pins only."),
    h("div",{class:"pin-key"},h("b",{},located.length+" report pins")," · ",h("b",{},crews.length+" crews")),
    h("small",{},(reports.length-located.length)+" reports without a pin"));
  if(!ready) ready=import("./map.js").then(({createMap})=>createMap(document.querySelector("#map"),{localOnly:true,mode(){},pick(){},select(){}}));
  const map=await ready;
  if(seq!==generation) return;
  const pins=[];
  function pin(id,point,text,tone,title) {
    pins.push({key:id,signature:JSON.stringify([point,text,tone,title]),point,fit:true,
      build:()=>h("div",{},h("button",{class:"dot",style:{"--tone":tone},title,onclick:()=>focus(point)},text))});
  }
  for(const z of zones) pin("zone-"+z.id,z.point,z.value,color,z.name);
  for(const i of located) pin("report-"+i.id,i.verifiedPoint??i.report.point,"● "+(i.outstanding??"?"),"#ad1431",i.report.landmark??"Report");
  for(const u of crews) pin("crew-"+u.id,u.point,"◆","#00765e",u.name+(u.reportedAt?
    " · Reported "+new Date(u.reportedAt).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata"})+" IST":" · Base position"));
  map.setCity({...city,radiusKm:45});
  const shapes=geometry(zones,kind);
  map.pins(pins,shapes);
  const fit=()=>map.fit([...zones.map(z=>z.point),...shapes.flatMap(s=>s.points)]);
  if(previous!==city.id+kind) {
    previous=city.id+kind;
    if(zones.length) fit();
    else map.home(true);
  }
  resize?.disconnect();
  const node=document.querySelector("#map");
  let width=node.clientWidth;
  resize=new ResizeObserver(()=>{
    if(node.clientWidth && width!==node.clientWidth && zones.length) fit();
    width=node.clientWidth;
  });
  resize.observe(node);
  document.querySelector("#plus").onclick=()=>map.zoom(1);
  document.querySelector("#minus").onclick=()=>map.zoom(-1);
}
