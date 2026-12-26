// Tools to lay out the grounds of a place by hand, for the close-up city. A file campus/<id>.mjs uses them and writes
// campus/<id>.json, which bundle.mjs puts into the map. Inside `ring` the plan replaces the streets, houses and trees of
// the archives, so everything that stands there must be in the plan or in a landmark model.
//
// Coordinates are metres east (x) and south (z) of `at`. C([u, v]) turns a point of the place's own grid into them.
// Nothing may stand in anything else: what collides is moved a little, and what still collides is left out and reported.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export const round = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;
/** A fixed number from 0 to 1 for a place, so a plan comes out the same every time. */
export const hash = (a, b) => { let h = (Math.round(a * 73) * 374761393 + Math.round(b * 71) * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const inside = (ring, x, z) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) hit = !hit; } return hit; };
export const toLine = (x, z, [a, b], [c, d]) => { const l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)) : 0, p = a + (c - a) * t, q = b + (d - b) * t; return [Math.hypot(x - p, z - q), p, q]; };
/** Distance to an outline, negative inside, with the nearest spot on it. */
export const toRing = (ring, x, z) => { let best = [1e9]; ring.forEach((p, i) => { const d = toLine(x, z, p, ring[(i + 1) % ring.length]); if (d[0] < best[0]) best = d; }); return inside(ring, x, z) ? [-best[0], best[1], best[2]] : best; };
/** The outline of a lane of width w along a line. */
export const lane = (pts, w) => { const side = (k) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (k * (b[1] - a[1]) * w) / 2 / l, p[1] + (k * (b[0] - a[0]) * w) / 2 / l]; }); return [...side(1), ...side(-1).reverse()]; };
/** Rounds the corners of a line. */
export const ease = (pts, n = 3) => { let p = pts; for (let i = 0; i < n; i++) p = [p[0], ...p.slice(1).flatMap((b, k) => { const a = p[k]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p.at(-1)]; return p; };
export const circle = (x, z, r, n = 40, from = 0, to = 2 * Math.PI) => Array.from({ length: n }, (_, i) => { const a = from + ((to - from) * i) / (to - from >= 2 * Math.PI ? n : n - 1); return [x + r * Math.cos(a), z + r * Math.sin(a)]; });
export const box = (x, z, turn, w, l) => { const c = Math.cos(turn), s = Math.sin(turn); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (a * w * c + b * l * s) / 2, z + (-a * w * s + b * l * c) / 2]); };

/** Length and width of what can be parked, by kind: 0 hatchback, 1 saloon, 2 SUV, 3 auto-rickshaw, 4 scooter, 5 van, 6 motorbike. */
export const SIZES = { 0: [3.9, 1.8], 1: [4.5, 1.9], 2: [4.6, 2], 3: [2.7, 1.4], 4: [1.9, 0.8], 5: [4.6, 1.9], 6: [2.1, 0.9] };
const PAVED = ["concrete", "setts", "brick", "asphalt"];

/**
 * id: name of the file. at: [lng, lat]. turn: of the place's own grid, as `turn` of a landmark part. ring: outline of the
 * plan. estates: more outlines that belong to it. landmarks: entries of landmarks.js that stand in or beside it.
 * open: models that people walk under or through, so they may be crossed. tracks: within so many metres lanes without houses
 * are earth tracks. town: within so many metres most walls are whitewashed or bare, as in the old town.
 */
export async function survey({ id, at, turn = 0, ring, estates = [], landmarks: ids = [id], open = [], tracks, town }) {
  const cos = Math.cos(turn), sin = Math.sin(turn), east = Math.cos((at[1] * Math.PI) / 180) * 111320, south = 110650;
  const C = ([u, v, ...rest]) => [u * cos + v * sin, v * cos - u * sin, ...rest], G = ([x, z, ...rest]) => [x * cos - z * sin, z * cos + x * sin, ...rest];
  const local = (lng, lat) => [(lng - at[0]) * east, (at[1] - lat) * south];
  const grounds = [], lanes = [], trees = [], shrubs = [], stalls = [], parked = [], left = [], rings = [ring, ...estates];

  // ---- What already stands there: the landmark models by their measured outlines, and the mapped houses outside the plan.
  const plans = JSON.parse(readFileSync("scripts/hyderabad/models/plans.json", "utf8")), { landmarks } = await import("../../../public/atlas/landmarks.js"), solid = [];
  for (const l of landmarks.filter((l) => ids.includes(l.id)))
    for (const p of l.parts ?? [{ model: l.model ?? l.id, lng: l.lng, lat: l.lat, turn: l.turn ?? 0 }]) {
      if (open.includes(p.model)) continue;
      const c = Math.cos(p.turn ?? 0), s = Math.sin(p.turn ?? 0), [x, z] = local(p.lng, p.lat);
      for (const r of plans[p.model] ?? []) solid.push({ model: p.model, ring: r.map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]) });
    }
  const file = `tmp/lm/${id}-around.json`;
  const mapped = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { houses: [], streets: [] };
  const own = (x, z) => rings.some((r) => inside(r, x, z));
  for (const h of mapped.houses) { const x = h.ring.reduce((s, p) => s + p[0], 0) / h.ring.length, z = h.ring.reduce((s, p) => s + p[1], 0) / h.ring.length; if (!own(x, z)) solid.push({ model: "house", ring: h.ring }); }
  const box4 = (r) => [0, 1].flatMap((k) => [Math.min(...r.map((p) => p[k])), Math.max(...r.map((p) => p[k]))]);
  for (const s of solid) s.box = box4(s.ring);
  /** Something else that stands there, such as a wall or kiosk drawn by a model that plans.py cannot measure. */
  const block = (r, model = "block") => solid.push({ model, ring: r, box: box4(r) });
  const nearest = (x, z, reach = 14) => { let best = [1e9]; for (const { ring: r, box: [a, b, c, d], model } of solid) if (x > a - reach && x < b + reach && z > c - reach && z < d + reach) { const q = toRing(r, x, z); if (q[0] < best[0]) best = [...q, model]; } return best; };
  const road = (x, z) => { let best = [1e9]; for (const { line, w } of lanes) for (let i = 1; i < line.length; i++) { const q = toLine(x, z, line[i - 1], line[i]); q[0] -= w / 2; if (q[0] < best[0]) best = q; } return best; };

  // ---- Surfaces: earth, sand, turf, lawn (watered and mown), dry (grass), concrete, setts (dark granite), brick (red bands), asphalt, wild.
  // Later ones lie on top. `soft` lets the edge run out over so many metres.
  const surface = (kind, r, soft) => grounds.push({ kind, soft, ring: r });
  /** A lane or path. Trees keep off lanes, and with walk: true they may stand at its very edge. */
  const street = (kind, line, w, { soft, walk = false } = {}) => { surface(kind, lane(line, w), soft); if (!walk) lanes.push({ line, w }); };

  // ---- Trees: x, z, reach of the crown in metres, kind 0 rain tree or neem, 1 slim (silver oak, cypress), 2 palm, 3 mango or fig.
  const tree = (x, z, r, kind = 0, { most = 5, tall = 0 } = {}) => {
    const from = [x, z], need = kind === 2 ? 0.8 : 0.62 * r;
    for (let i = 0; i < 30; i++) {
      const w = nearest(x, z), k = road(x, z), l = [Math.max(0, need - w[0]), Math.max(0, 0.9 - k[0])];
      let push;
      if (l[0] > 0.02) push = [w, l[0], w[0] < 0 ? -1 : 1]; else if (l[1] > 0.02) push = [k, l[1], 1];
      if (!push) for (const t of trees) { const d = Math.hypot(t[0] - x, t[1] - z), gap = 0.55 * (t[3] + r); if (d < gap) { push = [[d || 0.1, t[0], t[1] - (d ? 0 : 0.1)], gap - d, 1]; break; } }
      if (!push) break;
      const [[, a, b], by, way] = push, n = Math.max(0.05, Math.hypot(x - a, z - b));
      x += ((way * (x - a)) / n) * (by + 0.03), z += ((way * (z - b)) / n) * (by + 0.03);
    }
    const fits = nearest(x, z)[0] >= need - 0.1 && road(x, z)[0] >= 0.85 && trees.every((t) => Math.hypot(t[0] - x, t[1] - z) >= 0.5 * (t[3] + r)) && Math.hypot(x - from[0], z - from[1]) <= most && own(x, z);
    if (!fits) return r > 2.2 && !tall ? tree(from[0], from[1], r * 0.82, kind, { most }) : (left.push(["tree", ...from.map((v) => round(v))]), false);
    trees.push([round(x), round(z), round(tall || (kind === 2 ? 11 : 3.4 + r * 1.32 + 1.6 * hash(x, z))), round(r), kind]);
    return true;
  };
  /** Trees along a line at a given spacing. */
  const row = (line, gap, r, kind = 0, opt) => { let s = 0; for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; s <= l; s += gap) { const x = a[0] + ((b[0] - a[0]) * s) / l, z = a[1] + ((b[1] - a[1]) * s) / l; tree(x, z, r * (0.86 + 0.28 * hash(x, z)), kind, { most: 2.5, ...opt }); } s -= l; } };
  /** Fills a wood with crowns at a given spacing, in changing sizes. */
  const wood = (r, gap, [lo, hi], kinds = [0, 0, 3, 3, 1]) => {
    const [x0, x1, z0, z1] = box4(r);
    for (let z = z0, j = 0; z < z1; z += gap * 0.87, j++) for (let x = x0 + (j % 2) * gap * 0.5; x < x1; x += gap) {
      const a = x + (hash(x, z) - 0.5) * gap * 0.7, b = z + (hash(z, x) - 0.5) * gap * 0.7, s = lo + (hi - lo) * hash(a, b + 7);
      if (inside(r, a, b)) tree(a, b, s, kinds[Math.floor(hash(b, a) * kinds.length)], { most: 2.5 });
    }
  };

  // ---- Things with a rectangle: vehicles and stalls.
  const parts = [];
  const free = (x, z, t, w, l, gap = 0.12) => {
    const c = Math.cos(t), s = Math.sin(t), out = (p, q) => Math.hypot(Math.max(0, Math.abs((p - x) * c - (q - z) * s) - w / 2), Math.max(0, Math.abs((p - x) * s + (q - z) * c) - l / 2));
    const edge = (x, z, t, w, l) => [-1, -0.5, 0, 0.5, 1].flatMap((b) => [-1, -0.5, 0, 0.5, 1].map((a) => [x + (a * w * Math.cos(t) + b * l * Math.sin(t)) / 2, z + (-a * w * Math.sin(t) + b * l * Math.cos(t)) / 2]));
    const mine = edge(x, z, t, w, l);
    return mine.every(([p, q]) => own(p, q) && nearest(p, q, 6)[0] >= 0.3) && trees.every((k) => out(k[0], k[1]) >= 0.55) &&
      parts.every((o) => Math.hypot(o[0] - x, o[1] - z) > 9 || (!edge(...o).some(([p, q]) => out(p, q) < gap) && !mine.some(([p, q]) => { const c = Math.cos(o[2]), s = Math.sin(o[2]); return Math.abs((p - o[0]) * c - (q - o[1]) * s) < o[3] / 2 + gap && Math.abs((p - o[0]) * s + (q - o[1]) * c) < o[4] / 2 + gap; })));
  };
  /** Turn 0 faces south. False when something stands there. */
  const park = (x, z, t, kind) => { const [l, w] = SIZES[kind]; if (!free(x, z, t, w, l)) return false; parts.push([x, z, t, w, l]); return parked.push([round(x, 2), round(z, 2), round(t, 3), kind]); };
  /** hue 0 blue, 1 deep blue, 2 yellow, 3 orange, 4 red, 5 green, 6 silver, 7 black, 8 cloth. kind 0 stall under a tarpaulin, 1 covered cart, 2 umbrella. Its open side faces south at turn 0. */
  const stall = (x, z, t, w, d, hue, kind = 0) => {
    // Stalls stand edge to edge, so one that does not fit gives way a little before it is left out.
    const from = [x, z, w, d], spot = [[0, 0, 1], [0, 0, 0.86], [0.5, 0, 0.86], [-0.5, 0, 0.86], [0, 0.5, 0.86], [0, -0.5, 0.86], [0, 0, 0.7], [0.7, 0.7, 0.7], [-0.7, -0.7, 0.7], [0.7, -0.7, 0.7], [-0.7, 0.7, 0.7]].find(([a, b, k]) => free(from[0] + a, from[1] + b, t, from[2] * k + 0.3, from[3] * k + 0.3, 0.05));
    if (!spot) { left.push(["stall", round(x), round(z)]); return false; }
    x += spot[0], z += spot[1], w *= spot[2], d *= spot[2]; parts.push([x, z, t, w + 0.3, d + 0.3]); return stalls.push([round(x, 2), round(z, 2), round(t, 3), round(w, 2), round(d, 2), hue, kind]);
  };
  /** Low plants. Off paving, walls and lanes. */
  const shrub = (x, z, size) => { if (own(x, z) && nearest(x, z, 4)[0] > 0.7 + size * 0.4 && road(x, z)[0] > 0.6 && !grounds.some((g) => PAVED.includes(g.kind) && inside(g.ring, x, z)) && parts.every((o) => Math.hypot(o[0] - x, o[1] - z) > 1.2 + Math.max(o[3], o[4]) / 2)) return shrubs.push([round(x), round(z), round(size, 2)]); };
  const line = (l) => "    " + l.map((v) => JSON.stringify(v)).join(",\n    ").replace(/((?:\[[^\]]*\],?\s*){8})/g, (s) => s.replace(/,\n {4}/g, ", ").trimEnd() + "\n    ");
  const finish = () => {
    const flat = (r) => r.map((p) => p.map((v) => round(v)));
    writeFileSync(`scripts/hyderabad/campus/${id}.json`, `{
  "id": "${id}", "landmarks": ${JSON.stringify(ids)}, "open": ${JSON.stringify(open)},
  "at": ${JSON.stringify(at)}, "turn": ${turn},${tracks ? ` "tracks": ${tracks},` : ""}${town ? ` "town": ${town},` : ""}
  "ring": ${JSON.stringify(flat(ring))},
  "estates": ${JSON.stringify(estates.map(flat))},
  "grounds": [
${grounds.map((g) => "    " + JSON.stringify({ kind: g.kind, soft: g.soft, ring: flat(g.ring) })).join(",\n")}
  ],
  "trees": [\n${line(trees).trimEnd()}\n  ],
  "shrubs": ${JSON.stringify(shrubs)},
  "stalls": ${JSON.stringify(stalls)},
  "parked": ${JSON.stringify(parked)}
}
`);
    console.log(id, { trees: trees.length, shrubs: shrubs.length, stalls: stalls.length, parked: parked.length, solid: solid.length, left: left.length }, left.slice(0, 30).join(" | "));
  };
  return { C, G, local, mapped, solid, block, nearest, road, own, surface, street, tree, row, wood, park, stall, shrub, trees, stalls, parked, shrubs, finish };
}
