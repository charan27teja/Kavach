// Public buildings of framed concrete and plaster: a plan ring drawn up into storeys of windows, bands and a deep parapet.
import * as T from "three";
import { PI, cos, mat, seeded, sin, steel } from "./kit.mjs";
export const pane = [0x2b3a44, 0x35464f, 0x23313a, 0x43565e].map((c) => mat(c, "smooth", 0, 0.14, 0.35)), frame = mat(0x8d9494, "smooth", 0, 0.5, 0.3), roofing = mat(0xb9b4a8, "concrete", 0.55), tank = mat(0x2a2c2e, "smooth", 0.1, 0.6);

/** One window on a +Z wall: glass, mullions, sill and the sunshade above it. */
export function window(m, x, y, w, h, wall, seed, { shade = 0.5, bars = 2, sill = true } = {}) {
  m.add(new T.PlaneGeometry(w, h).translate(x, y + h / 2, 0.03), pane[Math.floor(seeded(seed) * 3.99)]);
  for (let i = 1; i < bars; i++) m.box(0.06, h, 0.05, x - w / 2 + (i * w) / bars, y, 0.05, frame);
  m.box(w, 0.05, 0.05, x, y + h * 0.68, 0.05, frame);
  if (shade) m.box(w + 0.35, 0.1, shade, x, y + h + 0.08, shade / 2, wall);
  if (sill) m.box(w + 0.2, 0.08, 0.16, x, y - 0.08, 0.08, wall);
}
/** The body of a building: walls and a flat roof behind a parapet that stands `lip` proud of the walls. */
export function body(m, ring, holes, top, wall, coping, { parapet = 1.3, lip = 0.35, plinth = 1, base = wall } = {}) {
  m.slab(ring, holes, 0, top, wall).slab(ring, holes, top, 0.04, roofing);
  const edge = (w) => { m.box(w + 2 * lip, parapet, lip + 0.22, 0, top - 0.25, lip / 2 - 0.11, coping); if (plinth) m.box(w + 0.16, plinth, 0.1, 0, 0, 0.05, base); };
  m.walls(ring, edge);
  for (const h of holes) m.walls(h, (w) => m.box(w, parapet, 0.25, 0, top - 0.25, 0, coping), true);
}
/** Rows of windows on every wall long enough to hold them. `each(w, side, n, a)` adds what is special to a wall. */
export function storeys(m, ring, holes, { floors, height, first = 1, bay = 3.4, wide = 1.7, tall = 1.55, up = 1, wall, seed = 0, shade, skip = () => false, each, bars } = {}) {
  const run = (w, side) => {
    const n = Math.floor((w - 0.5) / bay), a = n ? w / n : w;
    for (let i = 0; i < n; i++) for (let k = 0; k < floors; k++) if (!skip(side, i, k, n)) window(m, -w / 2 + (i + 0.5) * a, first + k * height + up, Math.min(wide, a - 0.7), tall, wall, side * 71 + i * 7.7 + k * 31 + seed, { shade, bars });
    each?.(w, side, n, a);
  };
  m.walls(ring, run);
  holes.forEach((h, j) => m.walls(h, (w, side) => run(w, 100 + j * 10 + side), true));
}
/** Lift rooms and water tanks scattered over a roof. */
export function plant(m, spots, y, wall) {
  for (const [x, z, w, d, h] of spots) { m.box(w, h, d, x, y, z, wall); m.box(w + 0.5, 0.2, d + 0.5, x, y + h, z, wall); const n = Math.max(1, Math.floor(w / 2.6)); for (let i = 0; i < n; i++) m.cyl(0.85, 0.85, 1.5, x - w / 2 + (i + 0.5) * (w / n), y + h + 0.2, z, tank, 14); }
}
/** Points of a segmental arch from -w/2 to w/2, `rise` high in the middle. */
export const bow = (w, y, rise, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [-w / 2 + w * t, y + rise * sin(PI * t) ** 0.9]; });
/** Entrance porch along +Z: columns in pairs, a slab and a bowed front with a sign board. */
export function porch(m, w, d, h, wall, sign, { rise = 1.3, posts = 2, pair = 0.9 } = {}) {
  m.box(w, 0.5, d, 0, h, d / 2, wall);
  m.panel([[-w / 2, h + 0.5], [w / 2, h + 0.5], ...bow(w, h + 1.3, rise).reverse()], [], 0.35, 0, 0, d - 0.35, wall);
  for (const s of [-1, 1]) m.box(0.3, 0.8, d - 0.3, s * (w / 2 - 0.15), h + 0.5, d / 2, wall);
  for (let i = 0; i < posts; i++) { const x = -w / 2 + 1 + (i * (w - 2)) / Math.max(1, posts - 1); for (const o of pair ? [-pair / 2, pair / 2] : [0]) m.box(0.5, h, 0.5, x + o * (i ? -1 : 1), 0, d - 0.7, wall); }
  if (sign) { m.box(w * 0.62, 0.95, 0.12, 0, h + 0.55, d + 0.02, sign); m.box(w * 0.5, 0.3, 0.05, 0, h + 0.88, d + 0.09, mat(0xe9ecdf, "smooth", 0, 0.6)); }
  for (let i = 0; i < 4; i++) m.box(w + 0.8, 0.15, 0.36 * (4 - i), 0, i * 0.15, d + 0.4 + (0.36 * (4 - i)) / 2 - 0.4, mat(0xb8b0a2, "concrete", 0.3));
  void cos; void steel;
}
