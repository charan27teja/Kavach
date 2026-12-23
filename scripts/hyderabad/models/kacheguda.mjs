// Kacheguda railway station, 1916. A long white single-storey range with domed kiosks at both ends, a two-storey centre
// with a turret on each corner, a pierced portico of seven bays and a domed clock tower with four attached turrets.
// Plan from the mapped outline, 79 m long with a 20.6 m portico. Heights scaled from photographs against the portico.
// Front faces +Z. The platform side follows one photograph from the footbridge.
import { Model, PI, arch, cos, dark, dome, mat, sin } from "./kit.mjs";
import { chhatri, clock, finial } from "./deccan.mjs";
import { letters } from "./hitec/parts.mjs";
import * as T from "three";
const wall = mat(0xe9e7df, "plaster", 0.34), trim = mat(0xf1efe8, "plaster", 0.2), roof = mat(0xbfbab0, "concrete", 0.6), sign = mat(0x22407f, "smooth", 0.05, 0.5), ink = mat(0xf2f2ee, "smooth", 0, 0.6), leaf = mat(0x7d8f98, "smooth", 0.1, 0.7), pole = mat(0xd9dadb, "smooth", 0, 0.45, 0.3), base = mat(0x9a8f86, "concrete", 0.45), brass = mat(0xb08d46, "smooth", 0, 0.4, 0.7), floor = mat(0xb7ada0, "paving", 0.35), sheet = mat(0x8e9296, "smooth", 0.35, 0.6, 0.2);
const m = new Model("kacheguda"), side = (fn) => [-1, 1].forEach(fn), C = -1.4;
const sq = (w, h, x, y) => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];

/** Sloping stone eave on brackets along X, projecting to +Z. */
function eave(l, y, out = 1, step = 1.45) {
  m.add(new T.BoxGeometry(l + out * 1.6, 0.13, out + 0.1).rotateX(0.24).translate(0, y, out / 2), trim); m.box(l + out * 1.4, 0.16, 0.24, 0, y + 0.08, 0.05, trim);
  if (step) m.corbels(l, step, 0.75, out * 0.72, 0, y - 0.85, 0, trim, 0.2);
}
/** Parapet along X: posts with a ball, pierced panels between. */
function parapet(l, y, h = 1.25, bay = 2.94, pierced = true) {
  const n = Math.max(1, Math.round(l / bay)), b = l / n; m.box(l, 0.16, 0.3, 0, y, -0.15, trim).box(l, 0.15, 0.32, 0, y + h - 0.15, -0.15, trim);
  m.row(n, b, (x) => { if (!pierced) { m.box(b - 0.3, h - 0.3, 0.16, x, y + 0.15, -0.15, wall); return; } m.box(b - 0.3, h - 0.3, 0.03, x, y + 0.15, -0.24, leaf); const k = Math.round((b - 0.3) / 0.42), w = (b - 0.3) / k; for (let i = 0; i < k; i++) { const u = x - (b - 0.3) / 2 + (i + 0.5) * w; side((s) => m.add(new T.BoxGeometry(0.07, Math.hypot(w, h - 0.3), 0.12).rotateZ(s * Math.atan2(w, h - 0.3)).translate(u, y + h / 2, -0.15), trim)); } });
  for (let i = 0; i <= n; i++) m.box(0.34, h + 0.2, 0.36, -l / 2 + i * b, y, -0.15, trim).ball(0.17, -l / 2 + i * b, y + h + 0.34, -0.15, trim, 1.15, 8);
}
const window_ = (x, y, w, h) => { m.box(w, h, 0.06, x, y, 0.0, leaf); side((s) => m.box(0.16, h + 0.16, 0.12, x + s * (w / 2 + 0.08), y, 0.05, trim)); m.box(w + 0.32, 0.18, 0.14, x, y + h, 0.05, trim).box(w + 0.5, 0.12, 0.3, x, y - 0.12, 0.1, trim).box(0.07, h, 0.05, x, y, 0.05, trim).box(w, 0.06, 0.05, x, y + h * 0.55, 0.05, trim); m.add(new T.BoxGeometry(w + 0.7, 0.08, 0.55).rotateX(0.35).translate(x, y + h + 0.3, 0.26), trim); };
/** Board with rolled edges. */
const board = (x, y, z, w, h) => { m.box(w, h, 0.12, x, y, z, sign).box(w + 0.12, 0.08, 0.18, x, y, z, trim).box(w + 0.12, 0.08, 0.18, x, y + h - 0.06, z, trim); side((s) => m.box(0.07, 1, 0.07, x + s * w * 0.35, y - 0.9, z, base)); };

// Ranges to both ends.
for (const [x0, x1] of [[-39.6, C - 14.5], [C + 14.5, 39.6]]) {
  const l = x1 - x0, x = (x0 + x1) / 2, n = Math.round(l / 3.5);
  m.box(l, 6.4, 13.3, x, -1.5, -0.95, wall).box(l - 0.5, 0.12, 12.8, x, 4.9, -0.95, roof).box(l + 0.1, 0.55, 13.5, x, 0, -0.95, base);
  for (const [z, t] of [[5.7, 0], [-7.6, PI]]) m.at(x, 0, z, t, () => { m.row(n, l / n, (u) => { window_(u, 1.1, 1.6, 1.5); m.jali(1.6, 0.6, u, 3.95, 0.05, trim, 0.3, 0.07, 0.08); m.box(0.4, 4.6, 0.18, u - l / n / 2, 0, 0.06, trim); }); eave(l, 3.6, 0.95); parapet(l, 4.75, 0.75, 3.5, false); });
  const end = x0 < -30 ? x0 : x1; m.at(end, 0, -0.95, end < 0 ? -PI / 2 : PI / 2, () => { m.row(3, 4.2, (u) => window_(u, 1.1, 1.6, 1.7)); eave(13.3, 3.6, 0.95); parapet(13.3, 4.75, 0.75, 3.3, false); });
  // Domed kiosks on the end corners.
  for (const z of [3.2, -5.2]) m.at(end - Math.sign(end) * 2.6, 4.9, z, 0, () => { m.box(4.3, 0.9, 4.3, 0, 0, 0, wall).box(4.6, 0.18, 4.6, 0, 0.85, 0, trim); m.at(0, 0.95, 0, 0, () => chhatri(m, 1.75, 1.75, trim, wall, { n: 8, flutes: 0, tip: 1.3, base: 0.25, finish: trim })); m.cyl(1.35, 1.35, 1.8, 0, 1.1, 0, wall, 8); m.ring(8, () => m.box(0.55, 1.1, 0.05, 0, 1.5, 1.27, leaf)); });
}
m.at(C, 0, 0, 0, () => {
  // Two-storey centre.
  const W = 14.5, F = 5.7, B = -7.6, D = F - B, Z = (F + B) / 2;
  m.box(2 * W, 12, D, 0, -1.5, Z, wall).box(2 * W - 0.6, 0.15, D - 0.6, 0, 10.45, Z, roof).box(2 * W + 0.1, 0.6, D + 0.1, 0, 0, Z, base).box(2 * W - 7, 1.1, D - 4.5, 0, 10.4, Z, wall).box(2 * W - 6.6, 0.2, D - 4.1, 0, 11.45, Z, trim);
  const storey = (l, xs, low) => { xs.forEach((x) => window_(x, 6.7, 1.45, 1.75)); low.forEach((x) => { window_(x, 1.2, 1.5, 1.7); m.jali(1.5, 0.6, x, 3.7, 0.05, trim, 0.3, 0.07, 0.08); }); eave(l, 9.7, 1.0); parapet(l, 10.35, 0.95, 2.9, false); };
  side((s) => {
    m.at(s * 9.55, 0, F, 0, () => storey(9.9, [-2.3, 1.3].map((x) => x * s), [s * 2.9]));
    m.at(s * W, 0, Z, (s * PI) / 2, () => { storey(D, [-3.6, 0, 3.6], [-3.6, 0, 3.6]);
      // Bracketed balcony along the flank.
      m.box(D + 0.4, 0.2, 1.3, 0, 5.3, 0.62, trim).corbels(D, 1.65, 0.95, 1.05, 0, 4.4, 0, trim, 0.22); m.at(0, 0, 1.25, 0, () => parapet(D + 0.3, 5.45, 1.0, 2.6)); });
    m.at(s * 12.5, 0, F, 0, () => { m.box(4.0, 0.2, 1.3, s * 0.6, 5.3, 0.62, trim).corbels(3.6, 1.2, 0.95, 1.05, 0, 4.4, 0, trim, 0.22); m.at(s * 0.7, 0, 1.25, 0, () => parapet(4, 5.45, 1.0, 2)); });
    // Corner turrets.
    for (const z of [F - 1.35, B + 1.35]) m.at(s * (W - 1.35), 0, z, 0, () => {
      m.box(2.9, 2.9, 2.9, 0, 9.6, 0, wall).cornice(2.9, 2.9, [[0, 0], [0.12, 0.06], [0.42, 0.2], [0.46, 0.34], [0, 0.36]], trim, 0, 12.3, 0); m.row(1, 1, () => [0, 1, 2, 3].forEach((k) => m.at(0, 0, 0, (k * PI) / 2, () => { m.box(0.9, 1.5, 0.05, 0, 10.4, 1.44, leaf); side((q) => m.box(0.14, 1.7, 0.1, q * 0.55, 10.35, 1.47, trim)); })));
      const y = 12.65; m.box(2.1, 0.3, 2.1, 0, y, 0, trim); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.cyl(0.17, 0.14, 1.75, a * 0.72, y + 0.3, b * 0.72, trim, 8); m.box(0.75, 1.75, 0.75, 0, y + 0.3, 0, wall);
      m.cornice(1.7, 1.7, [[0, 0.1], [0.55, -0.12], [0.58, 0], [0.1, 0.26], [0, 0.3]], trim, 0, y + 2.05, 0); m.box(1.7, 0.35, 1.7, 0, y + 2.05, 0, trim); m.turn(dome(0.78, 0.95, 1.12, 10), wall, { seg: 20, y: y + 2.38 }); finial(m, 0, y + 3.25, 0, 0.85, trim);
    });
    board(s * 8.4, 12.4, F - 2.2, 4.4, 1.1);
  });
  // Portico of seven bays: openings below, two rows of square piercings above.
  const P = 12.1, PW = 20.6, bay = PW / 7, holes = [];
  m.row(7, bay, (x) => { holes.push(sq(bay - 0.85, 3.35, x, 0.012)); for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) holes.push(sq(0.34, 0.36, x - 0.75 + i * 0.5, 3.72 + r * 0.6)); });
  m.panel(sq(PW, 5.2, 0, 0), holes, 0.5, 0, 0, P - 0.5, wall); m.box(PW, 1.5, 0.5, 0, -1.5, P - 0.25, base).box(PW - 0.3, 0.1, P - F, 0, 0, (P + F) / 2, floor).box(PW - 0.2, 0.3, P - F, 0, 5.0, (P + F) / 2, roof).box(PW - 1, 0.05, 0.05, 0, 0, F + 0.1, dark);
  m.box(PW - 1.2, 3.3, 0.06, 0, 0.1, F + 0.03, dark);
  for (let i = 0; i <= 7; i++) for (const k of [-0.22, 0.22]) if (!((i === 0 && k < 0) || (i === 7 && k > 0))) m.box(0.26, 3.6, 0.2, -PW / 2 + i * bay + k, 0, P + 0.05, trim); m.box(PW, 0.14, 0.24, 0, 3.52, P + 0.05, trim).box(PW, 0.1, 0.18, 0, 4.98, P + 0.05, trim);
  m.at(0, 0, P, 0, () => { eave(PW, 5.35, 1.15, bay / 2); parapet(PW, 5.55, 1.35, bay); });
  side((s) => m.at((s * PW) / 2, 0, (P + F) / 2, (s * PI) / 2, () => { const l = P - F; m.panel(sq(l, 5.2, 0, 0), [-1.55, 1.55].flatMap((x) => [arch(2.2, 2.5, 0.9, "cusped", 9).map(([a, b]) => [a + x, b + 0.012]), ...[0, 1].flatMap((r) => [0, 1, 2, 3].map((i) => sq(0.34, 0.36, x - 0.75 + i * 0.5, 3.75 + r * 0.6)))]), 0.5, 0, 0, -0.5, wall); eave(l, 5.35, 1.15, 1.6); parapet(l, 5.55, 1.35, 3); }));
  // Frontispiece with a great pierced window.
  const G = F + 1.0; m.box(9.2, 13.3, 6.5, 0, 0, G - 3.25, wall); m.at(0, 0, G, 0, () => {
    side((s) => m.box(0.8, 6.8, 0.22, s * 4.15, 6.4, 0.06, trim)); m.box(9.2, 0.25, 0.3, 0, 7.05, 0.1, trim);
    m.panel(sq(7.2, 5.3, 0, 7.3), [arch(4.9, 1.7, 2.5, "pointed", 12).map(([a, b]) => [a, b + 7.6])], 0.3, 0, 0, 0, trim); m.ribbon(arch(5.3, 1.75, 2.7, "pointed", 12).map(([a, b]) => [a, b + 7.55]), 0.2, 0.14, 0, 0, 0.3, wall); m.box(4.9, 4.3, 0.04, 0, 7.6, 0.02, leaf);
    for (let i = -5; i <= 5; i++) { const x = i * 0.45, t = 1.7 + 2.5 * Math.sqrt(Math.max(0, 1 - (x / 2.5) ** 2)) * 0.96; m.box(0.13, t, 0.1, x, 7.6, 0.08, trim); } for (let j = 1; j < 9; j++) { const y = j * 0.46, w = y < 1.7 ? 4.9 : 4.9 * Math.sqrt(Math.max(0, 1 - ((y - 1.7) / 2.55) ** 2)); m.box(w, 0.13, 0.1, 0, 7.6 + y, 0.08, trim); }
  });
  for (const [l, x, z, t] of [[9.2, 0, G, 0], [6.5, 4.6, G - 3.25, PI / 2], [6.5, -4.6, G - 3.25, -PI / 2], [9.2, 0, G - 6.5, PI]]) m.at(x, 0, z, t, () => { eave(l, 12.75, 1.05, 1.05); parapet(l, 12.95, 1.05, 1.6, false); });
  m.box(8.8, 0.15, 6.1, 0, 12.95, G - 3.25, roof);
  // Platform side: windows, a smaller gable with the same pierced window, and the long canopy of platform 1.
  m.at(0, 0, B, PI, () => {
    side((s) => m.at(s * 9.3, 0, 0, 0, () => storey(10.4, [-3, 0, 3], [-3, 0, 3])));
    m.box(8, 12.2, 1.6, 0, 0, 0, wall); m.at(0, 0, 0.8, 0, () => { m.ribbon(arch(4.2, 1.4, 2.2, "pointed", 10).map(([a, b]) => [a, b + 6.9]), 0.22, 0.14, 0, 0, 0, trim); m.panel(arch(3.9, 1.4, 2.05, "pointed", 10).map(([a, b]) => [a, b + 6.95]), [], 0.05, 0, 0, 0, leaf); for (let i = -4; i <= 4; i++) m.box(0.12, 1.4 + 2.05 * Math.sqrt(Math.max(0, 1 - (i * 0.2) ** 2 * 0.98)) * 0.94, 0.09, i * 0.42, 6.95, 0.06, trim); for (let j = 1; j < 7; j++) m.box(j < 4 ? 3.8 : 3.8 * Math.sqrt(Math.max(0, 1 - ((j * 0.45 - 1.4) / 2.05) ** 2)), 0.12, 0.09, 0, 6.95 + j * 0.45, 0.07, trim); eave(8, 11.6, 0.9, 1); parapet(8, 12.1, 1.1, 1.5); });
  });
  m.at(-C, 0, B - 4.9, 0, () => {
    const L = 79, y = 4.35; side((s) => { m.add(new T.BoxGeometry(L, 0.1, 4.5).rotateX(s * 0.1).translate(0, y + 0.22, s * 2.2), sheet); m.box(L, 0.42, 0.08, 0, y - 0.22, s * 4.42, trim); }); m.row(13, L / 13, (x) => { side((s) => m.box(0.2, y + 1, 0.2, x, -1, s * 2.6, base)); m.box(0.12, 0.3, 8.6, x, y - 0.1, 0, base); }); m.row(5, 15, (x) => m.box(5, 0.5, 1.5, x, y + 0.45, 0, trim).box(5.6, 0.12, 2.3, x, y + 1, 0, sheet));
    m.box(L, 0.9, 9.4, 0, -0.75, 0, floor);
  });
  // Clock tower.
  m.at(0, 13.1, G - 3.4, 0, () => {
    m.box(6.6, 1.0, 6.0, 0, 0, 0, wall).box(6.9, 0.16, 6.3, 0, 0.95, 0, trim).box(3.9, 7.6, 3.9, 0, 0.9, 0, wall);
    for (let k = 0; k < 4; k++) m.at(0, 0, 0, (k * PI) / 2, () => {
      m.box(1.5, 3.7, 0.12, 0, 1.7, 1.98, trim).box(1.1, 3.2, 0.06, 0, 1.95, 2.06, wall); for (let i = 0; i < 6; i++) m.add(new T.BoxGeometry(0.36, 0.36, 0.08).rotateZ(PI / 4).translate(0, 2.3 + i * 0.52, 2.1), trim); side((s) => m.box(0.3, 5.6, 0.2, s * 1.1, 1.1, 2.0, trim));
      m.box(3.9, 0.2, 0.3, 0, 5.75, 2.0, trim); clock(m, 0.74, 0, 7.0, 1.96, { face: mat(0x2f4a44, "smooth", 0, 0.45), ink: mat(0xe9e6da, "smooth", 0, 0.6), rim: trim });
      m.corbels(4.3, 0.72, 0.7, 0.75, 0, 7.8, 1.95, trim, 0.2);
      // Attached turret on the corner, two storeys of slim shafts.
      m.at(2.05, 0, 2.05, 0, () => { m.box(1.5, 0.4, 1.5, 0, 0.95, 0, trim).box(0.95, 4.6, 0.95, 0, 1.2, 0, wall); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.cyl(0.14, 0.12, 4.1, a * 0.52, 1.35, b * 0.52, trim, 8); m.box(1.35, 0.2, 1.35, 0, 3.3, 0, trim).box(1.4, 0.25, 1.4, 0, 5.4, 0, trim); m.cornice(1.35, 1.35, [[0, 0.1], [0.42, -0.1], [0.45, 0.02], [0.08, 0.22], [0, 0.26]], trim, 0, 5.65, 0); m.turn(dome(0.62, 0.72, 1.12, 9), wall, { seg: 18, y: 5.88 }); finial(m, 0, 6.52, 0, 0.6, trim); });
    });
    m.cornice(4.0, 4.0, [[0, 0.1], [1.0, -0.2], [1.04, -0.04], [0.25, 0.3], [0, 0.36]], trim, 0, 8.5, 0); m.box(4.3, 0.5, 4.3, 0, 8.5, 0, trim); m.cyl(2.3, 2.2, 0.75, 0, 9.0, 0, trim, 8).cyl(2.45, 2.45, 0.14, 0, 9.65, 0, trim, 24); m.ring(24, () => m.ball(0.12, 0, 9.85, 2.25, trim, 1.2, 6)); m.turn(dome(2.12, 2.15, 1.1, 16), wall, { seg: 36, flutes: 12, depth: 0.03, y: 9.75 });
    m.turn([[0.75, 0], [0.6, 0.16], [0.3, 0.24]], trim, { seg: 16, y: 11.75 }); finial(m, 0, 11.9, 0, 2.3, brass);
  });
});
// Name board on the right-hand range, and the tall flag mast in the forecourt.
board(27.5, 5.9, 4.6, 6.4, 0.95); letters(m, "KACHEGUDA", 0.55, 27.5, 6.1, 4.66, ink, { bold: 0.2, depth: 0.05 }); board(-26.5, 5.9, 4.6, 5.4, 0.95);
m.cyl(1.9, 1.9, 1.0, 15.6, -0.4, 19.4, base, 24).cyl(0.38, 0.17, 30, 15.6, 0.5, 19.4, pole, 16).ball(0.28, 15.6, 30.6, 19.4, pole, 1, 10);
await m.finish({ edge: 5, reach: 7, rays: 24 });
