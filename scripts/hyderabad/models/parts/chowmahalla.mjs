// Pieces shared by the courts of Chowmahalla Palace. The white Mughal ranges of the north court carry pierced parapets and
// small domed kiosks; the yellow palaces of the south court are classical, with red balusters between white posts.
import { PI, cos, dark, mat, max, sin } from "../kit.mjs";
import { column, finial } from "../deccan.mjs";
import { cusp, lattice, parch, rect, round, urn, wall } from "./oldcity.mjs";

export let lime = mat(0xece7dc, "stucco", 0.55), weathered = mat(0x9c978c, "stucco", 0.9);
/** The clock tower gate had a fresh coat of white in 2023, the courts had not. Call it before drawing. */
export const whitewash = (on = true) => { lime = on ? mat(0xf4f2ed, "stucco", 0.25) : mat(0xece7dc, "stucco", 0.55); weathered = on ? mat(0xdedad0, "stucco", 0.45) : mat(0x9c978c, "stucco", 0.9); };
export const base = mat(0xb59a78, "rubble", 0.6), flat = mat(0xb9b0a1, "concrete", 0.75), slab = mat(0xb9b2a4, "paving", 0.4), wood = mat(0x4c3527, "smooth", 0, 0.7), iron = mat(0x2a2a29, "smooth", 0, 0.6), inner = mat(0xd9c79f, "stucco", 0.4);
export const yellow = mat(0xe3c887, "stucco", 0.6), white = mat(0xeee9dd, "stucco", 0.45), red = mat(0xa4553d, "stucco", 0.5), plinth = mat(0xb7ad9c, "ashlar", 0.6), screen = mat(0x6d675d, "smooth", 0, 0.75), shut = mat(0x74503a, "smooth", 0, 0.7), blind = mat(0xc9a25f, "smooth", 0, 0.8), water = mat(0x35574c, "smooth", 0, 0.07, 0.15);

/** Small domed kiosk that stands on the corners of the white pavilions, about 2.6 m high. */
export const kiosk = (m, x, y, z, s = 1, tint = lime) => m.at(x, y, z, 0, () => {
  m.box(1.25, 0.45, 1.25, 0, 0, 0, tint);
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(0.26, 0.95, 0.26, a * 0.46, 0.45, b * 0.46, tint);
  m.ring(4, () => m.panel([[-0.4, 0], ...cusp(0.62, 0.02, 0.3, 3), [0.4, 0], [0.4, 0.4], [-0.4, 0.4]], [], 0.12, 0, 1.0, 0.45, tint));
  m.cornice(1.2, 1.2, [[0, 1.4], [0.42, 1.32], [0.45, 1.42], [0, 1.62]], tint);
  m.turn([[0.5, 1.55], [0.62, 1.72], [0.6, 1.92], [0.42, 2.18], [0.16, 2.34], [0.01, 2.4]], weathered, { flutes: 8, depth: 0.05 });
  finial(m, 0, 2.34, 0, 0.75, iron);
}, s);
/** Cornice on corbels under a pierced parapet, along X with its face at z. */
export const crown = (m, l, y, z, x = 0, h = 0.95, posts = 2.6, tint = lime) => {
  m.corbels(l, 0.72, 0.5, 0.6, x, y - 0.6, z, tint, 0.2).box(l + 0.9, 0.16, 1.05, x, y - 0.1, z + 0.28, weathered).box(l + 0.2, 0.16, 0.42, x, y + 0.06, z, tint);
  const n = max(1, Math.round(l / posts)), b = l / n;
  m.row(n, b, (u) => lattice(m, rect(-b / 2 + 0.12, 0, b / 2 - 0.12, h - 0.38), x + u, y + 0.22, z - 0.1, tint, { cell: 0.5, bar: 0.13, depth: 0.14 }));
  m.box(l + 0.15, 0.16, 0.32, x, y + h - 0.16, z - 0.03, weathered); for (let i = 0; i <= n; i++) m.box(0.3, h + 0.06, 0.34, x - l / 2 + i * b, y, z - 0.03, tint);
};
/** Open bays with cusped arches on a plinth: a verandah `deep` metres deep with doors in its back wall. Face at z = 0. */
export const verandah = (m, l, n, y0, H, { deep = 2.8, w = 0.76, spring = 1.7, parapet = 0.95, stairs = [] } = {}) => {
  const b = l / n, arcs = []; m.row(n, b, (u) => arcs.push(cusp(b * w, spring, Math.min(1.1, b * w * 0.5), 7).map(([p, q]) => [p + u, q])));
  m.box(l, y0, deep + 0.5, 0, 0, -deep / 2 + 0.25, base); wall(m, -l / 2, l / 2, H - y0, arcs, [], 0.5, 0, y0, -0.5, lime);
  for (let i = 0; i < n - 1; i++) m.box(0.5, 0.2, 0.62, -l / 2 + (i + 1) * b, y0 + spring - 0.15, -0.25, lime);
  m.box(l, H - y0, 0.3, 0, y0, -deep, inner); m.row(n, b, (u) => { m.panel(parch(1.15, 1.7, 0.5, true), [], 0.06, u, y0, -deep + 0.15, wood).box(b * w + 0.5, 0.12, 0.08, u, y0 + spring + 1.45, 0, lime); });
  m.box(l, 0.25, deep, 0, H - 0.2, -deep / 2, flat); if (parapet) crown(m, l, H, 0, 0, parapet);
  for (const i of stairs) m.steps(b * 0.8, 4, y0 / 4, 0.4, -l / 2 + (i + 0.5) * b, 0, 0.4, slab);
};
/** Pavilion between the verandahs: one cusped door under a carved panel, a high parapet and a kiosk on each front corner. */
export const pavilion = (m, w, d, y0, H, { sides = true, back = false, stairs = true, tops = 1, rail = 1.25 } = {}) => {
  m.box(w, y0, d, 0, 0, -d / 2, base).box(w - 0.1, H - y0, d - 1.2, 0, y0, -d / 2 - 0.55, lime).box(w - 0.4, 0.2, d - 0.4, 0, H, -d / 2, flat);
  wall(m, -w / 2, w / 2, H - y0, [cusp(1.6, 1.9, 0.95, 7)], [], 0.6, 0, y0, -0.6, lime).panel(cusp(1.5, 1.85, 0.9, 7), [], 0.05, 0, y0, -0.58, inner);
  lattice(m, rect(-1.3, 0, 1.3, 0.72), 0, H - 1.95, 0.02, lime, { cell: 0.3, bar: 0.11, depth: 0.07 });
  for (const s of [-1, 1]) m.box(0.26, H - y0 - 0.5, 0.12, s * (w / 2 - 0.13), y0, 0, lime);
  crown(m, w, H, 0, 0, rail); if (sides) for (const t of [PI / 2, -PI / 2]) m.at(0, 0, -d / 2, t, () => crown(m, d, H, w / 2, 0, rail)); if (back) m.at(0, 0, -d, PI, () => crown(m, w, H, 0, 0, rail));
  for (const s of [-1, 1]) { kiosk(m, s * (w / 2 - 0.45), H + 0.55, -0.5, tops); if (back) kiosk(m, s * (w / 2 - 0.45), H + 0.55, -d + 0.5, tops); }
  if (stairs) m.steps(2.2, 4, y0 / 4, 0.4, 0, 0, 0, slab);
};

/** Parapet of the yellow palaces: a moulded cornice, white posts and red balusters. */
export const balusters = (m, l, y, z, x = 0, h = 0.95, posts = 3.2, urns = 0) => {
  const n = max(1, Math.round(l / posts)), b = l / n;
  m.box(l + 0.3, 0.3, 0.4, x, y - 0.42, z, white).corbels(l, 0.85, 0.26, 0.42, x, y - 0.26, z, white, 0.3).box(l + 1.1, 0.18, 1.15, x, y, z + 0.22, white);
  m.box(l, 0.14, 0.3, x, y + 0.18, z - 0.12, white).box(l + 0.1, 0.16, 0.36, x, y + h, z - 0.12, white);
  const k = Math.round((b - 0.5) / 0.42);
  for (let i = 0; i <= n; i++) m.box(0.46, h + 0.06, 0.42, x - l / 2 + i * b, y + 0.16, z - 0.12, white);
  m.row(n, b, (u) => m.row(k, (b - 0.5) / k, (v) => m.cyl(0.1, 0.07, h - 0.32, x + u + v, y + 0.32, z - 0.12, red, 6)));
  if (urns) for (let i = 0; i <= n; i += urns) m.turn([[0.12, 0], [0.24, 0.12], [0.3, 0.3], [0.1, 0.52], [0.05, 0.72], [0.01, 0.8]], white, { seg: 10, x: x - l / 2 + i * b, y: y + h + 0.2, z: z - 0.12 });
};
/** Tall window with a moulded frame. head: 1 triangular pediment, 2 curved pediment, 0 plain. */
export const window = (m, x, y, z, w = 1.4, h = 2.7, head = 1, fill = shut) => {
  m.box(w + 0.5, h + 0.25, 0.14, x, y, z, white).box(w, h, 0.08, x, y + 0.08, z + 0.08, fill).box(0.08, h, 0.05, x, y + 0.08, z + 0.14, white).box(w, 0.08, 0.05, x, y + h * 0.7, z + 0.14, white).box(w + 0.9, 0.16, 0.36, x, y + h + 0.28, z + 0.1, white);
  if (head === 1) m.panel([[-w / 2 - 0.45, 0], [w / 2 + 0.45, 0], [0, 0.55]], [], 0.28, x, y + h + 0.44, z, white);
  if (head === 2) m.panel(round(w + 0.9, 0.02, 0.5), [], 0.28, x, y + h + 0.44, z, white);
};
/** Row of columns with an entrance beam. back: "glass" a glazed screen behind them, "wall" a yellow wall with doors. */
export const colonnade = (m, x0, x1, n, y, h, z, deep, back = "glass", ends = true) => {
  const b = (x1 - x0) / n, x = (x0 + x1) / 2;
  for (let i = ends ? 0 : 1; i <= (ends ? n : n - 1); i++) column(m, h * 0.062, h, x0 + i * b, y, z - 0.45, white, 14);
  m.box(x1 - x0 + 0.8, 0.85, 0.9, x, y + h, z - 0.45, white);
  if (back === "glass") m.row(n, b, (u) => { m.box(b - 0.6, h, 0.06, x + u, y, z - 0.95, screen); for (const k of [-0.25, 0, 0.25]) m.box(0.07, h, 0.08, x + u + k * b, y, z - 0.9, white); for (let k = 1; k < 5; k++) m.box(b - 0.6, 0.06, 0.08, x + u, y + (h * k) / 5, z - 0.9, white); m.rail(b - 0.6, 0.95, x + u, y, z - 0.5, white, 0.4, 9); });
  else { m.box(x1 - x0, h + 0.85, 0.3, x, y, z - deep, yellow); m.row(n, b, (u, i) => { if (i % 2) window(m, x + u, y, z - deep + 0.16, 1.2, 2.2, 0); }); }
};
export const turret = (m, x, z, y, w = 5, h = 2) => m.at(x, y, z, 0, () => { m.box(w, h, w, 0, 0, 0, yellow).box(w - 0.3, 0.15, w - 0.3, 0, h + 0.1, 0, flat); m.ring(4, () => { m.box(w * 0.6, h * 0.45, 0.08, 0, h * 0.25, w / 2, white); balusters(m, w, h, w / 2, 0, 0.6, 2.4); }); for (const a of [-1, 1]) for (const b of [-1, 1]) m.turn([[0.12, 0], [0.24, 0.12], [0.3, 0.3], [0.1, 0.52], [0.01, 0.8]], white, { seg: 10, x: (a * w) / 2, y: h + 0.8, z: (b * w) / 2 }); });

/**
 * Gate between two courts: quarter-round colonnades lead to an arch crowned with leaves and an iron palm. The court lies
 * towards +Z; the outer piers with their urns stand at z = 0 and the opening 4.6 m behind them. Heights from a fitted
 * photograph (Commons, Hyderabad, Chowmahalla Palace, arco tra due cortili).
 */
export const leafGate = (m, half = 7.8) => {
  const w = 1.7, y0 = 0.95, H = 5.2, B = -5.6, r1 = 2.15;
  for (const s of [-1, 1]) {
    // The hollow side of the curve looks at the court. d is the distance from the line of its back wall.
    const on = (d, a) => [s * (1.9 + (3.35 + d) * sin(a)), -(4.5 + d) * cos(a)], pts = (d, n = 10) => Array.from({ length: n }, (_, i) => on(d, ((i / (n - 1)) * PI) / 2));
    const band = (a, b, y, h, material) => m.slab([...pts(a), ...pts(b).reverse()], [], y, h, material);
    band(-1.8, 0.3, 0, y0, white); band(-0.1, 0.25, y0, H - y0, yellow); band(-1.75, -1.2, H - 0.85, 0.85, white); band(-1.95, 0.2, H, 0.22, white); band(-1.65, -1.4, H + 0.85, 0.14, white);
    for (let i = 0; i < 4; i++) { const [x, z] = on(-1.48, ((i + 0.3) / 3.7) * (PI / 2)); column(m, 0.2, H - 0.85 - y0, x, y0, z, white, 12); }
    for (let i = 0; i <= 26; i++) { const [x, z] = on(-1.52, ((i / 26) * PI) / 2); if (i % 9) m.cyl(0.1, 0.07, 0.65, x, H + 0.2, z, red, 6); else m.box(0.42, 0.95, 0.42, x, H + 0.2, z, white).turn([[0.12, 0], [0.24, 0.12], [0.3, 0.3], [0.1, 0.52], [0.01, 0.75]], weathered, { seg: 8, x, y: H + 1.15, z }); }
    // Pier with a niche between two columns, an attic and an urn with handles, then the flat outer wall.
    const px = s * (half - 1.45); m.box(2.7, H + 0.2, 2.5, px, 0, -1.4, yellow).box(3.1, y0, 3, px, 0, -1.3, white).box(2.9, 0.6, 2.7, px, H - 0.4, -1.3, yellow).box(3.4, 0.22, 3.1, px, H + 0.2, -1.3, white).box(3.7, 0.16, 3.3, px, H + 0.42, -1.3, weathered).box(2.3, 0.95, 1.9, px, H + 0.55, -1.3, weathered);
    m.panel(round(1.6, 2.5, 0.8), [], 0.05, px, y0 + 0.05, -0.15, inner).ribbon(round(1.82, 2.5, 0.92), 0.2, 0.12, px, y0 + 0.05, -0.15, white); for (const k of [-1.2, 1.2]) column(m, 0.21, H - y0 - 0.4, px + k, y0, -0.1, white, 12);
    m.turn([[0.45, 0], [0.18, 0.2], [0.2, 0.4], [0.66, 0.62], [0.82, 0.95], [0.8, 1.12], [0.5, 1.22], [0.34, 1.45], [0.16, 1.62], [0.22, 1.8], [0.17, 2.1], [0.01, 2.25]], white, { seg: 18, x: px, y: H + 1.45, z: -1.3 }); for (const k of [-1, 1]) m.tube([[px + k * 0.72, H + 2.15, -1.3], [px + k * 1.05, H + 2.2, -1.3], [px + k * 1.08, H + 2.5, -1.3], [px + k * 0.78, H + 2.48, -1.3]], 0.07, white, 5, 8);
    m.box(half - w - 0.6, H - 0.2, 0.45, (s * (half + w + 0.6)) / 2, 0, B - 0.1, yellow).box(half - w, 0.25, 0.8, (s * (half + w)) / 2, H - 0.2, B - 0.1, white);
    m.box(1.3, H - 0.2, 1.9, s * (w + 0.65), 0, B + 1, yellow).box(1.6, 0.35, 2.2, s * (w + 0.65), H - 0.15, B + 1, white); for (const k of [0.25, 1.05]) m.box(0.3, H - y0 - 0.15, 0.14, s * (w + k), y0, B + 1.95, white); m.box(1.4, y0, 2, s * (w + 0.65), 0, B + 1, white);
    m.box(0.1, 3.8, 1.55, s * (w - 0.06), 0.1, B + 2.7, wood);
  }
  // The arch: a white soffit band with a fringe of leaves, and the iron palm on top.
  const arcs = (r) => Array.from({ length: 25 }, (_, i) => [-r * cos((i * PI) / 24), r * sin((i * PI) / 24)]), y1 = H + 0.1;
  m.panel([...arcs(r1 + 0.6), ...arcs(r1).reverse()], [], 0.9, 0, y1, B + 0.55, white); m.panel([...arcs(r1 + 0.42), ...arcs(r1 + 0.16).reverse()], [], 1, 0, y1, B + 0.5, inner);
  for (let i = 0; i < 23; i++) { const a = ((i + 0.5) * PI) / 23; m.ball(0.25, -(r1 + 0.78) * cos(a), y1 + (r1 + 0.78) * sin(a), B + 1, weathered, 1, 8); }
  const top = y1 + r1 + 0.95; m.turn([[0.32, 0], [0.4, 0.2], [0.18, 0.4], [0.22, 0.7], [0.05, 0.8]], white, { seg: 10, y: top, z: B + 1 }).cyl(0.05, 0.05, 0.6, 0, top + 0.7, B + 1, iron, 6);
  m.at(0, top + 1.3, B + 1, 0, () => m.ring(14, () => m.tube([[0, 0, 0], [0, 0.22, 0.28], [0, 0.08, 0.5], [0, -0.45, 0.56]], 0.03, iron, 4, 6)));
};
export const lampPost = (m, x, z, h = 3.6, tint = mat(0x8f9593, "smooth", 0, 0.5, 0.5)) => m.cyl(0.16, 0.1, 0.8, x, 0, z, tint, 10).cyl(0.06, 0.05, h - 1.2, x, 0.8, z, tint, 8).cyl(0.12, 0.2, 0.5, x, h - 0.4, z, mat(0xe9e4d2, "smooth", 0, 0.3), 6).cyl(0.24, 0.02, 0.22, x, h + 0.1, z, tint, 6);
export { dark, urn };
