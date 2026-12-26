// Cyber Towers, 1998. Two terracotta wings on a circle, wrapped in a white lattice, with a bowed glass wall in the
// gap between them on each side. Plan from the mapped outline: the gaps are 40 degrees wide and 18 m deep, and face
// north-east (the junction, +X here) and south-west. The hall between the wings lies under a round metal roof with four
// oval stair towers. Roof, terrace and gardens are measured from drone stills of 2020 and 2025 with fitted cameras
// (tmp/lm/w, rays from two sides miss each other by less than half a metre); the south-west corner lies in shadow there.
import * as T from "three";
import { Model, PI, cos, mat, seeded, sin, steel } from "./kit.mjs";
import { beam, letters } from "./hitec/parts.mjs";
const clay = mat(0xd7b096, "stucco", 0.18), clayDark = mat(0xc9a287, "stucco", 0.24), white = mat(0xe4e3dd, "smooth", 0.16, 0.6), ringWhite = mat(0xdcdbd4, "concrete", 0.22), pane = mat(0x33424e, "smooth", 0, 0.14, 0.4), sash = mat(0xb9bdbd, "smooth", 0, 0.45, 0.3),
  teal = mat(0x86bdb6, "smooth", 0, 0.08, 0.42), tealFrame = mat(0x3b5658, "smooth", 0, 0.4, 0.4), header = mat(0xdfe2e4, "smooth", 0.05, 0.4, 0.25), ink = mat(0x3a3d42, "smooth", 0, 0.5), green = mat(0x3d5a44, "smooth", 0, 0.5),
  roof = mat(0xb3aea4, "concrete", 0.6), shop = mat(0xe6e4de, "plaster", 0.2), shade = mat(0x2b2f33, "smooth", 0, 0.5), paving = mat(0xa9a297, "paving", 0.35), dishWhite = mat(0xeeeeea, "smooth", 0, 0.5);
const cream = mat(0xe3ddd0, "paving", 0.1), tile = mat(0x6b4030, "paving", 0.1), rose = mat(0x8c6a62, "paving", 0.4), stone = mat(0xbfae95, "concrete", 0.3), zinc = mat(0x8f9896, "concrete", 0.25), seam = mat(0xb4bcba, "smooth", 0, 0.5, 0.2), plaster = mat(0xe4e2dc, "plaster", 0.3),
  deck = mat(0xcfc7b9, "concrete", 0.6), oldDeck = mat(0xaa9f8e, "concrete", 0.7), rust = mat(0x8a4433, "concrete", 0.7), lawn = mat(0x70804f, "grass", 0.3, 0.95), hedge = mat(0x7d9440, "grass", 0.1, 0.9), bed = mat(0x35532a, "grass", 0.2), vault = mat(0xa3a7a4, "smooth", 0.05, 0.3, 0.1), iron = mat(0x232426, "smooth", 0, 0.5, 0.3), globe = mat(0xf2efe6, "smooth", 0, 0.3), gravel = mat(0x8d877d, "dirt", 0.4), clayPot = mat(0x9b4a34, "smooth", 0, 0.7);
const m = new Model("cyber");
/** Height of the terrace above the drives round it. */
const LIFT = 1.1;
// Radii of the wall, the lattice and the crowning ring, and the half-angle of each gap.
const R = 43.8, NET = 45.1, RING = 46.8, INNER = 30, GAP = 0.3456, H = 3.6, FOOT = 5, TOP = 42.1, CROWN = 45;
const span = PI - 2 * GAP, plain = 3 / R, bay = (span - 3 * plain) / 32;
/** Angle of bay line k of 32, skipping the plain strip halfway round. */
const angle = (k, panel) => GAP + plain + panel * (16 * bay + plain) + k * bay;
const at = (r, a, y, s) => [r * cos(a), y, -s * r * sin(a)];
const facing = (a, s, fn) => m.at(R * cos(a), 0, -s * R * sin(a), s * a + PI / 2, fn);
const arc = (r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [r * cos(t), r * sin(t)]; });

m.at(0, LIFT, 0, 0, () => {
for (const s of [-1, 1]) {
  const flip = (ring) => ring.map(([x, z]) => [x, -s * z]);
  // Wing body, roof and the recessed ground storey.
  const plan = (a, b, q = 0) => flip([...arc(b, GAP + q, PI - GAP - q, 40), ...arc(a, PI - GAP - q, GAP + q, 24)]);
  m.slab(plan(8, R - 0.75), [], 4.3, TOP - 4.3, clayDark).slab(plan(8, R), [], 4.15, 0.6, clay).slab(plan(9, R - 0.6), [], TOP, 0.06, deck);
  m.slab(plan(9, R - 4, 0.03), [], 0, 4.2, shop);
  for (let k = 0; k < 24; k++) { const a = GAP + 0.05 + ((span - 0.1) * k) / 23; m.cyl(0.42, 0.42, 4.3, ...at(R - 1.1, a, 0, s), shop, 14); if (k % 3 === 1) m.at(...at(R - 4, a, 0, s), s * a + PI / 2, () => m.box(5.6, 3, 0.1, 0, 0.3, 0.02, shade)); }
  // Ten office storeys: strip windows between stone spandrels.
  for (const p of [0, 1]) for (let k = 0; k < 16; k++) facing(angle(k + 0.5, p), s, () => {
    const w = 2 * R * sin(bay / 2);
    for (let f = 0; f <= 10; f++) {
      const y0 = f ? FOOT + (f - 0.5) * H + 0.68 : 4.15, y1 = f < 10 ? FOOT + (f + 0.5) * H - 0.68 : TOP;
      m.box(w + 0.04, y1 - y0, 0.75, 0, y0, -0.375, clay);
      if (f < 10) { m.box(w, 1.36, 0.08, 0, y1, -0.42, pane); m.box(0.42, 1.36, 0.7, -w / 2, y1, -0.4, clay); for (const x of [-0.62, 0.21, 1.02]) m.box(0.07, 1.36, 0.12, x, y1, -0.36, sash); m.box(w, 0.07, 0.12, 0, y1 + 0.02, -0.36, sash); }
    }
  });
  // Plain stone at both ends and halfway round, with the name running down the ends.
  for (const [a, w] of [[GAP + plain / 2, 1], [PI / 2, 1], [PI - GAP - plain / 2, 1]]) facing(a, s, () => {
    m.box(3.06 * w, TOP - 4.15, 0.78, 0, 4.15, -0.38, clay);
    if (a !== PI / 2) letters(m, "CYBER TOWERS", 0.78, 0, 33.6, 0.01, green, { down: true, bold: 0.15, step: 1.1 });
    else m.cyl(0.09, 0.09, TOP - 4.2, 0.5, 4.2, 0.1, sash, 8);
  });
  // White lattice: nodes on every floor line, two bays apart, each held off the wall by a stub.
  const y = (j) => FOOT + j * H;
  for (const p of [0, 1]) for (let j = 0; j <= 10; j++) for (let k = 0; k <= 16; k++) {
    const a = angle(k, p), out = [cos(a), 0, -s * sin(a)];
    if ((j + k) % 2) continue;
    beam(m, at(R - 0.1, a, y(j), s), at(NET + 0.1, a, y(j), s), 0.5, 0.5, [0, 1, 0], white);
    m.at(...at(NET, a, y(j) - 0.4, s), s * a + PI / 2, () => m.box(0.72, 0.8, 0.62, 0, 0, 0, white));
    if (j < 10) for (const d of [-1, 1]) if (k + d >= 0 && k + d <= 16) beam(m, at(NET, a, y(j), s), at(NET, angle(k + d, p), y(j + 1), s), 0.34, 0.42, out, white);
  }
  // Coping and the open crown: posts on the wall, a beam over them, spokes and a deep outer rim.
  const curve = (r0, r1, y0, h, material, q = 0) => m.slab(flip([...arc(r1, GAP - q, PI - GAP + q, 56), ...arc(r0, PI - GAP + q, GAP - q, 56)]), [], y0, h, material);
  curve(R - 0.7, R + 0.35, TOP, 0.32, clay); curve(R - 0.55, R - 0.05, 44, 0.55, ringWhite); curve(RING - 0.4, RING, 44, 1, ringWhite, 0.01);
  for (let k = 0; k <= 34; k++) {
    const a = GAP + 0.012 + ((span - 0.024) * k) / 34;
    beam(m, at(R - 0.5, a, 44.32, s), at(RING - 0.2, a, 44.42, s), 0.3, 0.55, [0, 1, 0], ringWhite);
    m.at(...at(R - 0.3, a, TOP + 0.3, s), s * a, () => m.box(0.34, 1.7, 0.34, 0, 0, 0, ringWhite));
  }
  // Cable trays and air conditioners run outwards over the roof, and aerials stand along the rim.
  for (let k = 0; k < 11; k++) {
    const a = 0.5 + k * 0.215;
    m.at(...at(34, a, TOP + 0.06, s), s * a, () => m.box(16, 0.16, 0.34, 0, 0, 0, shade));
    for (let i = 0; i < 9; i++) { const q = seeded(k * 31 + i * 7 + s); if (q < (k % 3 ? 0.3 : 0.8)) m.at(...at(28 + i * 1.35 + q, a + (q < 0.25 ? 0.035 : 0.05), TOP + 0.06, s), s * a + q, () => m.box(0.55 + q, 0.5 + q * 0.7, 0.6 + q * 0.7, 0, 0, 0, q > 0.4 ? stone : gravel)); }
    m.rod(at(R - 1.4, a + 0.09, TOP, s), at(R - 1.4, a + 0.09, TOP + 3.4 + (k % 4) * 0.9, s), 0.06, steel, 5);
    if (k % 3 === 0) m.at(...at(R - 1.4, a + 0.09, TOP + 2.6, s), s * a, () => { m.box(0.16, 1.7, 0.3, 0.2, 0, 0, white); m.box(0.16, 1.7, 0.3, -0.1, 0, 0.35, white); });
  }
  // Radial end walls, taller than the roof, each with a slit window on every floor.
  for (const e of [0, 1]) {
    const a = e ? PI - GAP : GAP, dir = [cos(a), -s * sin(a)], turn = s * a, side = s * (e ? 1 : -1), mid = (R + 24) / 2;
    m.at(dir[0] * mid, 0, dir[1] * mid, turn, () => {
      m.box(R - 24, CROWN - 0.1, 0.8, 0, 0.1, -side * 0.42, clay);
      for (let f = 0; f < 10; f++) m.box(0.34, 2, 0.06, (R - 24) / 2 - 1.9, FOOT + (f + 0.5) * H - 1, side * 0.02, shade);
    });
  }
}
// The lattice mast, the big dish on its post and the shed with the rusty roof stand on the north wing, the cabins on the south one.
m.at(-38, TOP, -17.4, 0, () => { const c = (k, y) => { const w = 0.95 - 0.045 * y; return [w * (k & 1 ? 1 : -1), y, w * (k & 2 ? 1 : -1)]; }; for (const [p, q] of [[0, 1], [1, 3], [3, 2], [2, 0]]) for (let y = 0; y < 10; y += 1.25) { m.rod(c(p, y), c(q, y + 1.25), 0.035, steel, 4); m.rod(c(p, y), c(p, y + 1.25), 0.06, steel, 4); m.rod(c(p, y + 1.25), c(q, y + 1.25), 0.035, steel, 4); } m.box(1.5, 0.1, 1.5, 0, 10, 0, steel); });
m.at(-27.6, TOP, -26.6, 0.8, () => { m.cyl(0.5, 0.4, 7, 0, 0, 0, white, 12); for (const x of [-1.6, 1.6]) m.rod([x, 0, 1.8], [0, 5.6, 0], 0.1, white, 5); m.turn([[0.2, 7], [2.4, 7.35], [4, 8.2], [4.7, 9], [4.6, 9.05], [3.9, 8.34], [2.3, 7.5], [0.2, 7.15]], dishWhite, { seg: 40 }); for (let k = 0; k < 3; k++) m.rod([3.6 * cos(k * 2.1), 8.2, 3.6 * sin(k * 2.1)], [0, 11.2, 0], 0.06, sash, 4); m.cyl(0.3, 0.3, 0.5, 0, 11, 0, white, 10); });
m.at(-18.8, TOP, -22, 0.72, () => { m.box(8.4, 3, 4.6, 0, 0, 0, plaster); m.box(8.8, 0.22, 5, 0, 3, 0, rust); });
for (const [x, z, t] of [[7.6, 31.4, 0.2], [-10.4, 33.6, 0.1], [-29.4, 26.6, 0.7]]) m.at(x, TOP, z, t, () => { m.box(3.4, 2.6, 2.6, 0, 0, 0, plaster); m.box(3.6, 0.12, 2.8, 0, 2.6, 0, sash); });
for (const [x, z] of [[24.6, -26.4], [-16, 38.4], [30.6, 13.6]]) m.at(x, TOP, z, 0.6, () => { m.cyl(0.12, 0.12, 1.4, 0, 0, 0, sash, 8); m.turn([[0.05, 1.4], [0.7, 1.55], [1.15, 1.95], [1.1, 2], [0.65, 1.66], [0.05, 1.5]], dishWhite, { seg: 20 }); });
// Round metal roof over the hall: a low cone with standing seams, a gutter round it and a flat cap in the middle.
m.turn([[24.9, 0], [24.9, 1.15], [24.4, 1.15], [24.4, 0.75], [24.1, 0.75], [24, 1.25], [14, 2.75], [7.2, 3.6], [7.1, 3.75], [3.3, 4.2]], zinc, { seg: 72, y: TOP, crisp: true });
m.cyl(3.25, 3, 0.55, 0, TOP + 4.05, 0, zinc, 40).cyl(3, 0.2, 0.3, 0, TOP + 4.6, 0, zinc, 40);
m.ring(72, (i) => m.rod([24, TOP + 1.3, 0], [i % 2 ? 14 : 7.2, TOP + (i % 2 ? 2.8 : 3.66), 0], 0.05, seam, 4));
m.ring(24, () => m.box(0.55, 0.2, 0.9, 7.15, TOP + 3.6, 0, shade));
// Four oval stair towers rise through it, each with a white machine room on its outer side.
for (const e of [1, -1]) for (const s of [1, -1]) m.at(10.3 * e, TOP, 9.9 * s, -e * s * 2.09, () => {
  const oval = (a, b) => Array.from({ length: 36 }, (_, i) => [a * cos((i * PI) / 18), b * sin((i * PI) / 18)]);
  m.slab(oval(7.8, 4.7), [], 0.4, 2.9, oldDeck);
  m.slab(oval(7.9, 4.8), [oval(7.6, 4.5)], 0.4, 3.9, plaster);
  m.cyl(0.18, 0.18, 1.8, e * s * 5.6, 3.3, 0.8, iron, 8); m.cyl(0.18, 0.18, 1.8, e * s * 5.1, 3.3, 1.3, iron, 8);
});
for (const e of [1, -1]) for (const s of [1, -1]) m.at(14.9 * e, TOP, 15.2 * s, Math.atan2(-s * 1.04, e), () => {
  // Drawn with the outer side towards +X.
  const plan = [[-2.4, -6.5], [2.1, -6], [2.7, -3], [2.9, 0], [2.7, 3], [2.1, 6], [-2.4, 6.5], [-1.9, 3], [-1.8, 0], [-1.9, -3]];
  m.slab(plan, [], 0.2, 3.4, plaster); m.slab(plan.map(([x, z]) => [x * 1.05, z * 1.03]), [], 3.6, 0.18, white);
  m.box(1, 0.9, 2.2, -1.4, 3.7, 1.6, plaster); m.box(0.08, 2, 0.9, 2.55, 0.2, -4.4, shade);
  for (let i = 0; i < 4; i++) m.box(0.45, 0.85, 1, 3.4, 0.5, 0.4 + i * 1.25, white);
});
for (const [a, h] of [[0.9, 5], [1.45, 4], [2, 6], [-0.8, 4.5], [-1.7, 5.5], [-2.3, 4]]) m.rod([(R - 1.6) * cos(a), TOP, -(R - 1.6) * sin(a)], [(R - 1.6) * cos(a), TOP + h, -(R - 1.6) * sin(a)], 0.07, steel, 5);
// The hall between the wings, and on both sides a bowed glass wall set far back under a white metal header with the name.
const TIP = 24.8 / cos(GAP);
m.slab([...arc(TIP, -GAP, GAP, 1), [0, 24], ...arc(TIP, PI - GAP, PI + GAP, 1), [0, -24]], [], TOP - 1.2, 1.22, roof);
for (const e of [1, -1]) m.at(0, 0, 0, e > 0 ? 0 : PI, () => {
  const half = 7.1, bow = 1.9, x0 = 25.1, r = (half * half + bow * bow) / (2 * bow), cx = x0 + bow - r, sweep = Math.asin(half / r), n = 12, side = x0 * Math.tan(GAP), top = 41;
  const pts = [[x0, -side], [x0, -half - 0.9], ...Array.from({ length: n + 1 }, (_, i) => { const a = -sweep + (2 * sweep * i) / n; return [cx + r * cos(a), r * sin(a)]; }), [x0, half + 0.9], [x0, side]];
  m.slab([...pts, [x0 - 5, side - 1.8], [x0 - 5, 1.8 - side]], [], 0, top, teal);
  for (const [x, z] of pts) m.box(0.09, top, 0.09, x + 0.03, 0, z, tealFrame);
  for (let f = 0; f <= 22; f++) for (let i = 0; i < pts.length - 1; i++) beam(m, [pts[i][0], 0.2 + (f * (top - 0.3)) / 22, pts[i][1]], [pts[i + 1][0], 0.2 + (f * (top - 0.3)) / 22, pts[i + 1][1]], 0.07, 0.08, [0, 1, 0], tealFrame);
  // Door with a small dark porch.
  m.box(2.2, 0.3, 4.4, 27.9, 3, 0, shade); for (const z of [-2, 2]) m.box(0.2, 3, 0.2, 28.7, 0, z, shade); m.box(0.12, 2.7, 3.4, 27.05, 0, 0, shade);
  const w = 2 * 29.1 * Math.tan(GAP) - 0.3;
  m.box(4.6, 5.4, w, 26.8, 40.1, 0, header); for (let i = 1; i < 16; i++) m.box(0.04, 5.4, 0.05, 29.11, 40.1, -w / 2 + (i * w) / 16, sash);
  for (const z of [-1, 1]) m.box(2.6, 1.6, 1.5, 26.4, TOP, z * (w / 2 + 0.5), clayDark);
  m.at(29.12, 0, 0, PI / 2, () => letters(m, "CYBER TOWERS", 1.2, 0, 42.4, 0, ink, { bold: 0.19, step: 0.93 }));
});
});

// ---- Terrace and gardens -----------------------------------------------------------------------------------------------
// A pale terrace carries the building. In the south-west it follows the circle, and a ramp to the basement runs below it.
const round = arc(47.6, 2.24, PI + 0.21, 20), terrace = [[-32, -54.6], [45, -54.6], [52.8, -46], [52.8, -12.6], [53.4, -6], [53.6, 0], [53.4, 6], [52.8, 12.6], [52.8, 49.6], [-18, 49.6], ...round];
m.slab(terrace, [], 0, LIFT - 0.06, stone).slab(terrace.map(([x, z]) => [x * 0.994, z * 0.994]), [], LIFT - 0.06, 0.06, cream);
const top = LIFT + 0.01;
m.slab([...arc(47.4, 0.36, PI - 0.36, 40), ...arc(43.4, PI - 0.36, 0.36, 40)], [], LIFT - 0.02, 0.035, rose).slab([...arc(47.4, -0.36, 0.36 - PI, 40), ...arc(43.4, 0.36 - PI, -0.36, 40)], [], LIFT - 0.02, 0.035, rose);
// Coping along the edge.
terrace.forEach((p, i) => { const q = terrace[(i + 1) % terrace.length]; beam(m, [p[0], LIFT + 0.12, p[1]], [q[0], LIFT + 0.12, q[1]], 0.45, 0.24, [0, 1, 0], stone); });
// Courts in both gaps: four rows of diamonds, each of four tiles, between brown lines.
for (const e of [1, -1]) for (const [row, z] of [[0, -5.9], [1, -2.05], [2, 2.05], [3, 5.9]]) {
  for (let i = 0; i < 9; i++) { const x = 29.4 + i * 2.62 + (row % 3 ? 0.2 : 0); if (e < 0 && x > 45.6) continue; for (const [a, b] of [[0.62, 0], [-0.62, 0], [0, 0.62], [0, -0.62]]) m.box(0.78, 0.03, 0.78, e * (x + a), top, z + b, tile, PI / 4); }
  if (row < 3) m.box(e > 0 ? 24.5 : 18.6, 0.03, row === 1 ? 0.3 : 0.16, e * (e > 0 ? 40.6 : 37.6), top, [-7.8, 0, 7.8][row], tile);
}
/** A round of clipped plants, and a hedge along a line. */
const pot = (x, z) => { m.cyl(0.2, 0.26, 0.4, x, LIFT, z, clayPot, 8); m.ball(0.34, x, LIFT + 0.62, z, hedge, 1, 8); };
const crown = (x, z, r) => { m.turn([[r - 0.75, 0], [r - 0.7, 0.42], [r - 0.35, 0.55], [r, 0.4], [r + 0.03, 0]], hedge, { seg: 26, x, y: LIFT, z }); m.cyl(r - 0.7, r - 0.7, 0.25, x, LIFT, z, bed, 24); };
const clip = (a, b, w = 0.9, h = 0.5) => beam(m, [a[0], LIFT + h / 2, a[1]], [b[0], LIFT + h / 2, b[1]], w, h, [0, 1, 0], hedge);
for (const s of [-1, 1]) for (let i = 0; i < 13; i++) pot(29.6 + i * 1.15, s * (8.5 + i * 0.5));
const gardens = [
  { ring: [[27, -50], [50, -50], [50, -28], [38.2, -28], ...arc(47.6, -0.72, -0.9, 6)], rounds: [[39.2, -40, 2.2]] },
  { ring: [[50, 23], [50, 45.4], [27, 45.4], [27, 39.4], ...arc(47.6, 0.93, 0.55, 8), [41.6, 23]], rounds: [[43, 29.4, 3.1], [40.2, 36.2, 2.4], [33.6, 39.4, 3.2]] },
  { ring: [[-30.4, -53.2], [-21.4, -53.2], [-21.4, -48.4], [-30.4, -48.4]], rounds: [] },
];
for (const { ring, rounds } of gardens) {
  m.slab(ring.map(([x, z]) => { const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]), k = 1 + 0.5 / Math.hypot(x - c[0], z - c[1]); return [c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k]; }), [], LIFT - 0.02, 0.05, rose);
  m.slab(ring, [], LIFT, 0.12, lawn);
  ring.forEach((p, i) => clip(p, ring[(i + 1) % ring.length]));
  for (const [x, z] of ring) if (ring.length < 5 || Math.hypot(x, z) > 50) m.ball(0.75, x, LIFT + 0.5, z, hedge, 0.8, 10);
  for (const r of rounds) crown(...r);
}
// Two walks under arched glass roofs on posts lead from the drive up to the wings.
for (const s of [-1, 1]) {
  const way = [[36.4, LIFT, s * 23], [40.6, LIFT, s * 20.8], [44.6, LIFT, s * 16.8], [48.6, LIFT, s * 13.8], [52.4, LIFT * 0.75, s * 13], [56.6, 0, s * 13]], line = new T.CatmullRomCurve3(way.map((p) => new T.Vector3(...p))), n = 24, k = 8, pos = [];
  // A point of the roof: i along the walk, j round the arch, 3.6 m wide with its eaves 2.4 m above the floor.
  const at = (i, j, r = 1) => { const p = line.getPoint(i / n), t = line.getTangent(i / n), l = Math.hypot(t.x, t.z), a = (j * PI) / k; return [p.x - (t.z / l) * 1.8 * r * cos(a), p.y + 2.4 + 1.2 * r * sin(a), p.z + (t.x / l) * 1.8 * r * cos(a)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) for (const [r, o] of [[1, [0, 1, 2, 2, 1, 3]], [0.96, [0, 2, 1, 1, 2, 3]]]) { const q = [at(i, j, r), at(i + 1, j, r), at(i, j + 1, r), at(i + 1, j + 1, r)]; for (const c of o) pos.push(...q[c]); }
  m.add(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)), vault);
  for (let i = 0; i <= n; i++) for (let j = 0; j < k; j++) m.rod(at(i, j, 1.02), at(i, j + 1, 1.02), 0.045, sash, 4);
  for (const j of [0, k]) for (let i = 0; i < n; i++) { m.rod(at(i, j), at(i + 1, j), 0.07, iron, 4); if (i % 3 === 0) { const p = at(i, j); m.rod([p[0], p[1] - 2.6, p[2]], p, 0.055, iron, 5); } }
  for (let i = 0; i < 5; i++) m.box(0.42, 0.18 * (i + 1), 3.2, 56.6 - i * 0.42, 0, s * 13, stone);
}
/** Black post with two globes. */
const lamp = (x, z, y = 0, turn = 0) => m.at(x, y, z, turn, () => { m.cyl(0.13, 0.08, 4.4, 0, 0, 0, iron, 8); m.box(1, 0.1, 0.1, 0, 4.1, 0, iron); for (const q of [-0.45, 0.45]) { m.cyl(0.1, 0.16, 0.3, q, 4.2, 0, iron, 8); m.ball(0.24, q, 4.66, 0, globe, 0.9, 12); } });
for (const x of [54.6]) for (const z of [-24, -34, 18, 26, 34, 42]) lamp(x, z, 0, PI / 2);
for (let x = -24; x < 44; x += 13.5) lamp(x, -57.4);
// Beds of gravel with a kerb below the terrace on the front and the north side.
m.slab([[53.2, 15], [55.6, 15], [55.6, 49.6], [53.2, 49.6]], [], 0, 0.14, gravel).slab([[53.2, -26], [55.6, -26], [55.6, -15], [53.2, -15]], [], 0, 0.14, gravel).slab([[-32, -57.6], [43, -57.6], [43, -55], [-32, -55]], [], 0, 0.14, gravel);
for (const [x, z, w, d] of [[55.75, 32.3, 0.25, 34.6], [55.75, -20.5, 0.25, 11], [5.5, -57.8, 75, 0.25]]) m.box(w, 0.3, d, x, 0, z, stone);
// Gatekeeper's house on the north drive.
m.at(-11.2, 0, -74.2, 0, () => { m.box(9.6, 3.6, 7, 0, 0, 0, plaster); m.box(10.4, 0.4, 7.8, 0, 3.6, 0, white); for (const x of [-3, 0, 3]) m.box(1.8, 1.3, 0.08, x, 1.3, 3.5, shade); m.box(0.08, 1.3, 4, 4.8, 1.3, 0, shade); });
// Low wall along the ring drive in the south-west.
const edge = [[-42, 37.6], [-55, 8], [-68, -19], [-46, -43], [-33, -56]];
edge.slice(1).forEach((q, i) => { const p = edge[i]; beam(m, [p[0], 0.45, p[1]], [q[0], 0.45, q[1]], 0.3, 0.9, [0, 1, 0], stone); beam(m, [p[0], 0.95, p[1]], [q[0], 0.95, q[1]], 0.45, 0.12, [0, 1, 0], cream); });
for (const e of [[-60, -10.4]]) beam(m, [-47.4, 0.6, -10.4], [e[0], 0.6, e[1]], 0.3, 1.2, [0, 1, 0], stone);
await m.finish({ edge: 5, reach: 7 });
