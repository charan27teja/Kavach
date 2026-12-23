// Osmania University Arts College, 1939: pink granite, a tall keyhole portal between two towers, and long wings with
// a pointed arcade over a loggia of paired columns. Plan from the mapped outline, heights and bays from front views.
import { Model, PI, arch, dark, mat, steel } from "./kit.mjs";
const pink = mat(0xdcbba6, "concrete", 0.16), trim = mat(0xe2c6b2, "concrete", 0.12), inner = mat(0xe3dccd, "plaster", 0.2), base = mat(0xcba590, "concrete", 0.3), shaft = mat(0x7d5d50, "smooth", 0, 0.45), roof = mat(0xa99d8f, "concrete", 0.55), wood = mat(0x6b2a22, "smooth", 0, 0.6), lawn = mat(0x64793f, "grass", 0.2), paving = mat(0xb9a793, "paving", 0.3), pool = mat(0x5f93a6, "smooth", 0, 0.08);
const m = new Model("arts"), H = 16.7, B = 3.4, U = 8.7, AX = 1.05, FRONT = 51;
// Two narrow paved courts, one either side of a central range, each crossed by a three-arched link. Photographs show
// their width and storeys. Their exact position inside the mapped block is estimated.
const box4 = (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], courts = [[-24, -12], [14, 26]].map(([a, b]) => [a, -40, b, 24]), G = 2.4;
const outer = [[-50.2, -57], [50.8, -57], [50.8, 20.7], [54.2, 20.7], [54.2, FRONT], [-54.1, FRONT], [-54.1, 20.7], [-50.2, 20.7]], solidPart = outer.map(([x, z]) => [Math.sign(x) * (Math.abs(x) - 0.2), z > 47.4 ? 47.4 : z + (z < 0 ? 0.2 : 0)]);
const hole = courts.map((c) => box4(...c)), wide = courts.map(([a, b, c, d]) => box4(a - G, b - G, c + G, d + G));
m.slab(solidPart, hole, 0, B, inner).slab(solidPart, wide, B, H - 2.6 - B, inner); for (const [k, w] of wide.entries()) m.slab(w, [hole[k]], U - 0.45, 0.4, inner);
m.slab(outer.map(([x, z]) => [x * 0.998, z * 0.998]), hole, H - 2.6, 0.55, roof); for (const h of hole) m.slab(h, [], 0, 2.2, paving);
/** String course and parapet with small pointed posts. */
const crown = (l, y, z = 0) => { m.box(l + 0.2, 0.35, 0.5, 0, y, z, trim).box(l, 1.25, 0.32, 0, y + 0.35, z - 0.1, pink).box(l, 0.18, 0.42, 0, y + 1.5, z - 0.1, trim); const n = Math.round(l / 0.62); m.row(n, l / n, (x, i) => m.box(0.24, i % 6 ? 0.28 : 0.55, 0.3, x, y + 1.68, z - 0.1, trim)); };
/** Pierced granite panel in a dark opening. */
const lattice = (w, h, x, y, z, q = trim, cell = 0.34) => m.box(w, h, 0.05, x, y, z, dark).jali(w, h, x, y, z + 0.1, q, cell, 0.08, 0.08);
const pairWindow = (x) => { for (const s of [-0.62, 0.62]) { m.box(1.15, 3.4, 0.14, x + s, U - 0.1, 0.02, trim).box(0.85, 2.2, 0.1, x + s, U + 0.9, 0.08, dark).panel(arch(0.75, 0.15, 0.75, "pointed", 6), [], 0.1, x + s, U + 3.4, 0.02, shaft); lattice(0.85, 0.75, x + s, U + 0.1, 0.07, trim, 0.24); } };
const gridWindow = (x) => { m.box(1.9, 3, 0.14, x, B + 1, 0.02, trim).box(1.5, 2.6, 0.1, x, B + 1.2, 0.08, dark); for (let i = 1; i < 5; i++) m.box(0.07, 2.6, 0.08, x - 0.75 + i * 0.3, B + 1.2, 0.13, trim); for (let i = 1; i < 6; i++) m.box(1.5, 0.07, 0.08, x, B + 1.2 + i * 0.43, 0.13, trim); };
const plinth = (l) => m.box(l + 0.1, 0.9, 0.35, 0, 0, 0.05, base).box(l, 0.3, 0.3, 0, B - 0.2, 0.05, trim).box(l, 0.25, 0.25, 0, U - 0.6, 0.04, trim);
const cellar = (x, n = 3) => m.row(n, 1.35, (u) => m.box(0.95, 1.7, 0.1, x + u, 0.95, 0.06, dark));
/** Solid stretch of wall with its three rows of windows. */
const solid = (l, n) => { m.box(l, H - 1.9, 0.6, 0, 0, -0.3, pink); plinth(l); crown(l, H - 2); m.row(n, l / n, (x) => { pairWindow(x); gridWindow(x); cellar(x); }); };
// Side and rear ranges.
m.walls(outer, (l, i) => { if (i !== 4) l < 6 ? m.box(l, H - 1.9, 0.6, 0, 0, -0.3, pink).at(0, 0, 0, 0, () => crown(l, H - 2)) : solid(l, Math.max(1, Math.round(l / 6.5))); });
// Courtyard walls: square openings on stepped brackets below, pointed arches on columns above.
const bays = (l, n, back) => { const b = l / n; m.arcade(n, b, U - 0.4 - 2.2, 0.6, 0, 2.2, -0.6, pink, { w: b * 0.62, spring: 4.2, rise: 0.4, foot: B - 2.2, kind: "flat" }).arcade(n, b, H - 2 - U + 0.4, 0.6, 0, U - 0.4, -0.6, pink, { w: b * 0.74, spring: 2.5, rise: 1.6, foot: 0.4, kind: "pointed", trim }); m.row(n, b, (x) => { for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) m.box(0.2 * (3 - k), 0.25, 0.55, x + s * (b * 0.31 - 0.1 * (3 - k)), 2.2 + 4.25 - 0.27 * (k + 1), -0.3, pink); m.cyl(0.13, 0.12, 2.3, x + s * b * 0.42, U + 0.1, -0.05, trim, 8); } m.rail(b * 0.74, 0.95, x, U, -0.3, trim, 0.34, b); if (back) m.box(1.2, 2.5, 0.08, x, B, 0.05 - G, wood).box(1.2, 2.5, 0.08, x, U, 0.05 - G, wood); }); crown(l, H - 2); };
for (const [a, z0, b, z1] of courts) { m.walls(box4(a, z0, b, z1), (l) => bays(l, Math.round(l / 3.8), true), true); const x = (a + b) / 2; for (const s of [-1, 1]) m.at(x, 0, -8 + s * 2, s > 0 ? 0 : PI, () => bays(b - a, 3, false)); m.box(b - a, 0.5, 3.4, x, U - 0.5, -8, inner).box(b - a, 0.4, 3.6, x, H - 2.4, -8, roof).box(b - a, B - 2.2, 3.2, x, 2.2, -8, pink); }
/** Front wing: solid ends and an open gallery, eleven pointed arches over four bays of paired columns. */
function wing(x0, x1, gap0, gap1) {
  const L = x1 - x0, g0 = x0 + gap0, g1 = x1 - gap1, G = g1 - g0; m.at((x0 + x1) / 2, 0, FRONT, 0, () => crown(L, H - 2));
  for (const [a, b] of [[x0, g0], [g1, x1]]) m.at((a + b) / 2, 0, FRONT, 0, () => { const l = b - a; m.box(l, H - 1.9, 3.8, 0, 0, -1.9, pink); plinth(l); pairWindow(0); gridWindow(0); cellar(0); });
  m.at((g0 + g1) / 2, 0, FRONT, 0, () => {
    m.box(G, B, 3.8, 0, 0, -1.9, pink); plinth(G); for (const x of [-1.5, -0.5, 0.5, 1.5]) cellar((x * G) / 4, 2); m.box(G, 0.75, 3.8, 0, U - 0.75, -1.9, pink); m.box(G, 14.8 - 13, 3.8, 0, 13, -1.9, pink);
    // Loggia: paired columns on a pierced parapet.
    m.row(5, G / 4, (x, i) => { for (const s of i === 0 ? [0.35] : i === 4 ? [-0.35] : [-0.5, 0.5]) m.box(0.85, 1, 0.85, x + s, B, -0.5, pink).cyl(0.33, 0.3, 2.6, x + s, B + 1, -0.5, trim, 12).box(0.8, 0.3, 0.8, x + s, B + 3.6, -0.5, trim).box(1.15, 0.65, 0.8, x + s, B + 3.9, -0.5, pink); });
    m.row(4, G / 4, (x) => { m.rail(G / 4 - 1.7, 0.95, x, B, -0.5, trim, 0.32, 3); m.box(1.2, 2.7, 0.08, x - 1.2, B, -3.55, wood).box(1.4, 1.5, 0.08, x + 1.2, B + 1, -3.55, dark); });
    // Upper gallery on slim columns.
    const b = G / 11; m.arcade(11, b, 13 - U, 0.55, 0, U, -0.75, pink, { w: b * 0.8, spring: 2.55, rise: 1.35, foot: 0, kind: "pointed", trim }); m.row(12, b, (x) => m.box(0.42, 0.95, 0.5, x, U, -0.45, trim).cyl(0.17, 0.15, 1.35, x, U + 0.95, -0.42, trim, 10).box(0.44, 0.3, 0.55, x, U + 2.3, -0.45, trim)); m.box(G + 0.4, 0.3, 0.9, 0, U - 0.3, 0.05, trim).corbels(G, 1.1, 0.5, 0.5, 0, U - 0.8, 0, trim); m.rail(G, 0.95, 0, U, 0.15, trim, 0.32, b * 2); m.row(5, G / 5, (x) => m.box(1.2, 2.6, 0.08, x, U, -3.55, wood));
  });
}
wing(-54.1, -12.7, 7.8, 8.2); wing(14.8, 54.2, 6.8, 7.6);

/** Deep bracketed cornice under a pierced parapet. */
const brackets = (l, y, z, h) => { m.corbels(l, 0.92, h, 1.25, 0, y, z, trim, 0.5).box(l, 0.35, 0.5, 0, y - 0.35, z, trim).box(l + 2.4, 0.3, 1.8, 0, y + h, z + 0.4, trim); m.box(l + 2.2, 1.25, 0.12, 0, y + h + 0.3, z + 1.05, base).jali(l + 2.2, 1.25, 0, y + h + 0.3, z + 1.14, trim, 0.62, 0.14, 0.12).box(l + 2.4, 0.2, 0.4, 0, y + h + 1.55, z + 1.1, trim); const n = Math.round(l / 1.25); m.row(n + 1, (l + 2) / n, (x) => m.box(0.3, 0.35, 0.36, x, y + h + 1.75, z + 1.1, trim)); };
m.at(AX, 0, 0, 0, () => {
  const TZ = 54, PZ = 57.2, TW = 27.6, PW = 14, TT = 21.7, PT = 25.2;
  // Towers either side: lattice window, pointed window, three small lights.
  m.box(TW, TT - 1.7, 12, 0, 0, TZ - 9, pink); for (const s of [-1, 1]) m.box((TW - 5.9) / 2, TT - 1.7, 4, (s * (TW + 5.9)) / 4, 0, TZ - 2, pink); m.box(TW, TT - 1.7 - 18.8, 4, 0, 18.8, TZ - 2, pink).box(TW + 1, 0.4, 16, 0, TT - 1.9, TZ - 7.3, roof);
  for (const s of [-1, 1]) m.at(s * (PW + TW) / 4, 0, TZ, 0, () => { const w = (TW - PW) / 2;
    m.box(w, 0.9, 0.3, 0, 0, 0.05, base).box(w, 0.25, 0.2, 0, B, 0, trim); m.box(2.3, 3.4, 0.16, 0, B + 0.8, 0.02, trim).box(1.8, 0.35, 0.3, 0, B + 4.1, 0.1, trim); lattice(1.5, 2.5, 0, B + 1.2, 0.12, trim, 0.27);
    m.ribbon(arch(2.7, 3, 1.75, "pointed", 9), 0.22, 0.18, 0, 8.6, 0, trim).panel(arch(1.9, 2.9, 1.3, "pointed", 9), [], 0.1, 0, 8.7, 0, dark); m.jali(1.8, 3.4, 0, 8.7, 0.16, trim, 0.32, 0.08, 0.08); for (const e of [-1, 1]) m.cyl(0.13, 0.12, 2.1, e * 1.35, 9.3, 0.2, trim, 8); m.box(3.2, 0.3, 0.4, 0, 8.4, 0.1, trim);
    m.row(3, 1.15, (x) => { m.box(0.95, 2.1, 0.1, x, 15, 0.02, trim); lattice(0.72, 1.8, x, 15.15, 0.06, trim, 0.24); }); });
  for (const s of [-1, 1]) m.at(s * (PW + TW + 0.2) / 4, 0, TZ, 0, () => brackets((TW - PW) / 2 - 1, TT - 3.9, 0, 1.9)); for (const s of [-1, 1]) m.at((s * TW) / 2, 0, TZ - 7.5, (s * PI) / 2, () => { brackets(14, TT - 3.9, 0, 1.9); });
  // Portal block with a stilted keyhole opening.
  const half = [[2.95, B], [2.95, 13.4], [2.86, 14.3], [2.6, 15], [2.15, 15.55], [1.6, 15.9], [1.62, 16.35], [1.5, 17], [1.12, 17.7], [0.55, 18.25], [0, 18.65]], mouth = [...half.map(([x, y]) => [-x, y]), ...half.slice(0, -1).reverse()];
  m.panel([[-PW / 2, B], ...mouth, [PW / 2, B], [PW / 2, PT - 1.8], [-PW / 2, PT - 1.8]], [], 1.5, 0, 0, PZ - 1.5, pink); m.ribbon(mouth, 0.24, 0.12, 0, 0, PZ, trim); m.box(PW, B, 3.6, 0, 0, PZ - 1.8, pink).box(PW + 0.2, 0.9, 3.8, 0, 0, PZ - 1.8, base); for (const s of [-1, 1]) m.box((PW - 5.9) / 2, PT - B - 1.8, 5.6, (s * (PW + 5.9)) / 4, B, PZ - 2.9, pink); m.box(PW, PT - 20.4, 11, 0, 18.6, PZ - 5.6, pink).box(PW + 1, 0.4, 12, 0, PT - 2, PZ - 5.5, roof);
  // Back of the recess: door, three lattice lights, a small arched light, and stalactite brackets closing over them.
  m.box(6, 15.6, 0.6, 0, B, PZ - 5.6, pink).box(3.4, 3.6, 1.6, 0, 15.4, PZ - 2.9, trim).box(6, 0.5, 4.2, 0, 15.7, PZ - 3.6, trim); m.box(2.9, 4.5, 0.2, 0, B, PZ - 5.25, trim).box(2.2, 4, 0.2, 0, B, PZ - 5.18, wood); for (const x of [-0.55, 0.55]) m.box(0.06, 4, 0.08, x, B, PZ - 5.06, dark); m.box(0.08, 4, 0.1, 0, B, PZ - 5.05, dark);
  m.row(3, 1.05, (x) => { m.box(0.95, 2.7, 0.12, x, 8.9, PZ - 5.25, trim); lattice(0.75, 2.4, x, 9.05, PZ - 5.17, trim, 0.25); }); m.panel(arch(1.7, 1.3, 1.2, "pointed", 8), [], 0.12, 0, 12.4, PZ - 5.28, trim).panel(arch(1.25, 1.25, 0.9, "pointed", 8), [], 0.08, 0, 12.45, PZ - 5.16, dark).jali(1.1, 1.5, 0, 12.5, PZ - 5.02, trim, 0.26, 0.06, 0.06);
  for (const s of [-1, 1]) for (let k = 0; k < 13; k++) { const r = 0.2 + k * 0.155, y = 9.2 + k * 0.42; m.cyl(r, r + 0.1, 0.34, s * 2.95, y, PZ - 5.3, k % 2 ? trim : pink, 16).cyl(r * 0.6, r * 0.6 + 0.08, 0.34, s * 2.95, y + 1.2, PZ - 1.9, k % 2 ? trim : pink, 12); }
  for (let r = 0; r < 4; r++) m.row(7 - r, 0.8, (x) => m.box(0.6, 0.55, 0.6, x, 14 + r * 0.45, PZ - 5 + r * 0.55, trim, PI / 4));
  // Slim dark shafts at the corners of the block.
  for (const s of [-1, 1]) m.box(0.95, 0.8, 0.8, s * 6.35, B + 0.6, PZ + 0.1, shaft).cyl(0.27, 0.25, 11, s * 6.35, B + 1.4, PZ + 0.16, shaft, 12).turn([[0.25, 0], [0.5, 0.35], [0.5, 0.6], [0.35, 0.7]], shaft, { seg: 12, x: s * 6.35, y: B + 12.4, z: PZ + 0.16 });
  m.at(0, 0, PZ, 0, () => brackets(PW - 0.6, PT - 4.6, 0, 2.5)); for (const s of [-1, 1]) m.at((s * PW) / 2, 0, PZ - 5.6, (s * PI) / 2, () => brackets(10.6, PT - 4.6, 0, 2.5)); for (const x of [-0.9, 0.9]) m.rod([x, PT - 2, PZ - 4], [x, PT + 7, PZ - 4], 0.07, steel);
  // Double stair along the front, three cellar doors under the landing, urns on the low terraces.
  const S = PZ + 1.8; m.box(6.4, B, 3.4, 0, 0, PZ + 1.7, pink).box(6.6, 0.15, 3.6, 0, B, PZ + 1.7, trim); for (const x of [-1.8, 0, 1.8]) m.box(1.3, 2.3, 0.12, x, 0.1, PZ + 3.4, dark); m.rail(6.4, 1, 0, B + 0.1, PZ + 3.25, trim, 0.3, 3.2);
  for (const s of [-1, 1]) { for (let i = 0; i < 14; i++) m.box(0.34, B - (i + 1) * 0.227, 3.3, s * (3.35 + i * 0.33), 0, S, i % 2 ? trim : pink); m.rod([s * 3.2, B + 1.05, PZ + 3.25], [s * 7.8, 1.15, PZ + 3.25], 0.16, trim, 6).rod([s * 3.2, B + 0.35, PZ + 3.25], [s * 7.8, 0.4, PZ + 3.25], 0.14, trim, 6); for (let i = 0; i < 15; i++) m.box(0.12, 0.8, 0.12, s * (3.4 + i * 0.32), B + 0.3 - i * 0.212, PZ + 3.25, trim); m.box(0.5, 1.5, 0.5, s * 7.95, 0, PZ + 3.25, trim); m.steps(5.2, 6, 0.17, 0.42, s * 11, 0, TZ + 2, trim); m.box(5.2, 1.02, 2.1, s * 11, 0, TZ + 1, pink); m.cyl(0.2, 0.16, 1.5, s * 10.6, 1, TZ + 1.2, shaft, 8).turn([[0.12, 0], [0.62, 0.3], [0.68, 0.42], [0.1, 0.36]], shaft, { seg: 14, x: s * 10.6, y: 2.5, z: TZ + 1.2 }); m.cyl(0.2, 0.16, 1.2, s * 2.3, B + 0.15, PZ + 0.5, shaft, 8).turn([[0.12, 0], [0.62, 0.3], [0.68, 0.42], [0.1, 0.36]], shaft, { seg: 14, x: s * 2.3, y: B + 1.3, z: PZ + 0.5 }); }
});
// Forecourt: grass banks behind white pipe rails before the wings, and the basin and flower beds across the drive.
const flowers = mat(0xc9772e, "grass", 0.15), hedge = mat(0x48622f, "grass", 0.25), pipe = mat(0xe6e6e0, "smooth", 0, 0.5);
for (const [x0, x1] of [[-53, -16.5], [18.5, 53]]) { const l = x1 - x0, x = (x0 + x1) / 2; m.box(l, 1.6, 9.5, x, -1.5, 57, lawn); m.row(Math.round(l / 2.6), 2.6, (u) => m.ball(0.75, x + u, 0.55, 53.6, hedge, 1.1, 8)); for (const y of [0.45, 0.95]) m.rod([x0, y, 62], [x1, y, 62], 0.045, pipe, 5); const n = Math.round(l / 3.6); m.at(0, 0, 62, 0, () => m.row(n + 1, l / n, (u) => m.cyl(0.08, 0.08, 1.2, x + u, 0, 0, pipe, 6).ball(0.13, x + u, 1.25, 0, pipe, 1, 6))); }
m.at(-1.5, 0, 82, 0, () => { m.box(17, 1.55, 20, 0, -1.5, 0, lawn); for (const s of [-1, 1]) m.box(3, 0.5, 16, s * 6.4, 0, 0, flowers).box(0.5, 0.55, 19, s * 8.2, 0, 0, hedge); m.slab([[-4, 6], [4, 6], [4, -6], [-4, -6]], [[[-3.5, 5.5], [3.5, 5.5], [3.5, -5.5], [-3.5, -5.5]]], -0.5, 1.25, trim).box(7, 0.1, 11, 0, 0.4, 0, pool).cyl(0.35, 0.25, 1.1, 0, 0.3, 0, trim, 12).cyl(0.4, 1.1, 0.35, 0, 1.4, 0, trim, 16); });
await m.finish({ edge: 5, reach: 7, rays: 28 });
