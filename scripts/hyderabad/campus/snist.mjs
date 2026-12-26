// node scripts/hyderabad/campus/snist.mjs   Lays out the grounds of the Sreenidhi campus (SNIST) for the close-up city.
//
// Surfaces, lanes, trees and parked vehicles inside the mapped boundary, in metres east and south of `at`. They replace
// the streets, houses and trees of the archives there. Sources: two drone stills of 2019 laid flat with a fitted camera
// (tmp/snist), for everything that changed since then the Sentinel-2 scenes of September to December 2026, and the outline
// and drives of OpenStreetMap. Nothing may stand in anything else: what collides is moved, and what cannot move is left out.
import { readFileSync, writeFileSync } from "node:fs";
import { drives, walls } from "../models/snist-ground.mjs";
import { avenue, buses, single } from "./trees.mjs";

const T = -0.1415, cos = Math.cos(T), sin = Math.sin(T);
/** From the campus grid to the map. */
const C = ([u, v, ...rest]) => [u * cos + v * sin, v * cos - u * sin - 2, ...rest];
const at = [78.6666, 17.4555], east = Math.cos((at[1] * Math.PI) / 180) * 111320, south = 110650;
const round = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;
const hash = (a, b) => { let h = (Math.round(a * 73) * 374761393 + Math.round(b * 71) * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const inside = (ring, x, z) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) hit = !hit; } return hit; };
const toLine = (x, z, [a, b], [c, d]) => { const l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)) : 0, p = a + (c - a) * t, q = b + (d - b) * t; return [Math.hypot(x - p, z - q), p, q]; };
/** Distance to an outline, negative inside, with the nearest spot on it. */
const toRing = (ring, x, z) => { let best = [1e9]; ring.forEach((p, i) => { const d = toLine(x, z, p, ring[(i + 1) % ring.length]); if (d[0] < best[0]) best = d; }); return inside(ring, x, z) ? [-best[0], best[1], best[2]] : best; };

// The mapped boundary, and in the south the public lane before the gate up to the wall of the railway.
const ring = [[137.9, 219.6], [217.3, -265.6], [86.7, -300.6], [63, -270.8], [54.4, -259.9], [83.2, -248.9], [64.5, -186.6], [45.1, -190.4], [37.6, -157], [-90.5, -184.6], [-93.5, -197.3], [-111, -200.8], [-192, -210.5], [-201.6, -146], [-122, -130.9], [-176.7, 181.6], [-178, 197.8], [-71, 210.7], [118, 233.4], [137, 235.6], [142, 222]];

// The colony of white villas along the west wall, on the campus grid: columns of plots with their rows. The columns seen
// from the air in 2019 and the mapped houses agree; plots that both show empty stay empty.
const estate = [[-290, -122], [-140, -122], [-144.5, 42], [-262, 42], [-290, 12]].map(C);
const plots = [
  [-161.5, [-108, -98.6, -89.2, -79.8, -70.4, -61, -51.6, -42.2, -23, -13.6, -4.2, 5.2, 14.6, 24, 33.4]],
  [-173.8, [-108, -98.6, -89.2, -79.8, -70.4, -42.2, -23, -13.6, -4.2, 5.2, 14.6, 24, 33.4]],
  [-197, [-107, -97.6, -88.2, -78.8, -69.4, -60, -50.6, -41.2, -12.6, -3.2, 6.2, 15.6, 25, 34.4]],
  [-208.6, [-97.6, -88.2, -78.8, -69.4, -60, -50.6, -41.2, -22, -12.6, -3.2, 6.2, 34.4]],
  [-230.6, [-90.6, -81.2, -71.8, -53, -43.6, -24.8, -15.4, -6, 3.4, 12.8, 22.2, 34.4]],
  [-242.2, [-90.6, -71.8, -53, -43.6]],
  [-265, [-92, -82.6, -73.2, -53, -43.6, -24.8, -15.4, -6, 3.4]],
  [-277, [-43.6, -24.8, -15.4, -6]],
];
const villas = plots.flatMap(([u, rows], i) => rows.map((v) => [...C([u, v]).map((k) => round(k)), hash(u, v) < 0.4 ? 1 : 0, i % 2]));

// Dry grass field behind the university, open ground in every scene of autumn 2026, with one dark clump of trees.
const field = [[-188, -293], [-40, -297], [30, -290], [66, -276], [52, -258], [80, -248], [62, -190], [46, -193], [35, -160], [-88, -187], [-92, -200], [-111, -203.5], [-190, -213]];

// ---- Lanes ----------------------------------------------------------------------------------------------------------
const lane = (pts, w) => {
  const side = (k) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (k * (b[1] - a[1]) * w) / 2 / l, p[1] + (k * (b[0] - a[0]) * w) / 2 / l]; });
  return [...side(1), ...side(-1).reverse()];
};
/** Rounds the corners of a line. */
const ease = (pts, n = 3) => { let p = pts; for (let i = 0; i < n; i++) p = [p[0], ...p.slice(1).flatMap((b, k) => { const a = p[k]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p.at(-1)]; return p; };
const lanes = [
  { line: [[-26.1, 104], drives[0][1], drives[0][2]], w: 5.4, main: true },
  { line: [[-17.4, 105], drives[1][1], drives[1][2]], w: 5.4, main: true },
  // The lane between the campus and the railway.
  { line: ease([[-184, 186.4], [-172, 186], [-124, 194], [-68, 202], [-46, 205], [-33, 208], [-8, 212], [17, 214], [58, 219], [95, 222], [130, 228.5], [141, 226]], 2), w: 5.8 },
  // From the west arm under the trees round the west block to the university.
  { line: ease([[-47, 60], [-66, 39], [-85, 19], [-98, -3], [-103, -18], [-101, -34], [-95, -58], [-87, -88], [-83, -106], [-84.5, -122], [-87, -138], [-91, -166]]), w: 4.6 },
  // East lane past the bus yard to the workshops.
  { line: ease([[88, -88], [87.5, -112], [88, -140], [90, -166], [89, -196], [88.5, -222], [90, -258]].map(C)), w: 4.2 },
];
const colony = [[[-148.5, -118], [-151, 40]], [[-185.4, -120], [-185.6, 41]], [[-219.8, -118], [-220, 41]], [[-253.8, -112], [-254, 30]], [[-150, -32.6], [-289, -32.8]], [[-151, 40.6], [-258, 40.8]]].map((l, i) => ({ line: l.map(C), w: i ? 5 : 3 }));
const paths = [
  { kind: "sand", line: ease([[-85, 59], [-107, 83], [-116, 109], [-121, 145], [-124, 187]]), w: 4.2 },
  { kind: "sand", line: ease([[91, -66], [120, -67], [152, -68]].map(C)), w: 8 },
];

// ---- Surfaces -------------------------------------------------------------------------------------------------------
const grounds = [
  { kind: "dry", soft: 3, ring: field },
  { kind: "sand", soft: 3, ring: [[-190, -286], [-120, -288], [-96, -262], [-112, -240], [-150, -246], [-186, -240]] },
  // West yard: red-brown earth, with the bright red pitch and the pale sand yard of the 2026 scenes.
  { kind: "earth", soft: 2.5, ring: [[-137, -80], [-122, -92], [-108, -84], [-105, -42], [-102, 2], [-94, 26], [-92, 50], [-112, 54], [-137, 54]].map(C) },
  { kind: "earth", soft: 1.5, ring: [[-134, -66], [-108, -64], [-106, -12], [-131, -8]] },
  { kind: "sand", soft: 2, ring: [[-107, 14], [-100, 40], [-110, 68], [-132, 88], [-139, 112], [-154, 112], [-151, 86], [-140, 68], [-136, 42], [-126, 16]] },
  // Forecourt of the university, concrete beside its annex and swept earth in front, and the plot beside it.
  { kind: "sand", soft: 1.5, ring: [[-124, -170], [-98, -168], [-96, -98], [-104, -92], [-114, -96], [-122, -104], [-124, -124]].map(C) },
  { kind: "concrete", ring: [[-148, -122.5], [-122, -122.5], [-113, -113], [-119, -106], [-138, -112], [-148, -117]].map(C) },
  { kind: "earth", soft: 1.5, ring: [[-98, -158], [-36, -158], [-34, -92], [-92, -90], [-98, -100]].map(C) },
  { kind: "turf", soft: 1.5, ring: [[-92, 1], [-44, 1], [-43, 40], [-56, 44], [-74, 26], [-90, 16]].map(C) },
  // Bus yard.
  { kind: "sand", soft: 1.5, ring: [[31, -122], [73, -123], [74, -97], [31, -96]].map(C) },
  // North-east ground: dry grass, then the red courts, with the sandy track along the fence and past the V block.
  { kind: "turf", soft: 3, ring: [[99, -190], [152, -190], [153, -110], [97, -108], [94, -150]].map(C) },
  { kind: "earth", soft: 2, ring: [[121, -117], [178, -110], [170, -58], [114, -64]] },
  { kind: "sand", soft: 1.5, ring: [[151, -192], [163, -192], [167, 40], [166, 96], [150, 96], [150, 66], [153, 58], [152, -60]].map(C) },
  { kind: "sand", soft: 2, ring: [[56, 63], [152, 64], [152, 78], [60, 80], [53, 72]].map(C) },
  // Parking ground and the earth round the entrance.
  { kind: "earth", soft: 2, ring: [[-111, 131], [-45, 136], [-52, 186], [-116, 178]] },
  { kind: "sand", soft: 2, ring: [[-74, 175], [-48, 168], [-22, 168], [-8, 180], [-8, 222], [-74, 212]] },
  { kind: "earth", soft: 2, ring: [[-178, 189], [-124, 196], [-68, 205], [17, 217], [96, 225], [118, 230], [118, 233], [-71, 210], [-178, 197.5]] },
  { kind: "earth", ring: [[-28.4, 121], [-23.2, 121], [-31, 177], [-38, 177]] },
  ...paths.map(({ kind, line, w }) => ({ kind, soft: 0.8, ring: lane(line, w) })),
  ...[...lanes, ...colony].map(({ line, w }) => ({ kind: "concrete", ring: lane(line, w) })),
];

// ---- What already stands there ---------------------------------------------------------------------------------------
const plans = JSON.parse(readFileSync("scripts/hyderabad/models/plans.json", "utf8"));
const { landmarks } = await import("../../../public/atlas/landmarks.js");
const campus = landmarks.find((l) => l.id === "snist"), solid = [];
for (const p of campus.parts) {
  if (p.model === "snist-rail") continue;
  const c = Math.cos(p.turn), s = Math.sin(p.turn), x = (p.lng - at[0]) * east, z = (at[1] - p.lat) * south;
  // Turned with the model: X goes to (cos, -sin), Z to (sin, cos).
  for (const r of plans[p.model] ?? []) solid.push({ model: p.model, ring: r.map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]) });
}
for (const [x, z] of villas) solid.push({ model: "villa", ring: [[-5, -3.7], [6.6, -3.7], [6.6, 3.7], [-5, 3.7]].map(([u, v]) => [x + u * cos + v * sin, z - u * sin + v * cos]) });
for (const s of solid) s.box = [0, 1].flatMap((k) => [Math.min(...s.ring.map((p) => p[k])), Math.max(...s.ring.map((p) => p[k]))]);
const nearest = (x, z, reach = 14) => { let best = [1e9]; for (const { ring: r, box: [a, b, c, d], model } of solid) if (x > a - reach && x < b + reach && z > c - reach && z < d + reach) { const q = toRing(r, x, z); if (q[0] < best[0]) best = [...q, model]; } return best; };
const road = (x, z) => { let best = [1e9]; for (const { line, w } of lanes) for (let i = 1; i < line.length; i++) { const q = toLine(x, z, line[i - 1], line[i]); q[0] -= w / 2; if (q[0] < best[0]) best = q; } return best; };
// Lanes and paving that the model of the middle ground draws, as centre lines on the campus grid.
const drawn = [[[-14, 90], [-25, 86.6], [-39.7, 71], [-44.5, 66], [-51.6, 59], [-52.6, 50], [-51, 44]], [[4, 90], [11.5, 88.2], [19.5, 81], [30.7, 70.6], [38, 63.4], [51.3, 55.7], [79, 26], [84, 14.5], [85, 2], [85.3, -14], [87.3, -36], [87.7, -62], [88.9, -92]]].map((l) => ({ line: l.map(C), w: 6.4 }));
lanes.push(...drawn, ...colony);

// ---- Trees -----------------------------------------------------------------------------------------------------------
const trees = [], left = [];
/** Moves a trunk clear of walls and lanes. A crown may touch a wall lightly, as they do there, but not stand in it. */
const place = (x, z, r, kind, { most = 5, tall = 0 } = {}) => {
  const from = [x, z], need = 0.62 * r;
  for (let i = 0; i < 30; i++) {
    const w = nearest(x, z), k = road(x, z), l = [Math.max(0, need - w[0]), Math.max(0, 0.9 - k[0])];
    let push;
    if (l[0] > 0.02) push = [w, l[0], w[0] < 0 ? -1 : 1]; else if (l[1] > 0.02) push = [k, l[1], 1];
    if (!push) for (const t of trees) { const d = Math.hypot(t[0] - x, t[1] - z), gap = 0.55 * (t[3] + r); if (d < gap) { push = [[d || 0.1, t[0], t[1] - (d ? 0 : 0.1)], gap - d, 1]; break; } }
    if (!push) break;
    const [[d, a, b], by, way] = push, n = Math.max(0.05, Math.hypot(x - a, z - b));
    x += ((way * (x - a)) / n) * (by + 0.03), z += ((way * (z - b)) / n) * (by + 0.03);
    if (d === 1e9) break;
  }
  const w = nearest(x, z)[0], fits = w >= need - 0.1 && road(x, z)[0] >= 0.85 && trees.every((t) => Math.hypot(t[0] - x, t[1] - z) >= 0.5 * (t[3] + r)) && Math.hypot(x - from[0], z - from[1]) <= most;
  if (!fits) return r > 2.2 && !tall ? place(from[0], from[1], r * 0.82, kind, { most }) : (left.push(from.map((v) => round(v))), false);
  // Height follows the crown: broad trees of 5 m reach stand about 10 m high here.
  trees.push([round(x), round(z), round(tall || (kind === 2 ? 11 : 3.4 + r * 1.32 + 1.6 * hash(x, z))), round(r), kind]);
  return true;
};
for (const [x, z, r, kind] of avenue) place(x, z, r, kind);
// Along the lane, between it and the railway wall, wherever the film shows trunks.
for (let x = -170, i = 0; x < 116; x += 9.4, i++) if (Math.abs(x + 62) > 8) place(x + 2 * hash(i, 5), 226.4 + 0.12 * x - 8.9, 3.4 + 1.1 * hash(i, 9), i % 3 ? 0 : 3, { most: 3 });
for (const [u, v, r, kind] of single) place(...C([u, v]), r, kind);
/** Fills a wood with crowns at a given spacing, denser than single trees and in changing sizes. */
const wood = (ring, gap, [lo, hi], kinds = [0, 0, 3, 3, 1]) => {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  for (let z = Math.min(...zs), j = 0; z < Math.max(...zs); z += gap * 0.87, j++)
    for (let x = Math.min(...xs) + (j % 2) * gap * 0.5; x < Math.max(...xs); x += gap) {
      const a = x + (hash(x, z) - 0.5) * gap * 0.7, b = z + (hash(z, x) - 0.5) * gap * 0.7, r = lo + (hi - lo) * hash(a, b + 7);
      if (inside(ring, a, b)) place(a, b, r, kinds[Math.floor(hash(b, a) * kinds.length)], { most: 2.5 });
    }
};
const woods = [
  // The wood that has grown over the old bus field since 2021.
  [[[36, 92], [60, 92], [142, 100], [134, 212], [60, 206], [22, 200], [26, 170], [34, 128]], 6.6, [3.2, 4.8]],
  // Between the west arm, the sand yard and the parking ground.
  [[[-112, 92], [-92, 74], [-66, 58], [-42, 88], [-39, 126], [-108, 126]], 7.6, [3.6, 5.2]],
  [[[-160, 122], [-120, 122], [-119, 150], [-120, 184], [-168, 178]], 8.4, [3, 4.6]],
  [[[-64, 128], [-42, 128], [-50, 172], [-60, 172]], 7.8, [3.4, 4.6]],
  // Behind the bus yard and beside the library.
  [[[31, -198], [83, -200], [84, -170], [84, -124], [74, -126], [44, -125], [31, -124]].map(C), 7, [3.4, 5]],
  // On both sides of the lane to the workshops.
  [[[93, -250], [103, -250], [102, -168], [94, -166]].map(C), 6.6, [3.4, 4.8]],
  [[[79, -248], [85, -248], [84, -200], [78, -200]].map(C), 6.6, [2.8, 4]],
  // The clump in the field.
  [[[-178, -238], [-134, -236], [-131, -212], [-176, -218]], 6.8, [3, 4.6]],
  // North-west corner of the west yard.
  [[[-132, -126], [-104, -122], [-104, -84], [-126, -76]], 7.4, [3.4, 4.8]],
  // Along the fence towards the ring road.
  [[[168, -190], [174, -190], [176, 60], [169, 60]].map(C), 7, [2.6, 3.8]],
];
for (const w of woods) wood(...w);

// ---- Low plants, along the edge of the woods and the walls -----------------------------------------------------------
const shrubs = [], hard = grounds.filter((g) => g.kind === "concrete" || g.kind === "sand").map((g) => g.ring);
// Nothing grows wild in the gardens, on the paved fan and round the V block.
const kept = [[-64, -66], [152, -66], [152, 66], [52, 66], [14, 98], [-24, 98], [-66, 52]].map(C);
const free = (x, z, gap) => (inside(ring, x, z) || inside(estate, x, z)) && !inside(kept, x, z) && nearest(x, z, 4)[0] > gap && road(x, z)[0] > gap && !hard.some((r) => inside(r, x, z));
for (let x = -310; x < 215; x += 4.2) for (let z = -300; z < 220; z += 4.2) {
  const a = x + hash(x, z + 1) * 4, b = z + hash(z, x + 2) * 4, d = Math.min(...trees.map((t) => Math.hypot(t[0] - a, t[1] - b))), wild = grounds.some((g) => g.kind === "earth" && inside(g.ring, a, b)) ? 0.05 : 0.2;
  if (d > 1.1 && hash(a, b + 3) < (d < 6 ? 0.5 : wild) && free(a, b, 1.2)) shrubs.push([round(a), round(b), round(0.4 + 0.75 * hash(b, a + 5), 2)]);
}

// ---- Parked vehicles: 0 hatchback, 1 saloon, 2 SUV, 4 scooter, 6 motorbike ------------------------------------------
const parked = [], sizes = { 0: [3.9, 1.8], 1: [4.5, 1.9], 2: [4.6, 2], 4: [1.9, 0.8], 6: [2.1, 0.9] };
const park = (x, z, turn, kind) => {
  const [l, w] = sizes[kind], c = Math.cos(turn), s = Math.sin(turn);
  // A point in the frame of the vehicle, and how far it lies outside its rectangle.
  const out = (p, q) => { const u = (p - x) * c - (q - z) * s, v = (p - x) * s + (q - z) * c; return Math.hypot(Math.max(0, Math.abs(u) - w / 2), Math.max(0, Math.abs(v) - l / 2)); };
  const edge = (x, z, turn, l, w) => [-1, -0.5, 0, 0.5, 1].flatMap((b) => [-1, 0, 1].map((a) => [x + (a * w * Math.cos(turn) + b * l * Math.sin(turn)) / 2, z + (-a * w * Math.sin(turn) + b * l * Math.cos(turn)) / 2]));
  if (edge(x, z, turn, l, w).some(([p, q]) => nearest(p, q, 4)[0] < 0.35 || !inside(ring, p, q)) || trees.some((t) => out(t[0], t[1]) < 0.55)) return;
  if (parked.some(([a, b, t, k]) => Math.hypot(a - x, b - z) < 7 && edge(a, b, t, ...sizes[k]).some(([p, q]) => out(p, q) < 0.12))) return;
  return parked.push([round(x, 2), round(z, 2), round(turn, 3), kind]);
};
// Seen on the stills: three cars east of the administrative block, one west of it, two beside the V block.
for (const [u, v, turn, kind] of [[27, 47.6, 1.6, 0], [35.6, 46.6, 0.9, 1], [40.4, 47.2, 0.7, 1], [-52.8, 52.6, -0.2, 0], [55.6, -15.4, 1.5, 2], [83.6, -21.6, 0.1, 0], [73.6, 66.8, 0, 1], [79, 66.6, 0.05, 0]]) park(...C([u, v]), turn - T, kind);
// Rows on the parking ground, and motorbikes under the trees beside the drives, as in the film.
for (const [z, n] of [[140, 17], [150, 16]]) for (let i = 0; i < n; i++) { const x = -106 + i * 3.1; if (hash(x, z) < 0.8) park(x, z + 0.12 * (i - 8) * 0.8, 0.14 + (hash(z, x) - 0.5) * 0.12 + (hash(i, z) < 0.3 ? Math.PI : 0), [0, 0, 1, 2, 2][Math.floor(hash(x + 3, z) * 5)]); }
for (const [a, b, n] of [[[-45.5, 134], [-51.5, 172], 40], [[-11.5, 178], [-14.5, 200], 22], [[-68, 178], [-66, 194], 16], [[-54, 210.6], [104, 229.6], 96], [[-128, 201.6], [-72, 208.6], 34]]) for (let i = 0; i < n; i++) { const f = i / n; if (hash(i, a[0]) < 0.82) for (const o of [0, 0.7, -0.7, 1.4, -1.4]) if (park(a[0] + (b[0] - a[0]) * f - ((b[1] - a[1]) * o) / Math.hypot(b[0] - a[0], b[1] - a[1]), a[1] + (b[1] - a[1]) * f + ((b[0] - a[0]) * o) / Math.hypot(b[0] - a[0], b[1] - a[1]), Math.atan2(b[0] - a[0], b[1] - a[1]) + 1.38 + (hash(i, 3) - 0.5) * 0.16, hash(i, a[1]) < 0.45 ? 4 : 6)) break; }

// Cars standing along the lane, nose to the gate.
for (let i = 0; i < 22; i++) if (hash(i, 21) < 0.55) { const x = -46 + i * 6.6; park(x, 209.9 + (x + 46) * 0.112, Math.PI / 2 - 0.12 + (hash(i, 4) < 0.4 ? Math.PI : 0), [0, 0, 1, 2][Math.floor(hash(i, 8) * 4)]); }

// ---- The same buildings for the flat map and the view from afar ------------------------------------------------------
const tall = { "snist-north": 21.6, "snist-library": 20, "snist-block": 17, "snist-vaughn": 16, "snist-site": 13.5, "snist-admin": 10.5, "snist-hall": 9.2, "snist-canteen": 6, "snist-sheds": 7, "snist-huts": 4.5, "snist-parking": 4.6, villa: 9.5 };
const size = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const film = "Drone stills of 2019, films of 2024 and 2026, Sentinel-2 scenes of September to December 2026", seen = [];
for (const { model, ring: r } of solid) if (tall[model] && size(r) > 40) {
  const x = r.reduce((s, p) => s + p[0], 0) / r.length, z = r.reduce((s, p) => s + p[1], 0) / r.length, body = model === "villa" ? [[-5, -3.7], [5, -3.7], [5, 3.7], [-5, 3.7]].map(([u, v]) => { const [cx, cz] = villas[seen.length - first()]; return [cx + u * cos + v * sin - x, cz - u * sin + v * cos - z]; }) : r.map((p) => [p[0] - x, p[1] - z]);
  seen.push({ do: "outline", at: [round(at[0] + x / east, 6), round(at[1] - z / south, 6)], ring: body.map((p) => p.map((v) => round(v))), height: tall[model], checked: 5, villa: model === "villa", why: model === "villa" ? "Villa of one plan, three floors. The rows agree with the drone still and the mapped roofs." : "Part of the campus as modelled from pictures.", source: film });
}
function first() { return seen.findIndex((s) => s.villa) < 0 ? seen.length : seen.findIndex((s) => s.villa); }
const clear = (r, why) => ({ do: "clear", at, ring: r.map((p) => p.map((v) => round(v))), why, source: film });
writeFileSync("scripts/hyderabad/fixes/snist.json", "[\n" + [clear(ring, "The outlines below were measured for the campus models."), clear(estate, "The colony is one plan repeated in rows."), ...seen.map(({ villa, ...f }) => f)].map((f) => " " + JSON.stringify(f)).join(",\n") + "\n]\n");

const line = (l) => "    " + l.map((v) => JSON.stringify(v)).join(",\n    ").replace(/((?:\[[^\]]*\],?\s*){8})/g, (s) => s.replace(/,\n {4}/g, ", ").trimEnd() + "\n    ");
writeFileSync("scripts/hyderabad/campus/snist.json", `{
  "id": "snist", "landmarks": ["snist"], "open": ["snist-rail"],
  "at": ${JSON.stringify(at)}, "turn": ${T}, "tracks": 1600,
  "ring": ${JSON.stringify(ring)},
  "estates": [${[estate, field].map((r) => JSON.stringify(r.map((p) => p.map((v) => round(v))))).join(", ")}],
  "villas": ${JSON.stringify(villas.map((v) => v.slice(0, 3)))},
  "grounds": [
${grounds.map((g) => "    " + JSON.stringify({ kind: g.kind, soft: g.soft, ring: g.ring.map((p) => p.map((v) => round(v))) })).join(",\n")}
  ],
  "trees": [\n${line(trees).trimEnd()}\n  ],
  "shrubs": ${JSON.stringify(shrubs)},
  "parked": ${JSON.stringify(parked)}
}
`);
console.log({ trees: trees.length, shrubs: shrubs.length, parked: parked.length, solid: solid.length, left: left.length }, left.slice(0, 20).join(" | "));
void walls, buses;
