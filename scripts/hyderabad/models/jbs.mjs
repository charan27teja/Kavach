// Jubilee Bus Station, Secunderabad. Plan: the surveyed outline of 128 x 55 m, turned to the station's own axes. +X runs east.
// West end (name front, south corner, louvred box) and water tower follow a photograph taken from the forecourt. Their sizes come from its
// perspective: block 10.8 m high (the survey has 11), tank 9 m across and 22 m up, on the 13 m outline south of the block.
// Platform halls follow two photographs from inside: blue-grey pillars, orange beams, sheet canopies on steel. The north half of the
// name front, the upper floor behind it and the roofs have no photograph and stay plain.
import * as T from "three";
import { Model, PI, cos, mat, seeded, sin, steel } from "./kit.mjs";
import { plant } from "./civic.mjs";
import { letters } from "./hitec/parts.mjs";
import { hedge, rosette } from "./snist-kit.mjs";

const roofing = mat(0xd3cec2, "concrete", 0.4), grey = mat(0x626872, "smooth", 0.1, 0.5, 0.12), seam = mat(0x4d525a, "smooth", 0.1, 0.55), beige = mat(0xdad3c6, "smooth", 0.12, 0.5, 0.05), line = mat(0xc0b8aa, "smooth", 0.1, 0.6), teal = [0x2f6b80, 0x3a7c93, 0x285d70].map((c) => mat(c, "smooth", 0, 0.12, 0.35)), shadow = mat(0x343a42, "smooth", 0, 0.35, 0.3),
  blue = mat(0x7ea2f0, "smooth", 0, 0.4), red = mat(0xc03a32, "smooth", 0, 0.5), white = mat(0xf1eee6, "plaster", 0.16), cream = mat(0xe9dfc9, "plaster", 0.25), slat = mat(0xe4e0d6, "smooth", 0.1, 0.5), pillar = mat(0x8499ab, "plaster", 0.15), orange = mat(0xdc7f42, "plaster", 0.15), sheet = mat(0xcfd5d6, "smooth", 0.2, 0.5, 0.15), ridge = mat(0xbcc4c6, "smooth", 0.2, 0.55, 0.15),
  slab = mat(0xd9d4c8, "concrete", 0.3), floor = mat(0xcbc5b8, "paving", 0.25), leaf = mat(0x6f9a5c, "smooth", 0.1, 0.8), trunk = mat(0xa39680, "smooth", 0.2, 0.8), lamp = mat(0xe8e6dc, "smooth", 0, 0.4);
const boards = [0xe6c34f, 0x3f6fae, 0xece7da, 0xb9544a, 0x5b9a86, 0xd9d4c6].map((c) => mat(c, "smooth", 0.05, 0.5));
const m = new Model("jbs"), side = (fn) => [-1, 1].forEach(fn);
const H = 10.8, W0 = -56, W1 = -39, N = -27.5, S = 23.4;

/** Cladding between two heights of a +Z wall, with its panel joints. */
function clad(x0, x1, y0, y1, z, d, paint, joint, px = 1.25, py = 0.9) {
  const w = x1 - x0, h = y1 - y0, x = (x0 + x1) / 2; m.box(w, h, d, x, y0, z - d / 2, paint);
  for (let i = 1, n = Math.round(w / px); i < n; i++) m.box(0.035, h, 0.02, x0 + (i * w) / n, y0, z, joint);
  for (let i = 1, n = Math.round(h / py); i < n; i++) m.box(w, 0.035, 0.02, x, y0 + (i * h) / n, z, joint);
}
/** A band of blue-green glass with slim bars, some lights darker than others. */
function band(x0, x1, y, h, z, seed, step = 1.25) {
  const n = Math.max(1, Math.round((x1 - x0) / step)), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) { const k = seeded(seed + i * 3.7); m.box(w - 0.07, h, 0.06, x0 + (i + 0.5) * w, y, z, k > 0.8 ? shadow : teal[Math.floor(k * 3.7)]); }
  m.box(x1 - x0, 0.06, 0.12, (x0 + x1) / 2, y - 0.03, z, seam).box(x1 - x0, 0.05, 0.1, (x0 + x1) / 2, y + h * 0.7, z, seam);
}
/** Dark framed bay of the photograph: deep parapet, piers, and two rows of glass over pale panels set back between them. */
function dark(x0, x1, seed, a = 0.75, b = 0.75) {
  clad(x0, x1, 8.95, H, 0.35, 0.95, grey, seam, 1.6, 0.92); m.box(x1 - x0 + 0.04, 0.12, 1.1, (x0 + x1) / 2, H, -0.1, seam);
  for (const [p, q] of [[x0, x0 + a], [x1 - b, x1]]) clad(p, q, 0, 8.95, 0.35, 0.95, grey, seam, 1, 0.9);
  const p = x0 + a, q = x1 - b; clad(p, q, 5.15, 6.75, -0.12, 0.3, beige, line); clad(p, q, 2.35, 3.6, -0.12, 0.3, beige, line);
  band(p, q, 6.75, 2.2, -0.3, seed); band(p, q, 3.6, 1.55, -0.3, seed + 9); band(p, q, 0.45, 1.9, -0.3, seed + 17); m.box(q - p, 0.45, 0.5, (p + q) / 2, 0, -0.2, grey);
}

// Name block.
m.box(W1 - W0 - 1.7, H - 0.55, S - N - 1.7, (W0 + W1) / 2, 0, (N + S) / 2, beige).box(W1 - W0 - 1.4, 0.05, S - N - 1.4, (W0 + W1) / 2, H - 0.55, (N + S) / 2, roofing);
m.at(W0 + 0.35, 0, (N + S) / 2, -PI / 2, () => {
  const E = (S - N) / 2, s = (v) => E - v; // measured from the south corner
  dark(s(5.4), s(0), 3, 0.7, 1.15); dark(s(16.7), s(8.2), 11);
  for (const [a, b] of [[5.4, 8.2], [16.7, 20.6]]) { clad(s(b), s(a), 0, H - 0.1, 0.2, 0.8, beige, line, 0.9, 0.9); const c = (s(a) + s(b)) / 2; m.box(1.5, 6.2, 0.06, c, 3.4, 0.21, teal[1]); for (let y = 4.4; y < 9.5; y += 1.03) m.box(1.5, 0.05, 0.06, c, y, 0.24, seam); m.box(0.05, 6.2, 0.06, c, 3.4, 0.24, seam); }
  letters(m, "JUBILEE BUS STATION", 0.68, s(12.45), 9.5, 0.36, blue, { bold: 0.19, depth: 0.12, step: 0.9 });
  // North half: the same cladding in a plain arrangement.
  clad(s(45.4), s(20.6), 0, H - 0.1, 0.1, 0.7, beige, line, 1.25, 0.9); for (const [y, h] of [[6.9, 1.6], [3.7, 1.5]]) for (let i = 0; i < 4; i++) { const x = s(20.6 + 3.1 + i * 6.2); m.box(5.1, h + 0.24, 0.12, x, y - 0.12, 0.1, grey); band(x - 2.4, x + 2.4, y, h, 0.17, i * 5 + y); }
  m.box(24.8, 0.55, 0.12, s(33), H - 0.6, 0.12, grey); dark(s(2 * E), s(45.4), 23, 1.15, 0.7);
  // Entrance canopy beside the name, as in the photograph, and the porch the outline shows further north.
  m.box(8.2, 0.75, 4.8, s(17), 3.15, 2.5, grey).box(7.6, 0.06, 4.3, s(17), 3.1, 2.5, white); for (const x of [13.6, 20.4]) m.box(0.55, 3.15, 0.55, s(x), 0, 4.3, grey); m.box(6.4, 2.7, 0.1, s(17), 0.2, 0.32, shadow).box(9, 0.2, 5.4, s(17), 0, 2.7, floor);
  m.at(s(31), 0, 0, 0, () => { m.box(4.4, 0.5, 7.2, 0, 3.7, 3.6, grey).box(3.9, 0.06, 6.8, 0, 3.66, 3.6, white).box(5, 0.24, 7.6, 0, 0, 3.6, floor).box(3, 3, 0.1, 0, 0.24, 0.2, shadow); side((q) => { m.box(0.5, 3.5, 0.5, q * 1.8, 0.2, 6.7, grey); m.box(0.12, 2.9, 5.6, q * 1.85, 0.5, 3.4, teal[0]); }); });
});
m.at(0, 0, S - 0.35, 0, () => {
  dark(W0, -45.4, 31, 1.15, 0.6);
  // Louvred box, standing two metres proud.
  m.box(6.6, H, 3.4, -42.1, 0, 0.5, grey).box(6.7, 0.12, 3.5, -42.1, H, 0.5, seam); clad(-45.4, -38.8, 8.7, H, 2.24, 0.2, grey, seam, 1.6, 0.92);
  m.box(5.9, 6.9, 0.1, -42.1, 1.75, 2.22, line); for (let y = 1.85; y < 8.6; y += 0.29) m.add(new T.BoxGeometry(5.9, 0.05, 0.3).rotateX(0.55).translate(-42.1, y, 2.38), slat); for (const x of [-45.1, -42.1, -39.1]) m.box(0.12, 6.95, 0.14, x, 1.72, 2.46, slat);
  m.at(-45.4, 0, 0.5, -PI / 2, () => clad(-1.7, 1.7, 0, H, 0.03, 0.05, grey, seam, 1.7, 0.92));
});
m.at((W0 + W1) / 2, 0, N + 0.35, PI, () => dark(-8.5, 8.5, 41, 1.15, 1.15));
m.at(W1 - 0.35, 0, (N + S) / 2, PI / 2, () => { clad(-25.4, 25.4, 5, H, 0.3, 0.7, beige, line, 2.4, 1.2); for (let i = 0; i < 6; i++) band(-21.5 + i * 7.6, -17.3 + i * 7.6, 7.2, 1.5, 0.32, i * 7); m.box(50.8, 0.5, 0.1, 0, H - 0.5, 0.32, grey); });
plant(m, [[-48.5, -19, 5.5, 4.6, 2.7], [-44.5, -4, 4, 3.6, 2.2]], H - 0.55, beige);
for (let i = 0; i < 7; i++) m.box(1.3, 0.85, 1.1, -52 + (i % 2) * 2.4, H - 0.5, -10 + i * 3.2, lamp);
// Slim lattice mast and the twin floodlights on the corner.
{ const f = (k, y) => [-43 + cos(k * 2.094) * 0.34 * (1 - y / 11), H - 0.5 + y, 14 + sin(k * 2.094) * 0.34 * (1 - y / 11)]; for (let k = 0; k < 3; k++) { m.rod(f(k, 0), f(k, 6.6), 0.04, k ? steel : red, 5); for (let y = 0; y < 6; y += 0.75) m.rod(f(k, y), f(k + 1, y + 0.75), 0.022, steel, 4); } }
for (const z of [S - 1.4, S - 4.2]) { m.cyl(0.04, 0.04, 1.3, W0 + 0.6, H, z, steel, 6); side((s) => m.box(0.16, 0.34, 0.42, W0 + 0.5, H + 1.2, z + s * 0.26, lamp)); }

// Water tower: six columns with three rings of braces, a cone, the drum with the painted board, a rail and the ladder.
m.at(-46.8, 0, 30.6, 0, () => {
  const at = (i, r, y) => [r * cos((i * PI) / 3 + 0.3), y, r * sin((i * PI) / 3 + 0.3)], P = (i) => at(i, 2.95, 0);
  for (let i = 0; i < 6; i++) { const [x, , z] = P(i), [u, , v] = P(i + 1), l = Math.hypot(u - x, v - z), t = -Math.atan2(v - z, u - x); m.box(0.62, 16.2, 0.62, x, -0.6, z, cream, t); for (const y of [5.2, 9.2, 13.2]) m.box(l, 0.6, 0.34, (x + u) / 2, y, (z + v) / 2, cream, t); }
  m.turn([[0.01, 15.2], [3.35, 15.2], [3.45, 15.75], [4.4, 17.5], [4.55, 17.7], [4.55, 21.7], [4.75, 21.75], [4.75, 21.98], [4.2, 22.02], [2.4, 22.5], [0.01, 22.75]], cream, { seg: 40 });
  for (let i = 0; i < 20; i++) { const a = (i * PI) / 10, q = [4.6 * cos(a), 4.6 * sin(a)]; m.cyl(0.03, 0.03, 0.95, q[0], 21.95, q[1], steel, 5); const b = ((i + 1) * PI) / 10; for (const y of [22.45, 22.88]) m.rod([q[0], y, q[1]], [4.6 * cos(b), y, 4.6 * sin(b)], 0.028, steel, 4); }
  m.box(0.55, 16.5, 0.55, 0.6, 0, -0.4, slab); // riser pipe
  // Painted board around the side that faces the forecourt.
  const arc = (r, y0, y1, a0, a1, paint) => m.add(new T.CylinderGeometry(r, r, y1 - y0, 28, 1, true, a0, a1 - a0).translate(0, (y0 + y1) / 2, 0), paint);
  const mid = -1.32; arc(4.6, 17.95, 21.55, mid - 1.05, mid + 1.05, grey);
  const text = (s, h, y, paint) => { const n = s.length, step = (h * 0.92) / 4.7; [...s].forEach((c, i) => { const a = mid + (i - (n - 1) / 2) * step; m.at(4.64 * sin(a), 0, 4.64 * cos(a), a, () => letters(m, c, h, 0, y, 0, paint, { bold: 0.17, depth: 0.05 })); }); };
  text("JUBILEE", 0.62, 20.45, white); text("BUS STATION", 0.62, 19.4, white); text("TGSRTC", 0.52, 18.4, orange);
  for (const a of [mid - 0.86, mid + 0.86]) m.at(4.62 * sin(a), 19.75, 4.62 * cos(a), a, () => m.add(new T.CylinderGeometry(0.62, 0.62, 0.08, 24).rotateX(PI / 2), white).add(new T.CylinderGeometry(0.46, 0.46, 0.1, 24).rotateX(PI / 2), red));
  // Landings and ladder on the east side.
  m.box(1.9, 0.18, 1.5, 4.1, 13.6, 0.6, cream).box(1.6, 0.18, 1.3, 5.2, 18.4, 0.6, cream); side((s) => { m.rod([3.6, 0, 0.6 + s * 0.24], [4.2, 13.6, 0.6 + s * 0.24], 0.035, steel, 5); m.rod([4.8, 13.7, 0.6 + s * 0.24], [4.95, 22.6, 0.6 + s * 0.24], 0.035, steel, 5); }); for (let y = 0.5; y < 22; y += 0.5) { const x = y < 13.6 ? 3.6 + (y / 13.6) * 0.6 : 4.8 + ((y - 13.7) / 8.9) * 0.15; m.box(0.03, 0.03, 0.48, x, y, 0.6, steel); }
});

// Middle of the hall: shops below, a storey of offices above, with the blue bands that show beside the tower in the photograph.
const C0 = -39, C1 = 50, CN = -11.5, CS = 13.2, UP = 9.2;
m.box(C1 - C0, UP, CS - CN, (C0 + C1) / 2, 0, (CN + CS) / 2, white).box(C1 - C0 - 0.6, 0.05, CS - CN - 0.6, (C0 + C1) / 2, UP + 0.02, (CN + CS) / 2, roofing);
for (const [z, t, l, x] of [[CS, 0, C1 - C0, (C0 + C1) / 2], [CN, PI, C1 - C0, (C0 + C1) / 2], [(CN + CS) / 2, PI / 2, CS - CN, C1]]) m.at(x, 0, z, t, () => {
  m.box(l + 0.3, 0.9, 0.3, 0, UP - 0.25, 0, pillar).box(l + 0.2, 0.35, 0.22, 0, 5.75, 0, pillar);
  const n = Math.round(l / 5.93), b = l / n; for (let i = 0; i < n; i++) { const u = -l / 2 + (i + 0.5) * b; band(u - b * 0.36, u + b * 0.36, 6.7, 1.55, 0.04, i * 7 + z); m.box(b * 0.8, 0.1, 0.55, u, 8.4, 0.28, white); const k = Math.floor(seeded(i * 3.1 + z) * 6); m.box(b * 0.86, 2.5, 0.08, u, 0.4, 0.03, shadow).box(b * 0.9, 0.7, 0.2, u, 2.95, 0.1, boards[k]); }
});
plant(m, [[-30, 7, 6, 5, 2.8], [4, -6, 5, 4.4, 2.6], [38, 7.5, 6, 4.6, 2.8]], UP, white);
for (let i = 0; i < 9; i++) { const x = -24 + i * 7.6; m.box(4.2, 0.55, 1.7, x, UP + 0.05, 1, slab).box(3.9, 0.05, 1.4, x, UP + 0.62, 1, teal[i % 3]); }
for (let i = 0; i < 14; i++) m.box(1.2, 0.8, 1, -34 + seeded(i * 5) * 78, UP + 0.05, -8 + seeded(i * 9) * 4, lamp);

/** Platform hall along a side: a flat slab beside the shops, then a sheet canopy on steel, one bay a pillar. +Z faces the buses. */
function hall(x0, x1, deep, inner = 4.6) {
  const l = x1 - x0, n = Math.round(l / 6.4), b = l / n, x = (x0 + x1) / 2, y0 = 5.75, y1 = 5.05, D = deep;
  m.box(l, 0.34, D + 0.6, x, 0, D / 2 - 0.3, floor).box(l, 0.3, inner, x, 5.05, inner / 2, slab).box(l, 0.55, 0.3, x, 4.6, inner - 0.15, orange);
  const a = Math.atan2(y0 - y1, D - inner + 1), s = Math.hypot(D - inner + 1, y0 - y1);
  m.add(new T.BoxGeometry(l, 0.1, s).rotateX(a).translate(x, (y0 + y1) / 2, (inner + D + 1) / 2 - 0.5), sheet);
  for (let i = 0, k = Math.round(l / 1.6); i <= k; i++) m.add(new T.BoxGeometry(0.09, 0.09, s).rotateX(a).translate(x0 + (i * l) / k, (y0 + y1) / 2 + 0.07, (inner + D + 1) / 2 - 0.5), ridge);
  m.box(l + 0.1, 0.42, 0.14, x, y1 - 0.24, D + 0.5, white);
  for (let i = 0; i <= n; i++) {
    const u = x0 + i * b + (i ? (i === n ? -0.45 : 0) : 0.45), z = D - 1.5;
    m.box(0.85, 5.1, 0.85, u, 0, inner - 0.2, pillar).box(0.9, 4.75, 0.9, u, 0, z, pillar);
    for (const q of [inner - 0.2, z]) side((k) => m.box(0.05, 1.9, 0.7, u + k * 0.46, 1.1, q, boards[Math.floor(seeded(i * 7 + q + k) * 6)])); m.box(0.7, 1.9, 0.05, u, 1.1, z + 0.47, boards[Math.floor(seeded(i * 11 + D) * 6)]);
    m.box(0.3, 0.5, inner, u, 4.6, inner / 2, orange); m.rod([u, 5.35, inner], [u, 4.8, D + 0.4], 0.07, steel, 5); m.rod([u, 4.85, inner], [u, 4.62, z], 0.05, steel, 5); for (let k = 0; k < 4; k++) { const p = inner + ((z - inner) * k) / 4, q = inner + ((z - inner) * (k + 0.5)) / 4; m.rod([u, 4.85 - (k / 4) * 0.23, p], [u, 5.3 - ((k + 0.5) / 4) * 0.45, q], 0.03, steel, 4); }
    // Round platform sign on the outer pillar.
    if (i < n) m.add(new T.CylinderGeometry(0.42, 0.42, 0.08, 20).rotateX(PI / 2).translate(u, 3.75, z + 0.5), lamp);
  }
  m.box(l, 0.12, 0.12, x, 4.72, D - 1.5, steel).box(l, 0.12, 0.35, x, 0.3, D + 0.12, white);
}
m.at(0, 0, CN, PI, () => hall(-63.4, 39, 14)); // north side, mirrored: x runs west here
m.at(0, 0, CS, 0, () => { hall(-38.7, 29.5, 13.9); hall(29.5, 54.9, 9.6); });
// East end: a low block closing the hall.
m.box(5, 5.1, 13.4, 52.5, 0, -4.8, white).box(8.4, 5.1, 13.4, 59.2, 0, -4.8, white).box(13.8, 0.3, 13.8, 56.6, 5.1, -4.8, slab).box(5, 5.1, 11, 52.4, 0, 7.6, white).box(5.4, 0.3, 11.4, 52.4, 5.1, 7.6, slab);
m.at(63.4, 0, -4.8, PI / 2, () => { for (const x of [-4.4, 0, 4.4]) band(x - 1.5, x + 1.5, 1.6, 1.7, 0.04, x * 3 + 20); m.box(13.6, 0.5, 0.3, 0, 4.7, 0.05, pillar); });

// Palms and a clipped hedge before the name front, behind the rail of the photograph.
hedge(m, [[-60.2, 12], [-60.2, 26.4], [-49.5, 26.4]], 0.9, 0.7, leaf); for (const [x, z, h] of [[-59.2, 14.5, 3.4], [-59.2, 18, 4], [-59.2, 21.6, 3.6], [-56.5, 25.2, 4.2], [-52.6, 25.2, 3.7]]) { m.cyl(0.17, 0.12, h, x, 0, z, trunk, 8); rosette(m, x, z, 1.9, 1.1, leaf, 12, h - 0.2); }
for (const [a, b] of [[[-61, 11.6], [-61, 27.3]], [[-61, 27.3], [-51.5, 27.3]]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.round(l / 1.6); for (const y of [0.5, 0.95]) m.rod([a[0], y, a[1]], [b[0], y, b[1]], 0.035, white, 5); for (let i = 0; i <= k; i++) m.cyl(0.04, 0.04, 1, a[0] + ((b[0] - a[0]) * i) / k, 0, a[1] + ((b[1] - a[1]) * i) / k, white, 5); }
await m.finish({ edge: 7, reach: 10 });
