// Event hall on the former lawn west of the administrative block of Sreenidhi Institute (SNIST). Every satellite scene since
// spring 2026 shows a plain white roof here, about 27 by 40 m, and a film of the 2026 orientation day shows a hall lined in
// white cloth under a steel frame. That this is the hall in the film, and its shape outside, are assumptions.
import { Model, beam, mat, steel, white } from "./snist-kit.mjs";
const m = new Model("snist-hall"), cloth = mat(0xf6f5f1, "smooth", 0.05, 0.6), side = mat(0xeceae3, "smooth", 0.08, 0.65), base = mat(0xc9c2b4, "paving", 0.25), clear = mat(0x51606a, "smooth", 0, 0.15, 0.4), PI = Math.PI, W = 25.6, L = 38, E = 4.6, R = 4.4, bays = 8, step = L / bays;
m.box(W + 1.6, 0.8, L + 1.6, 0, -0.65, 0, base);
for (const s of [-1, 1]) {
  for (let i = 0; i < bays; i++) { const z = -L / 2 + (i + 0.5) * step;
    m.box(0.07, E, step - 0.2, s * (W / 2), 0.1, z, i % 3 === 1 ? clear : side); }
  for (let i = 0; i <= bays; i++) { const z = -L / 2 + i * step; m.box(0.18, E, 0.22, s * (W / 2 + 0.02), 0.1, z, steel); beam(m, [s * (W / 2 + 0.2), E + 0.06, z], [0, E + R + 0.06, z], 0.24, 0.1, [s * R, W / 2, 0], white); }
  m.at(0, 0, (s * L) / 2, s > 0 ? 0 : PI, () => {
    m.panel([[-W / 2, 0.1], [W / 2, 0.1], [W / 2, E], [0, E + R - 0.05], [-W / 2, E]], [[[-3, 0.1], [3, 0.1], [3, 3.2], [-3, 3.2]]], 0.08, 0, 0, -0.08, side);
    m.box(5.8, 3.1, 0.06, 0, 0.1, -0.12, clear); for (const x of [-2.9, -1, 1, 2.9]) m.box(0.12, 3.1, 0.14, x, 0.1, 0, white); m.box(6.2, 0.16, 0.16, 0, 3.2, 0.02, white); for (const x of [-8.5, -4.2, 4.2, 8.5]) m.box(0.16, E + R * (1 - Math.abs(x) / (W / 2)) - 0.2, 0.16, x, 0.1, 0.05, steel);
  });
}
// The roof is one tight sheet of white cloth over the frames.
m.panel([[-W / 2 - 0.4, E - 0.16], [0, E + R - 0.02], [W / 2 + 0.4, E - 0.16], [W / 2 + 0.4, E - 0.04], [0, E + R + 0.1], [-W / 2 - 0.4, E - 0.04]], [], L + 0.7, 0, 0, -L / 2 - 0.35, cloth);
// Porch over the south doors, and the cooling units along the west side.
m.box(8, 0.14, 4.4, 0, 3.5, L / 2 + 2.2, cloth); for (const x of [-3.8, 3.8]) m.box(0.14, 3.6, 0.14, x, -0.1, L / 2 + 4.2, steel); for (let i = 0; i < 4; i++) m.box(1.1, 1.5, 2, -W / 2 - 1.5, 0.05, -12 + i * 8, side).box(0.05, 1, 1.4, -W / 2 - 2.07, 0.3, -12 + i * 8, clear);
await m.finish({ edge: 5, reach: 6 });
