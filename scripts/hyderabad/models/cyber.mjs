// Cyber Towers, 1998. Two terracotta wings on a circle, wrapped in a white lattice, with a bowed glass wall in the
// gap between them on each side. Plan from the mapped outline: the gaps are 40 degrees wide and 14 m deep, and face
// north-east (the junction, +X here) and south-west.
import { Model, PI, cos, mat, sin, steel } from "./kit.mjs";
import { beam, letters } from "./hitec/parts.mjs";
const clay = mat(0xd3a27f, "stucco", 0.14), clayDark = mat(0xc79672, "stucco", 0.2), white = mat(0xe4e3dd, "smooth", 0.16, 0.6), ringWhite = mat(0xdcdbd4, "concrete", 0.22), pane = mat(0x33424e, "smooth", 0, 0.14, 0.4), sash = mat(0xb9bdbd, "smooth", 0, 0.45, 0.3),
  teal = mat(0x86bdb6, "smooth", 0, 0.08, 0.42), tealFrame = mat(0x3b5658, "smooth", 0, 0.4, 0.4), header = mat(0xdfe2e4, "smooth", 0.05, 0.4, 0.25), ink = mat(0x3a3d42, "smooth", 0, 0.5), green = mat(0x3d5a44, "smooth", 0, 0.5),
  roof = mat(0xb3aea4, "concrete", 0.6), shop = mat(0xe6e4de, "plaster", 0.2), shade = mat(0x2b2f33, "smooth", 0, 0.5), paving = mat(0xa9a297, "paving", 0.35), dishWhite = mat(0xeeeeea, "smooth", 0, 0.5);
const m = new Model("cyber");
// Radii of the wall, the lattice and the crowning ring, and the half-angle of each gap.
const R = 43.8, NET = 45.1, RING = 46.8, INNER = 30, GAP = 0.3456, H = 3.6, FOOT = 5, TOP = 42.1, CROWN = 45;
const span = PI - 2 * GAP, plain = 3 / R, bay = (span - 3 * plain) / 32;
/** Angle of bay line k of 32, skipping the plain strip halfway round. */
const angle = (k, panel) => GAP + plain + panel * (16 * bay + plain) + k * bay;
const at = (r, a, y, s) => [r * cos(a), y, -s * r * sin(a)];
const facing = (a, s, fn) => m.at(R * cos(a), 0, -s * R * sin(a), s * a + PI / 2, fn);
const arc = (r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [r * cos(t), r * sin(t)]; });

for (const s of [-1, 1]) {
  const flip = (ring) => ring.map(([x, z]) => [x, -s * z]);
  // Wing body, roof and the recessed ground storey.
  const plan = (a, b, q = 0) => flip([...arc(b, GAP + q, PI - GAP - q, 40), ...arc(a, PI - GAP - q, GAP + q, 24)]);
  m.slab(plan(8, R - 0.75), [], 4.3, TOP - 4.3, clayDark).slab(plan(8, R), [], 4.15, 0.6, clay).slab(plan(9, R - 0.6), [], TOP, 0.06, roof);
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
    if (a !== PI / 2) letters(m, "CYBER TOWERS", 0.92, 0, 34.4, 0.01, green, { down: true, bold: 0.2, step: 1.02 });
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
  // Rooftop plant and stair heads, set back from the rim.
  for (const [a, w] of [[0.75, 7], [1.3, 5], [1.85, 5], [2.4, 7]]) m.at(...at(27, a, TOP, s), s * a, () => { m.box(6, 3, w, 0, 0, 0, shop); m.box(6.3, 0.2, w + 0.3, 0, 3, 0, roof); });
  for (const a of [1.02, 1.6, 2.15]) m.at(...at(34, a, TOP, s), s * a, () => m.row(3, 2.6, (x) => { m.box(1.7, 1.5, 1.7, 0, 0, x, sash); m.cyl(0.6, 0.6, 0.2, 0, 1.5, x, steel, 12); }));
  // Radial end walls, taller than the roof, each with a slit window on every floor.
  for (const e of [0, 1]) {
    const a = e ? PI - GAP : GAP, dir = [cos(a), -s * sin(a)], turn = s * a, side = s * (e ? 1 : -1), mid = (R + 26) / 2;
    m.at(dir[0] * mid, 0, dir[1] * mid, turn, () => {
      m.box(R - 26, CROWN - 0.1, 0.8, 0, 0.1, -side * 0.42, clay);
      for (let f = 0; f < 10; f++) m.box(0.34, 2, 0.06, (R - 26) / 2 - 1.5, FOOT + (f + 0.5) * H - 1, side * 0.02, shade);
    });
  }
  // Masts beside the junction gap, as seen from the road.
  m.at(...at(R - 2.4, GAP + 0.1, TOP, s), 0, () => { for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]]) m.rod([x, 0, z], [x * 0.5, 9.5, z * 0.5], 0.05, steel, 5); for (let i = 0; i < 9; i++) for (const [p, q] of [[[-0.5, -0.5], [0.5, -0.5]], [[0.5, -0.5], [0, 0.5]], [[0, 0.5], [-0.5, -0.5]]]) m.rod([p[0] * (1 - i * 0.055), i, p[1] * (1 - i * 0.055)], [q[0] * (1 - i * 0.055), i + 1, q[1] * (1 - i * 0.055)], 0.03, steel, 4); });
}
for (const [a, h] of [[0.9, 5], [1.45, 4], [2, 6], [-0.8, 4.5], [-1.7, 5.5], [-2.3, 4]]) m.rod([(R - 1.6) * cos(a), TOP, -(R - 1.6) * sin(a)], [(R - 1.6) * cos(a), TOP + h, -(R - 1.6) * sin(a)], 0.07, steel, 5);
// The satellite dish on the south-east wing.
m.at(33, TOP, 19, 0.6, () => { m.cyl(0.45, 0.35, 2.6, 0, 0, 0, sash, 10); for (const x of [-1, 1]) m.rod([x, 0, 1], [0, 2.4, 0], 0.09, sash, 5); m.turn([[0.1, 2.6], [1.2, 2.85], [2.2, 3.5], [2.7, 4.1], [2.6, 4.1], [2.1, 3.62], [1.1, 3], [0.1, 2.8]], dishWhite, { seg: 28 }); for (let k = 0; k < 3; k++) m.rod([2 * cos(k * 2.1), 3.6, 2 * sin(k * 2.1)], [0, 5, 0], 0.05, sash, 4); });
// Core between the wings, and the bowed glass wall under its header in each gap.
m.slab(arc(31, -GAP, GAP, 8).concat([[-31 * cos(GAP), 31 * sin(GAP)], ...arc(31, PI - GAP, PI + GAP, 8).slice(1)]).map(([x, z]) => [x * 0.9, z * 0.86]), [], TOP - 1.2, 1.32, roof);
for (const e of [1, -1]) m.at(0, 0, 0, e > 0 ? 0 : PI, () => {
  const half = 9.85, bow = 5, x0 = 28.1, r = (half * half + bow * bow) / (2 * bow), cx = x0 + bow - r, sweep = Math.asin(half / r), n = 14, top = e > 0 ? 41.6 : 43.4;
  const p = (i) => { const a = -sweep + (2 * sweep * i) / n; return [cx + r * cos(a), r * sin(a)]; };
  const pts = Array.from({ length: n + 1 }, (_, i) => p(i));
  m.slab([...pts, [x0 - 6, half], [x0 - 6, -half]], [], 0.2, top - 0.2, teal);
  m.slab([...pts, [x0 - 6, half], [x0 - 6, -half]], [], top, 0.35, e > 0 ? roof : header);
  for (const [x, z] of pts) m.box(0.09, top - 0.2, 0.09, x + 0.03, 0.2, z, tealFrame);
  for (let f = 0; f <= 22; f++) for (let i = 0; i < n; i++) beam(m, [pts[i][0], 0.4 + (f * (top - 0.5)) / 22, pts[i][1]], [pts[i + 1][0], 0.4 + (f * (top - 0.5)) / 22, pts[i + 1][1]], 0.07, 0.08, [0, 1, 0], tealFrame);
  // Porch and steps.
  m.box(5, 0.35, 11, x0 + 7, 4.2, 0, header); for (const z of [-4.6, 4.6]) m.cyl(0.24, 0.24, 4.2, x0 + 8.9, 0, z, sash, 12); m.box(7, 0.3, 13, x0 + 7, 0, 0, paving);
  if (e < 0) return;
  // White metal header with the name, on the junction side only.
  const w = 2 * 34.6 * sin(GAP) - 0.2;
  m.box(7.6, 5.2, w, 31, 41, 0, header); for (let i = 1; i < 16; i++) m.box(0.04, 5.2, 0.05, 34.81, 41, -w / 2 + (i * w) / 16, sash);
  m.at(34.82, 0, 0, PI / 2, () => letters(m, "CYBER TOWERS", 1.75, 0, 42.8, 0, ink, { bold: 0.19, step: 0.93 }));
});
// Paved drive around the building.
m.slab(arc(53, 0, 2 * PI, 72).slice(0, -1), [], 0, 0.08, paving);
await m.finish({ edge: 5, reach: 7 });
