// Secunderabad Clock Tower, opened 1 February 1897, 120 ft: rubble shaft, ribbed skirt roofs, white clock stage and lantern.
// Heights and widths are scaled from photographs to the published 36.6 m.
import { Model, PI, arch, dark, mat, steel } from "./kit.mjs";
import { clock } from "./deccan.mjs";
const stone = mat(0xa29a8c, "masonry", 0.3), quoin = mat(0x9a8f81, "masonry", 0.3), white = mat(0xe6e3db, "stucco", 0.35), carve = mat(0xd2cec4, "stucco", 0.4), sheet = mat(0x8c999f, "smooth", 0.35, 0.62), wood = mat(0x7a5134, "smooth", 0.2, 0.75), frame = mat(0xc9beab, "ashlar", 0.3), paving = mat(0xb3a99b, "paving", 0.35), tile = mat(0xa8604c, "paving", 0.3), slab = mat(0xa39a8b, "ashlar", 0.5), deep = mat(0x6d6358, "masonry", 0.5);
const m = new Model("clock");
/** Ribbed metal skirt sloping in from an eave of width w0 to a wall of width w1. */
const skirt = (w0, w1, y, h) => {
  m.cornice(w1, w1, [[(w0 - w1) / 2 - 0.25, -0.12], [(w0 - w1) / 2, -0.1], [(w0 - w1) / 2, 0.06], [0, h]], sheet, 0, y, 0);
  m.ring(4, () => { const n = Math.round(w0 / 0.42), d = (w0 - w1) / 2; for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * w0, k = Math.max(0, Math.abs(x) - w1 / 2) / d; m.rod([x, 0.08 + y, w0 / 2], [Math.sign(x) * Math.min(Math.abs(x), w1 / 2), y + h + 0.03, w1 / 2], 0.05, sheet, 4); void k; } });
};
/** Line of chevrons along X or Y. */
const zigzag = (x0, y0, l, w, n, z, up) => { const p = []; for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * l, b = i % 2 ? w : 0; p.push(up ? [x0 + b, y0 + a] : [x0 + a, y0 + b]); } m.ribbon(p, 0.11, 0.07, 0, 0, z, white); };
// Terrace: tiled ring and three round steps.
m.cyl(12, 12, 0.12, 0, 0, 0, paving, 48).cyl(10.4, 10.4, 0.05, 0, 0.1, 0, tile, 48); for (let i = 0; i < 24; i++) m.at(0, 0, 0, (i * PI) / 12, () => m.box(0.45, 0.03, 2.4, 0, 0.14, 9.2, paving));
for (let i = 0; i < 3; i++) m.cyl(8.2 - i * 0.42, 8.2 - i * 0.42, 0.17 * (i + 1), 0, 0.1, 0, slab, 48);
m.at(0, 0.55, 0, 0, () => {
  m.box(7.3, 0.5, 7.3, 0, 0, 0, quoin); m.box(7.0, 4.4, 7.0, 0, 0, 0, stone); skirt(8.0, 6.35, 4.45, 1.75);
  m.box(6.3, 6.4, 6.3, 0, 5.0, 0, stone); skirt(7.1, 5.6, 11.2, 1.35);
  m.box(4.9, 13.2, 4.9, 0, 12, 0, deep);
  m.ring(4, (k) => {
    // Door on the entrance side, blind arches on the rest.
    m.ring(1, () => { const a = arch(1.5, 2.3, 0.75, "round", 9); m.panel(a, [], 0.05, 0, 0.3, 3.5, k ? deep : wood).ribbon(arch(2.05, 2.3, 1.02, "round", 9), 0.52, 0.09, 0, 0.3, 3.5, quoin); if (!k) m.box(0.06, 2.6, 0.04, 0, 0.3, 3.55, dark).box(1.7, 0.3, 0.6, 0, 0, 3.75, frame); });
    // Cross-shaped slit.
    m.box(0.36, 2.1, 0.05, 0, 7.6, 3.15, dark).box(0.8, 0.42, 0.05, 0, 8.5, 3.15, dark); for (const s of [-1, 1]) for (const y of [7.6, 9.1]) m.box(0.2, 0.55, 0.09, s * 0.3, y, 3.15, frame);
    // Shaft: corner and middle piers leave two sunk strips on every face.
    for (const [x, w] of [[-2.33, 0.94], [2.33, 0.94], [0, 1.86]]) m.box(w, 11.8, 0.4, x, 12, 2.6, stone);
    m.box(5.6, 1.7, 0.4, 0, 22.9, 2.6, stone);
    for (const s of [-1, 1]) {
      m.box(0.94, 1.6, 0.4, s * 1.4, 12, 2.55, stone); m.loft([[-0.47, 0], [0.47, 0], [0.47, -0.36], [-0.47, -0.36]].map(([x, z]) => [x + s * 1.4, z + 2.8]), [[1, 13.6], [1, 13.62]], stone);
      for (const y of [15.2, 20.4]) m.box(0.92, 1.95, 0.16, s * 1.4, y - 0.2, 2.42, frame).box(0.44, 1.45, 0.05, s * 1.4, y, 2.5, dark).box(0.98, 0.14, 0.26, s * 1.4, y - 0.26, 2.46, frame);
      // White arch over each strip.
      m.panel(arch(0.98, 0.35, 0.5, "round", 8), [], 0.03, s * 1.4, 22.75, 2.8, dark).ribbon(arch(1.5, 0.35, 0.76, "round", 9), 0.42, 0.14, s * 1.4, 22.75, 2.78, white);
      m.box(0.9, 0.22, 0.2, s * 2.42, 22.62, 2.84, white);
    }
    m.box(1.0, 0.22, 0.2, 0, 22.62, 2.84, white);
    // Corbel table and clock stage.
    m.corbels(5.8, 0.42, 0.9, 0.42, 0, 24.3, 2.8, white, 0.2).box(5.9, 0.14, 0.24, 0, 24.2, 2.82, white);
    const Z = 3.1; m.box(6.36, 0.2, 0.14, 0, 25.15, Z, white); zigzag(-2.9, 25.45, 5.8, 0.34, 13, Z, false); m.box(5.9, 0.1, 0.1, 0, 25.92, Z, white).box(5.9, 0.1, 0.1, 0, 29.05, Z, white); zigzag(-2.9, 29.2, 5.8, 0.34, 13, Z, false); m.box(6.3, 0.12, 0.16, 0, 29.62, Z, white); zigzag(-2.9, 29.76, 5.8, 0.3, 13, Z, false);
    for (const s of [-1, 1]) { m.box(0.1, 3.1, 0.1, s * 2.05, 25.95, Z, white).box(0.1, 3.1, 0.1, s * 2.85, 25.95, Z, white); for (let i = 0; i < 8; i++) m.ribbon([[s * 2.45 - 0.33, 26.05 + i * 0.37], [s * 2.45, 26.27 + i * 0.37], [s * 2.45 + 0.33, 26.05 + i * 0.37]], 0.12, 0.08, 0, 0, Z, white); }
    m.panel([[-1.95, 26], [1.95, 26], [1.95, 29], [-1.95, 29]], [Array.from({ length: 28 }, (_, i) => [1.34 * Math.cos((i * PI) / 14), 27.5 + 1.34 * Math.sin((i * PI) / 14)])], 0.1, 0, 0, Z, white);
    clock(m, 1.18, 0, 27.5, Z - 0.02, { hour: 10.15 });
  });
  m.box(6.2, 5.2, 6.2, 0, 25.1, 0, carve).cornice(6.2, 6.2, [[0, 0], [0.28, 0.1], [0.32, 0.3], [0.1, 0.34]], white, 0, 30.02, 0);
  skirt(6.9, 3.75, 30.4, 1.45);
  // Lantern: three tall slots a side, a corbelled band of four pointed openings, flared cornice and a low hipped roof.
  m.ring(4, () => {
    m.panel([[-1.8, 0], [1.8, 0], [1.8, 2.8], [-1.8, 2.8]], [-0.86, 0, 0.86].map((x) => arch(0.46, 1.75, 0.23, "round", 5).map(([a, b]) => [a + x, b + 0.15])), 0.4, 0, 31.7, 1.42, white);
    m.corbels(3.7, 0.92, 0.35, 0.2, 0, 34.15, 1.82, white, 0.18).box(4.05, 0.16, 0.3, 0, 34.45, 1.9, white);
    m.panel([[-1.95, 0], [1.95, 0], [1.95, 1.2], [-1.95, 1.2]], [-1.32, -0.44, 0.44, 1.32].map((x) => arch(0.44, 0.4, 0.4, "pointed", 4).map(([a, b]) => [a + x, b + 0.08])), 0.35, 0, 34.6, 1.6, white);
  });
  m.box(2.3, 0.1, 2.3, 0, 34.45, 0, carve).cornice(3.9, 3.9, [[0, 0], [0.12, 0.05], [0.42, 0.5], [0.5, 0.52], [0.5, 0.68], [0.3, 0.7]], white, 0, 35.55, 0);
  m.cornice(4.5, 4.5, [[0.22, 0], [0.22, 0.05], [-2.24, 0.42]], sheet, 0, 36.24, 0).box(4.6, 0.05, 4.6, 0, 35.5, 0, carve);
  m.rod([0, 36.5, 0], [0, 38.9, 0], 0.05, steel).ball(0.14, 0, 36.9, 0, steel, 1, 8).rod([-0.7, 38.1, 0], [0.75, 38.1, 0], 0.035, steel); m.panel([[0.7, -0.2], [1.15, 0], [0.7, 0.2]], [], 0.04, 0, 38.1, -0.02, steel).panel([[-1.0, -0.2], [-0.6, -0.12], [-0.6, 0.12], [-1.0, 0.2], [-0.85, 0]], [], 0.04, 0, 38.1, -0.02, steel);
});
await m.finish({ edge: 1.8, reach: 5 });
