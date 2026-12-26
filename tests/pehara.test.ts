import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Browser module.
import { ageBands, arrivalLog, commands, navigationMatches, offsetToPin, queueMatches, totals } from "../public/desk-tools.js";
// @ts-expect-error Browser module.
import { networkStyle } from "../public/network-map.js";
// @ts-expect-error Browser module.
import { labelAnchor, mappedHeight, rangePoint } from "../public/network-labels.js";

const now = Date.UTC(2026, 10, 1, 12);
const row = (minutes: number, count: number | null, priority = "critical") => ({
  id: "report-" + minutes, unitId: minutes === 15 ? "team-1" : null, outstanding: count,
  report: { priority, details: "First floor", hazard: "flood" }, receivedAt: new Date(now - minutes * 60000).toISOString(),
});

test("Pehara queue keeps unknown headcounts separate and bins each incident once", () => {
  const rows = [row(0, 6), row(15, 2, "urgent"), row(30, null), row(60, 4), row(120, 0, "standard")];
  assert.deepEqual(totals(rows), { people: 12, unknown: 1, unassigned: 4, byLevel: {critical:3,urgent:1,standard:1} });
  assert.deepEqual(ageBands(rows,now).map((b:{count:number})=>b.count),[1,1,1,1,1]);
  assert.equal(ageBands(rows,now)[2].unknown,1);
  assert.equal(totals([]).people,0);
  assert.ok(queueMatches(rows[0],"critical","FIRST", "Market"));
  assert.ok(!queueMatches(rows[1],"alone","Market", "Market"));
  assert.ok(!queueMatches(rows[1],"critical","", "Market"));
  assert.ok(queueMatches(rows[2],"alone","Report-30",""));
});

test("arrival notices survive a repeated snapshot, dismiss locally and follow city access", () => {
  const update=arrivalLog(), simulated=()=>false;
  const old=row(2,4), critical=row(3,9), high=row(5,1,"urgent");
  assert.deepEqual(update("hyd",[old],simulated).rows,[]);
  let result=update("hyd",[old,high,critical,critical],simulated);
  assert.deepEqual(result.rows,[critical,high]);
  assert.equal(result.fresh.length,2);
  result.read(critical.id);
  result=update("hyd",[old,critical,high],simulated);
  assert.deepEqual(result.rows,[high]);
  assert.deepEqual(result.fresh,[]);
  assert.deepEqual(update("away",[high],simulated).rows,[]);
  assert.deepEqual(update("hyd",[old,critical,{...high,status:"rescued"}],simulated).rows,[]);
  assert.equal(critical.outstanding,9);
});

test("practice arrivals cannot displace a new resident submission", () => {
  const log=arrivalLog(), sample=row(3,9), resident=row(8,1,"standard");
  const simulated=(i:{id:string})=>i.id===sample.id;
  log("hyd",[],simulated);
  assert.deepEqual(log("hyd",[sample,resident],simulated).rows,[resident,sample]);
});

test("console navigation matches multiple words and filters unknown destinations", () => {
  const item={group:"Desks",label:"Duty & dispatch",caption:"Open desk",aliases:"alerts officer"};
  assert.deepEqual(navigationMatches("office duty",[item]),[item]);
  assert.deepEqual(navigationMatches("https://example.org",[item]),[]);
  assert.deepEqual(navigationMatches("dispatch",[item]),[item]);
});

test("operator console accepts navigation only and honours the available map renderer", () => {
  const reports = [{id:"C-237",place:"New market"}];
  assert.equal(commands("case MARKET",reports,false)[0].value,"C-237");
  assert.equal(commands("case c-237",reports,false)[0].type,"case");
  assert.equal(commands("hazard flood",reports,true)[0].value,"jal");
  assert.equal(commands("map network",reports,true)[0].value,"network");
  assert.match(commands("map 3d",reports,true)[0].caption,/3D Terrain/);
  assert.deepEqual(commands("map network",reports,false),[]);
  assert.deepEqual(commands("go 17.38, 78.49",[],false)[0].value,{lat:17.38,lng:78.49});
  for (const cmd of ["go 91 0","go 17,199","go NaN NaN","go -30,1 extra"]) {
    assert.equal(commands(cmd,[],true)[0].type,"prompt");
  }
  for (const cmd of ["dispatch boat","approve","hazard fire","fit; alert","govern","<script>"]) {
    assert.deepEqual(commands(cmd,[],true),[]);
  }
});

test("map ruler reports from the centre to the incident and omits bearing at zero range", () => {
  const origin = {lat:0,lng:0};
  assert.deepEqual(offsetToPin(origin,origin),{metres:0,bearing:null});
  assert.deepEqual(offsetToPin(origin,{lat:0,lng:0.01}),{metres:1112,bearing:90});
  assert.equal(offsetToPin({lat:17.3,lng:78.4},{lat:17.29,lng:78.4}).bearing,180);
});

test("network styling restores map expressions and late buildings without touching rescue layers", () => {
  const expression = ["get","colour"];
  const layers = new Set(["land","hyd-depth","local-roads","closures"]);
  const properties = new Map<string,unknown>([["hyd-depth/fill-extrusion-color",expression],["closures/line-color","#cc0000"]]);
  const paint = networkStyle({
    getLayer:(id:string)=>layers.has(id), getPaintProperty:(id:string,key:string)=>properties.get(id+"/"+key),
    setPaintProperty:(id:string,key:string,value:unknown)=>properties.set(id+"/"+key,value)
  });
  paint(true);
  assert.equal(properties.get("hyd-depth/fill-extrusion-opacity"),0.36);
  assert.equal(properties.get("closures/line-color"),"#cc0000");
  layers.add("world-3d");
  paint(true);
  assert.equal(properties.get("world-3d/fill-extrusion-opacity"),0.36);
  paint(false);
  assert.equal(properties.get("hyd-depth/fill-extrusion-color"),expression);
  assert.equal(properties.get("world-3d/fill-extrusion-opacity"),null);
  assert.equal(properties.get("local-roads/line-color"),null);
});

test("network distance circles agree with the desk ruler at all compass points", () => {
  const origin = { lat:17.3259, lng:78.4921 };
  for (const metres of [50,100]) for (let bearing=0;bearing<360;bearing+=5) {
    const [lng,lat] = rangePoint(origin,metres,bearing);
    assert.deepEqual(offsetToPin(origin,{lat,lng}),{metres,bearing});
  }
});

test("network labels exclude unknown heights and anchor roads inside the viewport", () => {
  assert.equal(mappedHeight({h:8.3,s:3}),"~8 m");
  for (const data of [{h:9,s:4},{h:9},{s:5},{h:-20,s:2},{s:3,h:Infinity}]) assert.equal(mappedHeight(data),"");
  const project = ([x,y]:number[]) => ({x,y});
  const geometry = {type:"MultiLineString",coordinates:[[[-120,5],[-1,8]],[[2,8],[18,8]],[]]};
  assert.deepEqual(labelAnchor(geometry,project,20,20),{x:10,y:8});
  assert.deepEqual(labelAnchor({type:"Polygon",coordinates:[[[2,2],[2,6],[6,6],[6,2],[2,2]]]},project,20,20),{x:4,y:4});
  assert.equal(labelAnchor(geometry,project,1,1),undefined);
});

test("switching network views restores the day palette and releases only network overlays", () => {
  const layers = new Set(["land","path","hyd-depth","past","closures","legs"]);
  const colors = new Map<string,unknown>();
  const paint = networkStyle({
    getSource: (name:string)=>["hyd","metro-transportation"].includes(name),
    getLayer:(id:string)=>layers.has(id),
    addLayer:({id}:{id:string},before:string) => {
      assert.equal(before,"past");
      assert.ok(!layers.has(id));
      layers.add(id);
    },
    removeLayer:(id:string)=>layers.delete(id),
    getPaintProperty:(id:string,key:string)=>colors.get(id+"/"+key),
    setPaintProperty:(id:string,key:string,value:unknown)=>colors.set(id+"/"+key,value)
  });
  for (const elevated of [false,true,false]) {
    paint.day(elevated);
    const day = colors.get("land/background-color");
    paint(true);
    paint(true);
    assert.ok(layers.has("network-footways") && layers.has("network-outline"));
    assert.notEqual(colors.get("land/background-color"),day);
    paint(false);
    assert.equal(colors.get("land/background-color"),day);
    assert.deepEqual([...layers],["land","path","hyd-depth","past","closures","legs"]);
  }
});
