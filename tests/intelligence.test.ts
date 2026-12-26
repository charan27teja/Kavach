import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {contracts, decisionCheck} from "../src/shared/intelligence.ts";

const examples = JSON.parse(readFileSync(new URL("../data/intelligence-examples.json",import.meta.url),"utf8"));
test("shared client fixtures preserve incomplete information and reject conflicts", () => {
  for (const [kind,schema] of Object.entries(contracts)) assert.deepEqual(schema.parse(examples[kind]),examples[kind]);
  assert.equal(contracts.reading.parse(examples.incomplete).people,null);
  for (const {kind,patch} of examples.conflicts as {kind:keyof typeof contracts,patch:object}[]) {
    assert.equal(contracts[kind].safeParse({...examples[kind],...patch}).success,false,kind);
  }
  assert.throws(()=>contracts.reading.parse({...examples.reading, command:"dispatch"}));
  assert.throws(()=>contracts.helpRequest.parse({...examples.helpRequest, phone:"private"}));
  assert.throws(()=>contracts.forecast.parse({...examples.forecast, chanceWaist:0.5}));
});
test("review decisions reject unauthorized and stale writes before applying a change",()=>{
  assert.deepEqual(decisionCheck(3,2,false),{status:403,error:"Forbidden"});
  assert.equal(decisionCheck(3,2,true).status,409);
  assert.equal(decisionCheck(3,3,true).status,200);
});
