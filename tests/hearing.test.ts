import test from "node:test";
import assert from "node:assert/strict";
import { alike, areaNames, repair } from "../src/hearing.ts";

test("names of Hyderabad that a telephone line has spoiled are put right", () => {
  assert.equal(repair("I'm closest to Yunnan Pit Bridge."), "I'm closest to Yamnampet Bridge.");
  assert.equal(repair("I'm closest to Yamnam Pit Bridge. Srinivija Institute of Science and Technology."), "I'm closest to Yamnampet Bridge. Sreenidhi Institute of Science and Technology.");
  assert.match(repair("There's there's some water coming up up to our base level"), /^There's some water coming up to our waist level$/);
  assert.equal(repair("We are near Got Kesar station"), "We are near Ghatkesar station");
});
test("what was heard well stays as it is, and a college never becomes a colony", () => {
  for (const s of ["We are 4 people on the roof near Moosa Nagar, the water is up to the chest.", "my mother cannot walk and we need a boat please come fast", "I am at Srinidhi college Ghatkesar", "We are on the second floor of the apartment behind the temple", "three people", "flood in Hafiz Baba Nagar five people upstairs"]) assert.equal(repair(s), s);
});

test("areas that sound like badly heard words are found for the model that reads calls", () => {
  for (const [heard, area] of [["I am at Uphall", "Uppal"], ["we are in mother poor", "Madhapur"], ["near Second or a bad railway station", "Secunderabad"], ["Me a poor, two people", "Miyapur"], ["I'm in elbow nagar", "LB Nagar"]]) assert.ok(alike(heard).includes(area), heard + " → " + alike(heard).join(", "));
  assert.ok(areaNames().length > 500);
});
