import { test } from "node:test";
import assert from "node:assert/strict";
Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });
const { move, line, shape } = await import(new URL("../public/test-trace.js", import.meta.url).href);
// @ts-expect-error Shared browser settings.
const { profiles } = await import("../public/test-meters.js");
const T = 1_800_000_000_000;

test("the test line starts at zero, climbs to the slider, follows it down and disappears", () => {
  assert.deepEqual(line("a/jal", "jal", 4, T - 1000, T), [], "no slider, no line");
  move("a/jal", 4.6, T);
  const values = (now: number, from = now - 20000) => line("a/jal", "jal", 4, from, now).map(([, v]: number[]) => v);
  const up = values(T + 3000);
  assert.ok(up.slice(0, 300).every((v: number) => v === 0), "flat before the slider moved");
  assert.ok(up.at(-1) > 4.4 && up.at(-1) < 4.8);
  assert.ok(up.some((v: number) => v > 1 && v < 3), "it climbs instead of jumping");
  move("a/jal", 1, T + 3000);
  assert.ok(Math.abs(values(T + 6000).at(-1) - 1) < 0.05);
  assert.deepEqual(line("b/jal", "jal", 4, T, T + 3000), [], "another city has its own slider");
  move("a/jal", 0, T + 6000);
  assert.deepEqual(values(T + 7000), []);
});

test("a test line crosses its limit only when the slider does", () => {
  for (const { key, threshold } of profiles) {
    const all = (v: number) => Array.from({ length: 4000 }, (_, i) => Math.abs(shape(key, T + i * 50, v, threshold)));
    assert.ok(Math.max(...all(threshold * 0.99)) < threshold, key + " below");
    assert.ok(Math.max(...all(threshold * 1.2)) >= threshold, key + " above");
    assert.ok(new Set(all(threshold / 2).map(v => v.toFixed(4))).size > 50, key + " keeps moving");
  }
});

test("a long pause does not fill the memory or draw a false climb", () => {
  move("c/bhu", 90, T);
  const late = line("c/bhu", "bhu", 80, T + 3_600_000 - 20000, T + 3_600_000);
  assert.ok(late.length <= 402);
  assert.ok(Math.max(...late.map(([, v]: number[]) => Math.abs(v))) > 60);
  move("c/bhu", 0);
});
