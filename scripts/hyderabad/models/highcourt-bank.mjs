// South bank of the Musi below the High Court: the dark stone wall that carries the river road, its plastered parapet, and on
// the terrace below it the promenade with railing, globe lamps and the pale cones of the sewer shafts, after pictures taken
// from the opposite bank in 2024. The length of the wall beyond the court, the lamps' spacing and the shelter are estimated.
import { Model, arch, boundary, cope, fine, iron, lamp, mat, pale, place, plaster, steel } from "./musi-kit.mjs";
const m = new Model("highcourt-bank"), { up } = place("highcourt");
const stone = mat(0x57524c, "masonry", 0.6), coat = plaster(0xa39a8c, 0.55), cone = plaster(0xb9b2a4, 0.5);
const road = [[-172, -34.8], [-105.8, -49.7], [80, -89.9], [182, -107.6]];
/** The road's line moved towards the river. */
const off = (d) => road.map((p, i) => { const a = road[Math.max(0, i - 1)], b = road[Math.min(road.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + ((b[1] - a[1]) / l) * d, p[1] - ((b[0] - a[0]) / l) * d]; });
const line = fine(off(8.4), 6), brim = fine(off(5), 6), toe = fine(off(12.5), 6);
for (let i = 0; i + 1 < line.length; i++) {
  const [p, q] = [line[i], line[i + 1]], top = Math.max(up(...brim[i]), up(...brim[i + 1])), foot = Math.min(up(...toe[i]), up(...toe[i + 1])) - 1.6, l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  m.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, -Math.atan2(q[1] - p[1], q[0] - p[0]), () => {
    m.box(l + 0.04, top - 0.1 - foot, 0.9, 0, foot, 0, stone).box(l + 0.04, 0.16, 1.06, 0, top - 0.1, 0, cope);
    // Plastered parapet before the court, round-headed stones east of it (drone picture of the hospital, far bank).
    if (p[0] < 24) m.box(l + 0.02, 1.0, 0.3, 0, top + 0.04, 0.1, coat).box(l + 0.06, 0.1, 0.42, 0, top + 1.04, 0.1, cope).box(0.5, 1.35, 0.5, -l / 2, top + 0.04, 0.1, coat);
    else m.row(6, l / 6, (x) => m.panel(arch(0.78, 0.5, 0.42, "round", 4), [], 0.42, x, top + 0.04, -0.1, stone));
  });
}
const walk = [[-172, -57.4], [-103, -76.6], [-56, -89.6], [-30, -94.2], [-2, -100.2], [48, -108], [92, -122.4], [150, -132.4], [182, -138]];
const beside = (d) => walk.map((p, i) => { const a = walk[Math.max(0, i - 1)], b = walk[Math.min(walk.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + ((b[1] - a[1]) / l) * d, p[1] - ((b[0] - a[0]) / l) * d]; });
boundary(m, up, beside(2.1).slice(2), { wall: 0, rail: 1.05, gap: 0.3, bars: iron, post: 4, size: 0.12, tall: 1.12, stone: iron, cap: iron });
fine(beside(1.6).slice(1), 24).forEach(([x, z]) => lamp(m, x, up(x, z), z, 4, 2, 0.2));
for (const [x, z] of [[-76, -86.4], [-57, -92.6], [20, -107.6], [70, -119.6], [128, -133.4]]) { const y = up(x, z); m.cyl(1.35, 0.62, 2.7, x, y - 0.5, z, cone, 20).cyl(0.72, 0.72, 0.16, x, y + 2.2, z, cope, 20).cyl(0.5, 0.5, 0.05, x, y + 2.34, z, iron, 14); }
// Long flat shelter between the road and the river, west of the court.
{ const x = -77.4, z = -70, y = up(x, z - 2); m.at(x, y, z, 0.215, () => { m.box(20.6, 0.22, 5.4, 0, 3.7, 0, pale).box(20, 3.8, 0.2, 0, -0.6, -2.3, plaster(0xc9c0ae, 0.5)); for (let i = 0; i < 6; i++) m.box(0.24, 4.4, 0.24, -9.6 + i * 3.84, -0.6, 2.2, steel); }); }
await m.finish({ edge: 5, reach: 6, rays: 20, ground: null });
