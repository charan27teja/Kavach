import assert from "node:assert/strict";
import { test } from "node:test";
import { loadCity } from "../src/city.ts";
import { type Call, compare, factsOf, families, type Model, sense } from "../src/matching/families.ts";
import { aboutOthers, floorIn, latin, names, peopleIn, things } from "../src/matching/words.ts";
import { headcount } from "../src/families-desk.ts";
import { Places } from "../src/places.ts";

const finder = new Places(loadCity()), T = Date.parse("2026-09-27T06:00:00Z");
const call = (id: string, text: string, more: Partial<Call> = {}): Call => ({ id, at: T, channel: "sms", text, ...more });
const said = (text: string) => things.filter(([, t]) => t.test(text)).map(([n]) => n);

test("one name in four scripts sounds the same", () => {
  for (const n of ["Chaderghat", "Chadarghat", "చాదర్‌ఘాట్", "चादरघाट"]) assert.deepEqual(names(n), names("Chaderghat"), n + " " + latin(n));
  assert.deepEqual(names("మలక్‌పేటలో"), names("Malakpet"));
});
test("people are counted in every language, and children are not counted twice", () => {
  for (const [text, n] of [["4 adults and 2 children on the roof", 6], ["6 people with 2 children", 6], ["हम छह लोग छत पर हैं, दो बच्चे", 6], ["మేము ఆరుగురు ఉన్నాం, ఇద్దరు పిల్లలు", 6], ["నలుగురు పెద్దలు ఇద్దరు పిల్లలు", 6],
    ["Hum 6 log chhat par hain", 6], ["family of five", 5], ["2nd floor, eight of us", 8], ["water is 4 feet, we are 3", 3], ["दो बुजुर्ग और एक बच्चा", 3], ["old couple near the temple", null], ["2 hours ago the water came", null]] as const) assert.equal(peopleIn(text), n, text);
});
test("the same things are recognised in different languages", () => {
  const te = said("మసీదు వెనక మేడ మీద ఇద్దరు పిల్లలు, నీలం గేటు"), hi = said("masjid ke peeche chhat par, neela gate, do bachche");
  for (const t of ["mosque", "roof", "child", "gate", "blue"]) { assert.ok(te.includes(t), "Telugu " + t); assert.ok(hi.includes(t), "Hindi " + t); }
  assert.deepEqual([floorIn("second floor"), floorIn("pehli manzil"), floorIn("మూడో అంతస్తు"), floorIn("roof")], [2, 1, 3, null]);
  assert.ok(aboutOthers("my parents are stuck in Malakpet")); assert.ok(aboutOthers("మా అమ్మ ఒక్కతే ఇంట్లో ఉంది")); assert.ok(!aboutOthers("we are on the roof"));
});
test("somebody who calls for others from far away does not move them", () => {
  const f = factsOf(call("a", "My parents are stuck in Malakpet, please go", { point: { lat: 17.45, lng: 78.37 } }), finder);
  assert.equal(f.point, null); assert.match(f.area!.name, /Malakpet/);
});
test("the officer's word holds against every score", () => {
  const facts = [call("a", "6 people on the roof behind the tailor, Moosa Nagar"), call("b", "छह लोग दर्जी की दुकान के पीछे छत पर, मूसा नगर"), call("c", "One man in a bus at Uppal")].map((c) => factsOf(c, finder));
  const model: Model = { weights: { base: -1.5, things: 0.9, names: 0.4, sameNumber: 1, areaFits: 1, areaWrong: -3, otherNumber: -2, otherSpot: -2 }, join: 0, rarity: { calls: 0, seen: {} }, trained: "" };
  const group = (d = {}) => families(facts, model, d).map((f) => f.calls.sort().join("")).sort();
  assert.deepEqual(group(), ["ab", "c"]);
  assert.deepEqual(group({ no: [["a", "b"]] }), ["a", "b", "c"]);
  assert.deepEqual(group({ yes: [["a", "c"]], no: [["a", "b"]] }), ["ac", "b"]);
  const c = compare(facts[0], facts[1], sense(facts)); assert.ok(c.sameNumber > 0 && c.things > 0);
});
test("when callers disagree, the number most of them gave counts, then the higher one", () => {
  assert.equal(headcount([6, 5, 6, null]), 6); assert.equal(headcount([4, 6]), 6); assert.equal(headcount([null]), null);
});
