// Lal Bahadur Shastri Stadium, Fateh Maidan. A bowl of terraces under a ring of steel lattice roof, open at the concrete pavilion.
// Inner and outer edges follow the mapped ring, sampled every 7.5 degrees from the middle of the field (0 is north, clockwise).
// From photos: the roof that rises toward the field on lattice columns, the painted terraces, the low back wall with openings, the
// pavilion's flat roof on the south side and the light towers. Two towers are pictured (north-east and south-west); the other two
// are placed opposite them. The pavilion's outer side is typical, not copied.
import * as T from "three";
import { Model, PI, cos, mat, mix, seeded, sin, steel } from "./kit.mjs";
import { pane, roofing } from "./civic.mjs";
const paint = [0x4d8a72, 0x4d8a72, 0xd9c98f, 0xb98aa8, 0xb98aa8, 0x6f94ad, 0xd9c98f, 0x4d8a72].map((c) => mat(c, "concrete", 0.45)), riser = mat(0xb3aea2, "concrete", 0.5), sheet = [mat(0x6b6a66, "smooth", 0.5, 0.65, 0.25), mat(0x757168, "smooth", 0.5, 0.65, 0.25), mat(0x625e59, "smooth", 0.6, 0.7, 0.2)], under = mat(0x4b4d4f, "smooth", 0.2, 0.6, 0.3),
  cream = mat(0xe0d2ae, "plaster", 0.45), peach = mat(0xdcb795, "plaster", 0.4), pale = mat(0xe8e2d2, "plaster", 0.3), grass = [mat(0x4c7434, "grass", 0.2), mat(0x577f3b, "grass", 0.2)], clay = mat(0xb99a6c, "dirt", 0.2), white = mat(0xf0f0ea, "smooth", 0, 0.6), red = mat(0xa8322c, "smooth", 0.1, 0.55, 0.2), lamp = mat(0xdfe8ec, "smooth", 0, 0.15, 0.3), net = mat(0x2f5b49, "smooth", 0, 0.6, 0.2);
const inn = [81.3, 80.4, 79.6, 79.3, 79.8, 81.4, 83.5, 83.9, 83.3, 80.4, 77.2, 73.8, 71.7, 71, 71.5, 73.3, 76.5, 81.4, 86.3, 89.5, 92.3, 92.4, 89, 86.9, 86, 86, 86, 86, 87.1, 90.6, 95, 95.2, 93.4, 90.4, 85.3, 81.3, 78.9, 78, 78.4, 80.2, 83.5, 87.4, 90.3, 90.4, 89.4, 87.4, 84.7, 82.6],
  out = [100.2, 99.3, 98.9, 100.1, 101.8, 104.5, 106.1, 106.1, 105.7, 104.2, 100.8, 96.8, 93.9, 92.8, 93.3, 95.5, 99.4, 105, 108.9, 111.9, 112.1, 108.6, 103.5, 99.5, 99, 99, 99, 99, 99.2, 104, 111.2, 115.9, 116.4, 113.8, 109.2, 104.1, 101.1, 99.9, 100.4, 102.7, 106.2, 110.4, 113.1, 113.7, 111.8, 109.1, 105.1, 102.5];
const m = new Model("lbstadium"), K = 3, N = 48 * K; // finer than the samples, so the bowl looks round
const read = (list, i) => { const u = (((i / K) % 48) + 48) % 48, a = Math.floor(u), t = u - a, s = (3 * t * t - 2 * t * t * t); return mix(list[a], list[(a + 1) % 48], (t + s) / 2); };
/** Point at sample i, a share t of the way from the field to the outer edge, at height y. */
const at = (i, t, y) => { const a = (i / N) * 2 * PI, r = mix(read(inn, i), read(out, i), t); return [sin(a) * r, y, -cos(a) * r]; };
const gap = (i) => i >= 23.4 * K && i < 27.7 * K;
function quads(list, m0) { const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(list.flat(), 3)); g.computeVertexNormals(); m.add(g, m0); }
/** A strip between two edges of the bowl, facing up or inward. */
const strip = (i, t0, y0, t1, y1, m0, flip) => { const a = at(i, t0, y0), b = at(i + 1, t0, y0), c = at(i, t1, y1), d = at(i + 1, t1, y1); quads(flip ? [a, b, c, c, b, d] : [a, c, b, b, c, d], m0); };

const ROWS = 12, LOW = 1.3, HIGH = 7.1, SEAT = 0.82, EAVE = 8.4, LIP = 11.4;
for (let i = 0; i < N; i++) {
  if (gap(i)) continue;
  const tone = paint[Math.floor(i / (6 * K)) % paint.length];
  strip(i, 0, 0, 0, LOW, riser, false);
  for (let k = 0; k < ROWS; k++) { const t0 = (k / ROWS) * SEAT, t1 = ((k + 1) / ROWS) * SEAT, y = LOW + ((HIGH - LOW) * k) / (ROWS - 1), next = LOW + ((HIGH - LOW) * (k + 1)) / (ROWS - 1); strip(i, t0, y, t1, y, tone, false); if (k < ROWS - 1) strip(i, t1, y, t1, next, riser, false); }
  // Back gallery with its wall and openings, then the outer face.
  strip(i, SEAT, HIGH, 1, HIGH, riser, false); strip(i, 1, HIGH, 1, EAVE + 0.2, cream, false); strip(i, 1.002, 0, 1.002, EAVE + 0.2, cream, true); strip(i, 1, EAVE + 0.2, 1.002, EAVE + 0.2, cream, false);
  if (i % 3 !== 0) { strip(i + 0.12, 0.997, HIGH + 0.35, 0.997, HIGH + 1.05, pane[i % 3], false); strip(i + 0.12, 1.006, 4.4, 1.006, 6, pane[(i + 1) % 3], true); strip(i + 0.12, 1.006, 0.6, 1.006, 3, i % 9 === 4 ? steel : pane[i % 4], true); }
  // Roof: ribbed sheets rising toward the field, dark beneath, with a scalloped edge.
  const s = sheet[Math.floor(seeded(i * 3.1) * 2.99)], lift = seeded(i * 7.7) * 0.05;
  strip(i, 0.06, LIP + lift, 1.03, EAVE + 0.4 + lift, s, false); strip(i, 0.06, LIP - 0.06, 1.03, EAVE + 0.34, under, true); strip(i, 0.06, LIP - 0.55, 0.06, LIP + 0.05, s, false);
}
// Lattice columns, roof trusses, stairs between the painted blocks and the end walls beside the pavilion.
const lerp = (a, b, t) => a.map((v, j) => mix(v, b[j], t));
for (let i = 0; i < N; i += 2) {
  if (gap(i) || gap(i - 1)) continue;
  const roofAt = (t) => at(i, t, mix(LIP, EAVE + 0.4, (t - 0.06) / 0.97) - 0.12), foot = at(i, 0.36, LOW + 2.4), head = roofAt(0.36);
  for (const o of [-0.2, 0.2]) m.rod([foot[0] + o, foot[1], foot[2]], [head[0] + o, head[1], head[2]], 0.05, white, 4);
  for (let k = 0; k < 6; k++) { const a = lerp(foot, head, k / 6), b = lerp(foot, head, (k + 1) / 6), s = k % 2 ? 0.2 : -0.2; m.rod([a[0] + s, a[1], a[2]], [b[0] - s, b[1], b[2]], 0.025, white, 3); }
  // Truss: bottom chord hangs below the sheets and meets them at both ends.
  const drop = (p, d) => [p[0], p[1] - d, p[2]], nodes = [0.08, 0.22, 0.36, 0.52, 0.68, 0.84, 1], chord = nodes.map((t, j) => drop(roofAt(t), [0.1, 0.8, 1.25, 1.15, 0.95, 0.6, 0.1][j]));
  for (let j = 0; j < 6; j++) { m.rod(chord[j], chord[j + 1], 0.06, steel, 4); m.rod(chord[j], roofAt(nodes[j + 1]), 0.04, steel, 3); }
}
for (let i = 0; i < N; i += K * 2) if (!gap(i)) for (let k = 0; k < ROWS; k++) { const p = at(i, ((k + 0.5) / ROWS) * SEAT, LOW + ((HIGH - LOW) * k) / (ROWS - 1)); m.box(1.3, 0.24, 1.1, p[0], p[1], p[2], white, -(i / N) * 2 * PI); }
for (const [i, d] of [[Math.ceil(23.4 * K), 1], [Math.ceil(27.7 * K), -1]]) { const p = [at(i, 0, 0), at(i, 1, 0), at(i, 0, LOW), at(i, 1, EAVE)]; quads(d > 0 ? [p[0], p[2], p[1], p[1], p[2], p[3]] : [p[0], p[1], p[2], p[2], p[1], p[3]], cream); quads(d < 0 ? [p[0], p[2], p[1], p[1], p[2], p[3]] : [p[0], p[1], p[2], p[2], p[1], p[3]], cream); }

// The pavilion on the south side: three open tiers toward the field, a flat roof terrace, rooms behind.
{
  const a0 = 23.7 * K, a1 = 27.5 * K, n = 16, face = (t, y) => Array.from({ length: n + 1 }, (_, k) => { const p = at(mix(a0, a1, k / n), t, y); return [p[0], p[2]]; });
  const block = (t0, t1, y, h, m0) => m.slab([...face(t0, 0), ...face(t1, 0).reverse()], [], y, h, m0);
  block(0.3, 1.5, 0, 3.4, peach); block(0.12, 1.5, 3.4, 0.35, pale); block(0.75, 1.5, 3.75, 3.1, peach); block(0.2, 1.55, 6.85, 0.35, pale); block(0.7, 1.45, 7.2, 3, peach); block(0.05, 1.62, 10.2, 0.4, pale); block(0.1, 1.56, 10.6, 0.05, roofing);
  for (let k = 0; k <= n; k++) for (const [t, y, h] of [[0.16, 0, 3.4], [0.24, 3.75, 3.1], [0.24, 7.2, 3]]) { const p = at(mix(a0, a1, k / n), t, 0); m.box(0.35, h, 0.35, p[0], y, p[2], pale); }
  for (let k = 0; k < n; k++) for (const [t, y] of [[0.14, 3.75], [0.22, 7.2], [0.08, 10.6]]) { const p = at(mix(a0, a1, k / n), t, y), q = at(mix(a0, a1, (k + 1) / n), t, y); m.rod([p[0], y + 0.95, p[2]], [q[0], y + 0.95, q[2]], 0.05, k % 2 ? white : red, 4); quads([[p[0], y, p[2]], [q[0], y, q[2]], [p[0], y + 0.7, p[2]], [p[0], y + 0.7, p[2]], [q[0], y, q[2]], [q[0], y + 0.7, q[2]]], pale); quads([[q[0], y, q[2]], [p[0], y, p[2]], [q[0], y + 0.7, q[2]], [q[0], y + 0.7, q[2]], [p[0], y, p[2]], [p[0], y + 0.7, p[2]]], pale); }
  for (let k = 0; k < n; k++) { const i = mix(a0, a1, (k + 0.5) / n), turn = -(i / N) * 2 * PI + PI; for (const y of [0.9, 4.7, 8.1]) { const p = at(i, 1.503, 0); m.at(p[0], 0, p[2], turn + PI * 0, () => { m.box(1.9, 1.5, 0.16, 0, y, 0, pane[k % 4]); m.box(2.3, 0.1, 0.9, 0, y + 1.6, 0, pale); }); const q = at(i, y > 4 ? 0.74 : 0.295, 0); if (y > 1) m.at(q[0], 0, q[2], turn, () => m.box(2, 1.7, 0.16, 0, y - 0.3, 0, pane[(k + 1) % 4])); } }
  for (const [k, w, d] of [[4, 5, 4], [12, 4, 4]]) { const p = at(mix(a0, a1, k / n), 1.1, 0); m.box(w, 2.4, d, p[0], 10.6, p[2], cream); m.cyl(0.9, 0.9, 1.5, p[0] + 4, 10.6, p[2], pane[2], 14); }
  for (let k = 0; k < 6; k++) { const p = at(mix(a0, a1, 0.72 + k * 0.035), 0.75, 0); m.at(p[0], 10.9, p[2], 0.2, () => { const g = new T.BoxGeometry(1.6, 0.06, 2.6).rotateX(0.3); m.add(g.translate(0, 0.5, 0), pane[0]); }); }
}
// Field: mown bands, the square of pitches, a boundary rope and the fence in front of the terraces.
const edge = (t) => Array.from({ length: 96 }, (_, k) => { const p = at((k / 96) * N, t, 0); return [p[0], p[2]]; });
m.slab(edge(-0.02), [], 0.02, 0.05, grass[0]);
for (let k = -7; k <= 7; k += 2) { const x = k * 9.6, h = Math.sqrt(Math.max(0, 70 ** 2 - x * x)); m.box(9.6, 0.03, h * 2, x, 0.06, 0, grass[1]); }
m.box(20, 0.04, 24, 0, 0.08, 0, clay); for (const x of [-6, -2, 2, 6]) m.box(2.6, 0.02, 21, x, 0.12, 0, mat(0xcbb184, "dirt", 0.1));
for (let k = 0; k < 96; k++) { const p = at((k / 96) * N, -0.35, 0), q = at(((k + 1) / 96) * N, -0.35, 0); m.rod([p[0], 0.14, p[2]], [q[0], 0.14, q[2]], 0.09, white, 4); const a = at((k / 96) * N, -0.04, 0), b = at(((k + 1) / 96) * N, -0.04, 0); m.rod([a[0], 0, a[2]], [a[0], 2.2, a[2]], 0.05, net, 4); for (const y of [0.8, 1.5, 2.2]) m.rod([a[0], y, a[2]], [b[0], y, b[2]], 0.025, net, 3); }

// Four light towers: tapering lattice masts painted red and white, with a tall frame of lamps turned to the field.
for (const [x, z] of [[88, -84], [-86, 88], [-84, -82], [92, 86]]) m.at(x, 0, z, Math.atan2(-x, -z), () => {
  const H = 36, S = 9, half = (y) => mix(2.6, 0.95, y / H), leg = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < S; k++) { const y0 = (k * H) / S, y1 = ((k + 1) * H) / S, a = half(y0), b = half(y1), c = k % 2 ? white : red; leg.forEach(([u, v], j) => { const [p, q] = leg[(j + 1) % 4]; m.rod([u * a, y0, v * a], [u * b, y1, v * b], 0.13, c, 5); m.rod([u * a, y0, v * a], [p * b, y1, q * b], 0.06, c, 4); m.rod([p * a, y0, q * a], [u * b, y1, v * b], 0.06, c, 4); m.rod([u * b, y1, v * b], [p * b, y1, q * b], 0.06, c, 4); }); }
  for (let c = 0; c <= 6; c++) m.rod([-3.6 + c * 1.2, H - 1, 1.1], [-3.6 + c * 1.2, H + 12, 0.3], 0.07, steel, 4);
  for (let r = 0; r < 10; r++) { const y = H - 0.6 + r * 1.32, z1 = 1.1 - (r / 10) * 0.8; m.rod([-3.8, y, z1], [3.8, y, z1], 0.06, steel, 4); for (let c = 0; c < 7; c++) m.add(new T.CylinderGeometry(0.42, 0.3, 0.45, 10).rotateX(PI / 2 + 0.35).translate(-3.6 + c * 1.2, y + 0.35, z1 + 0.35), lamp); }
});
m.slab(edge(1.35), [edge(0.99)], -0.4, 0.44, mat(0xaaa396, "paving", 0.45));
await m.finish({ edge: 7, reach: 10 });
