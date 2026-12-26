// Grounds of the Osmania General Hospital: entrance on the river road with its railing and black name board, the red granite
// pillar on the axis of the great dome, the stone balustrades along the drives, and the sheds behind the building. In the grid
// of the building, metres from its point; +v is towards the river. The drive, the pillar's spot and the sheds were read from an
// aerial picture, the forms of pillar, balustrade and board from photographs. Estimated: the railing's length, the sheds' heights.
import { Model, PI, arch, boundary, cope, hip, house, iron, lamp, mat, pale, place, plaster, rect, say, sheet, blueSheet, steel } from "./musi-kit.mjs";
const m = new Model("ogh-yard"), TURN = 0.3011, { G, up } = place("ogh", TURN), at = (u, v, turn, fn, y = 0) => m.at(u, up(u, v) + y, v, turn, fn);
const stone = mat(0xa39a8c, "masonry", 0.45), cream = plaster(0xd8c6a4, 0.45), red = mat(0x7d4a40, "ashlar", 0.35), plinth = mat(0x9a7366, "ashlar", 0.4), board = mat(0x1f2024, "smooth", 0, 0.45), letters = mat(0xd9c9a0, "smooth", 0, 0.5);
// Railing on a low stone wall along the river road.
const edge = (x) => (x < 38 ? 97 - (x - 38) * 0.291 : 97 - (x - 38) * 0.386) - 9, run = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const x = a + ((b - a) * i) / n; return G([x, edge(x)]); }), fence = { wall: 0.7, rail: 1.5, stone, post: 5, size: 0.5, tall: 2.4 };
boundary(m, up, run(-57, 26.6, 4), fence); boundary(m, up, run(40.4, 96, 4), fence);
{ const [u, v] = G([33.5, edge(33.5)]); at(u, v, 0.02, () => {
  for (const s of [-1, 1]) { m.box(0.9, 3.6, 0.9, s * 5.6, -0.5, 0, stone).box(1.1, 0.2, 1.1, s * 5.6, 3.1, 0, cope).ball(0.34, s * 5.6, 3.6, 0, cope, 1, 10); for (let i = 0; i < 17; i++) m.box(0.035, 2.5, 0.035, s * (0.2 + i * 0.31), 0.1, 0, iron); for (const y of [0.2, 1.1, 2.4]) m.box(5.1, 0.06, 0.06, s * 2.65, y, 0, iron); }
  m.box(7.4, 1.25, 0.1, 0, 2.95, 0, board).box(0.1, 3, 0.1, -3.4, 0, 0, iron).box(0.1, 3, 0.1, 3.4, 0, 0, iron); say(m, "OSMANIA GENERAL HOSPITAL", 0.3, 0, 3.62, 0.06, letters, 0.18); say(m, "HYDERABAD", 0.2, 0, 3.2, 0.06, letters, 0.18);
}); }
// The pillar: square red granite block under a leaning cap with a small ball, on three steps in a planted ring.
at(-0.6, 59.4, 0, () => {
  for (const [w, h, y] of [[6.4, 0.6, -0.35], [5, 0.25, 0.25], [3.8, 0.25, 0.5]]) m.box(w, h, w, 0, y, 0, plinth); m.box(2.3, 0.5, 2.3, 0, 0.75, 0, red).box(1.9, 2.5, 1.9, 0, 1.25, 0, red).box(2.15, 0.2, 2.15, 0, 3.75, 0, plinth);
  m.cyl(0.98 * Math.SQRT2, 0.62 * Math.SQRT2, 1.3, 0, 3.95, 0, red, 4).box(1.0, 0.14, 1.0, 0, 5.25, 0, plinth).ball(0.36, 0, 5.5, 0, cope, 0.85, 12);
  for (let k = 0; k < 4; k++) m.at(0, 0, 0, (k * PI) / 2, () => m.ribbon([[-0.7, 1.5], [0.7, 1.5], [0.7, 3.4], [-0.7, 3.4], [-0.7, 1.5]], 0.09, 0.05, 0, 0, 0.94, plinth)); m.box(0.85, 1.2, 0.04, 0, 1.9, 0.97, pale);
});
/** Low balustrade of cream stone with little arched openings, as beside the drives. */
const balustrade = (pts) => { for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = [pts[i], pts[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 3)), y = Math.min(up(...p), up(...q)); m.at((p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2, -Math.atan2(q[1] - p[1], q[0] - p[0]), () => { m.box(l, 0.5, 0.34, 0, -0.2, 0, cream).box(l, 0.14, 0.4, 0, 0.82, 0, cream); m.row(n, l / n, (x) => { m.box(0.4, 1.3, 0.42, x - l / n / 2, -0.2, 0, cream); m.panel([[-l / n / 2, 0], [l / n / 2, 0], [l / n / 2, 0.52], [-l / n / 2, 0.52]], [-1, -0.5, 0, 0.5, 1].map((k) => arch(0.26, 0.24, 0.14, "round", 3).map(([a, b]) => [a + (k * l) / n / 2.6, b + 0.02])), 0.2, x, 0.3, -0.1, cream); }); }); } };
balustrade([[-52, 50.4], [-16, 50.8]]); balustrade([[14, 50.8], [27, 50.6]]); balustrade([[10.6, 67], [9.4, 84], [9, 94]]); balustrade([[-7.6, 68], [-3.6, 78], [-2.4, 94]]);
for (const [u, v] of [[-12, 49], [12, 49], [-46, 49], [-4.6, 80], [11.4, 80], [-22, 26], [22, 27]]) lamp(m, u, up(u, v), v, 5, 1, u > 0 ? PI : 0, steel);
// Sheds and small houses inside the grounds.
const low = (x, z, turn, w, d, h, wall, cover) => { const [u, v] = G([x, z]); at(u, v, turn - TURN, () => { house(m, rect(0, 0, w, d), 1, { storey: h, wall, parapet: cover ? 0 : 0.5, seed: x + z, tanks: false, foot: 1.6 }); cover?.(); }); };
low(14.0, -69.9, 0.265, 31, 7.6, 4, cream, () => { m.box(32, 0.12, 8.6, 0, 4.4, 0, sheet).box(9, 0.14, 8.8, 4, 4.5, 0, blueSheet); }); low(30.4, -69.4, 0.265, 6, 5, 3.4, cream); low(-13, -68.6, 0.27, 12.4, 6, 3.6, cream); low(-22.4, -66.6, 0.27, 6, 4.6, 3, cream); low(-16, -76, 0.27, 6.6, 4.6, 3, plaster(0xbfb49f, 0.5));
low(57.7, -41, 0.26, 5, 14, 3.8, cream, () => m.box(6, 0.12, 14.8, 0, 4.2, 0, blueSheet)); low(44, -32.4, 0.3, 4.2, 15, 4.4, cream); low(75.2, -39.4, 0.2, 8.6, 6.4, 3.2, plaster(0xbfb49f, 0.5)); low(75.2, -48.6, 0.2, 5.6, 6.4, 3.2, cream); low(-45, -47, 0.3, 6.6, 4.4, 3, cream, () => hip(m, 6.6, 4.4, 3.4, 1.2, mat(0x8f5a4a, "stucco", 0.45)));
low(71.4, 27.6, 0.3, 17, 6.4, 3.2, cream, () => m.box(18, 0.12, 7.4, 0, 3.6, 0, sheet));
// Roofless row of cells beside it.
{ const [u, v] = G([78, 42]); at(u, v, 0, () => { for (const z of [-3, 3]) m.box(30, 2.6, 0.3, 0, -0.4, z, cream); for (let i = 0; i <= 8; i++) m.box(0.3, 2.6, 6, -15 + i * 3.75, -0.4, 0, cream); }); }
// Parapet of round-headed granite stones on the river side of the road, as in the picture from the south bank. A gap where a shed stands.
for (const line of [[[-60, 134], [-25, 124]], [[1, 116.6], [41, 105], [98.6, 84.4]]]) for (let i = 0; i + 1 < line.length; i++) {
  const [a, b] = [G(line[i]), G(line[i + 1])], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 5), t = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, u = a[0] + (b[0] - a[0]) * f, v = a[1] + (b[1] - a[1]) * f; at(u, v, t, () => { m.box(l / n + 0.02, 1.7, 0.55, 0, -1.4, 0, stone); m.row(5, l / n / 5, (x) => m.panel(arch(0.76, 0.5, 0.42, "round", 4), [], 0.42, x, 0.3, -0.21, stone)); }); }
}
await m.finish({ edge: 5, reach: 6, rays: 24, ground: null });
