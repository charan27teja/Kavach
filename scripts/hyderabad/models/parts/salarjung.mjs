// Shared parts of the Salar Jung Museum: the cream river fronts of 2003 to 2014, the mosaic domes and the end pavilions.
// Heights come from two dated river photos solved against the mapped plan (domes) and the 2.5D height raster (17 to 19 m roofs).
import { PI, abs, arch, cos, gold, mat, max, sin } from "../kit.mjs";
export const wall = mat(0xf6f1e2, "plaster", 0.24), trim = mat(0xf9f6ec, "plaster", 0.22), relief = mat(0xe9e3d1, "plaster", 0.3), stone = mat(0xd2d0c9, "ashlar", 0.2), pane = mat(0x2f3a40, "smooth", 0, 0.16, 0.25), frame = mat(0xe9e9e4, "smooth", 0, 0.5), roof = mat(0xc9c5ba, "concrete", 0.5), inner = mat(0xe8e3d4, "plaster", 0.4), shade = mat(0xb9b4a6, "plaster", 0.4), shell = mat(0xe4e1d8, "stucco", 0.18), rib = mat(0xaaa597, "smooth", 0.1, 0.7), bronze = mat(0x8a7448, "smooth", 0.1, 0.4, 0.6);
/** Storey heights: stone ground floor, balcony band, three floors, entablature, balustrade. */
export const Y = { base: 3.7, ledge: 4.6, first: 5.7, second: 9.5, third: 13.0, frieze: 15.9, cornice: 16.9, top: 18.2 };
const both = (fn) => [-1, 1].forEach(fn);
/** Frame of a wall from its left end to its right end, seen from outside. */
export const face = (m, [x0, z0], [x1, z1], fn) => m.at((x0 + x1) / 2, 0, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0), () => fn(Math.hypot(x1 - x0, z1 - z0)));
const rect = (u, y, w, h) => [[u - w / 2, y], [u + w / 2, y], [u + w / 2, y + h], [u - w / 2, y + h]];
const lift = (pts, u, y) => pts.map(([a, b]) => [a + u, b + y]);
/** Glass with white bars behind an opening. `rise` > 0 gives a round head with a fan. */
export function light(m, u, y, w, h, rise = 0, cols = 3, rows = 4, z = -0.2) {
  m.box(w + 0.1, h + 0.05, 0.04, u, y, z - 0.04, pane);
  for (let i = 1; i < cols; i++) m.box(0.05, h - (rise ? rise * (1 - Math.sqrt(max(0, 1 - (2 * i / cols - 1) ** 2))) : 0), 0.05, u - w / 2 + (i * w) / cols, y, z, frame);
  const s = h - rise; for (let j = 1; j <= rows; j++) if (rise || j < rows) m.box(w, 0.05, 0.05, u, y + (j * s) / rows - 0.025, z, frame);
  if (rise) m.ribbon(lift(arch(w * 0.5, 0.001, rise * 0.5, "round", 6), u, y + s), 0.05, 0.05, 0, 0, z, frame);
}
/** Run of relief: a frame and a row of raised lozenges. */
const pattern = (m, l, y, h, z) => { m.box(l, h, 0.05, 0, y, z, relief); const n = max(1, Math.round(l / (h * 0.95))), r = h * 0.36; m.row(n, l / n, (u) => m.panel([[u - r, y + h / 2], [u, y + h / 2 - r], [u + r, y + h / 2], [u, y + h / 2 + r]], [], 0.05, 0, 0, z + 0.02, trim)); };
/** Relief band, cornice and balustrade along the top of a wall. */
export function crown(m, l, { rail = true, z = 0, ext = 0.05, rich = true } = {}) {
  const w = l + 2 * ext;
  m.box(w, 0.16, 0.24, 0, Y.frieze - 0.16, z, trim); if (rich) pattern(m, w, Y.frieze, 0.7, z + 0.03); else m.box(w, 0.7, 0.05, 0, Y.frieze, z + 0.03, wall);
  m.box(w, 0.2, 0.5, 0, Y.frieze + 0.7, z + 0.05, trim).box(w + 0.1, 0.22, 0.95, 0, Y.cornice - 0.1, z + 0.1, trim);
  if (rail) m.rail(l, Y.top - Y.cornice - 0.12, 0, Y.cornice + 0.12, z - 0.05, trim, 0.46, 3.5); else m.box(w, Y.top - Y.cornice - 0.12, 0.25, 0, Y.cornice + 0.12, z - 0.1, wall);
}
/** Relief band, ledge and balustrade over the stone floor. */
export function balcony(m, l, { z = 0, rail = true } = {}) { m.box(l, 0.14, 0.3, 0, Y.base - 0.08, z + 0.05, trim); pattern(m, l, Y.base + 0.06, 0.62, z + 0.06); m.box(l + 0.1, 0.2, 0.8, 0, Y.ledge - 0.2, z + 0.2, trim); if (rail) m.rail(l, 0.95, 0, Y.ledge, z + 0.36, trim, 0.44, 3.5); }
const column = (m, u, z, r = 0.24, y0 = Y.ledge, y1 = Y.frieze - 0.16) => { m.box(r * 2.7, 0.5, r * 2.4, u, y0, z, trim).cyl(r, r * 0.9, y1 - y0 - 1.05, u, y0 + 0.5, z, trim, 12); m.turn([[r * 0.95, 0], [r * 1.15, 0.05], [r * 0.95, 0.1], [r * 1.05, 0.22], [r * 1.5, 0.44]], trim, { seg: 10, x: u, y: y1 - 0.56, z }).box(r * 3, 0.12, r * 2.8, u, y1 - 0.12, z, trim); };
/** One window bay: small stone-floor light, two square-headed lights and a round-headed one, with half columns at its edges. */
export function bay(m, u, w, { last = false, cols = true } = {}) {
  const g = Math.min(1.55, w * 0.5), a = 0.8;
  m.panel(rect(u, 0, w, Y.base), [rect(u, 1.35, a, 1.7)], 0.4, 0, 0, -0.4, stone).box(a + 0.1, 1.8, 0.04, u, 1.3, -0.3, pane).box(0.05, 1.7, 0.05, u, 1.35, -0.26, frame);
  both((s) => m.box(0.1, 1.9, 0.1, u + s * (a / 2 + 0.05), 1.25, 0.01, trim)); m.box(a + 0.3, 0.12, 0.14, u, 1.23, 0.02, trim).box(a + 0.3, 0.12, 0.12, u, 3.05, 0.02, trim);
  m.panel(rect(u, Y.base, w, Y.cornice - Y.base), [rect(u, Y.first, g, 2.0), rect(u, Y.second, g, 2.0), lift(arch(g, 1.55, g * 0.5, "round", 7), u, Y.third)], 0.35, 0, 0, -0.35, wall);
  light(m, u, Y.first, g, 2.0); light(m, u, Y.second, g, 2.0); light(m, u, Y.third, g, 1.55 + g * 0.5, g * 0.5, 3, 3);
  if (cols) { column(m, u - w / 2, 0.06); if (last) column(m, u + w / 2, 0.06); }
}
/** Plain wall, optionally with drafted courses or a single high square window. */
export function blank(m, l, { u = 0, courses = false, hole = false, top = Y.cornice, base = stone } = {}) {
  m.box(l, Y.base, 0.4, u, 0, -0.2, base);
  m.panel(rect(u, Y.base, l, top - Y.base), hole ? [rect(u, 13.6, 1.3, 1.1)] : [], 0.35, 0, 0, -0.35, wall); if (hole) m.box(1.4, 1.2, 0.05, u, 13.55, -0.25, pane);
  if (courses) for (let y = Y.ledge; y < top - 1.4; y += 0.62) m.box(l, 0.55, 0.05, u, y, 0.02, wall);
}
/** Tall glazed arch between drafted jambs, from the balcony to under the frieze. */
export function great(m, w, open, { base = "stone", crownAt = 14.9 } = {}) {
  const r = open / 2, sp = crownAt - Y.first - r, pts = lift(arch(open, sp, r, "round", 12), 0, Y.first), low = Math.min(open * 0.62, 2.4), g = base === "stone" ? stone : wall;
  m.panel(rect(0, 0, w, Y.base), [lift(arch(low, 1.5, low * 0.42, "round", 7), 0, 0.7)], 0.4, 0, 0, -0.4, g); light(m, 0, 0.7, low, 1.5 + low * 0.42, low * 0.42, 4, 2, -0.3);
  m.panel(rect(0, Y.base, w, Y.cornice - Y.base), [pts], 0.45, 0, 0, -0.45, wall); light(m, 0, Y.first, open, sp + r, r, open > 5 ? 6 : 4, 5, -0.38);
  m.ribbon(lift(arch(open + 0.35, sp, r + 0.17, "round", 12), 0, Y.first), 0.28, 0.12, 0, 0, 0, trim);
  both((s) => { const j = (w - open) / 2 - 0.55; if (j > 0.3) for (let y = Y.ledge + 0.1; y < Y.frieze - 0.6; y += 0.62) m.box(j, 0.55, 0.07, s * (w / 2 - j / 2), y, 0.03, wall); m.cyl(0.14, 0.13, sp + 0.9, s * (r + 0.36), Y.ledge + 0.15, 0.1, trim, 8).box(0.42, 0.18, 0.34, s * (r + 0.36), Y.first + sp - 0.05, 0.1, trim); });
}
/** Mosaic dome with a crossed lattice and a gilded finial. Stands on y. */
export function mosaic(m, r, x, y, z, { lines = 16, tip = 3 } = {}) {
  const P = [[0.9, 0], [0.955, 0.12], [0.99, 0.28], [1, 0.44], [0.985, 0.62], [0.935, 0.82], [0.84, 1.02], [0.7, 1.2], [0.52, 1.34], [0.33, 1.44], [0.18, 1.52], [0.07, 1.62]].map(([a, b]) => [a * r, b * r]);
  m.cyl(r * 0.99, r * 0.99, 0.28, x, y - 0.02, z, trim, 32).turn(P, shell, { seg: r > 3 ? 56 : 40, x, y: y + 0.24, z });
  const N = 11, h = P[9][1];
  for (const s of [-1, 1]) for (let i = 0; i < lines; i++) m.tube(Array.from({ length: N + 1 }, (_, k) => {
    const v = (h * k) / N, j = Math.max(1, P.findIndex((p) => p[1] >= v - 1e-6)), [a, b] = [P[j - 1], P[j]], q = a[0] + ((b[0] - a[0]) * (v - a[1])) / (b[1] - a[1]) + 0.012, t = (i * 2 * PI) / lines + s * (k / N) * 5 * (PI / lines);
    return [x + sin(t) * q, y + 0.24 + v, z + cos(t) * q];
  }), r > 3 ? 0.04 : 0.028, rib, 3, 16);
  const k = tip, f = r > 3 ? gold : bronze; y += 0.2 + 1.56 * r;
  m.turn([[0.16, 0], [0.09, 0.04], [0.05, 0.08], [0.12, 0.17], [0.135, 0.23], [0.1, 0.31], [0.04, 0.35], [0.085, 0.42], [0.095, 0.47], [0.065, 0.54], [0.028, 0.57], [0.06, 0.63], [0.055, 0.68], [0.02, 0.73], [0.028, 0.76], [0.004, 1]].map(([a, b]) => [a * k, b * k]), f, { seg: 14, x, y, z });
}
/** Raised box with blind arches that carries a dome. */
export function plinth(m, w, d, h, x, z, n = 4) {
  m.box(w, h, d, x, Y.cornice, z, wall).box(w + 0.35, 0.2, d + 0.35, x, Y.cornice + h - 0.1, z, trim);
  for (const [t, l, o, c] of [[0, w, d / 2, n], [PI, w, d / 2, n], [PI / 2, d, w / 2, Math.max(2, Math.round((n * d) / w))], [-PI / 2, d, w / 2, Math.max(2, Math.round((n * d) / w))]]) m.at(x, Y.cornice, z, t, () => m.row(c, (l - 0.6) / c, (u) => m.ribbon(lift(arch((l - 0.6) / c - 0.35, h - 0.5 - ((l - 0.6) / c) * 0.4, ((l - 0.6) / c) * 0.4, "round", 7), u, 0.1), 0.13, 0.07, 0, 0, o, trim)));
}
export { both, column, pattern, rect, lift, abs };
/** Flanking block, 48.6 m square, 2000, refronted 2014: domed pavilions at both river corners with ten bays between.
 * `inner` is the side (-1 or 1 in x) that faces the central block. Outer side and rear have no photo: plain walls. */
export function flank(m, inner, solar) {
  const W = 24.2, D = 24.2, P = 7, G = 3.2;
  m.box(2 * W - 1.8, Y.cornice - 0.3, 2 * D - 2.6, 0, 0, 0, bodyMat).box(2 * W - 0.5, 0.35, 2 * D - 1.1, 0, Y.cornice - 0.3, -0.3, roof);
  m.at(0, 0, D - 0.6, 0, () => { const b = (2 * (W - P - G)) / 10; m.row(10, b, (u, i) => bay(m, u, b, { last: i === 9 })); both((s) => blank(m, G, { u: s * (W - P - G / 2) })); balcony(m, 2 * (W - P)); crown(m, 2 * (W - P)); });
  both((s) => {
    const x = s * (W - P / 2);
    m.at(x, 0, D, 0, () => { great(m, P, 3.2); balcony(m, P); crown(m, P); });
    m.at(s * (W - P), 0, D - 0.3, (-s * PI) / 2, () => { m.box(0.6, Y.top, 0.2, 0, 0, -0.1, wall); });
    m.at(s * (W - 4.6), 0, D - 5.2, 0, () => { plinth(m, 7.8, 8.8, 2.7, 0, 0, 4); mosaic(m, 2.35, 0, Y.cornice + 2.7, 0, { lines: 12, tip: 1.35 }); });
    m.at(s * W, 0, 0, (s * PI) / 2, () => {
      // From outside, the river corner is on the left of the +x side and on the right of the -x side.
      const near = -s, L = 2 * D, at = (d, l, fn) => m.at(near * (L / 2 - d - l / 2), 0, 0, 0, () => fn(l));
      if (s === inner) {
        at(0, 10.4, (l) => { for (let i = 0; i < 3; i++) bay(m, (i - 1) * 3.2, 3.2, { last: i === 2 }); both((k) => blank(m, 0.42, { u: k * (l / 2 - 0.2) })); balcony(m, l); crown(m, l); });
        at(10.4, 19, (l) => { blank(m, l, { courses: true }); balcony(m, l, { rail: false }); crown(m, l); });
        at(29.4, L - 29.4, plain);
      } else at(0, L, plain);
    });
  });
  m.at(0, 0, -D, PI, () => plain(2 * W));
  function plain(l) { blank(m, l); for (const [y, h] of [[Y.base - 0.1, 0.3], [8.7, 0.16], [12.6, 0.16]]) m.box(l, h, 0.14, 0, y, 0.05, trim); crown(m, l, { rail: false, rich: false }); }
  m.box(6, 3, 5, inner * 8, Y.cornice, -14, wall).box(6.5, 0.2, 5.5, inner * 8, Y.cornice + 3, -14, roof);
  if (solar) for (let i = 0; i < 4; i++) { const z = 9 - i * 5; m.at(-inner * 3, Y.cornice, z, 0, () => { m.at(0, 0, 0, PI / 2, () => m.panel([[-2.1, 2.1], [2.1, 1.2], [2.1, 1.28], [-2.1, 2.18]], [], 30, 0, 0, -15, panelBlue)); m.row(6, 5.6, (u) => { m.box(0.1, 2.1, 0.1, u, 0, 1.9, shade).box(0.1, 1.2, 0.1, u, 0, -1.9, shade); }); }); }
}
const bodyMat = mat(0x8f8b80, "plaster", 0.3);
const panelBlue = mat(0x1d2a3f, "smooth", 0, 0.22, 0.3);
