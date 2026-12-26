// Birla Mandir, 1976: white Rajasthani marble on Naubat Pahad. Orissan tower and stepped halls, a South Indian
// gopuram and brass flagstaff. Plan from the mapped outline, heights and bays scaled from photographs.
// y = 0 is the lower terrace at the gopuram. The temple stands one storey higher, on U. The south side of the hill (lift
// tower, bridge, shrines, boulders, stair) is placed with a telephoto view from Tank Bund and two pictures from the
// forecourt with fitted cameras (tmp/lm/l/pts5.py), which agree within about 3 m.
import { IcosahedronGeometry } from "three";
import { Model, PI, abs, arch, cos, dark, gold, mat, max, min, seeded, sin } from "./kit.mjs";
import { finial } from "./deccan.mjs";
import { clump } from "./snist-kit.mjs";
import relief from "./birla-relief.json";
const marble = mat(0xf1efe9, "marble", 0.06), carved = mat(0xe8e5dc, "marble", 0.08), shade = mat(0xd8d3c8, "marble", 0.1), wall = mat(0xe9e6df, "marble", 0.16), back = mat(0xc9c4ba, "marble", 0.15), paving = mat(0xd5d0c6, "paving", 0.15), brass = mat(0xd9a441, "smooth", 0, 0.36, 0.45), pane = mat(0x3d4a52, "smooth", 0, 0.2, 0.2),
  granite = [mat(0xb39c84, "rock", 0.5), mat(0xa89a8b, "rock", 0.55), mat(0x8e857b, "rock", 0.6)], rubble = mat(0xb7ad9e, "ashlar", 0.4), tread = mat(0xb9b2a6, "concrete", 0.4), magenta = mat(0x8f2c58, "grass", 0.3), pinkish = mat(0xa04468, "grass", 0.3), leafy = mat(0x47682f, "grass", 0.2), tubes = mat(0xe9e9ea, "smooth", 0, 0.4), tin = mat(0xc9ccd0, "smooth", 0, 0.5, 0.2), clock = mat(0x5f7f92, "smooth", 0, 0.3);
const m = new Model("birla"), U = 7.6, FOOT = -14, AXIS = -24.4;
const lamp = (x, y, z) => m.cyl(0.17, 0.1, 2.6, x, y, z, marble, 8).ball(0.3, x, y + 2.8, z, marble, 1, 10);
/** Balustrade between two plan points, with globe lamps on the posts. */
function parapet(x0, z0, x1, z1, y0, y1 = y0, lamps = 5.2) {
  const l = Math.hypot(x1 - x0, z1 - z0), turn = -Math.atan2(z1 - z0, x1 - x0);
  if (y0 === y1) m.at((x0 + x1) / 2, y0, (z0 + z1) / 2, turn, () => m.rail(l, 1.2, 0, 0, 0, marble, 0.44, 2.6));
  else { const n = Math.max(1, Math.round(l / 2.4)); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, at = (t, h) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + h, z0 + (z1 - z0) * t]; m.rod(at(a, 1.12), at(b, 1.12), 0.13, marble, 6).rod(at(a, 0.2), at(b, 0.2), 0.12, marble, 6); for (let k = 0; k < 6; k++) { const p = at(a + ((k + 0.5) / 6) * (b - a), 0.2); m.cyl(0.07, 0.05, 0.9, ...p, marble, 6); } const p = at(b, -0.2); m.box(0.34, 1.6, 0.34, ...p, marble); } }
  if (lamps) { const n = Math.max(1, Math.round(l / lamps)); for (let i = 0; i <= n; i++) lamp(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n + 1.2, z0 + ((z1 - z0) * i) / n); }
}
const block = (x0, z0, x1, z1, y0, y1, q = wall) => m.box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, y0, (z0 + z1) / 2, q);
/** Hooded window on a wall whose outside is +Z. */
const windowAt = (x, y, w = 1.5, h = 1.5) => m.box(w + 0.3, h + 0.3, 0.12, x, y - 0.15, 0.03, marble).box(w, h, 0.1, x, y, 0.08, pane).box(0.08, h, 0.1, x, y, 0.12, marble).box(w, 0.08, 0.1, x, y + h * 0.62, 0.12, marble).box(w + 1, 0.22, 0.9, x, y + h + 0.3, 0.45, marble);

// Upper terrace: mapped outline, extended west to where the parapet ends in photographs.
block(-44, -35.7, 6.6, -10, FOOT, U); block(-33.6, -10, -16.6, 5, FOOT, U); block(-33.2, 5, -25.2, 16, FOOT, U); block(7.2, -29.6, 18.6, 16.6, FOOT, U); block(1.5, 4.8, 9, 13.2, FOOT, U);
block(13, -25.2, 30.5, -21.5, FOOT, U - 0.7, back); block(28.9, -25.2, 30.5, 10.3, FOOT, U - 0.7, back); block(18.6, -29.6, 34.6, -21.5, U - 0.7, U); block(28.9, -29.6, 34.6, 10.3, U - 0.7, U); block(6.6, -29.6, 13, -25, FOOT, U);
for (const [a, b, c, d] of [[-44, -35.7, 6.6, -10], [6.6, -29.6, 34.6, -21.5], [28.9, -21.5, 34.6, 10.3], [7.2, -21.5, 18.6, 16.6], [-33.6, -10, -16.6, 5], [-33.2, 5, -25.2, 16]]) block(a, b, c, d, U, U + 0.1, paving);
/** Open gallery under the upper terrace: square columns with cusped brackets, outside facing +Z. */
function gallery(n, b) {
  for (let i = 0; i <= n; i++) { const x = (i - n / 2) * b; m.box(1.15, 0.8, 1.15, x, 0, -0.65, carved).box(0.85, U - 2.6, 0.85, x, 0.8, -0.65, marble).box(1.1, 0.3, 1.1, x, 3.9, -0.65, carved).box(1.1, 0.35, 1.1, x, U - 2, -0.65, carved).box(1.5, 0.9, 1.15, x, U - 1.65, -0.65, carved); }
  m.row(n, b, (x) => { m.panel([[-b / 2, 1.9], ...arch(b * 0.8, 0, 1.35, "cusped", 9), [b / 2, 1.9]].map(([p, q]) => [p, q]), [], 0.4, x, U - 2.5, -0.85, carved).box(b - 1, 0.95, 0.25, x, 0, -0.65, marble); });
  m.box(n * b + 0.4, 0.35, 1.3, 0, U - 0.55, -0.25, carved);
}
m.at(23.8, 0, -29.6, PI, () => gallery(4, 5.4)); m.at(34.6, 0, -9.65, PI / 2, () => gallery(8, 4.98));
// Plain walls below, with the photographed windows along the north side.
m.at(-18.7, 0, -35.7, PI, () => { m.row(6, 5.2, (x) => windowAt(x - 3, 2.6)); m.box(50.6, 0.4, 0.5, 0, U - 0.5, 0.1, carved); });
for (const s of [[-44, -35.7, -44, -10], [-44, -35.7, 0.4, -35.7], [6.6, -29.6, 34.6, -29.6], [34.6, -29.6, 34.6, 10.3], [28.9, 10.3, 34.6, 10.3], [28.9, -21.5, 28.9, 10.3], [18.6, -21.5, 28.9, -21.5], [18.6, -21.5, 18.6, 16.6], [12, 16.6, 18.6, 16.6], [7.2, -10, 7.2, 4.8], [-16.6, -10, 6.6, -10], [-44, -10, -33.6, -10], [-33.6, -10, -33.6, 16], [-16.6, -10, -16.6, 5], [-25.2, 5, -16.6, 5], [-25.2, 5, -25.2, 16], [-33.4, 16, -25.2, 16]]) parapet(...s, U);

// Lower terrace north of the gallery, its undercroft, and the walk south to the pavilion.
block(18, -43, 34.6, -29.6, FOOT, 0); block(4, -39.6, 18, -29.6, FOOT, 0); block(18, -43, 34.6, -29.6, 0, 0.08, paving); block(4, -39.6, 18, -29.6, 0, 0.08, paving);
m.at(34.6, 0, -36.4, PI / 2, () => m.row(3, 4, (x) => windowAt(x, -4.2, 1.9))); m.at(26, 0, -43, PI, () => m.row(4, 3.8, (x) => windowAt(x, -4.2)));
parapet(34.6, -29, 34.6, -43, 0); parapet(34.6, -43, 18, -43, 0); m.at(18, -7.2, -41.3, -PI / 2, () => m.steps(3.2, 30, 0.24, 0.46, 0, 0, 0, paving)); parapet(18, -43, 4.4, -43, 0, -7); block(4, -39.8, 18, -39.4, FOOT, 0.3);
block(34.6, -14.8, 43.6, 34, FOOT, 0); block(34.6, -14.8, 43.6, 34, 0, 0.08, paving); parapet(43.6, -9, 43.6, 11, 0); m.at(43.6, 0, 1, PI / 2, () => { for (const y of [-3.6, -7, -10.4]) m.row(5, 4.1, (x) => windowAt(x, y, 1.9)); });
// Two flights climb the corner of the temple terrace: north along its east face, then west along its north face.
m.at(8.3, 0, -30.2, PI, () => { for (let i = 0; i < 16; i++) m.box(3, (i + 1) * 0.26, 0.42, 0, 0, 0.2 + i * 0.42, i % 2 ? paving : marble); }); block(6.6, -39.4, 9.8, -36.9, 0, 4.2, marble); block(5.4, -39.4, 9.8, -36.9, 4.2, 4.28, paving);
for (let i = 0; i < 13; i++) block(6.2 - i * 0.44, -38.6, 6.64 - i * 0.44, -35.7, 0, 4.4 + i * 0.247, marble);
parapet(9.8, -30.3, 9.8, -36.9, 0.3, 4.2, 0); parapet(9.8, -36.9, 9.8, -39.4, 4.2, 4.2, 3); parapet(9.8, -39.4, 6.4, -39.4, 4.2, 4.2, 0); parapet(6.4, -38.7, 0.9, -38.7, 4.4, U, 6); block(-4, -38.7, 0.7, -35.7, FOOT, U + 0.1); parapet(0.7, -38.7, -4, -38.7, U); parapet(-4, -38.7, -4, -35.7, U, U, 0);
// Stair on the mapped strip running south.
m.at(10.2, 0, 16.6, 0, () => m.steps(2.2, 34, U / 34, 0.55, 0, 0, 0, paving)); for (const x of [9, 11.4]) parapet(x, 16.6, x, 35.2, U - 0.2, 0, 0);

/** Curvilinear tower: ribbed square plan, courses of stone, ribbed crowning disc and brass finial. */
const PLAN = (() => { const out = [], half = [[0.5, 0.17], [0.47, 0.17], [0.47, 0.3], [0.44, 0.3], [0.44, 0.4], [0.4, 0.44]], side = [...half.map(([a, b]) => [a, -b]).reverse(), ...half]; for (let q = 0; q < 4; q++) { const c = cos((q * PI) / 2), s = sin((q * PI) / 2); for (const [a, b] of side) out.push([a * c - b * s, a * s + b * c]); } return out; })();
function disc(r, h, x, y, z, q = marble) { m.turn([[r * 0.62, 0], [r * 0.9, h * 0.14], [r, h * 0.38], [r * 0.96, h * 0.6], [r * 0.72, h * 0.84], [r * 0.4, h * 0.97], [0.01, h]], q, { flutes: 24, depth: 0.09, x, y, z }); }
function shikhara(w, h, y0, { bend = 2.35, shrink = 0.61, courses = Math.round(h * 1.25), spurs = [], tip = h * 0.17 } = {}) {
  const s = (t) => 1 - shrink * t ** bend, sections = [];
  for (let i = 0; i < courses; i++) { const y = (t) => y0 + ((i + t) / courses) * h, k = s(i / courses), n = s((i + 0.94) / courses); sections.push([k * w, y(0)], [n * w, y(0.94)], [n * w * 0.988, y(0.95)], [n * w * 0.988, y(0.995)]); }
  sections.push([s(1) * w, y0 + h]); m.loft(PLAN, sections, marble);
  // Miniature towers in relief, one inside the other, on all four faces.
  for (const [q, out, top] of spurs) for (const t of [0, PI / 2]) m.at(0, 0, 0, t, () => {
    const W = q * w, n = 12, sec = Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [1 - 0.5 * u ** 3, y0 + u * top * h, s(u * top) * 1 + (2 * out) / w]; });
    m.loft([[-W / 2, -w / 2], [W / 2, -w / 2], [W / 2, w / 2], [-W / 2, w / 2]], sec, carved);
    for (const e of [-1, 1]) { const z = (s(top) * w) / 2 + out * 0.5; m.at(0, 0, 0, e > 0 ? 0 : PI, () => { m.cyl(W * 0.24, W * 0.24, 0.25, 0, y0 + top * h, z, carved, 14); disc(W * 0.4, W * 0.34, 0, y0 + top * h + 0.2, z); }); }
  });
  const r = s(1) * w * 0.5, y = y0 + h; m.cyl(r * 0.98, r * 0.86, r * 0.28, 0, y, 0, carved, 24); disc(r * 1.17, r * 1.2, 0, y + r * 0.24, 0); m.cyl(r * 0.34, r * 0.26, r * 0.12, 0, y + r * 1.4, 0, marble, 16); finial(m, 0, y + r * 1.5, 0, tip);
}
const plinth = (w, d, h) => { m.box(w - 0.1, h, d - 0.1, 0, 0, 0, marble); m.cornice(w, d, [[0.75, 0], [0.75, h * 0.18], [0.42, h * 0.27], [0.55, h * 0.4], [0.18, h * 0.5], [0.18, h * 0.64], [0.48, h * 0.74], [0.48, h * 0.9], [0, h]], carved); };
/** Thin projecting eave with a sloped top, as on all the temple's roofs. */
const eave = (w, d, y, out) => m.cornice(w, d, [[0, -0.35], [0.25, -0.3], [out, -0.02], [out, 0.16], [0.35, 0.62], [0.4, 0.8], [0, 0.95]], carved, 0, y, 0);
const pillar = (x, y, z, h, r = 0.27) => m.box(r * 2.7, h * 0.12, r * 2.7, x, y, z, carved).cyl(r, r * 0.94, h * 0.62, x, y + h * 0.12, z, marble, 8).turn([[r, 0], [r * 1.5, h * 0.05], [r * 1.15, h * 0.09], [r * 1.7, h * 0.16]], carved, { seg: 12, x, y: y + h * 0.72, z }).box(r * 4.4, h * 0.12, r * 3, x, y + h * 0.88, z, carved);
const niche = (x, y, z, w, h) => { m.box(w, h, 0.14, x, y, z, carved).panel(arch(w * 0.62, h * 0.62, h * 0.16, "cusped", 6), [], 0.06, x, y + h * 0.08, z + 0.07, shade).cyl(w * 0.16, w * 0.12, h * 0.45, x, y + h * 0.12, z + 0.14, marble, 8).ball(w * 0.1, x, y + h * 0.63, z + 0.14, marble, 1.1, 8); };
/** Sloping seat back round an open bay. */
const seat = (l, y, z) => m.add(new Prism(l, 1.15), carved, 0, y, z);
// Sloped slab, drawn as a panel turned on its side.
function Prism(l, h) { this.l = l; this.h = h; }
m.add = ((base) => function (g, q, x, y, z) { if (!(g instanceof Prism)) return base.call(this, g, q); return this.at(x, y, z, PI / 2, () => this.panel([[0, 0], [0.2, 0], [-0.32, g.h], [-0.52, g.h]].map(([a, b]) => [a, b]), [], g.l, 0, 0, -g.l / 2, q)); })(Model.prototype.add);

// Sanctum under the main tower.
m.at(-25.8, U + 0.1, AXIS, 0, () => {
  plinth(11.6, 11.6, 2); m.box(10.6, 5.2, 10.6, 0, 1.9, 0, marble);
  m.ring(4, () => {
    for (const s of [-1, 1]) { niche(s * 4.1, 2.2, 5.32, 1.5, 3.4); for (const x of [3, 5.1]) pillar(s * x, 2, 5.35, 4.7, 0.2); }
    // Projecting balcony on each face with a deep hood.
    m.box(4.6, 2.2, 1.7, 0, 0, 5.9, marble).box(4.9, 0.3, 1.9, 0, 0.2, 6, carved).box(4.9, 0.3, 1.9, 0, 1.7, 6, carved).box(3.4, 3.6, 0.1, 0, 2.2, 5.34, dark); seat(4.8, 2.2, 6.75);
    for (const x of [-2, -0.7, 0.7, 2]) pillar(x, 2.2, 6.45, 4.4, 0.19); m.box(4.8, 0.5, 1.7, 0, 6.4, 6, carved);
  });
  eave(11.6, 11.6, 6.9, 1.5); for (const t of [0, PI / 2]) m.at(0, 0, 0, t, () => m.box(5.6, 0.22, 16.2, 0, 6.75, 0, carved)); m.cornice(11.7, 11.7, [[0.5, 0], [0.5, 0.25], [0.15, 0.4], [0.3, 0.6], [0.3, 0.8], [0, 1]], carved, 0, 7.6, 0); m.box(11.7, 1, 11.7, 0, 7.5, 0, marble);
  shikhara(11.85, 16.5, 8.5, { spurs: [[0.36, 0.28, 0.6], [0.24, 0.62, 0.3]], tip: 3.1 }); m.cyl(0.03, 0.02, 1.4, 0, 30.9, 0, gold, 5);
});
/** Roof of receding slabs. */
function pyramid(w, y, h, tiers, top) { const k = h / tiers; for (let i = 0; i < tiers; i++) { const s = w * (1 - (i / tiers) * 0.8); m.box(s, k * 0.62, s, 0, y + i * k, 0, i % 2 ? marble : carved); m.cornice(s, s, [[0, k * 0.5], [0.22, k * 0.56], [0.22, k * 0.76], [-(w * 0.4) / tiers + 0.15, k * 1.02]], marble, 0, y + i * k, 0); } disc(top, top * 1.05, 0, y + h + 0.1, 0); m.cyl(top * 0.7, top * 0.6, 0.35, 0, y + h - 0.1, 0, carved, 18); finial(m, 0, y + h + top * 1.1, 0, 1.5); }
// Closed middle hall with a small shrine and its own tower on either side.
m.at(-11.7, U + 0.1, AXIS, 0, () => {
  plinth(13.6, 9.6, 1.5); m.box(13.2, 6, 9, 0, 1.4, 0, marble); for (const t of [0, PI]) m.at(0, 0, 0, t, () => { for (const x of [-5.7, -4, 4, 5.7]) pillar(x, 1.5, 4.6, 5.3, 0.24); }); eave(12, 9.8, 7.2, 1.1); m.box(11, 1, 9.8, 0, 7.3, 0, marble); for (const [w, y] of [[11.4, 8.1], [11, 9.2], [10.6, 10.2]]) m.box(w, 1.1, w, 0, y, 0, marble).cornice(w, w, [[0, 0], [0.3, 0.1], [0.3, 0.4], [0, 0.6]], carved, 0, y, 0);
  pyramid(10.8, 11.2, 4.3, 8, 1.1);
  for (const s of [-1, 1]) m.at(0, 0, s * 7, s > 0 ? 0 : PI, () => { plinth(4.6, 4.6, 1.4); m.box(4.2, 5, 4.2, 0, 1.3, 0, marble).box(1.3, 3, 0.1, 0, 1.4, 2.12, dark).box(2, 0.3, 0.3, 0, 4.4, 2.2, carved); for (const t of [0, PI / 2, -PI / 2]) m.at(0, 0, 0, t, () => { for (const x of [-1.8, 1.8]) pillar(x, 1.4, 2.15, 4.5, 0.17); if (t) niche(0, 1.7, 2.12, 1.5, 3.4); }); eave(4.4, 4.4, 6.1, 0.9); m.box(4.4, 0.8, 4.4, 0, 6.2, 0, marble); shikhara(4.2, 5.8, 6.9, { bend: 3.4, shrink: 0.55, courses: 9, spurs: [[0.42, 0.12, 0.72]], tip: 1.3 }); });
});
// Open front hall: paired columns above a sloping seat back, an east porch under a cusped arch, beasts on the roof corners.
m.at(-0.4, U + 0.1, AXIS, 0, () => {
  plinth(9.6, 9.6, 1.1); m.box(3.4, 5, 3.4, -2.6, 1.1, 0, shade); m.box(9.4, 0.7, 9.4, 0, 6, 0, marble);
  m.ring(4, (i) => { const open = i === 1; for (const x of [-4.2, -3.3, -1.5, 1.5, 3.3, 4.2]) pillar(x, open && Math.abs(x) < 2 ? 1.1 : 2.3, 4.3, open && Math.abs(x) < 2 ? 5 : 3.8, 0.23); if (i !== 3) for (const x of open ? [-3.1, 3.1] : [0]) { m.box(open ? 2.9 : 9, 1.2, 0.4, x, 1.1, 4.4, marble); m.at(x, 0, 0, 0, () => seat(open ? 2.9 : 9.2, 2.1, 4.95)); } });
  m.at(0, 0, 0, PI / 2, () => { m.panel([[-1.7, 1.5], ...arch(2.9, 0, 1.3, "cusped", 9), [1.7, 1.5]], [], 0.3, 0, 4.4, 4.6, carved); m.steps(3.2, 6, 0.18, 0.34, 0, 0, 5.1, paving); });
  eave(9.6, 9.6, 6.9, 1.35); m.box(9.8, 0.9, 9.8, 0, 7, 0, marble).cornice(9.8, 9.8, [[0.3, 0], [0.3, 0.35], [0, 0.6]], carved, 0, 7.6, 0); m.box(9.6, 1.4, 9.6, 0, 7.8, 0, marble).cornice(9.6, 9.6, [[0, 0.3], [0.3, 0.4], [0.3, 0.7], [0, 0.9]], carved, 0, 7.8, 0); pyramid(9.2, 9.2, 3.8, 6, 0.95);
  m.ring(4, () => { for (const [x, z] of [[4.5, 4.5], [0, 4.5]]) m.box(0.5, 0.35, 0.9, x, 9, z, carved).ball(0.36, x, 9.7, z, marble, 0.9, 8).ball(0.24, x, 10.1, z + 0.3, marble, 1, 8); });
});
// Brass flagstaff on its plinth, with three tiers of bells.
m.at(24.2, U + 0.1, AXIS + 1, 0, () => {
  m.box(3, 0.7, 3, 0, 0, 0, marble).box(2.2, 1, 2.2, 0, 0.7, 0, carved).cyl(0.75, 0.45, 0.8, 0, 1.7, 0, brass, 12).cyl(0.32, 0.27, 15.8, 0, 2.4, 0, brass, 14); for (let i = 0; i < 21; i++) m.turn([[0.28, 0], [0.4, 0.07], [0.28, 0.14]], gold, { seg: 14, y: 3 + i * 0.72 });
  for (let i = 0; i < 3; i++) { m.box(1.5, 0.12, 1.1, 0, 18.2 + i * 0.75, 0, brass); for (const x of [-0.55, 0, 0.55]) for (const z of [-0.35, 0.35]) m.turn([[0.05, 0], [0.13, 0.12], [0.04, 0.3], [0.09, 0.42], [0.01, 0.58]], gold, { seg: 8, x, y: 18.3 + i * 0.75, z }); }
});
/** South Indian storeys: a cornice, corner and middle shrines, and figures between them. */
function storeys(L, D, y, list, taperL, taperD, total) {
  let up = 0;
  for (const h of list) { const a = 1 - (up / total) * taperL, b = 1 - (up / total) * taperD, l = L * a, d = D * b;
    m.box(l * 0.93, h, d * 0.9, 0, y + up, 0, marble); m.cornice(l * 0.93, d * 0.9, [[0, h * 0.62], [0.42, h * 0.68], [0.5, h * 0.76], [0.1, h * 0.9], [0.18, h]], carved, 0, y + up, 0); m.cornice(l * 0.95, d * 0.92, [[0.25, 0], [0.25, h * 0.08], [0, h * 0.14]], carved, 0, y + up, 0);
    for (const [t, len, z] of [[0, l, d / 2], [PI, l, d / 2], [PI / 2, d, l / 2], [-PI / 2, d, l / 2]]) m.at(0, 0, 0, t, () => { const n = Math.max(3, 2 * Math.round(len / 2.9) + 1), b = (len * 0.93) / n; m.row(n, b, (x, j) => { const mid = j === (n - 1) / 2, big = mid || j === 0 || j === n - 1; const zz = z * 0.915; if (mid && len > 3) m.box(b * 0.36, h * 0.46, 0.1, x, y + up + h * 0.14, zz + 0.32, dark); m.box(b * (big ? 0.86 : 0.5), h * 0.56, big ? 0.34 : 0.2, x, y + up + h * 0.1, zz + 0.1, big ? marble : carved); if (big) m.turn([[b * 0.42, 0], [b * 0.4, h * 0.12], [b * 0.22, h * 0.24], [0.02, h * 0.34]], marble, { seg: 8, x, y: y + up + h * 0.9, z: zz }); else m.cyl(0.13, 0.1, h * 0.4, x, y + up + h * 0.14, zz + 0.24, marble, 6).ball(0.12, x, y + up + h * 0.6, zz + 0.24, marble, 1, 6); }); });
    up += h; }
  return y + up;
}
// Gopuram against the gallery, gate facing east: solid base, five storeys, barrel roof with five brass pots.
m.at(38.7, 0, -20.6, PI / 2, () => {
  block(-6.4, -4.6, 6.4, 4.2, FOOT, 0); m.box(11.2, 1.1, 8, 0, 0, 0, marble).cornice(11.2, 8, [[0.35, 0], [0.35, 0.3], [0.1, 0.45], [0.25, 0.7], [0.25, 0.9], [0, 1.1]], carved); m.box(10, 4.4, 6.9, 0, 0.9, 0, marble);
  for (const t of [0, PI]) m.at(0, 0, 0, t, () => { m.box(3.5, 4.3, 0.4, 0, 0.3, 3.4, carved).box(2.5, 3.7, 0.5, 0, 0.1, 3.42, dark); for (const s of [-1, 1]) { niche(s * 3.5, 1.6, 3.5, 1.7, 3); for (const x of [2.3, 4.7]) m.box(0.35, 4.1, 0.25, s * x, 1.1, 3.5, carved); } });
  for (const t of [PI / 2, -PI / 2]) m.at(0, 0, 0, t, () => { niche(0, 1.6, 5.05, 1.7, 3); for (const x of [-3, -1.5, 1.5, 3]) m.box(0.35, 4.1, 0.25, x, 1.1, 5.05, carved); });
  m.cornice(10.1, 7, [[0, -0.4], [0.7, -0.1], [0.75, 0.15], [0.15, 0.5], [0, 0.6]], carved, 0, 5.2, 0);
  const y = storeys(10, 6.9, 5.5, [3.2, 2.8, 2.4, 2, 1.6], 0.42, 0.5, 12);
  m.box(5.6, 0.5, 3.2, 0, y, 0, carved).at(0, y + 0.4, 0, PI / 2, () => { const hoop = (r, h) => Array.from({ length: 15 }, (_, i) => { const a = (i * PI) / 14; return [r * cos(a) * (1 + 0.12 * sin(2 * Math.min(a, PI - a))), h * sin(a)]; }); m.panel(hoop(1.35, 1.6), [], 5, 0, 0, -2.5, marble); for (const z of [-2.75, 2.5]) m.panel(hoop(1.75, 2.15), [], 0.25, 0, 0, z, carved); m.panel(hoop(1, 1.2), [], 0.1, 0, 0.1, 2.75, shade).panel(hoop(1, 1.2), [], 0.1, 0, 0.1, -2.85, shade); });
  m.row(5, 0.95, (x) => finial(m, x, y + 1.95, 0, 1.15));
});
// Landing before the gate and the stair coming up from the south.
block(43, -26, 48.4, -15, FOOT, 0); block(43, -26, 48.4, -15, 0, 0.08, paving); m.at(46, -6.24, -15, 0, () => m.steps(4.6, 26, 0.24, 0.42, 0, 0, 0, paving)); parapet(48.4, -15, 48.4, -26, 0); parapet(48.4, -26, 43, -26, 0); parapet(48.4, -15, 48.4, -4.2, 0, -6.1); parapet(43.6, -15, 43.6, -9, 0);
// Small Dravidian shrine beyond the flagstaff.
m.at(12.5, U + 0.1, -20.4, 0, () => { plinth(3.4, 3.4, 0.9); m.box(2.9, 3.4, 2.9, 0, 0.8, 0, marble).box(0.1, 2.3, 1.1, 1.46, 0.9, 0, dark).cornice(2.9, 2.9, [[0, -0.2], [0.45, 0], [0.45, 0.2], [0, 0.45]], carved, 0, 4.1, 0); const y = storeys(3, 3, 4.4, [1.7, 1.5, 1.2], 0.42, 0.42, 4.4); m.turn([[0.75, 0], [0.75, 0.25], [1.05, 0.45], [1.1, 0.8], [0.85, 1.25], [0.35, 1.55], [0.02, 1.65]], marble, { flutes: 8, depth: 0.08, y }); finial(m, 0, y + 1.6, 0, 1); });
// Flat-roofed pavilion at the end of the walk, on its mapped footprint: five bays by two.
m.at(41.3, 0, 21.5, 0, () => { block(-5, -10, 5.4, 10.5, FOOT, 0); m.box(9.6, 0.5, 21, 0.1, 4.3, 0, marble).cornice(9.6, 21, [[0, 0.1], [0.5, 0.2], [0.5, 0.5], [0, 0.75]], marble, 0.1, 4.2, 0); for (const x of [-4.3, 4.5]) for (let i = 0; i <= 5; i++) m.box(0.6, 4.4, 0.6, x, 0, -9.8 + i * 3.92, marble); for (const z of [-9.8, 9.8]) m.box(0.6, 4.4, 0.6, 0.1, 0, z, marble); m.at(4.5, 0, 0, PI / 2, () => m.row(5, 3.92, (x) => { m.panel([[-1.96, 1.2], ...arch(3.1, 0, 0.8, "pointed", 8), [1.96, 1.2]], [], 0.3, x, 3.1, -0.15, marble); m.rail(3.3, 1, x, 0, 0, marble, 0.44, 3.3); })); m.at(0.1, 0, -9.8, PI, () => m.row(2, 4.4, (x) => m.panel([[-2.2, 1.2], ...arch(3.5, 0, 0.8, "pointed", 8), [2.2, 1.2]], [], 0.3, x, 3.1, -0.15, marble))); });

/* ==== South side of the hill ==== */
const G = (x, z) => { const { x0, z0, step, wide, y } = relief, u = max(0, min(wide - 1.001, (x - x0) / step)), v = max(0, min(y.length / wide - 1.001, (z - z0) / step)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = (p, q) => y[q * wide + p]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
/** Weathered granite boulder from its foot at y, a by b wide and h high, with flat faces and cracks. */
function boulder(x, z, y, a, b, h, turn, seed, tone = 0) {
  const g = new IcosahedronGeometry(1, 9), p = g.attributes.position, w = (k) => seeded(seed * 7.3 + k) * 6;
  for (let i = 0; i < p.count; i++) { const [u, v, q] = [p.getX(i), p.getY(i), p.getZ(i)], wave = 0.13 * sin(2.1 * u + w(1)) * cos(1.7 * v + w(2)) + 0.09 * sin(3.6 * q + w(3) + 1.3 * v) + 0.045 * sin(7 * u + 4 * v + w(4)) * cos(6 * q + w(5)), crack = 0.07 * Math.exp(-((sin(2.3 * u + 1.9 * q + w(6)) / 0.09) ** 2)), box = 1 / max(abs(u), abs(v), abs(q), 0.62) ** 0.55, k = (0.93 + wave - crack) * box; p.setXYZ(i, u * a * k, (v * 0.5 * k + 0.36) * h, q * b * k); }
  g.computeVertexNormals(); return m.at(x, y, z, turn, () => m.add(g, granite[tone]));
}
/** Bougainvillea: clumps of leaves with flowers over them. */
const bloom = (x, y, z, r, seed, flower = magenta) => { for (let i = 0; i < 11; i++) { const a = i * 2.4 + seed, d = r * (0.25 + 0.75 * seeded(seed + i)), q = r * (0.3 + 0.22 * seeded(seed * 3 + i)); clump(m, q, x + d * cos(a), y + 0.25 * r * seeded(i + seed * 5) - 0.18 * d, z + d * sin(a), i % 3 === 0 ? leafy : i % 3 === 1 ? flower : seeded(i + seed) > 0.5 ? leafy : flower, seed + i, 0.8); } };
const FLOOR = -10;
// Massif of boulders between the shrines and the pavilion, with flowers hanging over it.
[[47.6, 46.6, -11, 5, 4, 12.4, 0.3, 1, 0], [53.6, 45, -11, 4.6, 3.8, 12, -0.4, 2, 0], [58.8, 41.6, -11, 4, 3.6, 10.4, 0.8, 3, 1], [63.4, 38.8, -12, 3.4, 3.2, 8, 0.1, 4, 1], [44.6, 40.4, -9, 4.8, 4, 11.6, 1.1, 5, 0], [51.6, 38.6, -7, 4.8, 4, 9.6, 0.5, 6, 1], [57, 35.6, -8, 4, 4, 8.6, -0.7, 7, 0], [66.6, 42.6, -13, 2.3, 2.1, 4.6, 0.4, 8, 0], [38, 41, -9, 3.8, 3.6, 11, 0.2, 9, 1], [37.4, 48, -10, 3.4, 3, 6.6, 0.9, 10, 0], [62, 44.4, -11.5, 2.4, 1.6, 4.4, 1.2, 11, 2]].forEach((q) => boulder(...q));
boulder(74.4, 44.6, G(74, 45) - 1, 3, 2.4, 6.6, 0.5, 12, 2); boulder(72.6, 41, G(72, 41) - 1, 2, 1.8, 3.4, 1.4, 13, 2);
[[55.6, 1.6, 40.6, 1.7, 1], [59.4, 0.2, 38.6, 1.5, 2], [62.2, -2.6, 37.4, 1.4, 3], [51, 2.2, 42, 1.3, 4], [48.4, 1.6, 43, 1.1, 5], [64.6, -6.4, 41.6, 1.5, 6], [65.6, -7.8, 43.6, 1.3, 7]].forEach(([x, y, z, q, i]) => bloom(x, y, z, q, i, i % 3 ? magenta : pinkish));
/* ---- Terrace of the shrines on a wall of dressed stone ---- */
const court = [[66, 45.6], [67, 52.4], [61, 65], [50, 65], [40.4, 60], [40.4, 50.6], [50, 47.6]];
m.slab(court, [], -18, 18 + FLOOR, rubble).slab(court, [], FLOOR, 0.08, paving);
for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4]]) parapet(...court[a], ...court[b], FLOOR, FLOOR, 0);
m.at(55.5, 0, 66.3, 0, () => { for (let i = 0; i < 16; i++) m.box(0.72, 14, 2.2, 5 - i * 0.7, FLOOR - 14 - i * 0.24, 0, i % 2 ? tread : marble); }); parapet(61, 67.3, 50, 67.3, FLOOR, FLOOR - 3.8, 0);
/** Shrine under a broad flat eave with its own small tower. */
const shrine = (x, z, turn, k) => m.at(x, FLOOR + 0.05, z, turn, () => {
  m.box(3.9, 0.35, 4.3, 0, 0, 0, marble); m.box(2.5, 2.3, 2.3, 0, 0.35, -0.7, marble).box(1, 1.9, 0.08, 0, 0.35, 0.48, dark); for (const u of [-1.6, 1.6]) for (const v of [-1.8, 0.2, 1.9]) m.box(0.42, 2.3, 0.42, u, 0.35, v, marble).box(0.66, 0.22, 0.66, u, 2.42, v, carved);
  m.box(6.2, 0.16, 6.2, 0, 2.75, 0, marble).cornice(3.6, 3.8, [[1.3, 0], [0, 0.35]], carved, 0, 2.9, 0); m.box(3.1, 0.9, 1.7, 0, 2.9, 1.3, marble); for (let i = 0; i < 3; i++) m.box(2.5 - i * 0.7, 0.36, 1.3 - i * 0.3, 0, 3.8 + i * 0.36, 1.25, i % 2 ? carved : marble); for (const u of [-1.1, 0, 1.1]) finial(m, u, 3.9 + (u ? 0 : 1), 1.3, 0.4);
  m.at(0, 0, -0.8, 0, () => shikhara(2.7, 2.7, 2.9, { bend: 3, shrink: 0.56, courses: 7, spurs: [[0.42, 0.1, 0.66]], tip: 0.6 })); void k;
});
shrine(62, 49.6, 0.9, 1); shrine(56.2, 58.6, 0.9, 2);
m.at(58.2, FLOOR + 0.05, 53.2, 0.9, () => { m.box(3.4, 0.3, 3.4, 0, 0, 0, marble).box(3.9, 0.3, 3.9, 0, 1.75, 0, marble); for (const a of [-1, 1]) for (const b of [-1, 0, 1]) m.box(0.26, 1.5, 0.26, a * 1.5, 0.3, b * 1.5, marble); for (let i = 0; i < 3; i++) m.box(2.2 - i * 0.6, 0.28, 2.2 - i * 0.6, 0, 2.05 + i * 0.28, 0, carved); finial(m, 0, 2.9, 0, 0.7); m.rod([1.3, 2, 1.3], [1.3, 4.4, 1.3], 0.03, brass, 5); m.box(0.05, 0.5, 0.8, 1.3, 3.8, 1.7, mat(0xe8921f, "smooth", 0, 0.7)); });
m.at(49, FLOOR + 0.05, 61.6, 0.5, () => { m.box(2.4, 2.3, 2.4, 0, 0, 0, marble).box(1.1, 1.2, 0.06, 0, 0.8, 1.21, dark).box(4, 0.16, 4, 0, 2.3, 0, marble); for (let i = 0; i < 5; i++) m.box(2.8 - i * 0.5, 0.26, 2.8 - i * 0.5, 0, 2.46 + i * 0.26, 0, i % 2 ? carved : marble); disc(0.42, 0.45, 0, 3.7, 0); finial(m, 0, 4.1, 0, 0.6); });
/* ---- Lift tower with clocks and the footbridge to the top of the hill ---- */
const DECK = 3;
m.at(42.4, 0, 55, 0.26, () => {
  m.box(3.3, 26.2, 3.3, 0, -16, 0, marble); for (let y = -9; y < 9; y += 2.6) m.box(3.36, 0.06, 3.36, 0, y, 0, shade);
  m.box(3.3, 4.6, 1.7, 0, 5.6, -2.4, marble); for (const u of [-1.3, 1.3]) pillar(u, DECK, -3, 2.6, 0.17); m.box(1.5, 2.1, 0.08, 0, DECK, -1.68, dark);
  m.at(0, 0, -0.85, 0, () => { m.cornice(3.4, 5.1, [[0, 0], [1, 0.25], [1, 0.42], [0, 0.95]], carved, 0, 10, 0); m.box(3.2, 1, 4.9, 0, 10, 0, marble); m.cornice(3, 3.4, [[0, 0], [0.3, 0.1], [0.3, 0.3], [0, 0.45]], carved, 0, 11, 0); m.box(2.8, 0.7, 3.2, 0, 10.9, 0, marble); });
  for (const [t, z] of [[0, 1.68], [PI / 2, 1.68], [-PI / 2, 1.68]]) m.at(0, 0, 0, t, () => { const face = (q) => Array.from({ length: 24 }, (_, i) => [q * cos((i * PI) / 12), q * sin((i * PI) / 12)]); m.panel(face(0.92), [], 0.06, 0, 8.4, z, carved).panel(face(0.8), [], 0.05, 0, 8.4, z + 0.04, clock); for (let i = 0; i < 12; i++) { const a = (i * PI) / 6; m.box(0.07, 0.16, 0.03, 0.66 * sin(a), 8.32 + 0.66 * cos(a), z + 0.09, marble); } m.box(0.06, 0.55, 0.03, 0, 8.4, z + 0.1, dark).box(0.36, 0.06, 0.03, 0.18, 8.38, z + 0.1, dark); });
  m.at(0, 11.6, -0.85, 0, () => { m.turn([[1.25, 0], [1.25, 0.8], [1.45, 0.95], [1.1, 1.3], [1.05, 1.9], [0.5, 2.4], [0.1, 2.5]], marble, { flutes: 8, depth: 0.09 }); finial(m, 0, 2.5, 0, 0.9); });
});
{ const [a, b] = [[41.6, 51.8], [37, 35.4]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = -Math.atan2(b[1] - a[1], b[0] - a[0]); m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, t, () => { m.box(l, 1.1, 1.5, 0, DECK - 1.15, 0, marble).box(l, 0.16, 2.7, 0, DECK - 0.1, 0, marble); for (const s of [-1, 1]) m.rail(l, 1.1, 0, DECK, s * 1.2, marble, 0.44, 2.6); m.box(1.1, 12, 1.6, l / 2 - 4.4, DECK - 13, 0, marble); }); block(34.4, 31.6, 39.4, 35.6, -4, DECK, rubble); }
/* ---- Stair from the forecourt up to the gopuram, steel railings and the shelter at its foot ---- */
const climb = [[69.6, 51, -12.2], [68.4, 46.6, -10.4], [66.8, 30, -9.6], [62, 14, -8.6], [54, 2, -7], [47.4, -3.4, -6.2]];
for (let i = 1; i < climb.length; i++) { const [a, b] = [climb[i - 1], climb[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(abs(b[2] - a[2]) / 0.17)), t = -Math.atan2(b[1] - a[1], b[0] - a[0]); for (let k = 0; k < n; k++) { const u = (k + 0.5) / n; m.box(l / n + 0.05, 9, 5, a[0] + (b[0] - a[0]) * u, a[2] + ((b[2] - a[2]) * (k + 1)) / n - 9, a[1] + (b[1] - a[1]) * u, k % 2 ? tread : paving, t); } const s = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; for (const q of [-2.4, 2.4]) if (i > 1) parapet(a[0] + s[0] * q, a[1] + s[1] * q, b[0] + s[0] * q, b[1] + s[1] * q, a[2], b[2], q > 0 ? 6 : 0); else for (const h of [0.5, 1]) m.rod([a[0] + s[0] * q, a[2] + h, a[1] + s[1] * q], [b[0] + s[0] * q, b[2] + h, b[1] + s[1] * q], 0.045, tubes, 6); }
m.at(65.6, -10.4, 45.4, 0.1, () => { m.box(4.6, 0.12, 3.6, -0.4, 2.8, 0.6, tin); for (const a of [-2.4, 1.6]) for (const b of [-0.9, 2.1]) m.box(0.09, 2.9, 0.09, a, 0, b, tubes); });
for (const [x, z, y] of [[63.4, 27, -7.4], [60.6, 20, -6.6], [57, 12, -6], [52.6, 7, -4.6]]) { clump(m, 1.9, x - 1, y, z, leafy, x, 0.7); bloom(x - 0.6, y + 0.4, z + 1.6, 1.4, z + 3, x > 58 ? magenta : pinkish); }
/* ---- Bare rock of the northern slope below the terraces ---- */
[[27, -49, 8, 4.4, 5, 0.1, 31, 1], [12, -47, 7, 4, 4.4, -0.2, 32, 0], [-4, -45.4, 7, 4, 4.2, 0.2, 33, 1], [-19, -44, 7.4, 4.6, 4.4, 0, 34, 1], [-35, -43.4, 6.6, 4.6, 4, -0.3, 35, 0], [-49.4, -30, 4, 6.6, 4.4, 0.1, 36, 1], [-50, -16, 3.8, 6, 3.8, -0.1, 37, 0], [38.6, -46, 4, 4, 5, 0.4, 38, 2], [2, -52, 5, 3.4, 4, 0.5, 39, 2], [-24, -51, 6, 3.6, 4, -0.4, 40, 2]].forEach(([x, z, a, b, h, t, i, tone]) => boulder(x, z, G(x, z) - h * 0.45, a, b, h, t, i, tone));
[[35.6, -44, 1.2], [36.4, -39, 1], [20, -45, 1.1], [6, -41.6, 1]].forEach(([x, z, q], i) => bloom(x, G(x, z) + 1.4, z, q, 50 + i));
await m.finish({ edge: 3, reach: 7, rays: 28 });
