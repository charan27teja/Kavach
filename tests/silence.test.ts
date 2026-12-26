import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
// @ts-expect-error Browser code has no type file.
import { blockOf, chance, middle, silent, wet } from "../public/silence.js";

type Area = { homes: number; expected: number; calls: number; blocks: [number, number][]; point: { lat: number; lng: number } };
const real = JSON.parse(readFileSync(new URL("../public/geo/blocks.json", import.meta.url), "utf8")) as { step: number; blocks: number[][] };
const city = JSON.parse(readFileSync(new URL("../public/geo/rise.json", import.meta.url), "utf8")) as { step: number; buildings: number[] };
/** Calls spread like the homes in the water, from a fixed random row so that the test never changes. */
function flood(level: number, n: number, quiet: (p: { lat: number; lng: number }) => boolean, seed = 7) {
  const next = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), rows = real.blocks.map((b) => ({ b, n: wet(b, real.step, level) as number })), all = rows.reduce((s, r) => s + r.n, 0), out: { lat: number; lng: number }[] = [];
  while (out.length < n) { let at = next() * all, i = 0; while ((at -= rows[i].n) > 0) i++; const p = middle(rows[i].b[0] + next() - 0.5, rows[i].b[1] + next() - 0.5); if (!quiet(p)) out.push(p); }
  return out;
}

test("the blocks add up to the buildings the city count knows", () => {
  for (const level of [3, 4, 5, 6, 8]) { const sum = real.blocks.reduce((n, b) => n + wet(b, real.step, level), 0), known = city.buildings[level / city.step - 1]; assert.ok(Math.abs(sum / known - 1) < 0.05, `${sum} and ${known} at ${level} m`); }
});
test("a place and its block belong together, and few calls are only surprising when many were expected", () => {
  const p = { lat: 17.3792, lng: 78.4951 }, [x, y] = blockOf(p), m = middle(x, y);
  assert.ok(Math.abs(m.lat - p.lat) < 0.0015 && Math.abs(m.lng - p.lng) < 0.0015);
  assert.ok(chance(0, 1) > 0.3 && chance(0, 6) < 0.01 && chance(5, 6) > 0.4);
});
test("an area whose network is down is found, and it is the right one", () => {
  const down = { lat: 17.3792, lng: 78.4951 }, far = (p: { lat: number; lng: number }) => Math.hypot((p.lat - down.lat) * 111, (p.lng - down.lng) * 106), found: Area[] = silent(real, 5, flood(5, 260, (p) => far(p) < 0.8));
  assert.ok(found.length >= 1);
  assert.ok(found.some((a) => far(a.point) < 0.8), "the silent area is on the list");
  assert.ok(far(found[0].point) < 0.8, "and it is the largest"); assert.equal(found[0].calls, 0);
});
test("when everybody can call, hardly anything is reported", () => {
  let wrong = 0;
  for (let seed = 1; seed <= 40; seed++) wrong += silent(real, 5, flood(5, 260, () => false, seed * 9973)).length;
  assert.ok(wrong <= 20, wrong + " false areas in 40 floods");
});
test("it says nothing before there are enough calls, and nothing without water", () => {
  assert.deepEqual(silent(real, 5, flood(5, 6, () => false)), []);
  assert.deepEqual(silent(real, 0, flood(5, 260, () => false)), []);
});
