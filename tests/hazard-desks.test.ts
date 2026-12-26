import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Shared browser module.
import { carded, commandKey, desks, keyFor, residentKey } from "../public/hazard-desks.js";

test("residents and officers can select the same four hazards", () => {
  assert.deepEqual(carded, ["jal", "bhu", "cyclone", "landslide"]);
  for (const key of carded) {
    assert.equal(residentKey(key), key);
    assert.equal(commandKey(key), key);
    assert.equal(keyFor(desks[key].hazard), key);
  }
});

test("older links and preferences for the removed fire desk open another one", () => {
  assert.equal(residentKey("agni", "agni"), "jal");
  assert.equal(residentKey(null, "agni"), "jal");
  assert.equal(residentKey("agni", "cyclone"), "cyclone");
  const legacy = keyFor("fire");
  assert.equal(legacy, "other");
  assert.equal(desks.agni, undefined);
  assert.equal(commandKey(legacy), "all");
  assert.equal(residentKey(legacy, "landslide"), "landslide");
});
