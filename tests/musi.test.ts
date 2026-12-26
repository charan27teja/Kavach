import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// @ts-expect-error Browser rendering helpers.
import { localProjection, readGrid, riverReading } from "../public/musi-grid.js";
// @ts-expect-error Shared exercise meter.
import { testMeters } from "../public/test-meters.js";

const bytes = readFileSync(new URL("../public/geo/musi.bin",import.meta.url));
const grid = readGrid(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));

test("live flow, delayed data and manual rise cannot be confused", () => {
  const data = {dischargeM3s:[9000], flow:[0,0,0,0,0,0,2]};
  assert.deepEqual(riverReading(0,{status:"fresh",data}), {flow:9000,rise:0,spill:0,trend:1,cached:false});
  assert.equal(riverReading(0,{status:"cached",data}).cached,true);
  assert.equal(riverReading(0,{status:"unavailable",data}).flow,null);
  assert.equal(riverReading(4.3,undefined).rise,4.3);
  assert.equal(riverReading(NaN,undefined).rise,0);
  assert.equal(riverReading(12,undefined).rise,8);
});

test("Musi rises within its banks until the flood meter activates and recedes below the limit", () => {
  const meters = testMeters();
  for (const rise of [0, 0.1, 1, 3, 3.9, 3.999, 4, 4.1, 5.2, 8, 4, 3.9, 0]) {
    const { active } = meters.set("hyderabad", "jal", rise);
    const reading = riverReading(rise);
    assert.equal(reading.rise, rise);
    assert.equal(reading.spill > 0, active);
    assert.equal(grid.area(rise) > 0, active, "land at +" + rise + " m");
  }
  assert.equal(grid.area(3.9),0);
});

test("overflow starts at the lowest banks, then grows through the remaining slider range", () => {
  assert.equal(riverReading(4).spill, 0.1);
  assert.ok(grid.area(4) > 0 && grid.area(4) < 0.01);
  assert.ok(grid.area(4.1) < 0.05 && grid.area(4.2) < 0.1);
  for (let i=40; i<=80; i++) {
    const rise = i/10, previous = (i-1)/10;
    const step = riverReading(rise).spill - riverReading(previous).spill;
    assert.ok(step > 0 && step <= 0.201, "small spill step at +" + rise + " m");
    assert.ok(grid.area(rise) > grid.area(previous), "growing footprint at +" + rise + " m");
  }
  assert.equal(riverReading(8).spill, 8);
  assert.ok(grid.area(8) > 4.5);
});

test("Musi grid produces valid geometry at the expected location", () => {
  assert.ok(grid.indices.length>0 && grid.indices.length%3===0);
  assert.ok(grid.indices.every((i:number)=>i<grid.vertices.length/5));
  assert.ok(grid.vertices.every(Number.isFinite));
  assert.throws(()=>readGrid(new ArrayBuffer(10)));
  const [lng,lat] = grid.lonLat(0);
  assert.ok(Math.abs(lng-78.44247)<.001 && Math.abs(lat-17.3925)<.001);
});

test("every inundated cell can be reached from mapped water without crossing a dry ridge", () => {
  const {data, width, height} = grid, size = width*height;
  const spill = (i:number) => data[i*3+2];
  const visited = new Set<number>();
  const queue:number[] = [];
  let retained = 0;
  for (let i=0;i<size;i++) {
    if (spill(i)===0) { queue.push(i); visited.add(i); }
    else {
      assert.ok(spill(i)>=data[i*3+1]);
      if (data[i*3+1]<200 && spill(i)>200) retained++;
    }
  }
  assert.ok(retained>0);
  for (const i of queue) {
    for (const j of [i-1,i+1,i-width,i+width]) {
      if (j<0 || j>=size || Math.abs(i%width-j%width)>1 || visited.has(j)) continue;
      if (spill(j)>=spill(i)) { visited.add(j); queue.push(j); }
    }
  }
  assert.equal(visited.size,size);
});

test("the local projection preserves metre offsets and does not mutate the map camera",()=>{
  const matrix = [8,0,0,0,0,8,0,0,0,0,2,0,-4,-4,0,1];
  const out = localProjection(matrix,[.5,.5],.25);
  assert.equal(out[12],0);
  assert.equal(out[13],0);
  assert.equal(out[10],.5);
  assert.equal(matrix[12],-4);
});
