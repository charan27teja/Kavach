// State Central Library, the former Asafia Library of 1936, Afzal Gunj. A white palace front on a rough stone basement:
// a deep arched portal under a bracketed hood at the head of a splayed stair, wings with pointed windows and blue balconies,
// chamfered end pavilions. Plan from the mapped outline, 73 x 45 m. The two courtyards behind the front range come from the
// 4 m height map. Heights are scaled from photographs against the outline: floor 3.6 m, eaves 13 m, hood 18.6 m.
// The sides, the courtyards and the taller rear wing were not seen in photographs and are kept plain. Front faces +Z.
import { Model, PI, arch, cos, dark, mat, sin } from "./kit.mjs";
import * as T from "three";
const wall = mat(0xe7e2d5, "plaster", 0.36), trim = mat(0xf0ece2, "plaster", 0.25), worn = mat(0xb1ada2, "plaster", 0.75), stone = mat(0x837b71, "ashlar", 0.55), tread = mat(0xbdb8ae, "marble", 0.5), roof = mat(0xb4aea2, "concrete", 0.6), blue = mat(0x86bcd6, "plaster", 0.2),
  teal = mat(0x3f8f86, "smooth", 0, 0.4), wood = mat(0x4b2f22, "smooth", 0.1, 0.6), glass = mat(0x4d5a55, "smooth", 0, 0.25, 0.2), iron = mat(0x6a6d6e, "smooth", 0.1, 0.5, 0.3);
const m = new Model("library"), F = 3.6, E = 13.0, side = (fn) => [-1, 1].forEach(fn);

/** Row of pierced lozenges between two rails, along X. */
function lattice(l, y, h, z = 0, mt = worn, step = 0.72) {
  m.box(l, 0.14, 0.24, 0, y, z, mt).box(l, 0.13, 0.26, 0, y + h - 0.13, z, mt); const n = Math.max(1, Math.round(l / step)), b = l / n, a = Math.atan2(h - 0.2, b), k = Math.hypot(b, h - 0.2);
  m.row(n, b, (x) => { for (const s of [-1, 1]) m.add(new T.BoxGeometry(k, 0.09, 0.09).rotateZ(s * a).translate(x, y + h / 2, z), mt); }); const p = Math.max(1, Math.round(l / 3.6)); for (let i = 0; i <= p; i++) m.box(0.24, h + 0.08, 0.3, -l / 2 + (i * l) / p, y, z, mt);
}
/** Eave on paired brackets with the lattice parapet above. The wall face is z = 0. */
function eaves(l, y = E, out = 0.95) {
  m.add(new T.BoxGeometry(l + out * 1.5, 0.14, out + 0.15).rotateX(0.14).translate(0, y, out / 2), trim); m.box(l + 0.3, 0.2, 0.3, 0, y + 0.02, 0.05, trim); m.at(0, 0, 0.12, 0, () => lattice(l + 0.2, y + 0.2, 1.05));
  const n = Math.max(1, Math.round(l / 2)); m.row(n, l / n, (x) => { for (const d of n > 1 ? [-0.3, 0.3] : [0]) m.corbels(0.4, 1, 0.95, out * 0.72, x + d, y - 1.02, 0, trim, 0.2); });
}
/** Pointed window in a shallow panel, with a slit above. */
function light(x, h = 3.3) {
  m.panel(arch(1.7, h, 1.0, "pointed", 9).map(([a, b]) => [a + x, b]), [], 0.05, 0, F + 1.15, 0.01, glass); m.ribbon(arch(1.9, h, 1.1, "pointed", 9).map(([a, b]) => [a + x, b + F + 1.15]), 0.2, 0.14, 0, 0, 0, trim); m.box(0.07, h + 0.7, 0.05, x, F + 1.15, 0.07, trim).box(1.6, 0.07, 0.05, x, F + 2.6, 0.07, trim).box(1.6, 0.07, 0.05, x, F + 1.1 + h, 0.07, trim).box(2.2, 0.16, 0.25, x, F + 0.98, 0.08, trim);
  m.ribbon([[x - 1.6, F + 0.7], [x - 1.6, F + 6.3], [x + 1.6, F + 6.3], [x + 1.6, F + 0.7]], 0.1, 0.06, 0, 0, 0, trim); m.box(1.15, 0.5, 0.06, x, E - 1.75, 0.02, glass).box(1.35, 0.1, 0.1, x, E - 1.86, 0.03, trim);
}
/** Basement window with a white surround. */
const cellar = (x, w = 0.95, h = 1.5) => m.box(w + 0.36, h + 0.3, 0.1, x, 0.95, 0.03, trim).box(w, h, 0.14, x, 1.08, 0.03, wood);
/** Balcony on brackets along X. */
function balcony(l) { m.box(l, 0.18, 1.35, 0, F + 0.12, 0.62, blue); m.corbels(l, 1.9, 0.9, 1.05, 0, F - 0.72, 0, blue, 0.24); m.at(0, 0, 1.2, 0, () => lattice(l, F + 0.3, 1.0, 0, blue, 0.42)); }

// Mass: front range with end pavilions, rear hall, two rear wings and low links that close the courts.
const body = [[-36.4, -18.7], [36.2, -18.7], [36.2, 0], [31.3, 0], [31.3, 16.8], [29.9, 18.2], [26.9, 18.2], [25.5, 16.8], [25.5, 15.2], [-25.9, 15.2], [-25.9, 16.8], [-27.3, 18.2], [-30.9, 18.2], [-32.3, 16.8], [-32.3, 0], [-36.4, 0]];
const courts = [[[-14.6, -15.2], [-9.4, -15.2], [-9.4, 1.6], [-14.6, 1.6]], [[9.4, -15.2], [16.8, -15.2], [16.8, 1.6], [9.4, 1.6]]];
m.slab(body.map(([x, z]) => [x * 1.004, z * 1.006]), courts, -1.5, F + 1.5, stone); m.slab(body, courts, F, E - F + 0.1, wall); m.slab(body.map(([x, z]) => [x * 0.99, z * 0.985]), courts, E + 0.1, 0.12, roof); m.slab(body.map(([x, z]) => [x * 1.007, z * 1.012]), courts, F - 0.16, 0.3, trim);
for (const c of courts) m.slab(c, [], -0.1, 0.25, roof);
m.box(18.6, E - F + 1.4, 24, 0, F, -8.7, wall).box(18.2, 0.12, 23.6, 0, E + 1.4, -8.7, roof); m.box(20.6, 3.6, 17.6, -25.6, E, -9.6, wall).box(20.3, 0.12, 17.3, -25.6, E + 3.6, -9.6, roof);
m.at(-25.6, 0, -9.6, 0, () => { for (const [l, x, z, t] of [[20.6, 0, 8.8, 0], [20.6, 0, -8.8, PI], [17.6, 10.3, 0, PI / 2], [17.6, -10.3, 0, -PI / 2]]) m.at(x, 0, z, t, () => { m.row(Math.round(l / 3.4), 3.4, (u) => m.box(1.5, 1.4, 0.08, u, E + 1.3, 0.02, glass).box(1.8, 0.1, 0.4, u, E + 2.75, 0.12, trim)); m.box(l + 0.5, 0.22, 0.6, 0, E + 3.6, 0.1, trim); }); });

// Dress every outer wall by its length.
m.walls(body, (l, i) => {
  if (l > 1.4) eaves(l);
  if (l > 40) return;
  if (l > 14) { const n = Math.floor((l - 1) / 4); m.row(n, 4, (x) => { light(x); cellar(x); }); if (l > 17.5) return; }
  else if (l > 3.3 && l < 5.5) { m.box(0.9, 3.4, 0.08, 0, F + 1.6, 0.02, trim).box(0.62, 3.0, 0.1, 0, F + 1.8, 0.03, glass); cellar(0, 0.7, 1.2); }
  else if (l > 2.6) { niche(0, F + 1.7); cellar(0, 0.7, 1.2); }
});
function niche(x, y, w = 1.5) {
  m.panel(arch(w, 1.9, 1.1, "pointed", 9).map(([a, b]) => [a + x, b + y]), [], 0.04, 0, 0, 0.02, worn); m.ribbon(arch(w + 0.35, 1.95, 1.25, "pointed", 9).map(([a, b]) => [a + x, b + y]), 0.3, 0.16, 0, 0, 0, trim); m.ribbon(arch(w + 0.95, 2.0, 1.55, "pointed", 9).map(([a, b]) => [a + x, b + y]), 0.08, 0.08, 0, 0, 0, trim);
}
// Front wings between portal and pavilions: four windows over a balcony.
side((s) => m.at(s * 17.6, 0, 15.2, 0, () => { m.row(4, 3.9, (x) => { light(x); cellar(x); }); balcony(15.4); }));

// Portal.
const Z = 22.7, half = 9.35, cut = 1.45, C = F + 8.6, R = 5.25, ring = (r, n = 26, a0 = 0, a1 = PI) => Array.from({ length: n + 1 }, (_, i) => { const a = a1 + ((a0 - a1) * i) / n; return [r * cos(a), C + r * sin(a)]; });
const plan = [[-half, 13], [half, 13], [half, Z - cut], [half - cut, Z], [-half + cut, Z], [-half, Z - cut]];
m.slab(plan.map(([x, z]) => [x * 1.008, z * 1.002]), [], -1.5, F + 1.5, stone);
const hole = arch(6.7, 7.35, 3.3, "round", 14), W = half - cut;
m.panel([[-W, F], [W, F], [W, E], [R, E], ...ring(R, 26, Math.asin((E - C) / R), PI - Math.asin((E - C) / R)).reverse(), [-R, E], [-W, E]], [hole.map(([a, b]) => [a, b + F + 0.012])], 4.6, 0, 0, Z - 4.6, wall);
side((s) => { m.slab([[s * W, Z - 0.01], [s * half, Z - cut], [s * half, 13], [s * W, 13]], [], F, E - F, wall); });
m.box(2 * W, E - F, Z - 4.6 - 13, 0, F, (Z - 4.6 + 13) / 2, wall).box(2 * half - 0.5, 0.12, Z - 13.6, 0, E - 0.02, (Z + 13) / 2 - 0.4, roof);
// Barrel behind the hood.
{ const outer = ring(R + 0.05, 26, 0, PI), pos = []; for (let i = 1; i < outer.length; i++) { const [a, b] = [outer[i - 1], outer[i]]; pos.push([a[0], a[1], 10], [a[0], a[1], Z], [b[0], b[1], 10], [b[0], b[1], 10], [a[0], a[1], Z], [b[0], b[1], Z]); } const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos.flat(), 3)); g.computeVertexNormals(); m.add(g, worn); m.at(0, 0, 10, PI, () => m.panel(outer.map(([x, y]) => [-x, y]).reverse(), [], 0.05, 0, 0, 0, wall)); }
// Hood: a thin curved slab on radial brackets with the lattice riding on it.
{ const r0 = R + 0.12, r1 = R + 0.32, o = ring(r1, 30), i = ring(r0, 30).reverse(); m.panel([...o, ...i], [], 2.1, 0, 0, Z - 0.9, trim); const n = 30, h = 0.95, w = (PI * (r1 + h / 2)) / n; for (let k = 0; k < n; k++) { const a = ((k + 0.5) * PI) / n; m.add(new T.BoxGeometry(w * 1.02, 0.13, 0.3).rotateZ(a - PI / 2).translate((r1 + 0.05) * cos(a), C + (r1 + 0.05) * sin(a), Z + 0.95), worn); m.add(new T.BoxGeometry(w * 1.12, 0.13, 0.3).rotateZ(a - PI / 2).translate((r1 + h) * cos(a), C + (r1 + h) * sin(a), Z + 0.95), worn); for (const s of [-1, 1]) m.add(new T.BoxGeometry(Math.hypot(w, h), 0.09, 0.1).rotateZ(a - PI / 2 + s * Math.atan2(h, w)).translate((r1 + h / 2) * cos(a), C + (r1 + h / 2) * sin(a), Z + 0.95), worn); }
  for (let k = 0; k < 13; k++) { const a = (PI * (k + 0.5)) / 13, g = new T.Shape([[0, 0], [0.16, -0.34], [0.5, -0.5], [0.95, -0.2], [1.05, 0], [0, 0]].map((p) => new T.Vector2(...p))); m.add(new T.ExtrudeGeometry(g, { depth: 0.26, bevelEnabled: false }).translate(0, 0, -0.13).rotateY(-PI / 2).rotateZ(a - PI / 2).translate(r0 * cos(a), C + r0 * sin(a), Z), trim); } }
// Flat eaves on both shoulders, round the chamfers.
side((s) => { m.at(s * (R + 0.5 + (W - R - 0.5) / 2), 0, Z, 0, () => eaves(W - R - 0.5)); m.at(s * (W + cut / 2), 0, Z - cut / 2, (s * PI) / 4, () => eaves(cut * 1.414)); m.at(s * half, 0, (Z - cut + 15.2) / 2, (s * PI) / 2, () => eaves(Z - cut - 15.2)); });
// Mouldings of the great arch, side niches with lamp stands, small panels.
m.at(0, F, Z, 0, () => {
  m.ribbon(arch(7.1, 7.35, 3.5, "round", 14), 0.22, 0.16, 0, 0, 0, trim); m.ribbon(arch(8.0, 7.35, 3.95, "round", 14), 0.5, 0.07, 0, 0, 0, trim); m.ribbon(arch(8.75, 7.35, 4.3, "round", 14), 0.12, 0.13, 0, 0, 0, trim);
  side((s) => { const x = s * 6.15; m.ribbon([[x - 1.45, 0.4], [x - 1.45, 7.3], [x + 1.45, 7.3], [x + 1.45, 0.4]], 0.1, 0.07, 0, 0, 0, trim); m.box(2.2, 0.95, 0.08, x, 7.75, 0.02, trim).box(1.8, 0.6, 0.1, x, 7.92, 0.03, wall); m.at(0, 0, 0, 0, () => niche(x, 1.7, 1.55));
    m.cyl(0.55, 1.05, 0.85, x, 0.85, 0.35, worn, 20).cyl(1.12, 1.12, 0.12, x, 1.7, 0.35, worn, 20).cyl(0.13, 0.07, 2.0, x, 1.8, 0.5, trim, 8); for (const d of [-0.4, 0, 0.4]) m.rod([x, 3.5, 0.5], [x + d, 3.85, 0.5], 0.03, iron, 4).ball(0.11, x + d, 3.95, 0.5, trim, 1, 8); });
});
// Back of the niche: door in a stepped frame, pierced screens, rose window.
m.at(0, F, Z - 4.55, 0, () => {
  m.box(2.15, 3.55, 0.08, 0, 0, 0.02, dark).box(0.5, 3.4, 0.1, -0.95, 0, 0.08, wood); for (const s of [-1, 1]) m.box(0.35, 3.9, 0.22, s * 1.28, 0, 0.1, trim).box(0.28, 4.7, 0.16, s * 1.75, 0, 0.08, trim); m.box(3, 0.35, 0.24, 0, 3.6, 0.1, trim).box(4.0, 0.28, 0.4, 0, 4.6, 0.14, trim).box(3.6, 0.6, 0.14, 0, 4.88, 0.06, trim).box(3.8, 0.12, 0.24, 0, 5.45, 0.08, trim);
  side((s) => { m.box(1.3, 3.5, 0.06, s * 2.65, 0.25, 0.01, dark); m.at(s * 2.65, 0, 0.1, 0, () => m.jali(1.2, 3.4, 0, 0.3, 0, trim, 0.3, 0.08)); }); m.box(6.6, 0.18, 0.16, 0, 6.7, 0.05, trim);
  m.at(0, 7.9, 0.04, 0, () => { m.cyl(0, 0, 0, 0, 0, 0, trim, 9); for (const [r0, r1, mt, d] of [[1.45, 1.75, trim, 0.2], [1.12, 1.24, teal, 0.14], [0.42, 0.5, teal, 0.14]]) m.panel(Array.from({ length: 28 }, (_, i) => [r1 * cos((i * PI) / 14), r1 * sin((i * PI) / 14)]), [Array.from({ length: 28 }, (_, i) => [r0 * cos((-i * PI) / 14), r0 * sin((-i * PI) / 14)])], d, 0, 0, 0, mt); m.panel(Array.from({ length: 24 }, (_, i) => [1.45 * cos((i * PI) / 12), 1.45 * sin((i * PI) / 12)]), [], 0.03, 0, 0, 0, dark); for (let i = 0; i < 12; i++) m.add(new T.BoxGeometry(0.75, 0.09, 0.08).translate(0.82, 0, 0.08).rotateZ((i * PI) / 6), teal); });
});
m.box(6.7, 0.06, 4.6, 0, F, Z - 2.3, tread);
// Splayed stair between stone blocks.
{ const n = 23, h = F / n; for (let i = 0; i < n; i++) { const d = (i + 1) * 0.36, w = 4.6 + 7.6 * Math.pow((i + 1) / n, 1.25); m.slab([[-w + 0.9, Z - 0.2], [w - 0.9, Z - 0.2], [w, Z + d], [-w, Z + d]], [], F - (i + 1) * h, h, tread); }
  m.box(9.4, 0.1, 0.9, 0, F - 0.02, Z + 0.1, tread); side((s) => m.box(4.3, F - 0.2, 2.5, s * 7.6, 0, Z + 1.15, stone).box(4.55, 0.24, 2.75, s * 7.6, F - 0.24, Z + 1.15, trim)); }
m.cyl(0.07, 0.03, 6.5, 0, C + R + 0.2, Z - 1.5, iron, 8);

// Rear: hall wall with a bowed porch of three bays on paired columns.
m.at(0, 0, -20.7, PI, () => {
  eaves(18.6, E + 0.3, 0.8); side((s) => { m.box(1.0, 2.6, 0.08, s * 8, F + 1.4, 0.02, wood).box(1.5, 0.2, 0.4, s * 8, F + 4.2, 0.12, trim); cellar(s * 8); });
  const Rb = 11, bow = (r, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = -0.6 + (1.2 * i) / n; return [r * sin(a), r * cos(a) - 8.6]; }), deck = [[-6.4, -0.2], ...bow(Rb), [6.4, -0.2]];
  m.slab(deck, [], -1.5, F + 1.5, stone).slab(bow(Rb + 0.2).concat([[6.4, -0.2], [-6.4, -0.2]]), [], F, 0.22, trim).slab(bow(Rb + 0.8).concat([[6.9, -0.2], [-6.9, -0.2]]), [], F + 6.1, 0.2, trim).slab(bow(Rb).concat([[6.2, -0.2], [-6.2, -0.2]]), [], F + 5.2, 0.9, trim); m.box(11.4, 5, 0.06, 0, F + 0.2, 0.03, worn); for (const x of [-3.4, 0, 3.4]) m.box(1.4, 2.7, 0.1, x, F + 0.2, 0.05, wood);
  for (let i = 0; i < 6; i++) { const a = -0.5 + (i * 1.0) / 5, x = Rb * sin(a), z = Rb * cos(a) - 8.6; m.at(x * 0.985, 0, z - 0.25, a, () => lattice(2.15, F + 0.2, 1.05, 0, trim, 0.7)); m.at(x * 1.03, 0, z + 0.45, a, () => lattice(2.35, F + 6.3, 0.95, 0, worn, 0.5)); }
  for (const a of [-0.55, -0.24, -0.18, 0.18, 0.24, 0.55]) m.cyl(0.2, 0.17, 3.7, (Rb - 0.35) * sin(a), F + 1.2, (Rb - 0.35) * cos(a) - 8.6, trim, 12).box(0.6, 0.35, 0.6, (Rb - 0.35) * sin(a), F + 4.85, (Rb - 0.35) * cos(a) - 8.6, trim); cellar(0, 1.3, 2.2); side((s) => cellar(s * 4));
});
side((s) => m.at(s * 23, 0, -18.7, PI, () => { m.row(6, 4, (x) => { light(x); cellar(x); }); }));
await m.finish({ edge: 4, reach: 7, rays: 28 });
