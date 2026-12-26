// Osmania University Arts College, 1939: pink granite, a tall keyhole portal between two towers, and long wings with
// a pointed arcade over a loggia of paired columns. Plan from the mapped outline, heights and bays from front views.
// Roof, courts, dome and the gardens in front are measured on drone stills of 2022 to 2024 with fitted cameras; rays from
// two of them miss each other by less than a metre. The west side is drawn like the east side, the back is not on any still.
import { Model, PI, arch, cos, dark, mat, sin, steel } from "./kit.mjs";
const pink = mat(0xd9bda1, "concrete", 0.18), trim = mat(0xe0c8ae, "concrete", 0.14), inner = mat(0xe3dccd, "plaster", 0.2), base = mat(0xc8a68b, "concrete", 0.3), shaft = mat(0x7d5d50, "smooth", 0, 0.45), roof = mat(0xcfcbc3, "concrete", 0.5), lime = mat(0xe9e6de, "plaster", 0.25), wood = mat(0x6b2a22, "smooth", 0, 0.6), lawn = mat(0x72804f, "grass", 0.3, 0.95), paving = mat(0xb9a793, "paving", 0.3), pool = mat(0x5f93a6, "smooth", 0, 0.08);
const m = new Model("arts"), H = 16.7, B = 3.4, U = 8.7, AX = 1.05, FRONT = 51;
// Two pairs of paved courts, one either side of a central range, each pair divided by a three-arched link, and behind the
// hall a central court and a small one at the back.
const box4 = (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], courts = [[-34.8, -23.9], [23.7, 34.3]].map(([a, b]) => [a, -38.9, b, 23]), G = 2.4, middle = [-9.2, -31.6, 8.4, 13], small = [-9.6, -48.4, 9.4, -39.6];
const outer = [[-50.2, -57], [50.8, -57], [50.8, 20.7], [54.2, 20.7], [54.2, FRONT], [-54.1, FRONT], [-54.1, 20.7], [-50.2, 20.7]], // The body stands back behind the open galleries of the front and of both flanks.
  solidPart = [1, -1].flatMap((e) => { const half = [[50, -56.8], [50, -41.5], [47.2, -41.5], [47.2, 21], [53.9, 21], [53.9, 24.5], [50.6, 24.5], [50.6, 43], [53.9, 43], [53.9, 47.4]].map(([x, z]) => [e * x, z]); return e > 0 ? half : half.reverse(); });
const hole = [...courts, middle, small].map((c) => box4(...c)), wide = [...courts, middle].map(([a, b, c, d]) => box4(a - G, b - G, c + G, d + G)).concat([box4(...small)]);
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
/** A side with an open gallery between solid ends, `e` 1 on the east side. The front end lies `near` metres long, the rear one `far`. */
function flank(l, e, near, far, up, low) {
  const [a, b] = e > 0 ? [near, far] : [far, near], g = l - near - far, c = (a - b) / 2, bay = g / up, wide = g / low;
  crown(l, H - 2); m.box(l, 0.08, 3.9, 0, H - 1.9, -2.05, roof);
  for (const [w, x] of [[a, a / 2 - l / 2], [b, l / 2 - b / 2]]) m.at(x, 0, 0, 0, () => { m.box(w, H - 1.9, 3.8, 0, 0, -1.9, pink); plinth(w); if (w > 6) m.row(Math.round(w / 7), w / Math.round(w / 7), (u) => { pairWindow(u); gridWindow(u); cellar(u, 2); }); });
  m.at(c, 0, 0, 0, () => {
    m.box(g, B, 3.8, 0, 0, -1.9, pink); plinth(g); m.row(low, wide, (x) => cellar(x, 2)); m.box(g, 0.75, 3.8, 0, U - 0.75, -1.9, pink); m.box(g, 1.8, 3.8, 0, 13, -1.9, pink);
    m.row(low + 1, wide, (x, i) => { for (const q of i === 0 ? [0.35] : i === low ? [-0.35] : [-0.5, 0.5]) m.box(0.85, 1, 0.85, x + q, B, -0.5, pink).cyl(0.33, 0.3, 2.6, x + q, B + 1, -0.5, trim, 10).box(1.1, 0.95, 0.8, x + q, B + 3.6, -0.5, trim); });
    m.row(low, wide, (x) => { m.rail(wide - 1.7, 0.95, x, B, -0.5, trim, 0.4, 3); m.box(1.2, 2.7, 0.08, x - 1.2, B, -3.55, wood).box(1.4, 1.5, 0.08, x + 1.2, B + 1, -3.55, dark); });
    m.arcade(up, bay, 13 - U, 0.55, 0, U, -0.75, pink, { w: bay * 0.8, spring: 2.55, rise: 1.35, foot: 0, kind: "pointed", trim }); m.row(up + 1, bay, (x) => m.box(0.42, 0.95, 0.5, x, U, -0.45, trim).cyl(0.17, 0.15, 1.35, x, U + 0.95, -0.42, trim, 8).box(0.44, 0.3, 0.55, x, U + 2.3, -0.45, trim)); m.box(g + 0.4, 0.3, 0.9, 0, U - 0.3, 0.05, trim); m.rail(g, 0.95, 0, U, 0.15, trim, 0.4, bay * 2); m.row(low, wide, (x) => m.box(1.2, 2.6, 0.08, x, U, -3.55, wood));
  });
}
// Side and rear ranges.
m.walls(outer, (l, i) => { if (i === 1 || i === 7) flank(l, i === 1 ? 1 : -1, 1.6, 15.6, 17, 8); else if (i === 3 || i === 5) flank(l, i === 3 ? 1 : -1, 8, 10.6, 4, 2); else if (i !== 4) l < 6 ? m.box(l, H - 1.9, 0.6, 0, 0, -0.3, pink).at(0, 0, 0, 0, () => crown(l, H - 2)) : solid(l, Math.max(1, Math.round(l / 6.5))); });
// Courtyard walls: square openings on stepped brackets below, pointed arches on columns above.
const bays = (l, n, back) => { const b = l / n; m.arcade(n, b, U - 0.4 - 2.2, 0.6, 0, 2.2, -0.6, pink, { w: b * 0.62, spring: 4.2, rise: 0.4, foot: B - 2.2, kind: "flat" }).arcade(n, b, H - 2 - U + 0.4, 0.6, 0, U - 0.4, -0.6, pink, { w: b * 0.74, spring: 2.5, rise: 1.6, foot: 0.4, kind: "pointed", trim }); m.row(n, b, (x) => { for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) m.box(0.2 * (3 - k), 0.25, 0.55, x + s * (b * 0.31 - 0.1 * (3 - k)), 2.2 + 4.25 - 0.27 * (k + 1), -0.3, pink); m.cyl(0.13, 0.12, 2.3, x + s * b * 0.42, U + 0.1, -0.05, trim, 8); } m.rail(b * 0.74, 0.95, x, U, -0.3, trim, 0.34, b); if (back) m.box(1.2, 2.5, 0.08, x, B, 0.05 - G, wood).box(1.2, 2.5, 0.08, x, U, 0.05 - G, wood); }); crown(l, H - 2); };
m.walls(box4(...middle), (l) => bays(l, Math.max(4, Math.round(l / 3.8)), true), true); m.walls(box4(...small), (l) => { m.box(l, H - 2, 0.5, 0, 0, -0.3, pink); crown(l, H - 2); }, true);
// The half-round end of the hall reaches into the central court.
{ const apse = [[-6.8, 13], ...Array.from({ length: 17 }, (_, i) => [-6.8 * cos((i * PI) / 16), -8 - 7.4 * sin((i * PI) / 16)]), [6.8, 13]]; m.slab(apse, [], 0, 13.6, inner).slab(apse.map(([x, z]) => [x * 0.93, z]), [], 13.6, 0.1, roof); m.walls(apse, (l) => { m.box(l + 0.1, 1.5, 0.3, 0, 13.4, -0.15, pink); m.box(l + 0.1, 0.2, 0.42, 0, 14.9, -0.15, trim); }); for (const [x, z, w, d] of [[-3, -2, 2.4, 1.6], [2.4, 2, 1.6, 3], [3, -7, 2, 1.4], [-2, 7, 3, 1.2]]) m.box(w, 0.9, d, x, 13.7, z, lime); }
for (const [a, z0, b, z1] of courts) { m.walls(box4(a, z0, b, z1), (l) => bays(l, Math.round(l / 3.8), true), true); const x = (a + b) / 2; for (const s of [-1, 1]) m.at(x, 0, -8 + s * 3.4, s > 0 ? 0 : PI, () => bays(b - a, 3, false)); m.box(b - a, 0.5, 6.4, x, U - 0.5, -8, inner).box(b - a, 0.4, 6.4, x, H - 2.4, -8, roof).box(b - a, B - 2.2, 6, x, 2.2, -8, pink); }
/** Front wing: solid ends and an open gallery, eleven pointed arches over four bays of paired columns. */
function wing(x0, x1, gap0, gap1) {
  const L = x1 - x0, g0 = x0 + gap0, g1 = x1 - gap1, G = g1 - g0; m.at((x0 + x1) / 2, 0, FRONT, 0, () => { crown(L, H - 2); m.box(L, 0.08, 3.9, 0, H - 1.9, -2.05, roof); });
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
  m.box(TW, TT - 1.7, 8, 0, 0, TZ - 7, pink); for (const s of [-1, 1]) m.box((TW - 5.9) / 2, TT - 1.7, 4, (s * (TW + 5.9)) / 4, 0, TZ - 2, pink); m.box(TW, TT - 1.7 - 18.8, 4, 0, 18.8, TZ - 2, pink).box(TW + 1, 0.4, 6.4, 0, TT - 1.9, TZ - 2.6, roof);
  // Behind the towers a walled terrace lies three metres above the roof, with the dome of the entrance hall.
  m.box(TW - 0.4, 3.4, 28, 0, H - 2.2, TZ - 18, lime).box(TW - 1, 0.1, 27.4, 0, H + 1.2, TZ - 18, roof);
  for (const s of [-1, 1]) { m.box(0.6, TT - H + 0.2, 28, s * (TW / 2 - 0.3), H - 2, TZ - 18, pink).box(0.5, TT - H - 1.4, 27.4, s * (TW / 2 - 0.8), H + 1.2, TZ - 18, lime).box(0.12, 2.6, 27, s * (TW / 2 + 0.02), H - 1.8, TZ - 17.8, lime); m.row(5, 1.1, (u) => m.box(0.1, 0.9, 0.6, s * (TW / 2 + 0.06), H - 0.9, TZ - 21 + u, dark)); }
  for (const s of [-1, 1]) m.box(5.4, TT - H + 0.2, 0.6, s * (TW / 2 - 2.7), H - 2, TZ - 32, pink).box(5.4, 1.4, 0.34, s * (TW / 2 - 2.7), TT - 2, TZ - 32.1, trim);
  m.at(-0.4, H + 1.2, 36.8, 0, () => {
    m.turn([[6.7, 0], [6.6, 2.9], [6.9, 3], [6.9, 3.25], [4.4, 3.7]], lime, { seg: 48 }).turn(Array.from({ length: 11 }, (_, i) => [4.2 * cos((i * PI) / 20) + 0.001, 3.6 + 3.3 * sin((i * PI) / 20)]), lime, { seg: 40 }).cyl(0.18, 0.06, 0.7, 0, 6.85, 0, lime, 8);
    m.ring(16, () => { m.panel(arch(0.95, 1.1, 0.6, "pointed", 6), [], 0.12, 0, 0.7, 6.62, dark); m.ribbon(arch(1.25, 1.1, 0.75, "pointed", 6), 0.16, 0.16, 0, 0.6, 6.62, lime); m.box(0.5, 2.6, 0.3, 1.32, 0, 6.6, lime, 0.196); });
  });
  // Stair block between the terrace and the central court.
  m.box(16.4, TT - H + 1, 7.4, 0, H - 2.2, 18.4, lime).box(15.6, 0.1, 6.8, 0, TT - 1.15, 18.4, roof); for (const s of [-1, 1]) m.box(0.5, 1.5, 7.4, s * 8, TT - 1.3, 18.4, pink); m.box(16.4, 1.5, 0.5, 0, TT - 1.3, 14.9, pink); 
  for (const s of [-1, 1]) m.at(s * (PW + TW) / 4, 0, TZ, 0, () => { const w = (TW - PW) / 2;
    m.box(w, 0.9, 0.3, 0, 0, 0.05, base).box(w, 0.25, 0.2, 0, B, 0, trim); m.box(2.3, 3.4, 0.16, 0, B + 0.8, 0.02, trim).box(1.8, 0.35, 0.3, 0, B + 4.1, 0.1, trim); lattice(1.5, 2.5, 0, B + 1.2, 0.12, trim, 0.27);
    m.ribbon(arch(2.7, 3, 1.75, "pointed", 9), 0.22, 0.18, 0, 8.6, 0, trim).panel(arch(1.9, 2.9, 1.3, "pointed", 9), [], 0.1, 0, 8.7, 0, dark); m.jali(1.8, 3.4, 0, 8.7, 0.16, trim, 0.32, 0.08, 0.08); for (const e of [-1, 1]) m.cyl(0.13, 0.12, 2.1, e * 1.35, 9.3, 0.2, trim, 8); m.box(3.2, 0.3, 0.4, 0, 8.4, 0.1, trim);
    m.row(3, 1.15, (x) => { m.box(0.95, 2.1, 0.1, x, 15, 0.02, trim); lattice(0.72, 1.8, x, 15.15, 0.06, trim, 0.24); }); });
  for (const s of [-1, 1]) m.at(s * (PW + TW + 0.2) / 4, 0, TZ, 0, () => brackets((TW - PW) / 2 - 1, TT - 3.9, 0, 1.9)); for (const s of [-1, 1]) m.at((s * TW) / 2, 0, TZ - 16, (s * PI) / 2, () => { brackets(31, TT - 3.9, 0, 1.9); });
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
  m.at(0, 0, PZ, 0, () => brackets(PW - 0.6, PT - 4.6, 0, 2.5)); for (const s of [-1, 1]) m.at((s * PW) / 2, 0, PZ - 5.6, (s * PI) / 2, () => brackets(10.6, PT - 4.6, 0, 2.5)); for (const x of [-0.9, 0.9]) m.rod([x, PT - 2, 55], [x, 35.4, 55], 0.09, lime);
  // Double stair along the front, three cellar doors under the landing, urns on the low terraces.
  const S = PZ + 1.8; m.box(6.4, B, 3.4, 0, 0, PZ + 1.7, pink).box(6.6, 0.15, 3.6, 0, B, PZ + 1.7, trim); for (const x of [-1.8, 0, 1.8]) m.box(1.3, 2.3, 0.12, x, 0.1, PZ + 3.4, dark); m.rail(6.4, 1, 0, B + 0.1, PZ + 3.25, trim, 0.3, 3.2);
  for (const s of [-1, 1]) { for (let i = 0; i < 14; i++) m.box(0.34, B - (i + 1) * 0.227, 3.3, s * (3.35 + i * 0.33), 0, S, i % 2 ? trim : pink); m.rod([s * 3.2, B + 1.05, PZ + 3.25], [s * 7.8, 1.15, PZ + 3.25], 0.16, trim, 6).rod([s * 3.2, B + 0.35, PZ + 3.25], [s * 7.8, 0.4, PZ + 3.25], 0.14, trim, 6); for (let i = 0; i < 15; i++) m.box(0.12, 0.8, 0.12, s * (3.4 + i * 0.32), B + 0.3 - i * 0.212, PZ + 3.25, trim); m.box(0.5, 1.5, 0.5, s * 7.95, 0, PZ + 3.25, trim); m.steps(5.2, 6, 0.17, 0.42, s * 11, 0, TZ + 2, trim); m.box(5.2, 1.02, 2.1, s * 11, 0, TZ + 1, pink); m.cyl(0.2, 0.16, 1.5, s * 10.6, 1, TZ + 1.2, shaft, 8).turn([[0.12, 0], [0.62, 0.3], [0.68, 0.42], [0.1, 0.36]], shaft, { seg: 14, x: s * 10.6, y: 2.5, z: TZ + 1.2 }); m.cyl(0.2, 0.16, 1.2, s * 2.3, B + 0.15, PZ + 0.5, shaft, 8).turn([[0.12, 0], [0.62, 0.3], [0.68, 0.42], [0.1, 0.36]], shaft, { seg: 14, x: s * 2.3, y: B + 1.3, z: PZ + 0.5 }); }
});
// Banks of grass before the wings: a clipped edge, a band of yellow plants and round shrubs. The trees come from the plan.
const flowers = mat(0xb7a83a, "grass", 0.15), hedge = mat(0x5a7436, "grass", 0.25), soil = mat(0x6d4f3a, "dirt", 0.4), kerb = mat(0xe6e2d8, "plaster", 0.25), basin = mat(0xb9b4a8, "concrete", 0.4);
const round = (x, z, r, n, from, to) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [x + r * cos(a), z + r * sin(a)]; });
for (const e of [-1, 1]) {
  const X = (x) => e * x + (e < 0 ? -0.6 : 0), ring = [[X(14.2), 51.4], [X(54.6), 51.4], ...round(X(47), 57.2, 7.4, 8, e > 0 ? 0 : PI, PI / 2), [X(14.2), 64.6]];
  m.slab(ring, [], -0.6, 0.85, lawn);
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; if (p[1] > 52 || q[1] > 52) m.rod([p[0], 0.4, p[1]], [q[0], 0.4, q[1]], 0.36, hedge, 5); });
  m.box(25, 0.75, 1.5, X(33.6), 0.1, 60.4, flowers); for (let i = 0; i < 9; i++) m.ball(0.75, X(18 + i * 4), 0.6, 57, hedge, 0.8, 10);
  // Slope beside the steps.
  m.box(0.5, 1.1, 11, X(13.7), 0, 59, trim);
}
// The long basin between the two drives, a bridge across its middle, beds on both sides and a white kerb round it all.
const capsule = (r, z0, z1, n = 14) => [...round(0.2, z0 + r, r, n, PI, 2 * PI), ...round(0.2, z1 - r, r, n, 0, PI)];
m.slab(capsule(6.4, 80.6, 135.4), [], -0.6, 0.95, soil); m.slab(capsule(6.5, 80.5, 135.5), [capsule(6.1, 80.9, 135.1)], -0.6, 1.25, kerb);
m.slab(capsule(2.9, 85, 132.6), [capsule(2.35, 85.6, 132)], 0, 0.95, kerb).slab(capsule(2.4, 85.5, 132.1), [], 0.3, 0.16, pool);
for (const e of [-1, 1]) for (const [z0, z1] of [[86, 106.4], [110, 128]]) { m.box(0.9, 0.85, z1 - z0, 0.2 + e * 5.3, 0.25, (z0 + z1) / 2, hedge); m.box(0.8, 0.55, z1 - z0 - 2, 0.2 + e * 3.8, 0.25, (z0 + z1) / 2, (z0 < 100) === (e > 0) ? flowers : hedge); }
for (let i = 0; i < 7; i++) { const a = PI + ((i + 0.5) * PI) / 7; m.ball(0.75, 0.2 + 5 * cos(a), 0.55, 87 + 5 * sin(a), i % 2 ? flowers : hedge, 0.8, 10); }
m.box(12.6, 0.3, 1.4, 0.2, 1.05, 108.2, kerb); for (const e of [-1, 1]) { m.box(12.6, 0.55, 0.14, 0.2, 1.3, 108.2 + e * 0.62, kerb); m.box(1.2, 0.8, 1.4, 0.2 + e * 2.9, 0.35, 108.2, kerb).box(1.4, 1, 1.4, 0.2 + e * 2.7, 0.3, 133.1, kerb); }
for (let i = 0; i < 9; i++) if (i !== 4) m.cyl(0.14, 0.08, 0.7, 0.2, 0.4, 88 + i * 5, kerb, 8);
// A round basin in each lawn, inside a ring of low plants, and hedges along the drives.
for (const [x, z] of [[-30.3, 101], [30.6, 102.5]]) { m.turn([[2.9, -0.4], [2.9, 0.55], [2.5, 0.55], [2.45, 0.1], [0.001, 0.1]], basin, { seg: 32, x, z }).turn([[3.1, 0], [3.2, 0.45], [3.7, 0.55], [4.1, 0.4], [4.2, -0.2]], hedge, { seg: 32, x, z }).cyl(0.2, 0.12, 0.7, x, 0.1, z, kerb, 8); }
for (const [x, z0, z1] of [[-13.5, 80, 96], [-13.5, 99, 121], [13.7, 80, 92], [13.7, 95, 109], [13.7, 113, 130]]) m.box(1, 0.7, z1 - z0, x, 0, (z0 + z1) / 2, hedge);
// White pipe fence between the eastern lawn and the road.
{ const line = [[57.6, 86], [55, 98], [50, 112], [44, 127], [36.4, 146]]; for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.6); for (const y of [0.5, 1]) m.rod([a[0], y, a[1]], [b[0], y, b[1]], 0.05, kerb, 5); for (let k = 0; k < n; k++) m.cyl(0.08, 0.08, 1.15, a[0] + ((b[0] - a[0]) * k) / n, 0, a[1] + ((b[1] - a[1]) * k) / n, kerb, 6); } }
await m.finish({ edge: 5, reach: 7, rays: 28 });
