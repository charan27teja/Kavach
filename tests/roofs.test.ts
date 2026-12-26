import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { gunzipSync } from "node:zlib";
import { open } from "node:fs/promises";

const load = createRequire(import.meta.url);
const { VectorTile } = load("@mapbox/vector-tile"), { PbfReader } = load("pbf"), { PMTiles } = await import(new URL("../public/atlas/pm.js", import.meta.url).href);

/** One tile of the building archive, read from the file. */
async function houses(x: number, y: number) {
  const file = await open("public/geo/hyderabad.pmtiles");
  try {
    const source = {
      getKey: () => "hyderabad",
      getBytes: async (offset: number, length: number) => {
        const { buffer, bytesRead } = await file.read(new Uint8Array(length), 0, length, offset);
        return { data: buffer.buffer.slice(0, bytesRead) };
      },
    };
    const unzip = async (data: ArrayBuffer) => new Uint8Array(gunzipSync(new Uint8Array(data))).buffer;
    const { data } = await new PMTiles(source, undefined, unzip).getZxy(14, x, y);
    const layer = new VectorTile(new PbfReader(new Uint8Array(data))).layers.structures;
    return Array.from({ length: layer.length }, (_, i) => layer.feature(i).properties as { h: number; c?: number });
  } finally {
    await file.close();
  }
}

test("nearly every roof carries the colour the satellite pictures give it", async () => {
  for (const [name, x, y] of [["Charminar", 11763, 7389], ["HITEC City", 11759, 7385], ["Jeedimetla", 11762, 7382]] as const) {
    const all = await houses(x, y), seen = all.filter((p) => p.c !== undefined);
    assert.ok(seen.length > all.length * 0.98, `${name}: ${seen.length} of ${all.length}`);
    const tones = seen.map((p) => [p.c! >> 12, (p.c! >> 6) & 63, p.c! & 63]);
    // Grey concrete in the middle, white and dark roofs beside it. Nothing is black.
    const light = tones.map((t) => (t[0]! + t[1]! + t[2]!) / 3).sort((a, b) => a - b), at = (f: number) => light[Math.floor(f * light.length)]!;
    assert.ok(at(0.5) > 28 && at(0.5) < 48, `${name}: usual roof ${at(0.5)}`);
    assert.ok(at(0.95) - at(0.05) > 10, `${name}: roofs hardly differ`);
    assert.ok(at(0) > 14, `${name}: a black roof`);
    assert.ok(new Set(seen.map((p) => p.c)).size > 200, `${name}: few colours`);
  }
});
