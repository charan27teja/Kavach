// Grounds of the Telangana Martyrs Memorial: its white arch towards the lake road, the lattice walls, two pavilions with
// vaulted roofs, raised beds, the lamps, and the park of 2025 between NTR Marg and the old lane, across from the Secretariat.
// Metres east and south of 78.47298, 17.40866. Read from two night aerials of August 2023 with fitted cameras
// (tmp/lm/l/ba_mar.py), about 3 m; the arch, beds and park from pictures at eye level of 2023 and 2025. The western
// pavilion is seen in one picture from the garden only, so its place is estimated.
import { Model, PI, arch, cos, mat, max, min, sin } from "./kit.mjs";
import { letters } from "./hitec/parts.mjs";
import relief from "./martyrs-relief.json";
const m = new Model("martyrs-site");
const white = mat(0xeceae4, "plaster", 0.14), trim = mat(0xf5f3ee, "smooth", 0, 0.6), roof = mat(0xdfe0dc, "smooth", 0, 0.5), iron = mat(0x1d1e20, "smooth", 0, 0.5, 0.3), gold = mat(0xb58a3c, "smooth", 0, 0.4, 0.6), dim = mat(0x20262b, "smooth", 0, 0.12, 0.3), lamp = mat(0xf4ead2, "smooth", 0, 0.4),
  granite = mat(0x8d8c8a, "paving", 0.2), hedge = mat(0x4c6a2c, "grass", 0.15), flowers = mat(0x9a5b3c, "grass", 0.1), wall = mat(0x5a7a3a, "grass", 0.25), wood = mat(0x94683f, "smooth", 0, 0.7), concrete = mat(0xc9c5bb, "concrete", 0.4), sign = mat(0x8a4b2a, "smooth", 0, 0.6), sand = mat(0xd6c7ab, "plaster", 0.3), green = mat(0x3f6b3c, "smooth", 0, 0.6), steel = mat(0x9aa1a6, "smooth", 0, 0.45, 0.4);
const G = (x, z) => { const { x0, z0, step, wide, y } = relief, u = max(0, min(wide - 1.001, (x - x0) / step)), v = max(0, min(y.length / wide - 1.001, (z - z0) / step)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = (p, q) => y[q * wide + p]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
const run = (pts, step, fn) => { for (let k = 1; k < pts.length; k++) { const [a, b] = [pts[k - 1], pts[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.round(l / step)); for (let i = 0; i < n; i++) { const p = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], q = p(i / n), r = p((i + 1) / n), c = p((i + 0.5) / n); m.at(c[0], min(G(...q), G(...r)), c[1], -Math.atan2(b[1] - a[1], b[0] - a[0]), () => fn(l / n, i, n)); } } };
const lantern = (x, y, z, s = 1) => { m.cyl(0.1 * s, 0.17 * s, 0.34 * s, x, y, z, lamp, 6); m.cyl(0.21 * s, 0.03 * s, 0.17 * s, x, y + 0.34 * s, z, iron, 6); };

/* ---- White wall with a railing of pickets, as along the road; the same without a gap along the northern promenade ---- */
const pale = (pts) => run(pts, 3.6, (l) => { m.box(l, 1.7, 0.26, 0, -0.9, 0, white); m.box(0.4, 3, 0.4, -l / 2, -0.9, 0, white).box(0.52, 0.12, 0.52, -l / 2, 2.1, 0, trim); m.box(l, 0.08, 0.1, 0, 1.95, 0, trim); const n = Math.round(l / 0.26); m.row(n, l / n, (u) => m.box(0.07, 1.2, 0.05, u, 0.8, 0, trim)); });
pale([[-65.4, -33.4], [-60.4, -20], [-52, -5], [-44, 4.6], [-32, 15.6], [-19, 24], [-4, 28.4], [6, 28.8], [58, 26.4]]); pale([[58, 26.4], [58.6, -46]]);
pale([[-66, -59.6], [-62, -71], [58, -71], [58, -64]]);

/* ---- The arch in the west: four carved pillars, a beam with the name and a stepped crest. Local +Z faces the road ---- */
m.at(-66.2, G(-66, -47), -46.6, -1.43, () => {
  for (const u of [-8.2, -3.9, 3.9, 8.2]) { m.box(1.7, 0.7, 1.7, u, -0.3, 0, white); m.box(1.35, 6.1, 1.35, u, 0.4, 0, white); m.box(1.7, 0.35, 1.7, u, 6.2, 0, trim).box(2, 0.3, 1.9, u, 6.5, 0, trim); for (const v of [-0.7, 0.7]) m.box(0.8, 4.2, 0.08, u, 1.3, v, trim); }
  m.box(19, 1.9, 1.7, 0, 6.8, 0, white); m.box(19.8, 0.35, 2.3, 0, 8.6, 0, trim); m.box(12.6, 0.9, 1.5, 0, 8.9, 0, white).box(10, 0.8, 1.4, 0, 9.7, 0, white);
  const c = arch(8, 0.1, 2.4, "round", 9); m.panel(c, [], 1.3, 0, 10.4, -0.65, white); m.ribbon(c, 0.35, 1.5, 0, 10.4, -0.75, trim); for (const u of [-2.2, 2.2]) m.box(2.2, 0.8, 0.1, u, 10, 0.72, trim); for (const u of [-7.6, 7.6]) m.box(3.4, 0.9, 0.1, u, 7.3, 0.88, trim);
  letters(m, "TELANGANA MARTYRS MEMORIAL", 0.42, 0, 7, 0.86, sign, { step: 0.8 }); letters(m, "TELANGANA", 0.5, 0, 7.75, 0.86, sign);
  // Leaves of white ironwork, the middle pair folded back.
  const leaf = (w) => { for (const y of [0.25, 1.4, 2.8]) m.box(w, 0.08, 0.06, 0, y, 0, trim); m.row(Math.round(w / 0.3), 0.3, (u) => m.box(0.05, 3.2, 0.05, u, 0.2, 0, trim)); };
  for (const s of [-1, 1]) { m.at(s * 3, 0, -1.6, PI / 2 - s * 0.25, () => leaf(3)); m.at(s * 6.05, 0, 0, 0, () => leaf(2.8)); }
});
m.at(-62.6, G(-63, -36), -36.4, 0.14, () => { m.box(5.4, 4.6, 3.6, 0, -0.5, 0, white); m.box(5.8, 0.2, 4, 0, 4.1, 0, trim); m.box(1.1, 1, 0.06, -1.4, 1.5, 1.83, dim); });

/* ---- Pavilions: open halls under a shallow vault, green with climbers on the long sides ---- */
const pavilion = (x, z, w, d) => m.at(x, G(x, z), z, 0, () => {
  m.box(w, 0.5, d, 0, -0.35, 0, granite); const n = 7;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const v = -d / 2 + 0.5 + (i * (d - 1)) / (n - 1); m.box(0.35, 3.4, 0.35, s * (w / 2 - 0.4), 0, v, trim); if (i < n - 1) m.box(0.16, 2.5, (d - 1) / (n - 1) - 0.4, s * (w / 2 - 0.4), 0.15, v + (d - 1) / (n - 1) / 2, wall); }
  const a = arch(w + 1.4, 0.15, 2.3, "round", 10).slice(1, -1); m.panel(a, [], d + 1.4, 0, 3.4, -d / 2 - 0.7, roof);
  for (const s of [-1, 1]) m.box(w - 1.4, 2.8, 0.08, 0, 0.1, s * (d / 2 - 1.2), dim);
});
pavilion(49.2, -36.6, 15, 28); pavilion(-41, -37, 13.4, 24);

/* ---- Long hall behind the promenade, two storeys with a blank band above, bowed slightly to the garden ---- */
for (let i = 0; i < 6; i++) {
  const at = (x) => [x, -74 - 3 * ((x - 25) / 33) ** 2], a = at(-8 + i * 11), b = at(3 + i * 11), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  m.at((a[0] + b[0]) / 2, G((a[0] + b[0]) / 2, -75), (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => {
    m.box(l, 8, 6, 0, -0.8, -3, sand); m.box(l, 0.3, 6.4, 0, 7.2, -3, trim); m.box(l, 2.3, 0.25, 0, 4.7, 0.1, white); m.box(l, 0.2, 0.7, 0, 4.4, 0.3, trim);
    m.row(3, l / 3, (u) => { m.box(1.5, 2.7, 0.1, u, 0.1, 0.05, dim); m.box(0.4, 4.5, 0.4, u + l / 6, -0.1, 0.2, trim); m.box(1, 0.7, 0.08, u, 3.2, 0.05, dim); });
  });
}
m.at(-6, G(-6, -78), -78.6, 0, () => m.box(5, 10.6, 5, 0, -0.8, -0.4, sand).box(5.4, 0.25, 5.4, 0, 9.8, -0.4, trim)); m.at(55, G(55, -78), -78.6, 0, () => m.box(4, 9.6, 4.6, 0, -0.8, -0.4, sand).box(4.4, 0.25, 5, 0, 8.8, -0.4, trim));

/* ---- Raised beds of grey granite with clipped hedges and flowers ---- */
const bed = (x, z, w, d, k = 0) => m.at(x, G(x, z), z, 0, () => { m.box(w, 1.05, d, 0, -0.4, 0, granite); m.box(w - 0.6, 0.3, d - 0.6, 0, 0.55, 0, k ? flowers : hedge); for (const s of [-1, 1]) { m.box(w - 0.5, 0.75, 0.55, 0, 0.6, s * (d / 2 - 0.55), hedge); m.box(0.55, 0.75, d - 0.5, s * (w / 2 - 0.55), 0.6, 0, hedge); } });
for (const [x, z, w, d, k] of [[-22, -28, 13, 7, 1], [-24, -40, 9, 9, 0], [-12, -42, 9, 7, 1], [-20, -52, 14, 5.4, 0], [32.4, -29, 8, 8, 0], [32.4, -41, 8, 8, 1], [31, -51.6, 11, 4.6, 0], [47.6, -11, 12, 6, 1], [47.6, 1, 12, 6, 0], [47.6, 13, 12, 6, 1]]) bed(x, z, w, d, k);
m.at(-15, G(-15, -34), -34, 0, () => { m.cyl(2.4, 2.4, 0.9, 0, -0.3, 0, granite, 28); m.cyl(2.1, 2.1, 0.1, 0, 0.55, 0, hedge, 28); });
for (const z of [-8, -5.4, -2.8]) m.box(2.2, 2.4, 2, 55, G(55, z), z, green); // generators beside the eastern fence

/* ---- Lamps with two hooked arms, floodlight mast ---- */
const hook = (x, z, turn = 0) => m.at(x, G(x, z), z, turn, () => { m.cyl(0.2, 0.15, 0.8, 0, -0.1, 0, iron, 8).cyl(0.07, 0.05, 5, 0, 0.5, 0, iron, 7); for (const s of [-1, 1]) { m.tube([[0, 5.2, 0], [s * 0.2, 5.8, 0], [s * 0.6, 6, 0], [s * 0.95, 5.7, 0], [s * 0.95, 5.35, 0]], 0.035, iron, 5, 9); lantern(s * 0.95, 4.85, 0, 1.4); } });
for (let x = -50; x < 56; x += 17) hook(x, -65); hook(-54, -46, PI / 2); hook(-50.6, -14, 0.9);
/* ---- Park of 2025: low hedges inside a black railing, benches, a mast of lights ---- */
const railing = (pts) => run(pts, 3, (l) => { m.box(l, 0.7, 0.3, 0, -0.45, 0, concrete); for (const y of [0.4, 1.35]) m.box(l, 0.05, 0.05, 0, y, 0, iron); const n = Math.round(l / 0.26); m.row(n, l / n, (u) => m.box(0.035, 1.2, 0.035, u, 0.25, 0, iron)); m.box(0.1, 1.7, 0.1, -l / 2, 0, 0, iron); m.ball(0.09, -l / 2, 1.75, 0, gold, 1, 6); });
railing([[-148.6, -52.8], [-148.6, 9.6], [-108, 9.6], [-108, -116], [-148.6, -116], [-148.6, -62]]);
const bench = (x, z, turn) => m.at(x, G(x, z), z, turn, () => { for (const s of [-1, 1]) { m.box(0.08, 0.45, 0.5, s * 0.8, 0, 0, iron); m.box(0.08, 0.5, 0.08, s * 0.8, 0.45, -0.28, iron); } for (let i = 0; i < 4; i++) m.box(1.9, 0.05, 0.1, 0, 0.45, -0.18 + i * 0.13, wood); for (let i = 0; i < 3; i++) m.box(1.9, 0.1, 0.04, 0, 0.58 + i * 0.14, -0.3, wood); });
for (let i = 0; i < 9; i++) { const z = -106 + i * 13.4; if (Math.abs(z + 57) < 8) continue; bench(-134.4, z, PI / 2); bench(-121.6, z + 5, -PI / 2); hook(-138.6, z + 6.6, PI / 2); hook(-117.4, z - 1.6, PI / 2); }
m.at(-128, G(-128, -56), -56.4, 0, () => { m.cyl(0.6, 0.6, 0.5, 0, -0.2, 0, concrete, 12).cyl(0.26, 0.13, 22, 0, 0, 0, steel, 10); m.ring(8, () => { m.rod([0, 21.6, 0], [0, 21.8, 1.2], 0.06, steel, 5); m.box(0.6, 0.4, 0.25, 0, 21.6, 1.3, dim); }); });
await m.finish({ edge: 5, reach: 5, rays: 20 });
