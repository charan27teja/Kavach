// Canteen of Sreenidhi Institute (SNIST), beside the entrance drive: one long single-storey range as wide as its roof on the satellite outlines, with
// a sheet roof that has been white on every satellite scene since 2021 and a flat concrete part with water tanks at its north end, as seen in an overhead still. Its
// walls are only glimpsed between trees, so the windows follow the campus's other single-storey sheds.
import { Model, beam, gable, mass, mat, quad, roof, shade, slabs, water, white, win } from "./snist-kit.mjs";
const m = new Model("snist-canteen"), PI = Math.PI, sheet = mat(0xdcdde0, "smooth", 0.3, 0.5, 0.12), wall = mat(0xece9e0, "plaster", 0.3), skylight = mat(0xd9dcd2, "smooth", 0.05, 0.4);
// The range tapers slightly and leans 2 degrees west of the campus grid.
m.at(1.6, 0, 0.6, -0.035, () => {
  mass(m, quad(-6, -35, 6, -29), 4.6, wall, { up: 0.6, top: roof }); for (const x of [-3.8, -1.4]) water(m, x, 4, -32.4, 0.95, 1.7); m.box(3, 1.9, 2.6, 3.2, 4, -32.2, wall);
  m.box(10.6, 4.8, 65.3, 0, -1, 3.65, wall).box(12, 0.8, 66.6, 0, -0.7, 3.65, slabs); gable(m, -5.3, -29, 5.3, 36.3, 3.8, 1.9, sheet, wall, 0.7);
  for (const s of [-1, 1]) m.at(s * 5.3, 0, 3.65, (s * PI) / 2, () => m.row(16, 4.1, (x, i) => { if (i % 5 === 2) m.box(1.8, 2.4, 0.1, x, 0.1, 0.03, shade); else win(m, x, 1.3, 1.9, 1.35, { glass: shade, bars: 3, sill: 0.15 }); }));
  m.at(0, 0, -35, PI, () => { m.box(3, 2.6, 0.1, 0, 0.1, 0.03, shade); for (const x of [-4, 4]) win(m, x, 1.2, 2.4, 1.5, { glass: shade, bars: 3 }); });
  // Pale sheets let into the roof, which show as rooflights in a photograph of the hall inside.
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = -23 + i * 11; beam(m, [s * 3.9, 4.54, z], [s * 1.7, 5.32, z], 1.05, 0.05, [0, 1, 0], skylight); }
  // Lean-to on the side of the drive.
  for (let i = 0; i < 12; i++) m.box(0.12, 2.7, 0.12, -7.3, 0, -20 + i * 4.6, wall); beam(m, [-6.3, 3.05, -22], [-6.3, 3.05, 32.6], 2.3, 0.08, [-0.2, 1, 0], sheet); m.box(2.1, 0.75, 54.6, -6.3, -0.6, 5.3, slabs);
});
await m.finish({ edge: 6, reach: 6 });
