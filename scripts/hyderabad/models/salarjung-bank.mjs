// South bank of the Musi below the Salar Jung Museum: the dark stone wall of the river road with its white round-headed stones,
// the pump cabin on it, and on the lower terrace the promenade with iron railing, globe lamps, sewer cones and the concrete
// wall at the water. Placed with the fitted cameras of two photographs (Naya Pul 2016, north bank 2018); metres from the
// museum's point. The spacing of lamps and all but two cones are estimated.
import { Model, arch, boundary, cope, fine, iron, lamp, mat, place, plaster } from "./musi-kit.mjs";
const m = new Model("salarjung-bank"), { up } = place("salarjung"), stone = mat(0x57524c, "masonry", 0.6), chalk = mat(0xe6e3da, "plaster", 0.3), cone = plaster(0xb9b2a4, 0.5), bed = plaster(0x8f887a, 0.6);
const shift = (line, d) => line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + ((b[1] - a[1]) / l) * d, p[1] - ((b[0] - a[0]) / l) * d]; });
const road = [[-215, -12.8], [-148, -37.9], [-67.1, -61.6], [18.4, -100.2], [99.9, -135.3], [140, -159.6]], walk = [[-215, -39.4], [-193.6, -45.8], [-143.4, -69], [-125.8, -75.8], [-53.4, -92.2], [-28.9, -101.3], [-2.1, -115.5], [23.6, -130.2], [50.3, -151.7], [84, -172.7], [125.6, -194.2], [150, -210]];
const line = fine(shift(road, 9), 6), toe = fine(shift(road, 14), 6), brim = fine(shift(road, 5.6), 6);
for (let i = 0; i + 1 < line.length; i++) {
  const [p, q] = [line[i], line[i + 1]], top = Math.max(up(...brim[i]), up(...brim[i + 1])), foot = Math.min(up(...toe[i]), up(...toe[i + 1])) - 1.6, l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  m.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, -Math.atan2(q[1] - p[1], q[0] - p[0]), () => { m.box(l + 0.04, top - foot, 0.9, 0, foot, 0, stone).box(l + 0.04, 0.16, 1.06, 0, top, 0, cope); m.row(6, l / 6, (x) => m.panel(arch(0.8, 0.55, 0.42, "round", 4), [], 0.42, x, top + 0.16, -0.21, chalk)); });
}
// Pump cabin of rubble stone built out from the wall.
{ const x = 47, z = -121.6, y = up(x, z + 4); m.at(x, y, z, 0.41, () => { m.box(7.4, 5, 4.2, 0, -4.8, 0, stone).box(8.4, 0.24, 5, 0, 0.2, 0, cope).box(4.4, 2.5, 3.2, -1, 0.4, 0.4, bed).box(5, 0.18, 3.8, -1, 2.9, 0.4, cope).box(1, 1.8, 0.06, 0.2, 0.4, -1.22, iron); for (const s of [-4, 4]) m.box(0.06, 1, 4.8, s, 0.44, 0, iron); }); }
boundary(m, up, shift(walk, 2.2), { wall: 0, rail: 1.15, gap: 0.3, bars: iron, post: 4, size: 0.14, tall: 1.25, stone: iron, cap: iron });
{ const w = fine(shift(walk, 3), 7); for (let i = 0; i + 1 < w.length; i++) { const [p, q] = [w[i], w[i + 1]], y = Math.min(up(...p), up(...q)); m.box(Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.1, y + 8.4, 0.6, (p[0] + q[0]) / 2, -8.4, (p[1] + q[1]) / 2, bed, -Math.atan2(q[1] - p[1], q[0] - p[0])); } }
fine(shift(walk, -2.4), 16).forEach(([x, z]) => lamp(m, x, up(x, z), z, 3.8, 2, 0.5));
for (const [x, z] of [[88, -166.4], [10, -118.4], [-60, -84], [-128, -68], [-196, -40.4]]) { const y = up(x, z); m.cyl(1.35, 0.62, 2.7, x, y - 0.4, z, cone, 20).cyl(0.72, 0.72, 0.16, x, y + 2.3, z, cope, 20).cyl(0.5, 0.5, 0.05, x, y + 2.44, z, iron, 14); }
await m.finish({ edge: 5, reach: 6, rays: 20, ground: null });
