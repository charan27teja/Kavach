import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
import {readForReview} from "../src/ai/report-reader.ts";
import type {AiGateway} from "../src/ai/gateway.ts";

const item={id:randomUUID(),revision:3,report:{clientReportId:randomUUID(),region:"hyderabad",
  hazard:"flood",channel:"voice",details:"6 mandi meda meeda unnam",priority:"critical",people:null}} as const;
const parsed={language:"te",priority:"standard",place:null,about:"rescue",english:"Six on a terrace",
  people:6,depth:"unknown",doubts:[]};
function fake(value:unknown): Pick<AiGateway,"generateJson"> {
  return { async generateJson(req) {
    assert.ok(Array.isArray(req.input));
    assert.equal(req.input[1].type,"audio");
    return req.schema.parse(value);
  }};
}
const clip={type:"audio",mime_type:"audio/webm",data:"YWJj"} as const;
test("voice review keeps the caller’s urgency and asks for missing location",async()=>{
  const result=await readForReview(item,fake(parsed),clip);
  assert.equal(result.by,"gemini");
  assert.equal(result.priority,"critical");
  assert.equal(result.people,6);
  assert.equal(result.original,item.report.details);
  assert.equal(result.place,null);
  assert.match(result.doubts.join(" "),/location/);
  assert.equal("point" in result,false);
});
test("unsupported counts, invalid instructions and outages never change a saved report",async()=>{
  const before=structuredClone(item);
  const wrong=await readForReview(item,fake({...parsed,people:42}),clip);
  assert.equal(wrong.people,null);
  assert.match(wrong.doubts.join(" "),/headcount/);
  for (const g of [null,fake({...parsed,dispatch:true}),{async generateJson():Promise<never>{throw Error("offline")}}]) {
    const result=await readForReview(item,g,clip);
    assert.equal(result.by,"rules");
    assert.equal(result.priority,"critical");
    assert.deepEqual(item,before);
  }
});
