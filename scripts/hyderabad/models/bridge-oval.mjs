// The Oval Office of iLabs beside the Durgam Cheruvu Bridge: a glass egg on a terrace above the lake road. Centre and
// core from the map, size and height from a drone still of the bridge with a fitted camera and from photographs across
// the lake (Commons). The origin is the terrace. X runs east, the long axis north.
import { Model, PI, cos, mat, sin } from "./kit.mjs";
const glass = mat(0x6a9c97, "smooth", 0, 0.16, 0.25), frame = mat(0xa3c2ba, "smooth", 0, 0.45, 0.1), dark = mat(0x2f5a5b, "smooth", 0, 0.2, 0.35), white = mat(0xe9e8e2, "smooth", 0.05, 0.45), wall = mat(0xdedcd4, "plaster", 0.35), floor = mat(0xc3beb3, "paving", 0.3), shade = mat(0x33352f, "concrete", 0.5), cloth = mat(0xf1efe8, "smooth", 0, 0.7);
const m = new Model("bridge-oval");
const A = 12.4, B = 23;
/** Outline of the egg: share of the widest ring, height. */
const RINGS = [[0.985, 0.4], [1, 2.6], [0.975, 5], [0.92, 7.4], [0.835, 9.7], [0.72, 11.8], [0.57, 13.6], [0.4, 14.9]];
m.at(0, 0, 0, 0, () => m.turn(RINGS, glass, { seg: 72 }).turn([[0.4, 14.9], [0.22, 15.6], [0.001, 15.9]], white, { seg: 60 }).turn([[1.02, -3], [1.02, 0.4], [0.985, 0.42]], wall, { seg: 72 }), [A, 1, B]);
const N = 40, at = (j, i, out = 0.05) => { const [r, y] = RINGS[j], a = ((i + (j % 2) / 2) * 2 * PI) / N; return [(A * r + out) * sin(a), y, (B * r + out) * cos(a)]; };
for (let j = 0; j < RINGS.length; j++) for (let i = 0; i < N; i++) {
  m.rod(at(j, i), at(j, i + 1), j ? 0.075 : 0.16, frame, 4);
  if (j + 1 < RINGS.length) { m.rod(at(j, i), at(j + 1, j % 2 ? i : i), j < 2 ? 0.13 : 0.07, frame, 4); m.rod(at(j, i), at(j + 1, j % 2 ? i + 1 : i - 1), j < 2 ? 0.13 : 0.07, frame, 4); }
}
// Floors show through the glass as darker bands, and a white grid closes the top.
for (const [r, y] of [[1.004, 3.4], [0.966, 7]]) m.at(0, y, 0, 0, () => m.turn([[r, 0], [r - 0.002, 0.5]], dark, { seg: 72 }), [A, 1, B]);
for (let i = 0; i < 30; i++) { const a = (i * 2 * PI) / 30, p = (r, y) => [A * r * sin(a), y, B * r * cos(a)]; m.rod(p(0.46, 14.6), p(0.2, 15.9), 0.07, dark, 4); }
// Terrace on columns: the ground falls away towards the lake.
const plan = [[-16, 22], [-8, 30], [6, 30], [18, 21], [21, 2], [20, -20], [15, -40], [4, -56], [-13, -68], [-26, -60], [-18, -48], [-14, -34], [-18, -18], [-20, 2]];
m.slab(plan, [], -0.55, 0.6, wall).slab(plan.map(([x, z]) => [x * 0.985, z * 0.985]), [], 0.05, 0.03, floor);
m.slab(plan.map(([x, z]) => [x * 0.9, z * 0.92]), [], -7, 6.4, shade);
m.walls(plan, (l) => { m.box(l, 0.8, 0.2, 0, 0.05, -0.1, white); m.box(l, 0.5, 0.3, 0, -3.9, -0.15, wall); const n = Math.max(1, Math.round(l / 6)); m.row(n, l / n, (x) => m.box(0.5, 6.6, 0.5, x, -7, -0.5, wall)); });
// Three white sails over the way in.
for (const [x, z] of [[8, -30], [5.4, -36], [2.6, -42]]) m.at(x, 0, z, 0.45, () => { for (const q of [-2.2, 2.2]) m.cyl(0.09, 0.09, 3.2, q, 0, 0, white, 8); m.cyl(2.9, 0.12, 1.5, 0, 2.9, 0, cloth, 4); });
await m.finish({ edge: 2.6, reach: 8, ground: -4 });
