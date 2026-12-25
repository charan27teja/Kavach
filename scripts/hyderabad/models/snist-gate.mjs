// Entrance of Sreenidhi Institute (SNIST) from the road beside the railway: twin concrete drives with lift gates, the board
// on two posts, avenue trees, and the coursed-stone wall along the mapped boundary. The wall was seen beside the student
// parking; that it runs along the whole boundary is assumed. Origin -38, 196 in metres east and south of the campus point.
import * as T from "three";
import { Model, hedge, kerbBlack, kerbYellow, leaf, mat, say, steel, tree, white } from "./snist-kit.mjs";
import { drives, high, walls } from "./snist-ground.mjs";
const m = new Model("snist-gate"), OX = -38, OZ = 196, base = high(OX, OZ), up = (x, z) => high(x, z) - base;
const stone = mat(0x9b8878, "masonry", 0.35), cope = mat(0xb9b2a6, "concrete", 0.4), pale = mat(0xc9c0b1, "concrete", 0.35), board = mat(0xe9d9a4, "smooth", 0.05, 0.5), ink = mat(0x24407a, "smooth", 0, 0.5), red = mat(0xb5352c, "smooth", 0, 0.5), iron = mat(0x2a2c2f, "smooth", 0, 0.5, 0.3);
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
// Drives from the roundabout to the road, with painted kerbs and a planted strip between them.
const [west, east] = drives, start = (d) => { const [a, b] = d, t = (127 - a[1]) / (b[1] - a[1]); return [[a[0] + (b[0] - a[0]) * t, 127], b, d[2]]; }, w = fine(start(west), 6), e = fine(start(east), 6), shift = (l, d) => l.map(([x, z]) => [x + d, z]);
band(w, 5.4, -0.5, 0.16, pale); band(e, 5.4, -0.5, 0.16, pale); const mid = w.map((p, i) => { const q = e[Math.min(i, e.length - 1)]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }).slice(0, -2); band(mid, 1.9, -0.4, 0.3, mat(0xb08a62, "dirt", 0.35));
const blocks = (line) => { const p = fine(line, 1); for (let i = 0; i + 1 < p.length; i++) { const [a, b] = [p[i], p[i + 1]]; m.box(1, 0.4, 0.18, (a[0] + b[0]) / 2 - OX, up(...a) - 0.06, (a[1] + b[1]) / 2 - OZ, i % 2 ? kerbYellow : kerbBlack, -Math.atan2(b[1] - a[1], b[0] - a[0])); } }; blocks(shift(w.slice(0, -2), -2.85)); blocks(shift(e.slice(0, -2), 2.85));
for (let i = 1; i < mid.length - 1; i++) m.at(-OX, up(...mid[i]), -OZ, 0, () => hedge(m, [mid[i], [mid[i][0] + (mid[i + 1][0] - mid[i][0]) * 0.75, mid[i][1] + (mid[i + 1][1] - mid[i][1]) * 0.75]], 0.9, 0.7, leaf, 0.25));
// Lift gates at the two mapped points, arms raised to let vehicles through.
for (const [x, z, s] of [[-45.1, 199, -1], [-31.7, 202.3, 1]]) m.at(x - OX, up(x, z), z - OZ, -0.14, () => { m.box(0.42, 1.25, 0.42, s * 3.3, 0, 0, red).box(0.5, 0.08, 0.5, s * 3.3, 1.25, 0, iron); for (let i = 0; i < 9; i++) m.at(s * 3.3, 1.05, 0.3, 0, () => m.at(-s * 0.09 * i, i * 0.56, 0, 0, () => m.box(0.13, 0.58, 0.08, 0, 0, 0, i % 2 ? white : red))); });
// Name board, as seen beside the approach road; its exact position is assumed.
m.at(-52.6 - OX, up(-52.6, 200), 200 - OZ, 0.14, () => { for (const x of [-2.3, 2.3]) m.box(0.14, 3.5, 0.14, x, -0.4, 0, steel); m.box(5.2, 1.6, 0.12, 0, 1.6, 0, board).box(5.4, 0.1, 0.16, 0, 3.2, 0, ink).box(5.4, 0.1, 0.16, 0, 1.5, 0, ink); for (const t of [0, Math.PI]) m.at(0, 0, 0, t, () => { say(m, "SREENIDHI INSTITUTE", 0.27, 0, 2.62, 0.07, ink); say(m, "OF SCIENCE AND TECHNOLOGY", 0.2, 0, 2.18, 0.07, ink); say(m, "YAMNAMPET", 0.17, 0, 1.82, 0.07, red); }); });
// Avenue trees on both sides of the drives.
for (let i = 0; i < 7; i++) { const z = 131 + i * 9.6, a = start(west), b = start(east), at = (d, zz) => d[0][0] + ((d[1][0] - d[0][0]) * (zz - d[0][1])) / (d[1][1] - d[0][1]), xw = at(a, z) - 7.4, xe = at(b, z + 3) + 5.4; tree(m, xw - OX, z - OZ, 8.6 + (i % 3) * 0.7, 4.1, i + 90, up(xw, z)); tree(m, xe - OX, z + 3 - OZ, 6.8 + (i % 2) * 0.6, 2.5, i + 110, up(xe, z + 3)); }
await m.finish({ edge: 7, reach: 5 });
