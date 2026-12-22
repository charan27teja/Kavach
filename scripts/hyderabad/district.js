// Separate worker. Decode only neighbouring z14 archives and keep a small LRU.
import { PMTiles } from "pmtiles";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";

const archives = ["hyderabad", "scenery"].map(
  (name) => new PMTiles(new URL("/geo/" + name + ".pmtiles", location.href).href),
);
const cache = new Map();
async function read(x, y) {
  const key = x + ":" + y;
  let result = cache.get(key);
  if (!result) {
    result = await Promise.all(
      archives.map(async (a, i) => {
        const tile = await a.getZxy(14, x, y);
        return tile
          ? new VectorTile(new Pbf(tile.data instanceof Uint8Array ? tile.data : new Uint8Array(tile.data)))
              .layers[i ? "trees" : "structures"]
          : null;
      }),
    );
  }
  cache.delete(key);
  cache.set(key, result);
  if (cache.size > 8) cache.delete(cache.keys().next().value);
  return result;
}
const sq = (x, y) => x * x + y * y;
function hash(x, y) {
  let h = Math.imul(x | 0, 0x1f123bb5) ^ Math.imul(y | 0, 0x5f356495);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Require an inset around the anchor, including courtyards. A vertex mean
// alone could put the roof detail in a street or outside an L-shaped building.
function roofSpace(rings, x, y, unit) {
  let inside = false,
    best = 0,
    angle = 0,
    clearance = 8;
  for (const ring of rings)
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1],
        b = ring[i],
        u = b.x - a.x,
        v = b.y - a.y,
        len = sq(u, v);
      if (!len) continue;
      if (a.y > y !== b.y > y && x < a.x + ((y - a.y) * u) / v) inside = !inside;
      const t = Math.max(0, Math.min(1, ((x - a.x) * u + (y - a.y) * v) / len));
      clearance = Math.min(clearance, unit * Math.hypot(x - a.x - t * u, y - a.y - t * v));
      if (clearance < 3.2) return null;
      if (len > best) {
        best = len;
        angle = Math.atan2(-v, u);
      }
    }
  return inside ? [angle, clearance] : null;
}
async function neighbourhood({ id, mx, my, scale, radius, budget, models }) {
  const span = scale / 16384,
    unit = span / 4096;
  const tx = mx * 16384,
    ty = my * 16384;
  const blocks = [],
    trees = [],
    seen = new Set();
  const minX = Math.floor(tx - radius / span),
    maxX = Math.floor(tx + radius / span);
  const minY = Math.floor(ty - radius / span),
    maxY = Math.floor(ty + radius / span);
  for (let x = minX; x <= maxX; x++)
    for (let y = minY; y <= maxY; y++) {
      const [buildings, canopy] = await read(x, y);
      const dx = (x - tx) * span,
        dz = (y - ty) * span;
      for (let i = 0; i < (canopy?.length || 0); i++) {
        const pt = canopy.feature(i).loadGeometry()[0][0];
        const u = dx + pt.x * unit,
          v = dz + pt.y * unit,
          d = sq(u, v);
        if (d > radius * radius) continue;
        const seed = hash(4096 * x + pt.x, 4096 * y + pt.y);
        if (d > radius * radius * 0.4 && seed < 0.46) continue;
        trees.push([u, v, seed, d]);
      }
      for (let i = 0; i < (buildings?.length || 0); i++) {
        const f = buildings.feature(i);
        const h = f.properties.h;
        if (h < 4 || f.properties.name === "Charminar" || f.properties.name === "Birla Mandir") continue;
        const [a, b, c, d] = f.bbox();
        const midX = dx + (unit * (a + c)) / 2,
          midZ = dz + (unit * (b + d)) / 2;
        const dist = sq(midX, midZ);
        if (dist > radius * radius || Math.min(c - a, d - b) * unit < 3) continue;
        // Exclude the unnamed footprints underneath the clock tower and statue too.
        if (models.some((p) => sq(midX - (p.x - mx) * scale, midZ - (p.y - my) * scale) < 16)) continue;
        const key = x * 4096 + a + ":" + (y * 4096 + b) + ":" + (c - a) + ":" + (d - b);
        if (seen.has(key)) continue;
        seen.add(key);
        const seed = hash(x * 4096 + a, y * 4096 + b);
        const rings = f.loadGeometry();
        // Match MapLibre's terrain sampling point (vertex mean in 8192 tile units).
        let sx = 0,
          sy = 0,
          n = 0;
        for (const ring of rings)
          for (let k = 1; k < ring.length; k++) {
            sx += ring[k].x;
            sy += ring[k].y;
            n++;
          }
        if (!n) continue;
        const center = [dx + unit * Math.floor((2 * sx) / n) * 0.5, dz + unit * Math.floor((2 * sy) / n) * 0.5];
        const walls = [];
        for (const ring of rings) {
          for (let k = 1; k < ring.length; k++) {
            const a = ring[k - 1],
              b = ring[k];
            const vx = (b.x - a.x) * unit,
              vz = (b.y - a.y) * unit;
            if (sq(vx, vz) < 3.24) continue;
            // Tile-space outer rings are clockwise. Only faces facing the fixed, north-up camera.
            const facing = vx * (dz + unit * a.y) - vz * (dx + unit * a.x);
            if (vx > 0 && facing + Math.abs(vz) * radius < vx * radius * 0.35) continue;
            walls.push(dx + unit * a.x, dz + unit * a.y, vx, vz);
          }
        }
        const roof =
          h >= 6 && dist < 320 ** 2 && (seed < 0.36 || h > 25) ? roofSpace(rings, sx / n, sy / n, unit) : null;
        if (walls.length)
          blocks.push({ center, seed, h, walls, roof, dist: dist / (1 + Math.min(h, 60) * 0.026) });
      }
    }
  blocks.sort((a, b) => a.dist - b.dist);
  trees.sort((a, b) => a[3] - b[3]);
  const anchors = [],
    walls = [],
    roofs = [];
  for (const b of blocks.slice(0, budget)) {
    if (walls.length + (b.walls.length / 4) * 5 > budget * 25) break;
    if (b.roof && roofs.length < budget * 0.63) roofs.push(anchors.length / 4, ...b.roof);
    for (let j = 0; j < b.walls.length; j += 4) walls.push(...b.walls.slice(j, j + 4), anchors.length / 4);
    anchors.push(...b.center, b.h, b.seed);
  }
  const result = {
    id,
    mx,
    my,
    scale,
    anchors: new Float32Array(anchors),
    walls: new Float32Array(walls),
    roofs: new Float32Array(roofs),
    trees: new Float32Array(trees.slice(0, budget).flat()),
  };
  postMessage(result, [result.anchors.buffer, result.walls.buffer, result.roofs.buffer, result.trees.buffer]);
}
let pending,
  busy = false;
self.onmessage = async (e) => {
  pending = e.data;
  if (busy) return;
  busy = true;
  while (pending) {
    const task = pending;
    pending = null;
    try {
      await neighbourhood(task);
    } catch (error) {
      postMessage({ error: error.message, id: task.id });
    }
  }
  busy = false;
};
