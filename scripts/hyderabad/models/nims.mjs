// Nizam's Institute of Medical Sciences, Punjagutta: the Specialty Hospital and the Emergency Hospital of 2013 with the bridge between them
// (architects Manchanda Associates). Plan: their published floor plans, columns every 6.6 m, laid on the surveyed outlines (1 to 3 m off).
// Levels: their section, storeys of 3.75 m, roof 28.9 m, end towers 34.2 m. Fronts, stone, glass, canopy and bridge follow their photographs.
// Without a photograph and therefore plain: the walls to the inner court, the ramp in it, the roofs and the south wing of the emergency block.
import * as T from "three";
import { Model, PI, cos, mat, seeded, sin } from "./kit.mjs";
import { fillet } from "./hitec/parts.mjs";
import { kerb, rosette } from "./snist-kit.mjs";

const stone = mat(0xe9d6bc, "stucco", 0.12, 0.8), trim = mat(0xd9bf9b, "stucco", 0.12, 0.8), joint = mat(0xcdb597, "smooth", 0.08, 0.8), soffit = mat(0xece4d6, "plaster", 0.1), panel = mat(0xc9d8d2, "smooth", 0.04, 0.32, 0.08), bar = mat(0x9fb1ad, "smooth", 0, 0.4, 0.2),
  glass = [0x3f7488, 0x4a8398, 0x35677a, 0x5a93a6].map((c) => mat(c, "smooth", 0, 0.1, 0.35)), deep = mat(0x2f3f47, "smooth", 0, 0.3, 0.3), roof = mat(0xd6cfc2, "concrete", 0.4), unit = mat(0xe2e1da, "smooth", 0.08, 0.5), step = mat(0xd8c3a8, "ashlar", 0.2), lawn = mat(0x8fb377, "grass", 0.2), vault = mat(0xb9c9ca, "smooth", 0.05, 0.25, 0.2),
  white = mat(0xf2efe7, "plaster", 0.14), ink = mat(0x3a4450, "smooth", 0, 0.5), leaf = mat(0x6f9a5c, "smooth", 0.1, 0.8), trunk = mat(0xa39680, "smooth", 0.2, 0.8), KA = mat(0x33363a, "smooth", 0.1, 0.8), KB = mat(0xf0eee6, "smooth", 0.1, 0.7);
const m = new Model("nims"), side = (fn) => [-1, 1].forEach(fn), K = 0.0943, FH = 3.77;
/** Point of the published typical floor plan, in pixels of the drawing, to metres of this model. */
const P = ([x, y]) => [x * K, (y - 800) * K];

/** Thin line or pane on a +Z face: a single sheet instead of a box, since nobody sees its sides. */
const flat = (w, h, x, y, z, paint) => m.add(new T.PlaneGeometry(w, h).translate(x, y + h / 2, z + 0.02), paint);
/** Wall of stone panels between two edges and two heights of a +Z face, `d` thick, with its joints. */
function slabs(x0, x1, y0, y1, z, d = 0.5, px = 2.4, py = 1.88) {
  const w = x1 - x0, h = y1 - y0, x = (x0 + x1) / 2; m.box(w, h, d, x, y0, z - d / 2, stone);
  for (let i = 1, n = Math.round(w / px); i < n; i++) flat(0.05, h, x0 + (i * w) / n, y0, z, joint);
  for (let i = 1, n = Math.round(h / py); i < n; i++) flat(w, 0.05, x, y0 + (i * h) / n, z, joint);
}
/** Curtain wall: per storey a window band between pale glass panels. */
function curtain(x0, x1, y0, floors, z, seed) {
  const w = x1 - x0, x = (x0 + x1) / 2, n = Math.max(1, Math.round(w / 1.2)), a = w / n; m.box(w, floors * FH, 0.1, x, y0, z - 0.05, panel);
  for (let k = 0; k < floors; k++) { const y = y0 + k * FH + 1.05; for (let i = 0; i < n; i++) flat(a - 0.05, 1.68, x0 + (i + 0.5) * a, y, z + 0.01, glass[Math.floor(seeded(seed + k * 7.3 + i * 2.9) * 3.99)]); for (const v of [-0.42, 0, 1.68]) flat(w, 0.06, x, y + v - 0.03, z + 0.03, bar); }
  for (let i = 0; i <= n; i++) flat(0.055, floors * FH, x0 + i * a, y0, z + 0.04, bar);
}
/** Ribbed front: curtain walls set back between stone piers, over a base with deep openings. `at` lists the middles of the piers. */
function ribs(x0, x1, at, { y0 = 6.3, floors = 6, top = 30.1, pier = 31, wide = 2, base = true, gate = [0, 0], seed = 0 } = {}) {
  const edges = [x0, ...at.flatMap((c) => [Math.max(x0, c - wide / 2), Math.min(x1, c + wide / 2)]), x1], roofline = y0 + floors * FH - 0.45;
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i], b = edges[i + 1]; if (b - a < 0.6) continue;
    curtain(a, b, y0, floors, -0.75, seed + i * 5); m.box(b - a, 0.35, 0.9, (a + b) / 2, y0 - 0.2, -0.4, trim);
    if (!base || (a > gate[0] - 1 && b < gate[1] + 1)) continue;
    const l = a + 0.35, r = b - 0.35, B = y0 - 0.2; m.panel([[a, -3.5], [b, -3.5], [b, B], [a, B]], [[[l, 2.75], [r, 2.75], [r, B - 0.75], [l, B - 0.75]], [[l, 0.95], [r, 0.95], [r, 1.75], [l, 1.75]]], 0.8, 0, 0, -0.8, stone);
    m.box(r - l, B - 3.5, 0.06, (a + b) / 2, 2.75, -0.72, glass[(i / 2) % 4]).box(r - l, 0.9, 0.08, (a + b) / 2, 2.75, -0.7, panel).box(r - l, 0.8, 0.06, (a + b) / 2, 0.95, -0.72, deep); for (let q = 1; q < 4; q++) flat(0.06, B - 3.5, l + (q * (r - l)) / 4, 2.75, -0.67, bar);
  }
  slabs(x0, x1, roofline, top, 0, 0.8, 1.65, 1.5); m.box(x1 - x0, 0.14, 1, (x0 + x1) / 2, top, -0.4, trim);
  for (const c of at) { const a = Math.max(x0, c - wide / 2), b = Math.min(x1, c + wide / 2), y = c > gate[0] + 1 && c < gate[1] - 1 ? y0 - 0.2 : -3.5; m.box(b - a, pier - y, 2, (a + b) / 2, y, 0.1, stone); for (let v = 1.9; v < pier; v += 1.88) if (v > y) m.box(b - a + 0.03, 0.05, 2.03, (a + b) / 2, v, 0.1, joint); m.box(b - a + 0.08, 0.12, 2.08, (a + b) / 2, pier, 0.1, trim); }
}
/** Stone face with darker corner strips and, if wanted, a column of narrow windows. */
function face(w, top, { slits = [], from = 1.6, storeys = 8, corners = [1, 1], y = -3.5 } = {}) {
  m.box(w, top - y, 0.4, 0, y, -0.2, stone); for (let i = 1, n = Math.round(w / 2.4); i < n; i++) flat(0.05, top, -w / 2 + (i * w) / n, 0, 0, joint); for (let v = 1.9; v < top - 0.5; v += 1.88) flat(w, 0.05, 0, v, 0, joint);
  if (corners[0]) m.box(0.6, top - y, 0.12, -w / 2 + 0.3, y, 0.02, trim); if (corners[1]) m.box(0.6, top - y, 0.12, w / 2 - 0.3, y, 0.02, trim); m.box(w + 0.1, 0.16, 0.5, 0, top, -0.15, trim);
  for (const x of slits) for (let k = 0; k < storeys; k++) (flat(0.72, 1.75, x, from + k * FH, 0.02, deep), flat(0.62, 1.2, x, from + 0.5 + k * FH, 0.04, glass[k % 4]), m).box(0.95, 0.1, 0.12, x, from - 0.1 + k * FH, 0.04, trim);
}
/** Lift rooms and air handling units. */
const units = (list, y) => { for (const [x, z, w, d, h] of list) m.box(w, h, d, x, y, z, unit).box(w + 0.2, 0.12, d + 0.2, x, y + h, z, bar); };

/** Ward wing, 17 x 60.5 m: +X is the outer side, +Z runs south from its north end. Both wings are the same, mirrored. */
function wing(link) {
  const W = 17, TW = 19.15, L = 60.55, R = 28.9, A = 4.9, B = 55.35, a = 13.3, b = 33.4;
  // Body, with the two upper storeys set back above the court, as in the section.
  m.box(W - 0.8 - 4.6, R + 3.5, L - 1, (W - 0.8 + 4.6) / 2, -3.5, L / 2, stone).box(4.8, R + 3.5, a, 2.4, -3.5, a / 2, stone).box(4.8, 21.4 + 3.5, b - a, 2.4, -3.5, (a + b) / 2, stone).box(4.8, R + 3.5, L - b, 2.4, -3.5, (L + b) / 2, stone);
  m.box(W - 1, 0.06, L - 8, W / 2, R, L / 2, roof).box(4.6, 0.06, b - a, 2.4, 21.4, (a + b) / 2, roof).box(0.3, 1, b - a, 0.15, 21.4, (a + b) / 2, trim);
  m.at(4.55, 0, (a + b) / 2, -PI / 2, () => { for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) m.box(2.1, 1.6, 0.06, (i - 2.5) * 3.2, 22.4 + k * FH, 0.03, glass[(i + k) % 4]); });
  m.box(0.4, 1.2, a, 0.2, R, a / 2, stone).box(0.4, 1.2, L - b, 0.2, R, (L + b) / 2, stone).box(0.4, 1.2, b - a, 4.8, R, (a + b) / 2, stone);
  // Outer front between the towers; the middles of the piers are read off the plan.
  const mid = (7.9 + 52.3) / 2; m.at(W, 0, mid, PI / 2, () => ribs(-22.2, 22.2, Array.from({ length: 6 }, (_, i) => mid - (143 + 71 * i) * K).reverse(), { seed: 3 + link * 40 }));
  // Court side.
  m.at(0, 0, (a + b) / 2, -PI / 2, () => ribs(-(b - a) / 2, (b - a) / 2, [214, 285].map((v) => v * K - (a + b) / 2), { y0: 6.3, floors: 4, top: 22.4, pier: 22.9, seed: 60 + link * 20 }));
  // End towers.
  const tower = (z0, z1, x0, south) => {
    const w = TW - x0, d = z1 - z0, x = (TW + x0) / 2, top = 34.2, out = south ? 0 : PI, end = south ? z1 : z0, q = south ? 1 : -1, u = (v) => q * (v - x);
    m.box(w - 0.3, top + 3.4, d - 0.3, x, -3.5, (z0 + z1) / 2, stone).box(w - 0.4, 0.05, d - 0.4, x, top - 0.06, (z0 + z1) / 2, roof);
    m.at(x, 0, end, out, () => {
      face(w, top); // blind stone either side of the glazed end of the corridor
      const c = u(8.6), g = 1.55; m.box(2 * g + 0.2, 26.4, 0.2, c, 2.7, 0.02, trim); curtain(c - g, c + g, 6.3, 6, 0.16, 90 + link * 9 + (south ? 4 : 0)); m.box(2 * g, 3.2, 0.1, c, 2.9, 0.14, deep);
      for (const s of [-1, 1]) m.box(0.75, top + 4.4, 1.3, c + s * (g + 0.4), -3.5, 0.55, trim); for (let k = 0; k < 8; k++) { flat(0.55, 1.75, c + q * (g + 1.3), 2 + k * FH, 0.02, deep); flat(0.45, 1.2, c + q * (g + 1.3), 2.5 + k * FH, 0.04, glass[(k + 1) % 4]); }
    });
    m.at(TW, 0, (z0 + z1) / 2, PI / 2, () => face(d, top, { slits: [q * 0.3], from: 1.6 })); m.at(x0, 0, (z0 + z1) / 2, -PI / 2, () => face(d, top)); m.at(x, 0, south ? z0 : z1, south ? PI : 0, () => face(w, top, { y: R - 1 }));
    // Service shaft against the tower.
    const s0 = south ? z0 - 3 : z1, s = 3; m.box(2.15, top - 1.4 + 3.5, s, TW - 1.1, -3.5, s0 + s / 2, stone).box(2.2, 0.14, s + 0.05, TW - 1.1, top - 1.4, s0 + s / 2, trim); for (let v = 1.9; v < 32; v += 1.88) m.box(2.2, 0.05, s + 0.05, TW - 1.1, v, s0 + s / 2, joint);
  };
  tower(0, A, 0, false); tower(B, L, link ? -1.9 : -1.9, true);
  units([[11, 14, 4, 5, 2.4], [10, 26, 5, 3.4, 1.8], [11, 38, 4, 6, 2.2], [9.5, 47, 5, 4, 2]], R); for (let i = 0; i < 12; i++) units([[7 + seeded(i * 3 + link) * 7, 9 + i * 3.7, 1.3, 1, 0.9]], R);
}

// East wing, then the west wing turned by 30 degrees and mirrored.
const [ex, ez] = P([645, 153]); m.at(ex, 0, ez, 0, () => wing(0));
{ const n = 498, t = -153, c = cos(PI / 6), s = sin(PI / 6), [x, z] = P([n * c - t * s, n * s + t * c].map((v, i) => (i ? n * s + t * c : n * c - t * s))); m.at(x, 0, z, -PI / 6, () => wing(1), [-1, 1, 1]); }

// Curved front between the wings.
const arc = (a, b, sag, n) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, k = 4 * t * (1 - t) * sag; return [a[0] + dx * t - (dy / l) * k, a[1] + dy * t + (dx / l) * k]; }); };
const front = arc([252, 708], [570, 793], 21, 12), inner = [[328, 425], [400, 458], [470, 482], [545, 498], [645, 506]];
m.slab([...inner, [645, 741], [578, 741], ...front.slice().reverse(), [272, 664], [225, 640]].map(P), [], -3.5, 32.4, stone).slab([...inner, [645, 745], [578, 745], ...front.slice().reverse(), [272, 664], [225, 640]].map(P), [], 28.9, 0.05, roof);
m.walls([...front.map(P), P([470, 560])], (l, i) => {
  if (i >= 12) return;
  const g = i % 3; curtain(-l / 2, l / 2, 6.3, 6, 0.35, 200 + i * 9); for (let k = 0; k < 6; k++) if (g !== 1) m.box(0.42, 1.78, 0.12, (g ? 1 : -1) * (l / 2 - 0.21), 6.3 + k * FH + 1, 0.38, panel);
  m.box(l + 0.1, 2.1, 0.8, 0, 28.5, 0.15, stone).box(l + 0.12, 0.16, 1, 0, 30.6, 0.15, trim).box(l + 0.02, 0.05, 0.82, 0, 29.5, 0.16, joint).box(0.05, 2.1, 0.03, 0, 28.5, 0.56, joint).box(l + 0.1, 0.4, 0.8, 0, 5.95, 0.2, trim);
  m.box(l + 0.05, 9.5, 0.5, 0, -3.5, 0.1, stone); for (const v of [1.9, 3.8]) m.box(l, 0.05, 0.03, 0, v, 0.35, joint); if (i > 3 && i < 8) m.box(l * 0.62, 3.1, 0.08, 0, 1.25, 0.36, deep).box(0.09, 3.1, 0.12, 0, 1.25, 0.38, trim).box(l * 0.66, 0.12, 0.12, 0, 4.35, 0.38, trim); else if (i > 0 && i < 11) m.box(l * 0.4, 1.5, 0.06, 0, 2.6, 0.36, glass[i % 4]);
});
// Fins at both ends of the curve, and the glazed recesses beside them.
const [fa, fb] = [front[0], front[12]].map(P), turn = -Math.atan2(fb[1] - fa[1], fb[0] - fa[0]); for (const [x, z] of [fa, fb]) m.box(1, 35.4, 2.6, x, -3.5, z, trim, turn);
for (const [p, q] of [[[272, 664], [225, 640]], [[645, 741], [578, 741]]]) { const [a, b] = [P(p), P(q)].sort((u, v) => u[0] - v[0]), l = Math.hypot(b[0] - a[0], b[1] - a[1]); m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => { curtain(-l / 2, l / 2, 6.3, 6, 0.25, 300 + p[0]); m.box(l, 1.5, 0.5, 0, 28.6, 0.2, stone).box(l, 0.5, 3.6, 0, 5.4, 1.9, stone).box(l * 0.8, 3, 0.1, 0, 1.4, 0.3, deep); }); }
// Entrance: canopy with rounded edges and three raised ribs, steps, and low round walls.
m.at((fa[0] + fb[0]) / 2, 0, (fa[1] + fb[1]) / 2, turn, () => {
  const wall = (x) => 1.98 * (1 - (x / 16) ** 2) + 0.3, X = 9.6, ring = (d, e) => fillet([...Array.from({ length: 9 }, (_, i) => { const x = -X + d + (i * 2 * (X - d)) / 8; return [x, wall(x) - 0.2]; }), [X - d, wall(X) + 6 - e, 2.2], [0, wall(0) + 7.6 - e], [-X + d, wall(X) + 6 - e, 2.2]].map((p) => p), 6);
  m.slab(ring(0.35, 0.35), [], 4.75, 0.2, soffit).slab(ring(0, 0), [], 4.95, 0.75, stone).slab(ring(0.3, 0.3), [], 5.7, 0.18, trim); for (const x of [-5.6, 0, 5.6]) m.box(0.9, 0.35, 5.6, x, 5.88, wall(x) + 3, stone);
  for (let i = 0; i < 5; i++) m.box(14 - i * 0.5, 0.25, 6.6 - i * 0.5, 0, i * 0.25, 1.6 + (6.6 - i * 0.5) / 2, step); side((s) => { m.cyl(1.25, 1.25, 1.9, s * 7.6, 0, 7.2, stone, 24).cyl(1.32, 1.32, 0.12, s * 7.6, 1.9, 7.2, trim, 24); m.box(0.8, 4.8, 0.8, s * 6.2, 0, 3, stone); });
  // Young palms along the front, as photographed.
  side((s) => { for (let i = 0; i < 3; i++) { const x = s * (11.6 + i * 2.1), h = 1.7 + seeded(i + s) * 0.9; m.cyl(0.14, 0.1, h, x, 0, 4.4, trunk, 7); rosette(m, x, 4.4, 1.5, 0.9, leaf, 10, h - 0.15); } });
});

// North link: three rows of windows over tall openings, lower than the wings.
{
  const outer = [[494, 116], [548, 134], [597, 146], [647, 151]], court = [[647, 300], [590, 294], [530, 280], [480, 263], [436, 243]], ring = [...outer, ...court].map(P); m.slab(ring, [], -3.5, 25.6, stone).slab(ring, [], 22.1, 0.06, roof);
  m.walls(ring, (l, i) => { if (i === 3 || i === 8) return; m.box(l + 0.1, 1.1, 0.5, 0, 21.7, 0.1, stone).box(l + 0.12, 0.12, 0.6, 0, 22.8, 0.1, trim); const n = Math.max(1, Math.round(l / 4.2)); for (let j = 0; j < n; j++) { const x = (j - (n - 1) / 2) * (l / n); for (let k = 0; k < 3; k++) m.box(2.7, 1.75, 0.06, x, 10.9 + k * FH, 0.04, glass[(i + j + k) % 4]).box(3, 0.12, 0.3, x, 12.7 + k * FH, 0.12, trim).box(0.06, 1.75, 0.08, x, 10.9 + k * FH, 0.07, bar); m.box(3, 5.6, 0.08, x, 2.6, 0.03, i < 3 ? glass[2] : deep).box(3.3, 0.16, 0.3, x, 8.2, 0.12, trim); } });
  units([[P([560, 210])[0], P([560, 210])[1], 5, 4, 2.2]], 22.1);
}
// Court floor and the ramp that climbs in it.
m.slab([[330, 428], ...inner.slice(1), [645, 300], [590, 294], [530, 280], [480, 263], [445, 245]].map(P), [], 1.5, 0.65, roof);
{ const mid = arc([392, 418], [600, 466], 12, 10).map(P), off = (d) => mid.map((p, i) => { const a = mid[Math.max(0, i - 1)], b = mid[Math.min(10, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d]; });
  const cap = (d) => fillet([...off(d).map((p, i) => (i === 0 || i === 10 ? [...p, 2.4] : p)), ...off(-d).reverse().map((p, i) => (i === 0 || i === 10 ? [...p, 2.4] : p))], 6); m.slab(cap(2.2), [], 2, 20, deep); for (let k = 0; k < 6; k++) m.slab(cap(2.75), [], 2.1 + k * FH, 1.55, stone); m.slab(cap(2.9), [], 23, 0.3, roof); m.slab(cap(1.6), [], 21, 2.1, stone); }
// Glass vault over the way down on the east side.
m.at(...[ex + 19.2, 0, ez + 23.8], 0, () => { m.add(new T.CylinderGeometry(3.2, 3.2, 8.4, 24, 1, true, -PI / 2, PI).rotateX(-PI / 2).rotateY(PI / 2).scale(1, 0.75, 1).translate(3.4, 1.9, 0), vault); for (let i = 0; i <= 6; i++) m.add(new T.TorusGeometry(3.24, 0.06, 5, 20, PI).scale(1, 0.75, 1).rotateY(PI / 2).translate(-0.8 + i * 1.4, 1.9, 0), bar); side((s) => m.box(8.4, 5.4, 0.3, 3.4, -3.5, s * 3.2, stone)); });

// Emergency hospital: its own frame, +X along the north wing, +Z down the long wing.
m.at(0, 0, -800 * K, -PI / 6, () => {
  const R = 24.15, O = { y0: 5.3, floors: 5, top: 25.6, pier: 27.2 }, piers = (a, n) => Array.from({ length: n }, (_, i) => a + i * 6.67);
  // Bodies, with the way through the north wing left open at the ground.
  const block = (x0, x1, z0, z1, y = -3.5, top = R) => m.box(x1 - x0, top - y, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, stone).box(x1 - x0 - 0.3, 0.06, z1 - z0 - 0.3, (x0 + x1) / 2, top, (z0 + z1) / 2, roof);
  block(-12.8, 20.6, 76.3, 91.1, -3.5, 5); block(32.4, 40, 76.3, 87.5, -3.5, 5); block(-12.8, 40, 76.3, 91.1, 5.05); m.box(12.4, 0.06, 15.4, 26.5, 5, 83.7, soffit); block(-9.3, 5.7, 90, 139.8); block(5, 18.8, 125.5, 138);
  // North wing.
  m.at(0, 0, 75.5, PI, () => ribs(-36.8, 13.6, piers(-33.1, 7).concat([12.6]), { ...O, seed: 400, gate: [-32.6, -20.4] }));
  m.at(0, 0, 91.95, 0, () => ribs(6.5, 33.4, [13.05, 19.7, 26.4, 32.6], { ...O, seed: 440, gate: [20.4, 32.6] })); m.box(13.6, 0.35, 2.6, 26.4, 5, 92.8, trim);
  m.at(-13.6, 0, 83.75, -PI / 2, () => ribs(-8.2, 8.2, [-7.3, 0, 7.3], { ...O, wide: 1.8, seed: 460 }));
  // Long wing and south wing.
  m.at(-10.05, 0, 0, -PI / 2, () => ribs(92, 135.6, piers(98.55, 6), { ...O, seed: 480 })); m.box(3.4, R + 1.2, 1, -11.8, 0, 91.6, stone);
  m.at(6.5, 0, 0, PI / 2, () => ribs(-124.7, -92, [-118.5, -111.85, -105.2, -98.5], { ...O, seed: 500 }));
  m.at(0, 0, 124.7, PI, () => ribs(-19.6, -6.5, [-18.7, -13], { ...O, seed: 520 })); m.at(19.6, 0, 131.75, PI / 2, () => ribs(-7.05, 7.05, [-6.1, 0, 6.1], { ...O, wide: 1.8, seed: 530 })); m.at(0, 0, 138.8, 0, () => ribs(7.7, 19.6, [13.1, 18.7], { ...O, seed: 540 }));
  // Stone towers at the south-west corner.
  const tower = (x0, x1, z0, z1, top, faces, y = -3.5) => { const w = x1 - x0, d = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2; m.box(w - 0.3, top - y, d - 0.3, x, y - 0.05, z, stone).box(w - 0.4, 0.05, d - 0.4, x, top - 0.03, z, roof); [[x, z1, 0, w], [x1, z, PI / 2, d], [x, z0, PI, w], [x0, z, -PI / 2, d]].forEach(([a, b, t, l], i) => m.at(a, 0, b, t, () => face(l, top, { storeys: 7, from: 1.6, y, ...faces[i] }))); };
  tower(-11.3, -0.2, 135.6, 146.1, 29.2, [{ slits: [2.6] }, {}, {}, { slits: [0.8] }]); tower(-0.2, 7.7, 138.6, 146.1, 25.4, [{ slits: [-2, 1.6], storeys: 6 }, { slits: [0], storeys: 6 }, {}, {}]);
  // East tower at the foot of the bridge: staggered corner below, and a deep box that hangs over it at the top.
  block(33.4, 42.7, 78, 88.2, -3.5, 24.6); block(33.4, 37.1, 78, 91.95, -3.5, 24.6); tower(36.6, 47.2, 74.5, 85.3, 29.2, [{ slits: [], y: 20 }, { slits: [0.4] }, { slits: [-3.4] }, {}]);
  for (const [x, z, t, l] of [[40, 88.2, 0, 5.4], [35.3, 91.95, 0, 3.6], [44.9, 85.3, 0, 4.6], [42.7, 86.75, PI / 2, 2.9], [37.1, 90.1, PI / 2, 3.7]]) m.at(x, 0, z, t, () => { face(l, 24.8, { corners: [0, 1] }); if (l > 3.2) for (let k = 0; k < 6; k++) m.box(1.9, 0.75, 0.05, -0.4, 2.4 + k * FH, 0.03, glass[k % 4]).box(2.1, 0.1, 0.14, -0.4, 2.3 + k * FH, 0.05, trim); });
  tower(39.4, 47.2, 84, 89.9, 29.2, [{}, {}, {}, {}], 25); m.box(7.6, 0.1, 5.8, 43.3, 24.92, 87, soffit); m.box(0.8, 25, 0.8, 46.7, 0, 89.4, trim).box(0.8, 25, 0.8, 43.2, 0, 89.4, trim);
  units([[-8, 84, 5, 5, 2.4], [6, 82, 6, 4, 2], [18, 84, 5, 5, 2.2], [28, 82, 4, 6, 2], [-2, 100, 4, 6, 2.2], [-2, 114, 5, 5, 2], [-2, 127, 4, 5, 2.4], [12, 131, 5, 4, 2]], R); for (let i = 0; i < 16; i++) units([[-10 + seeded(i * 7) * 42, 78 + seeded(i * 5) * 10, 1.3, 1, 0.9]], R);

  // Bridge: three storeys on four pairs of piers that rise past them to the cornice.
  const z0 = 45.9, z1 = 74.6, X = 38.3, w = 4.3, zs = [49.75, 54.7, 63.3, 71.7]; m.box(w - 0.4, 11, z1 - z0, X, 6.5, (z0 + z1) / 2, stone).box(w - 0.3, 0.1, z1 - z0, X, 6.42, (z0 + z1) / 2, soffit);
  m.box(w + 1.2, 1.35, z1 - z0, X, 17.1, (z0 + z1) / 2, stone).box(w + 1.4, 0.16, z1 - z0, X, 18.45, (z0 + z1) / 2, trim).box(w + 1.3, 0.14, z1 - z0, X, 17, (z0 + z1) / 2, trim).box(w + 0.8, 0.05, z1 - z0, X, 18.6, (z0 + z1) / 2, roof);
  side((s) => { for (const z of zs) m.box(1.3, 20.8, 0.95, X + s * 2.05, -3.5, z, trim); const g = [z0, ...zs.flatMap((z) => [z - 0.48, z + 0.48]), z1]; m.at(X + s * (w / 2 - 0.18), 0, 0, (s * PI) / 2, () => { for (let i = 0; i < g.length; i += 2) { const a = -s * g[i], b = -s * g[i + 1], l = Math.abs(b - a), c = (a + b) / 2, n = Math.max(1, Math.round(l / 1.1)); for (let k = 0; k < 3; k++) { const y = 8 + k * 3.35; for (let j = 0; j < n; j++) flat(l / n - 0.06, 0.95, c + (j - (n - 1) / 2) * (l / n), y, 0.02, glass[Math.floor(seeded(i * 7 + k * 3 + j) * 3.99)]); m.box(l, 0.1, 0.14, c, y - 0.1, 0.03, trim); flat(l, 0.05, c, y - 0.9, 0, joint); flat(l, 0.05, c, y + 1.35, 0, joint); } } }); });
});

// White guard house at the gate, with its scalloped cornice and stone finials.
m.at(-50.4, 0, -37.9, -PI / 6, () => {
  m.box(5.6, 0.5, 4.6, 0, 0, 0, white).box(4.6, 2.9, 3.6, 0, 0.4, 0, white).box(5.8, 1.5, 4.8, 0, 3.2, 0, white).box(6.4, 0.3, 5.4, 0, 4.7, 0, white).box(6, 0.4, 5, 0, 5, 0, white);
  for (const t of [0, PI]) m.at(0, 0, 0, t, () => { m.box(1.3, 2.2, 0.06, -1.2, 0.7, 1.83, ink).box(1.3, 2.2, 0.06, 1.2, 0.7, 1.83, ink); for (let i = 0; i < 11; i++) m.ball(0.2, -2.5 + i * 0.5, 4.62, 2.45, white, 1, 8); }); side((s) => m.cyl(0.18, 0.14, 0.35, s * 2.6, 5.4, 2.1, white, 10).ball(0.36, s * 2.6, 6, 2.1, white, 1.15, 14));
});
// Green island with its black and white kerb before the entrance.
{ const [x, z] = [35.0, 9.0], r = 7.5; m.cyl(r, r, 0.3, x, -0.1, z, lawn, 40); kerb(m, Array.from({ length: 41 }, (_, i) => [x + r * cos((i * PI) / 20), z + r * sin((i * PI) / 20)]), KA, KB, 1, 0.28, 0.42, -0.1); }
await m.finish({ edge: 7, reach: 11 });
