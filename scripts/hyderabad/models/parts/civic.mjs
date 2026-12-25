// Parts for the plain public buildings the rescue desk uses as shelters: framed concrete walls, sunshades, barred windows,
// painted name boards, water tanks and a stair room on the roof. No photograph of these buildings was found, so plan,
// direction and height are measured and the fronts follow the usual pattern of city halls and schools.
import { mat, steel } from "../kit.mjs";
import { letters } from "../hitec/parts.mjs";
import { water, win } from "../snist-kit.mjs";
export const cream = mat(0xeadcb4, "plaster", 0.34), white = mat(0xefece2, "plaster", 0.26), pink = mat(0xdcae98, "plaster", 0.36), green = mat(0xb9cfae, "plaster", 0.36), blue = mat(0x9fbdd0, "plaster", 0.34), maroon = mat(0x8c3f34, "plaster", 0.3), brown = mat(0xa9785a, "plaster", 0.34),
  stone = mat(0x8f887c, "ashlar", 0.4), roof = mat(0xb7b0a3, "concrete", 0.6), floor = mat(0xa9a196, "concrete", 0.4), shade = mat(0x23262a, "smooth", 0, 0.8), pane = mat(0x3c474d, "smooth", 0, 0.2, 0.35), shutter = mat(0x3f6f8f, "smooth", 0.2, 0.5, 0.3), board = mat(0x1f4d8f, "smooth", 0.05, 0.5), ink = mat(0xf4f3ee, "smooth", 0, 0.6), brick = mat(0x9c6a52, "brick", 0.4);
export const box4 = (w, d, fn) => [[w, 0, d / 2, 0], [d, w / 2, 0, Math.PI / 2], [w, 0, -d / 2, Math.PI], [d, -w / 2, 0, -Math.PI / 2]].map(([l, x, z, t], i) => (m) => m.at(x, 0, z, t, () => fn(l, i)));

/** Flat-roofed block: plinth, walls, a painted band at each floor, corner and bay columns, parapet with coping. */
export function block(m, w, d, { floors = 1, height = 3.2, wall = cream, trim = white, parapet = 0.85, bay = 3.4, plinth = 0.45, band = true } = {}) {
  const H = plinth + floors * height;
  m.box(w, H + 1.2, d, 0, -1.2, 0, wall).box(w + 0.16, plinth + 1.2, d + 0.16, 0, -1.2, 0, stone).box(w - 0.4, 0.06, d - 0.4, 0, H, 0, roof);
  box4(w, d, (l) => {
    m.box(l, parapet, 0.18, 0, H, -0.09, wall).box(l + 0.14, 0.09, 0.32, 0, H + parapet, -0.09, trim);
    if (band) for (let f = 1; f <= floors; f++) m.box(l + 0.1, 0.24, 0.09, 0, plinth + f * height - 0.2, 0.02, trim);
    const n = Math.max(1, Math.round(l / bay)); for (let i = 0; i <= n; i++) m.box(0.32, H - plinth, 0.1, -l / 2 + 0.16 + (i * (l - 0.32)) / n, plinth, 0.03, trim);
  }).forEach((f) => f(m));
  return H;
}
/** Row of barred windows under one sunshade each, on the face z = 0. */
export function openings(m, xs, y, w, h, { frame = maroon, hood = 0.55, bars = 4 } = {}) {
  for (const x of xs) {
    win(m, x, y, w, h, { frame, glass: pane, bars: 1, cross: 0.68, sill: 0.16, hood: 0 });
    for (let i = 1; i <= bars; i++) m.box(0.025, h, 0.025, x - w / 2 + (i * w) / (bars + 1), y, 0.13, steel);
    m.box(w, 0.025, 0.025, x, y + h * 0.34, 0.13, steel);
    if (hood) m.box(w + 0.6, 0.1, hood, x, y + h + 0.16, hood / 2, white).box(w + 0.6, 0.06, 0.05, x, y + h + 0.1, hood - 0.03, white);
  }
}
/** Pierced ventilators high on a wall. */
export function vents(m, xs, y, w = 0.9, h = 0.45) { for (const x of xs) { m.box(w, h, 0.05, x, y, 0.01, shade); m.jali(w, h, x, y, 0.04, white, 0.18, 0.05, 0.05); } }
/** Steel double door, or a wide rolling shutter with ribs, above steps. */
export function door(m, x, w, h, y, { ribs = false, paint = shutter, steps = true } = {}) {
  m.box(w + 0.3, h + 0.15, 0.1, x, y, 0.02, white).box(w, h, 0.08, x, y, 0.06, paint);
  if (ribs) for (let i = 1; i < h / 0.16; i++) m.box(w, 0.03, 0.03, x, y + i * 0.16, 0.11, steel);
  else { m.box(0.03, h, 0.03, x, y, 0.11, shade); for (const s of [-1, 1]) { m.box(w * 0.36, h * 0.36, 0.03, x + (s * w) / 4, y + h * 0.54, 0.1, paint).box(w * 0.36, h * 0.36, 0.03, x + (s * w) / 4, y + h * 0.1, 0.1, paint).box(0.04, 0.3, 0.06, x + s * 0.12, y + h * 0.45, 0.13, steel); } }
  if (steps) m.steps(w + 0.9, Math.max(1, Math.round(y / 0.16)), y / Math.max(1, Math.round(y / 0.16)), 0.3, x, 0, 0.05, floor);
}
/** Painted name board: one or two lines of white capitals on blue. */
export function sign(m, lines, w, h, x, y, z = 0.12) {
  m.box(w, h, 0.08, x, y, z, board); for (const s of [-1, 1]) m.box(w + 0.1, 0.06, 0.12, x, y + (s > 0 ? h : 0) - 0.03, z, ink).box(0.06, h, 0.12, x + (s * w) / 2, y, z, ink);
  const row = h / (lines.length + 0.35); lines.forEach((t, i) => letters(m, t, Math.min(row * 0.62, (w - 0.5) / (t.length * 0.98)), x, y + h - (i + 0.86) * row, z + 0.04, ink, { bold: 0.14, depth: 0.03 }));
}
/** Stair room, water tanks and pipes on a roof at height y. */
export function rooftop(m, y, { room = null, tanks = [], wall = cream, r = 0.62 } = {}) {
  if (room) { const [x, z, w, d, h = 2.5] = room; m.box(w, h, d, x, y, z, wall).box(w + 0.5, 0.12, d + 0.5, x, y + h, z, white).box(0.9, 2, 0.06, x, y + 0.05, z + d / 2 + 0.01, shutter); }
  for (const [x, z] of tanks) { m.box(1.5, 0.55, 1.5, x, y, z, brick); water(m, x, y + 0.55, z, r, 1.35); m.rod([x + r, y + 0.7, z], [x + r + 1.2, y + 0.12, z], 0.03, steel); }
}
/** Open corridor in front of the face z = 0 on every floor: slab, columns and a low wall with a rail. */
export function verandah(m, w, { floors = 3, height = 3.2, plinth = 0.45, deep = 2, bay = 3.2, trim = white, low = maroon, gap = null } = {}) {
  const n = Math.round(w / bay), b = w / n; m.box(w, plinth + 1.2, deep, 0, -1.2, deep / 2, stone);
  for (let f = 1; f <= floors; f++) m.box(w + 0.1, 0.32, deep + 0.35, 0, plinth + f * height - 0.32, deep / 2 + 0.1, trim);
  for (let i = 0; i <= n; i++) m.box(0.3, floors * height, 0.3, -w / 2 + 0.15 + (i * (w - 0.3)) / n, plinth, deep - 0.15, trim);
  for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
    if (f === 0 && gap?.includes(i)) continue; const x = -w / 2 + (i + 0.5) * b, y = plinth + f * height;
    m.box(b - 0.3, 0.7, 0.12, x, y, deep - 0.15, low).box(b - 0.3, 0.07, 0.2, x, y + 0.7, deep - 0.15, trim).box(b - 0.3, 0.04, 0.04, x, y + 0.98, deep - 0.15, steel);
  }
}
export { letters, steel, win };
