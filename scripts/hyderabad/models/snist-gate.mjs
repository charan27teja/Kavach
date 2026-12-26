// Entrance of Sreenidhi Institute (SNIST) as filmed from a car in June 2024: the lane along the railway with its wall of
// concrete panels and then of coursed stone, the guard house with a thatched porch, the planted island with the list of
// blocks, the lifted barrier, the low terracotta pavilions with their steel pergola, and the sliding gate between them.
// The drives, the boundary and two gate points are mapped. Where the other parts stand along them was judged from the film.
import * as T from "three";
import { Model, bush, hedge, kerbBlack, kerbYellow, leaf, leafDark, leafLight, mat, pane, say, shade, steel, white } from "./snist-kit.mjs";
import { drives, high, rail, walls } from "./snist-ground.mjs";
import { avenue } from "../campus/trees.mjs";
const m = new Model("snist-gate"), OX = -38, OZ = 196, base = high(OX, OZ), up = (x, z) => high(x, z) - base;
const stone = mat(0x9b8878, "masonry", 0.35), cope = mat(0xb9b2a6, "concrete", 0.4), slab = mat(0xa8a49b, "concrete", 0.45), pale = mat(0xc9c0b1, "concrete", 0.35), board = mat(0xf3f2ec, "smooth", 0.05, 0.5), ink = mat(0x23252a, "smooth", 0, 0.5), redPaint = mat(0xb5352c, "smooth", 0, 0.5), iron = mat(0x3a3d40, "smooth", 0, 0.5, 0.3);
const clay = mat(0x9a5f4d, "plaster", 0.2), ash = mat(0xaaa69c, "plaster", 0.2), blue = mat(0x1f4f96, "smooth", 0, 0.5), cream = mat(0xe8dfc6, "plaster", 0.3), thatch = mat(0x8a6a44, "dirt", 0.35), lawn = mat(0x6f8a45, "grass", 0.25);
const fine = (pts, step) => pts.slice(1).reduce((out, q) => { const p = out.at(-1), n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); for (let i = 1; i <= n; i++) out.push([p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]); return out; }, [pts[0]]);
/** Band of width w that follows the ground, from `lo` below it to `hi` above it. */
const band = (pts, w, lo, hi, material) => {
  const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(-(b[1] - a[1]) * w) / 2 / l, ((b[0] - a[0]) * w) / 2 / l], y = up(...p); return [1, -1].map((s) => [p[0] + s * n[0] - OX, y, p[1] + s * n[1] - OZ]); }), pos = [], tri = (...v) => v.forEach((q) => pos.push(...q)), lift = (q, d) => [q[0], q[1] + d, q[2]], face = (a, b, c, d) => tri(a, b, c, a, c, d);
  for (let i = 0; i + 1 < side.length; i++) { const [a, b] = side[i], [c, d] = side[i + 1]; face(lift(a, hi), lift(c, hi), lift(d, hi), lift(b, hi)); face(lift(a, lo), lift(c, lo), lift(c, hi), lift(a, hi)); face(lift(b, lo), lift(b, hi), lift(d, hi), lift(d, lo)); }
  for (const [[a, b], s] of [[side[0], 1], [side.at(-1), -1]]) s > 0 ? face(lift(a, lo), lift(a, hi), lift(b, hi), lift(b, lo)) : face(lift(a, lo), lift(b, lo), lift(b, hi), lift(a, hi));
  // Winding above assumes +X to the left; correct it by comparing with the up direction.
  const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < pos.length; i += 9) { const k = pos.slice(i + 3, i + 6); pos.splice(i + 3, 3, ...pos.slice(i + 6, i + 9)); pos.splice(i + 6, 3, ...k); } g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); } m.add(g, material);
};
for (const w of walls) { const p = fine(w, 7); band(p, 0.42, -1.2, 2.05, stone); band(p, 0.54, 2.05, 2.17, cope); for (const q of [p[0], p.at(-1)]) m.box(0.75, 3.7, 0.75, q[0] - OX, up(...q) - 1.2, q[1] - OZ, stone).box(0.9, 0.14, 0.9, q[0] - OX, up(...q) + 2.5, q[1] - OZ, cope); }
// The drives themselves are painted on the ground. Here are their kerbs and the planted strip between them.
const [west, east] = drives, along = (d, z) => d[0][0] + ((d[1][0] - d[0][0]) * (z - d[0][1])) / (d[1][1] - d[0][1]), path = (d, off, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const z = a + ((b - a) * i) / n; return [along(d, z) + off, z]; });
const at = (x, z, turn, fn) => m.at(x - OX, up(x, z), z - OZ, turn, fn);
const blocks = (line, a = kerbYellow, b = kerbBlack, h = 0.32) => { const p = fine(line, 0.9); for (let i = 0; i + 1 < p.length; i++) { const [q, r] = [p[i], p[i + 1]]; m.box(Math.hypot(r[0] - q[0], r[1] - q[1]) + 0.02, h + 0.2, 0.2, (q[0] + r[0]) / 2 - OX, up(...q) - 0.2, (q[1] + r[1]) / 2 - OZ, i % 2 ? a : b, -Math.atan2(r[1] - q[1], r[0] - q[0])); } };
blocks(path(west, -2.8, 108, 196, 12)); blocks(path(east, 2.8, 112, 199, 12));
const inner = [path(west, 2.8, 122, 176, 8), path(east, -2.8, 122, 176, 8)]; for (const line of inner) blocks(line);
for (let i = 0; i < 9; i++) { const a = inner[0][i], b = inner[1][i], x = (a[0] + b[0]) / 2, w = b[0] - a[0]; at(x, a[1], -0.15, () => { if (i % 2) bush(m, 0, 0, 0.9, i % 4 === 1 ? leafLight : leafDark, i, 0.2); else hedge(m, [[0, -2], [0, 2]], 0.8, 0.7, leaf, 0.2); }); }
// Island at the mouth: a low wall of painted blocks round a lawn, with the white list of blocks on two posts.
const isle = [[-41.6, 180.4], [-31.9, 180.4], [-33.6, 193.6], [-35.4, 196.2], [-40.2, 196.2], [-42.6, 193.6], [-41.6, 180.4]], pts = fine(isle, 0.55);
band(fine(isle, 3), 0.36, -0.4, 0.5, mat(0x4b4843, "masonry", 0.2)); for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = [pts[i], pts[i + 1]]; m.box(0.48, 0.24, 0.42, (p[0] + q[0]) / 2 - OX, up(...p) + 0.2, (p[1] + q[1]) / 2 - OZ, i % 2 ? kerbYellow : white, -Math.atan2(q[1] - p[1], q[0] - p[0])); }
at(-37.1, 187.6, 0.02, () => { m.box(8.4, 0.5, 13.6, 0, -0.15, 0, lawn); for (const [x, z, r] of [[-2.6, -4.5, 0.9], [2.4, -4.8, 0.8], [0, -5.4, 1]]) bush(m, x, z, r, x ? leafLight : leaf, r * 9, 0.3); });
at(-37.4, 193.2, 0.08, () => { for (const x of [-1.15, 1.15]) m.box(0.12, 4.6, 0.12, x, 0, 0, white); for (let i = 0; i < 10; i++) m.box(2.5, 0.3, 0.07, 0, 1.25 + i * 0.335, 0, board); for (const t of [0, Math.PI]) m.at(0, 0, 0, t, () => ["ADMIN BLOCK", "ACADEMIC BLOCK I", "ACADEMIC BLOCK II", "BIO TECH", "FIRST YEAR", "LIBRARY", "CANTEEN", "WORK SHOP I", "WORK SHOP II", "WORK SHOP III"].forEach((t, i) => say(m, t, 0.13, 0.12, 4.36 - i * 0.335, 0.045, ink, 0.2))); });
// Barriers at the two mapped points, their striped arms lifted.
for (const [x, z, s] of [[-45.1, 199, -1], [-31.7, 202.3, 1]]) at(x, z, -0.14, () => { m.box(0.42, 1.15, 0.42, s * 3.2, 0, 0, kerbYellow).box(0.5, 0.08, 0.5, s * 3.2, 1.15, 0, iron); for (let i = 0; i < 10; i++) m.box(0.11, 0.56, 0.08, s * 3.2 - s * i * 0.2, 0.95 + i * 0.52, 0.28, i % 2 ? kerbYellow : redPaint, 0); m.rod([s * 3.2 + s * 0.9, 0.7, 0.28], [s * 3.2, 1, 0.28], 0.08, iron, 6); });
// Pavilions on both sides of the drives: terracotta and grey plaster under a leaning parapet, pergola frames beside them.
const pavilion = (x, z, w, d, s, banner) => at(x, z, -0.14, () => {
  m.box(w, 3.9, d, 0, -0.6, 0, ash).box(w * 0.42, 3.9, d + 0.3, (-s * w) / 3.6, -0.6, 0, clay).box(w + 0.5, 0.5, d + 0.5, 0, -0.75, 0, pale);
  m.at(0, 3.3, 0, 0, () => m.panel([[-w / 2 - 0.2, 0], [w / 2 + 0.2, 0], [w / 2 + 0.2, s > 0 ? 0.35 : 1.15], [-w / 2 - 0.2, s > 0 ? 1.15 : 0.35]], [], d + 0.5, 0, 0, -(d + 0.5) / 2, clay));
  for (const t of [0, Math.PI]) m.at(0, 0, 0, t, () => { m.box(w * 0.34, 1.7, 0.1, w * 0.24 * (t ? -s : s), 1, d / 2 + 0.03, pane); for (let i = 0; i < 4; i++) m.box(0.07, 1.7, 0.12, w * 0.24 * (t ? -s : s) + (i - 1.5) * w * 0.11, 1, d / 2 + 0.06, steel); }); m.at((s * w) / 2, 0, 0, (s * Math.PI) / 2, () => m.box(1, 2.2, 0.1, 0, 0, 0.03, shade));
  const a = s * (w / 2 + 0.3), b = s * (w / 2 + 4.2); for (const u of [a, b]) for (const k of [-d / 2, d / 2]) m.box(0.12, 4.1, 0.12, u, -0.3, k, steel); for (const k of [-d / 2, d / 2]) m.box(4, 0.14, 0.12, (a + b) / 2, 3.7, k, steel); for (let i = 0; i <= 6; i++) m.box(0.08, 0.12, d, a + ((b - a) * i) / 6, 3.82, 0, steel);
  if (banner) { m.box(4.6, 2.5, 0.08, -0.4, 0.35, d / 2 + 0.35, blue); say(m, "SNIST", 0.42, -0.4, 2.2, d / 2 + 0.41, white, 0.18); say(m, "WELCOME", 0.24, -0.4, 1.55, d / 2 + 0.41, white, 0.18); for (const u of [-2.6, 1.8]) m.box(0.07, 3, 0.07, u, -0.1, d / 2 + 0.3, steel); }
});
pavilion(-56.4, 183.6, 12, 6.4, -1, false); pavilion(-19.6, 186.6, 8, 5, 1, true);
// Sliding steel gate, drawn half open across each drive.
for (const [d, s] of [[west, -1], [east, 1]]) { const z = 178.4, x = along(d, z); at(x + s * 3.4, z, -0.14, () => { m.box(6.2, 0.1, 0.08, 0, 0.12, 0, iron).box(6.2, 0.08, 0.08, 0, 1.9, 0, iron); for (let i = 0; i <= 26; i++) m.box(0.035, 1.8, 0.035, -3.1 + i * 0.238, 0.14, 0, iron); m.box(0.3, 2.4, 0.3, -s * 0.6, -0.2, 0.3, ash); }); m.box(9, 0.04, 0.1, x - OX, up(x, z) + 0.02, z - OZ, steel, -0.14); }
// Wall between the lane and the railway: panels between posts in the west, coursed stone in the east.
const edge = (x) => rail(x) - 6.6, run = (a, b) => { const n = Math.round((b - a) / 3); return Array.from({ length: n + 1 }, (_, i) => { const x = a + ((b - a) * i) / n; return [x, edge(x)]; }); };
const plates = run(-178, -72); for (let i = 0; i + 1 < plates.length; i++) { const [p, q] = [plates[i], plates[i + 1]], x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2; at(x, z, -0.1203, () => { for (let k = 0; k < 4; k++) m.box(3, 0.6, 0.08, 0, -0.3 + k * 0.61, 0, k % 2 ? cope : slab); m.box(0.24, 2.6, 0.24, -1.5, -0.4, 0, slab); }); }
band(run(-71, 118), 0.42, -0.8, 2.3, stone); band(run(-71, 118), 0.56, 2.3, 2.42, cope);
// Guard house against that wall, its porch thatched with palm leaves.
at(-62, edge(-62) - 2.7, -0.1203, () => { m.box(9.4, 3.3, 3.4, 0, -0.4, 0.4, cream).box(9.9, 0.16, 3.9, 0, 2.9, 0.4, slab); m.at(0, 0, -1.3, Math.PI, () => { m.box(1, 2.1, 0.08, 3.4, 0, 0.03, shade); for (const x of [-2.6, 0.6]) { m.box(1.5, 1.15, 0.08, x, 1.05, 0.03, pane); for (const k of [-0.4, 0, 0.4]) m.box(0.05, 1.15, 0.1, x + k, 1.05, 0.06, white); } }); for (const x of [-4.4, -1.5, 1.5, 4.4]) m.box(0.12, 2.5, 0.12, x, -0.1, -3, clay); m.at(0, 2.45, -2.3, -Math.PI / 2, () => m.panel([[1, 0.55], [1, 0.75], [-1.1, 0.12], [-1.1, -0.12]], [], 9.8, 0, 0, -4.9, thatch)); for (let i = 0; i < 40; i++) m.box(0.2, 0.5 + (i % 3) * 0.09, 0.05, -4.8 + i * 0.246, 2.02 - (i % 2) * 0.05, -3.42, thatch); m.box(2.6, 0.95, 0.8, 1.6, 0, -2.4, white); });
// Bands of white and yellow paint round the trunks along the drives.
for (const [x, z, r, kind] of avenue) at(x, z, 0, () => { const k = ((kind ? 0.24 : 0.3) * r) / (kind ? 3.4 : 4) + 0.05; m.cyl(k, k, 0.5, 0, -0.1, 0, white, 10).cyl(k, k, 0.35, 0, 0.4, 0, kerbYellow, 10).cyl(k, k, 0.4, 0, 0.75, 0, white, 10); });
await m.finish({ edge: 7, reach: 5 });
