// Salar Jung Museum, central block, 1968, refronted with domes 2003 to 2004. A crescent facing the Musi round four
// courtyards. Plan from OpenStreetMap relation 3373607. +Z is the river front, so +X is west. The rear has no photo: plain.
import { Model, PI, arch, cos, mat, sin } from "./kit.mjs";
import { Y, balcony, bay, blank, both, column, crown, face, great, inner, light, lift, mosaic, pane, pattern, plinth, rect, relief, roof, shade, stone, trim, wall } from "./parts/salarjung.mjs";
const m = new Model("salarjung"), TURN = -2.7128, O = [11.06, -1.6], local = ([x, z]) => { x -= O[0]; z -= O[1]; return [x * cos(TURN) - z * sin(TURN), x * sin(TURN) + z * cos(TURN)]; };
const curve = (pts, n = 5) => pts.slice(0, -1).flatMap((b, i) => { const a = pts[i - 1] ?? b, c = pts[i + 1], d = pts[i + 2] ?? c; return Array.from({ length: n }, (_, k) => { const t = k / n; return [0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)); }); }).concat([pts.at(-1)]);
const F = 35.1; // the chord joining the two front corners

// River front: a shallow concave curve, nine bays a side, a plain bay, then the end pavilions.
const dip = (a) => { const t = a - 6.5; return F - 1.6 - 6.6 + t * 0.06 + (t * t * 0.196) / (2 * 38); };
const nodes = [6.6]; for (let i = 0; i < 9; i++) nodes.push(nodes.at(-1) + 3.46 * cos(Math.atan(0.06 + 0.196 * (nodes.at(-1) - 6.5) / 38)));
const P0 = nodes.at(-1), P1 = P0 + 3.9, corner = 50.7, point = (a, s) => [s * a, dip(a)];
both((s) => {
  const span = (a, b, fn) => (s > 0 ? face(m, point(a, 1), point(b, 1), fn) : face(m, point(b, -1), point(a, -1), fn));
  for (let i = 0; i < 9; i++) span(nodes[i], nodes[i + 1], (l) => { bay(m, 0, l + 0.02, { last: true }); balcony(m, l + 0.03); crown(m, l); });
  span(P0, P1, (l) => { blank(m, l + 0.1, { hole: true }); balcony(m, l); crown(m, l); });
});

// Side walls and rear, from the mapped outline.
const west = curve([[-49.2, 2.0], [-41.2, 27.6], [-35.5, 33.9], [-26.4, 42.4], [-17.8, 47.0], [2.1, 55.5]].map(local), 4), bend = curve([[2.1, 55.5], [7.8, 48.1], [14.7, 29.3], [16.9, 16.8]].map(local), 3), lobe = [[16.9, 16.8], [22.6, 13.9], [29.5, 7.1], [35.2, 8.2], [56.8, 20.8], [64.8, 13.9]].map(local), east = curve([[64.8, 13.9], [67.7, -5.4], [65.4, -27.1]].map(local), 4);
const cw = local([-49.7, -12.3]), ce = local([42.6, -54.5]);
/** End pavilion: great arch to the river, three window bays on the outer side, a further bay, then drafted wall. */
function pavilion(s, c, back) {
  const w = corner - P1 + 0.1, tilt = Math.atan(0.24), ax = [cos(tilt), sin(tilt)], a = [c[0] - s * w * ax[0], c[1] - w * ax[1]], side = [back[0] - c[0], back[1] - c[1]], L = Math.hypot(...side), d = [side[0] / L, side[1] / L], q = [c[0] + d[0] * 10.2, c[1] + d[1] * 10.2], r = [q[0] - s * 1.0 + d[0] * 3.6, q[1] + d[1] * 3.6];
  const run = (p, n, fn) => (s > 0 ? face(m, p, n, fn) : face(m, n, p, fn));
  run(a, c, (l) => { great(m, l, 3.9); balcony(m, l); crown(m, l); });
  run(point(P1, s), a, (l) => { blank(m, l); crown(m, l, { rail: false }); });
  run(c, q, (l) => { const b = (l - 0.8) / 3; for (let i = 0; i < 3; i++) bay(m, (i - 1) * b, b, { last: i === 2 }); both((k) => blank(m, 0.42, { u: k * (l / 2 - 0.2) })); balcony(m, l); crown(m, l); });
  run([q[0] - s * 1.0, q[1]], r, (l) => { bay(m, 0, l, { cols: false }); balcony(m, l, { rail: false }); crown(m, l); });
  const mid = [(a[0] + c[0]) / 2 + d[0] * 5.1, (a[1] + c[1]) / 2 + d[1] * 5.1];
  m.at(mid[0], 0, mid[1], -s * tilt, () => { plinth(m, w - 0.9, 9.2, 3.1, 0, 0, 4); mosaic(m, 2.42, 0, Y.cornice + 3.1, 0, { lines: 12, tip: 1.65 }); });
  return { a, q, r, d };
}
const W = pavilion(1, cw, local([-46.5, 11])), E = pavilion(-1, ce, local([58.6, -37.8]));
const plain = (p, n, o = {}) => face(m, p, n, (l) => { blank(m, l + 0.12, o); m.box(l + 0.1, 0.3, 0.2, 0, Y.base - 0.1, 0.06, trim).box(l + 0.1, 0.16, 0.12, 0, 8.7, 0.04, trim).box(l + 0.1, 0.16, 0.12, 0, 12.6, 0.04, trim); crown(m, l, { rail: false, rich: false }); });
const chain = (pts, o) => pts.slice(0, -1).forEach((p, i) => plain(p, pts[i + 1], o));
// Seen from outside, walls run left to right anticlockwise from above: west side, rear, east side.
const westSide = [W.r, ...west.slice(3)], eastSide = [...east.slice(0, -1), local([65.4, -27.1]), E.r];
{ const order = (pts) => pts.slice().reverse(); chain(order(westSide)); chain(order(bend)); chain(order(lobe)); chain(order(eastSide)); }

// Courtyards: four floors of open galleries on round white columns.
const holes = [[[54.8, -13.4], [55.1, -3.2], [52.3, 6.9], [34.1, -0.3], [35.8, -10.0]], [[33.1, -15.8], [30.2, -21.5], [45.0, -34.3], [52.6, -22.0]], [[-0.6, 0.9], [-2.8, -6.1], [17.6, -15.5], [21.5, -8.2], [21.5, -2.6], [18.1, 2.5], [14.1, 5.4], [8.9, 5.9], [3.8, 4.8]], [[-11.8, -2.5], [-10.0, 3.2], [-30.8, 17.2], [-36.0, 2.8]]].map((h) => h.map(local));
/** The ring pushed out by d. */
const grow = (r, d) => { const n = r.length, A = r.reduce((t, p, i) => t + p[0] * r[(i + 1) % n][1] - r[(i + 1) % n][0] * p[1], 0), k = A > 0 ? d : -d, N = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; }; return r.map((p, i) => { const u = N(r[(i + n - 1) % n], p), v = N(p, r[(i + 1) % n]), q = 1 + u[0] * v[0] + u[1] * v[1]; return [p[0] + (k * (u[0] + v[0])) / q, p[1] + (k * (u[1] + v[1])) / q]; }); };
const deep = holes.map((h) => grow(h, 2.1)), front = [...nodes.map((a) => point(a, 1)), point(P1, 1)], mirror = front.map(([x, z]) => [-x, z]).reverse();
const ring = [...mirror, [-6.4, 27.6], [6.4, 27.6], ...front, W.a, cw, W.q, W.r, ...west.slice(3), ...bend.slice(1), ...lobe.slice(1), ...east.slice(1), E.r, E.q, ce, E.a];
const body = grow(ring, -0.75), lid = grow(ring, -0.2);
m.slab(body, deep, 0, Y.cornice - 0.3, inner).slab(lid, holes, Y.cornice - 0.3, 0.35, roof);
holes.forEach((h) => {
  m.slab(grow(h, 2.2), [], 0, 0.12, mat(0xbdb9ae, "paving", 0.4));
  for (const y of [4.1, 8.3, 12.4]) m.slab(grow(h, 2.15), [h], y - 0.25, 0.3, trim);
  m.walls(h, (l) => {
    for (const y of [4.1, 8.3, 12.4]) { m.box(l + 0.1, 0.95, 0.16, 0, y - 0.75, 0.02, trim); m.box(l, 0.09, 0.12, 0, y + 0.98, -0.05, trim).box(l, 0.08, 0.1, 0, y + 0.22, -0.05, trim); const n = Math.round(l / 0.3); m.row(n, l / n, (u) => m.box(0.06, 0.8, 0.06, u, y + 0.22, -0.05, trim)); }
    m.box(l + 0.1, 1.9, 0.2, 0, Y.cornice - 1.1, 0.03, trim);
    const n = Math.max(1, Math.round(l / 3.6)); for (let i = 0; i <= n; i++) m.cyl(0.17, 0.17, Y.cornice - 1, -l / 2 + (i * l) / n, 0, -0.12, trim, 8);
    m.row(n, l / n, (u) => { for (const y of [0.1, 4.2, 8.4, 12.5]) m.box(1.1, 2.3, 0.05, u, y, -2.05, pane); });
  }, true);
});

// Central pavilion: great arch between paired columns, a porch before it and the main dome above.
const Z = F - 1, B = F - 8.6;
face(m, [-6.5, Z], [6.5, Z], (l) => {
  great(m, l, 6.1, { base: "wall", crownAt: 14.8 });
  both((s) => { m.panel([[s * 3.35, 14.9], [s * 3.35, 12.6], [s * 3.0, 13.4], [s * 2.2, 14.35], [s * 1.2, 14.9]], [], 0.05, 0, 0, 0.01, relief); for (const u of [4.35, 5.35]) column(m, s * u, 0.62, 0.32); m.box(2.3, 1.3, 1.25, s * 4.85, Y.frieze - 0.16, 0.5, trim).box(2.6, 0.24, 1.6, s * 4.85, Y.cornice - 0.1, 0.55, trim).box(2.2, 0.9, 0.9, s * 4.85, Y.cornice + 0.14, 0.4, wall); });
  crown(m, l);
});
both((s) => { const p = [s * 6.5, Z], q = [s * 6.5, B]; (s > 0 ? face(m, p, q, side) : face(m, q, p, side)); });
function side(l) { great(m, l, 2.4, { base: "wall", crownAt: 14.4 }); balcony(m, l); crown(m, l); }
m.box(11.2, Y.cornice - 0.2, Z - B + 3, 0, 0, (Z + B) / 2 - 2.6, wall).box(12.6, 0.3, 12, 0, Y.cornice - 0.2, Z - 6.4, roof);
// Dome 10 m across, set back 7.6 m, from two photographs solved together (tmp/lm/m-joint.py).
plinth(m, 12.2, 11, 4.0, 0, Z - 7.2, 5); mosaic(m, 5, 0, Y.cornice + 4.0, Z - 7.6, { lines: 16, tip: 2.4 });
m.rod([4.6, 20.8, Z - 1.2], [4.6, 27, Z - 1.2], 0.05, trim, 6);
// Porch: three open arches under a balustraded terrace, two steps up.
const D = 4.4, wide = lift(arch(5.6, 1.75, 1.25, "round", 12), 0, 0.02), wing = lift(arch(2.6, 1.75, 1.1, "round", 9), 0, 0.02);
face(m, [-6.7, Z + D], [6.7, Z + D], (l) => { m.panel(rect(0, 0, l, Y.base), [wide], 0.6, 0, 0, -0.6, wall).ribbon(lift(arch(5.9, 1.75, 1.4, "round", 12), 0, 0.02), 0.26, 0.1, 0, 0, 0, trim); both((s) => { for (const u of [3.35, 5.9]) m.cyl(0.2, 0.18, 3, s * u, 0.2, 0.12, trim, 10).box(0.6, 0.2, 0.5, s * u, 3.2, 0.1, trim).box(0.6, 0.3, 0.5, s * u, 0, 0.1, trim); }); balcony(m, l); });
both((s) => { const p = [s * 6.7, Z + D], q = [s * 6.7, Z]; (s > 0 ? face(m, p, q, open) : face(m, q, p, open)); });
function open(l) { m.panel(rect(0, 0, l, Y.base), [wing], 0.5, 0, 0, -0.5, wall); balcony(m, l); }
m.box(13.2, 0.3, D, 0, Y.base, Z + D / 2, wall).box(13.2, 0.2, D, 0, Y.ledge - 0.24, Z + D / 2, roof).box(3.4, 3, 0.2, 0, 0.1, Z + 0.1, pane).steps(5.4, 2, 0.15, 0.4, 0, 0, Z + D, stone);
m.box(7, 1.0, 0.5, 0, Y.ledge, Z - 0.1, wall);

// Ramp bridges at first-floor level to the two flanking blocks, on piers clear of the drive.
for (const [p, n, f] of [[[-47.6, 6.5], [-62.5, 9.14], 1], [[57.6, -38.6], [69.0, -42.2], -1]].map(([p, n, f]) => [local(p), local(n), f])) {
  const [a, b] = f > 0 ? [p, n] : [n, p], g = 1.25;
  for (const k of [0, PI]) m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]) + k, () => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), c = Math.round(l / 2.7);
    m.at(0, 0, 2, 0, () => { m.panel(rect(0, 4.5, l, 4.6), Array.from({ length: c }, (_, i) => lift(arch(1.5, 1.3, 0.75, "round", 7), (i - (c - 1) / 2) * (l / c), 5.7)), 0.3, 0, 0, -0.3, wall); m.row(c, l / c, (u) => light(m, u, 5.7, 1.5, 2.05, 0.75, 3, 3)); pattern(m, l, 8.35, 0.5, 0.02); m.box(l, 0.18, 0.5, 0, 9.0, 0, trim); });
    if (!k) { m.box(l, 0.4, 4, 0, 4.4, 0, wall).box(l, 0.2, 3.8, 0, 8.95, 0, roof); both((s) => m.box(0.7, 4.4, 3.2, s * (l / 2 - g), 0, 0, relief)); }
  });
}
// Lift and stair head on the rear roof, seen only in the height raster.
m.at(...(([x, z]) => [x, Y.cornice, z])(local([-17.5, 29.5])), 0.2, () => m.box(8.5, 3.6, 7, 0, 0, 0, wall).box(9, 0.2, 7.5, 0, 3.6, 0, roof));
await m.finish({ edge: 2.2 });
