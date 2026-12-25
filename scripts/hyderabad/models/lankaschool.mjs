// Government High School, Golnaka Lanka (Azampura 1), founded 1950. Flood shelter of September 2025. Three floors, 29.7 m × 9.6 m,
// with a two-storey annex, both from the measured outlines. The register lists eight classrooms and four other rooms, which
// is four bays on each floor. The fronts are typical. Front with the corridor faces +Z, toward the open yard.
import { Model, PI } from "./kit.mjs";
import { block, box4, cream, door, floor, maroon, openings, rooftop, sign, steel, vents, verandah, white } from "./parts/civic.mjs";
const m = new Model("lankaschool"), W = 29.7, D = 9.6, V = 2.1, P = 0.5, F = 3.15, side = (fn) => [-1, 1].forEach(fn);
// Classrooms behind an open corridor.
m.at(0, 0, -V / 2, 0, () => {
  const d = D - V, H = block(m, W, d, { floors: 3, height: F, plinth: P, wall: cream, bay: 3.71 });
  m.at(0, 0, d / 2, 0, () => {
    verandah(m, W, { floors: 3, height: F, plinth: P, deep: V, bay: 3.71, gap: [3, 7] });
    m.box(W, 0.12, V + 0.5, 0, H, V / 2 + 0.2, white).box(W, 0.8, 0.16, 0, H, V + 0.02, cream).box(W + 0.14, 0.09, 0.3, 0, H + 0.8, V + 0.02, white); side((s) => m.box(0.16, 0.8, V, s * (W / 2 - 0.08), H, V / 2, cream));
    for (let f = 0; f < 3; f++) for (let r = 0; r < 4; r++) { const x = -W / 2 + (r + 0.5) * (W / 4), y = P + f * F; door(m, x - 2.3, 1.1, 2.15, y, { steps: false }); openings(m, [x + 0.1, x + 2.2], y + 0.9, 1.35, 1.3, { hood: 0 }); }
    m.at(0, 0, V, 0, () => { m.steps(3.2, 3, P / 3, 0.32, -W / 2 + 3.5 * 3.71, 0, 0, floor).steps(3.2, 3, P / 3, 0.32, W / 2 - 1.85, 0, 0, floor); sign(m, ["GOVERNMENT HIGH SCHOOL", "GOLNAKA LANKA"], 11, 1.5, 0, P + 3 * F - 0.42, 0.14); });
  });
  m.at(0, 0, -d / 2, PI, () => { for (let f = 0; f < 3; f++) openings(m, Array.from({ length: 8 }, (_, i) => (i - 3.5) * 3.71), P + f * F + 0.95, 1.6, 1.35); });
  side((s) => m.at((s * W) / 2, 0, 0, (s * PI) / 2, () => { for (let f = 0; f < 3; f++) vents(m, [-1.9, 1.9], P + f * F + 2.1, 1, 0.5); m.cyl(0.06, 0.06, H, 3.4, 0, 0.1, steel, 8); }));
  rooftop(m, H, { room: [W / 2 - 2.4, -0.4, 4.2, 5.2, 2.6], tanks: [[-10, -1.6], [-7.6, -1.6], [6.5, -1.8]], r: 0.7 });
});
// Annex beside the road, placed as measured.
m.at(8.63, 0, -8.58, 0.0144, () => {
  const H = block(m, 11.4, 7.6, { floors: 2, height: 2.85, plinth: 0.35, wall: white, trim: maroon, parapet: 0.7, bay: 3.7 });
  box4(11.4, 7.6, (l, i) => { const n = i % 2 ? 2 : 3; for (let f = 0; f < 2; f++) { const xs = Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * (l / n)); if (i === 2 && f === 0) { door(m, xs[1], 1.5, 2.1, 0.35); openings(m, [xs[0], xs[2]], 1.2, 1.4, 1.2, { frame: white }); } else openings(m, xs, 0.35 + f * 2.85 + 0.85, 1.4, 1.2, { frame: white }); } }).forEach((f) => f(m));
  rooftop(m, H, { tanks: [[-3.6, 1.6]] });
});
// Flag mast on its stepped base in the yard.
m.box(2, 0.2, 2, 6, -0.1, 12, floor).box(1.3, 0.25, 1.3, 6, 0.1, 12, white).cyl(0.06, 0.035, 8, 6, 0.35, 12, steel, 10).ball(0.09, 6, 8.4, 12, steel, 1, 8);
await m.finish({ edge: 2.5, reach: 5, rays: 24 });
