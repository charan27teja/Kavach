import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const page = globalThis as any;
page.matchMedia = () => ({ matches: false });
page.location = { href: "http://kavach.test/admin", origin: "http://kavach.test" };
const archive = await readFile("public/geo/rise.pmtiles");
page.fetch = async (_: unknown, { headers }: { headers: Headers }) => {
  const [from, to] = (new Headers(headers).get("range") ?? "").replace("bytes=", "").split("-").map(Number);
  return new Response(archive.subarray(from, to! + 1), { status: 206, headers: { "content-range": `bytes ${from}-${to}/${archive.length}`, etag: "1" } });
};
const { TOP, about, buildings, reached, riseAt } = await import(new URL("../public/water-level.js", import.meta.url).href);
const facts = JSON.parse(await readFile("public/geo/rise.json", "utf8"));
const city = JSON.parse(await readFile("data/hyderabad.json", "utf8"));

test("the water reaches the places the Musi really flooded, and none that rain or a lake flooded far from it", async () => {
  for (const flood of city.floods) {
    const rise = await riseAt(flood);
    if (flood.id.startsWith("2020-")) assert.equal(rise, Infinity, flood.name);
    else assert.ok(rise > 1.5 && rise < 5.5, `${flood.name} at ${rise} m`);
  }
});

test("the river itself is reached at once, the lakes behind the dams and the hills never", async () => {
  assert.ok((await riseAt({ lat: 17.3827, lng: 78.4985 })) < 3);
  assert.equal(await riseAt({ lat: 17.3126, lng: 78.3496 }), Infinity, "Himayat Sagar has a level of its own");
  assert.equal(await riseAt({ lat: 17.3816, lng: 78.2986 }), Infinity, "so has Osman Sagar");
  assert.equal(await riseAt({ lat: 17.4156, lng: 78.4750 }), Infinity, "and Hussain Sagar");
  assert.equal(await riseAt({ lat: 17.4062, lng: 78.4691 }), Infinity, "Naubat Pahad");
  assert.equal(await riseAt({ lat: 28.61, lng: 77.2 }), Infinity, "another city");
});

test("more water never means fewer buildings, and the count is rounded", () => {
  let last = 0;
  for (let level = 0; level <= TOP; level += 0.1) {
    const n = buildings(facts, level);
    assert.ok(n >= last, `${n} at ${level}`);
    last = n;
  }
  assert.equal(buildings(facts, 0), 0);
  assert.equal(buildings(facts, 1), facts.buildings[3]);
  assert.deepEqual([about(7), about(160), about(5283), about(13833)], [10, 200, 5300, 14000]);
});

test("the gauge names the place reached last", async () => {
  assert.equal(reached(facts, 1).length, 0);
  assert.equal(reached(facts, 5)[0].name, "Mahatma Gandhi Bus Station");
  for (const p of facts.past) assert.ok(Math.abs((await riseAt(p)) - p.rise) < 0.06, p.name);
});
