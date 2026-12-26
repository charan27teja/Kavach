// Block 2 of Sreenidhi University, on the campus of the Sreenidhi Institute (SNIST): dark grey concrete, about six storeys,
// terracotta lattice in a pale frame round the south-east corner, a deep portal, and two glazed stair towers on the south
// side. Plan from the roof outlines, height from the shadow in the December scenes, fronts from a drone still of 2025.
// No picture shows the north and west sides, so they repeat the strip windows of the south side.
import { Model, beam, bush, leaf, leafLight, mass, mat, pane, quad, rosette, say, shade, slabs, steel, water } from "./snist-kit.mjs";
const m = new Model("snist-north"), PI = Math.PI;
const wall = mat(0x8f8a82, "plaster", 0.35), dark = mat(0x66625d, "plaster", 0.35), portal = mat(0xa29c93, "plaster", 0.25), inside = mat(0x4a4643, "plaster", 0.3), lattice = mat(0x93505a, "masonry", 0.2), hole = mat(0x5a2a24, "smooth", 0, 0.8), grid = mat(0xc9bdb0, "smooth", 0.1, 0.5), red = mat(0xa04a3a, "plaster", 0.2), blue = mat(0x35597f, "smooth", 0, 0.1, 0.45), frame = mat(0xb98e80, "smooth", 0.05, 0.5), top = mat(0xe4e1d8, "concrete", 0.4), sign = mat(0x2f6a3f, "smooth", 0, 0.5), signRed = mat(0xb23a2e, "smooth", 0, 0.5);
const H = 21.6, W = 84.5, D = 31;
// Origin in the middle. X runs east along the campus grid, Z south.
m.at(0.3, 0, -0.6, 0, () => {
  mass(m, quad(-W / 2, -D / 2, W / 2, D / 2), H, wall, { up: 1, top });
  /** Terracotta lattice: panels of 2.6 m in a pale steel grid, with rows of small dark openings. */
  const screen = (x0, x1, y0, y1, z = 0.12) => {
    const n = Math.round((x1 - x0) / 2.7), k = Math.round((y1 - y0) / 2.25), w = (x1 - x0) / n, h = (y1 - y0) / k;
    m.box(x1 - x0, y1 - y0, 0.16, (x0 + x1) / 2, y0, z, lattice);
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) for (let a = 0; a < 6; a++) for (let b = 0; b < 5; b++) if ((a + b) % 2) m.box(w / 9, h / 8, 0.04, x0 + w * (i + (a + 0.75) / 6.5), y0 + h * (j + (b + 0.55) / 5.4), z + 0.09, hole);
    for (let i = 0; i <= n; i++) m.box(0.13, y1 - y0, 0.12, x0 + i * w, y0, z + 0.12, grid);
    for (let j = 0; j <= k; j++) m.box(x1 - x0, 0.13, 0.12, (x0 + x1) / 2, y0 + j * h, z + 0.12, grid);
  };
  /** One run of top-hung windows, some of them open. */
  const run = (x, y, w, n, z = 0) => {
    m.box(w, 1.75, 0.1, x, y, z + 0.02, pane).box(w + 0.3, 0.12, 0.6, x, y + 1.8, z + 0.3, wall);
    for (let i = 0; i <= n; i++) m.box(0.08, 1.75, 0.12, x - w / 2 + (i * w) / n, y, z + 0.06, grid);
    m.box(w, 0.06, 0.1, x, y + 0.55, z + 0.07, grid);
    for (let i = 0; i < n; i++) if ((i * 7 + Math.round(x + y)) % 3 === 0) beam(m, [x - w / 2 + (i * w) / n + 0.06, y + 1.2, z + 0.36], [x - w / 2 + ((i + 1) * w) / n - 0.06, y + 1.2, z + 0.36], 1.1, 0.05, [0, 0.45, 0.9], pane);
  };
  const strip = (x0, x1, z, n) => { for (let k = 0; k < 5; k++) { const y = 4.6 + k * 3.35, gap = 0.9, w = (x1 - x0 - gap * (n - 1)) / n; for (let i = 0; i < n; i++) run(x0 + w / 2 + i * (w + gap), y, w, Math.max(3, Math.round(w / 1.25)), z); } };
  // South side, from the lattice at the east corner to the far west end.
  m.at(0, 0, D / 2, 0, () => {
    screen(W / 2 - 6.4, W / 2 - 0.1, 2.6, H - 1.4);
    strip(W / 2 - 25.6, W / 2 - 12.6, 0, 2); strip(-W / 2 + 21.8, W / 2 - 37.6, 0, 2); strip(-W / 2 + 1.6, -W / 2 + 20, 0, 3);
    // Stair towers: blue glass in a thin pink frame, taller than the roof.
    for (const [x, y0, w] of [[W / 2 - 9.4, 8.4, 4.4], [W / 2 - 31.6, 1.2, 4.8]]) {
      m.box(w + 1.8, H + 3.4 - y0 + 1, 2.4, x + 0.6, y0 - 1, 0, wall).box(w + 2, 0.14, 7, x + 0.6, H + 2.4, -2.6, wall).box(w + 1.8, H + 3.4 - 14, 6.6, x + 0.6, 14, -2.6, wall);
      m.box(w, H + 2.4 - y0, 0.14, x, y0, 1.22, blue); const n = 3, k = Math.round((H + 2.4 - y0) / 1.5);
      for (let i = 0; i <= n; i++) m.box(0.1, H + 2.4 - y0, 0.12, x - w / 2 + (i * w) / n, y0, 1.3, frame);
      for (let j = 0; j <= k; j++) m.box(w, j % 5 ? 0.06 : 0.3, 0.12, x, y0 + (j * (H + 2.4 - y0)) / k, 1.3, frame);
      m.box(0.35, H + 3.2 - y0, 0.9, x + w / 2 + 0.25, y0 - 0.4, 1.3, portal);
    }
    // The flights show through the second tower.
    for (let i = 0; i < 6; i++) m.rod([W / 2 - 33.8 + (i % 2) * 4.2, 2 + i * 3.2, 1.36], [W / 2 - 29.6 - (i % 2) * 4.2, 5.2 + i * 3.2, 1.36], 0.09, frame, 4);
    m.box(1.3, H - 1, 1.2, W / 2 - 27, -0.6, 0.4, dark).box(1.3, H - 1, 1.2, W / 2 - 36.4, -0.6, 0.4, dark);
    // Low range at the foot, its top rising towards the east.
    const a = W / 2 - 27.5, b = W / 2 - 3.8; m.panel([[a, -1], [b, -1], [b, 7.9], [a, 6.2]], [[[b - 3.4, 0.1], [b - 1.6, 0.1], [b - 1.6, 5.6], [b - 3.4, 5.6]]], 0.4, 0, 0, 7.4, dark); m.box(b - a - 0.4, 6.6, 7.2, (a + b) / 2 - 0.2, -1, 3.7, dark).box(b - a, 0.12, 7.4, (a + b) / 2, 5.6, 3.7, top); m.box(0.4, 8.9, 1.5, b - 0.2, -1, 7.4, dark);
    m.box(15, 1.7, 0.08, a + 8.8, 3.7, 7.82, pane); for (let i = 0; i <= 13; i++) m.box(0.09, 1.7, 0.1, a + 1.3 + (i * 15) / 13, 3.7, 7.86, grid); for (let i = 0; i < 5; i++) m.box(1.4, 0.8, 0.06, a + 2.6 + i * 3.4, 1, 7.82, shade);
  });
  // East front: lattice at the corner and above the portal, plain wall to the north.
  m.at(W / 2, 0, 0, PI / 2, () => {
    const L = -D / 2, x = 1.6; screen(L + 0.1, L + 3.1, 2.6, H - 1.4); screen(L + 3.1, L + 22.6, 14.8, H - 1.4);
    const w = 19, y0 = 1.9, y1 = 15.6, t = 1.35, deep = 3.6, c = L + 13.2;
    for (const s of [-1, 1]) m.box(t, y1 - y0, deep, c + s * (w / 2 - t / 2), y0, deep / 2, portal);
    m.box(w, 1.1, deep, c, y1 - 1.1, deep / 2, portal).box(w, 3, deep, c, y0, deep / 2, portal).box(w - 2 * t, y1 - y0 - 4, 0.1, c, y0 + 3, 0.06, inside);
    // Balconies and glass inside the portal.
    for (const [y, u, l] of [[5.1, 0, 16], [8, 1.6, 11.5], [11.2, -2.6, 9]]) m.box(l, 0.24, 2.7, c + u, y, 1.45, inside).box(l, 1.05, 0.14, c + u, y + 0.1, 2.75, red); m.box(3.4, 2.7, 0.16, c + 3, 8.2, 2.6, red); m.box(8, 2.4, 0.08, c - 1.4, 9, 0.2, pane); m.row(8, 1, (u) => m.box(0.07, 2.4, 0.1, c - 1.4 + u, 9, 0.26, grid)); m.box(10, 2.2, 0.08, c, 5.4, 0.2, pane);
    say(m, "SREENIDHI", 0.62, c + 0.9, 3.55, deep + 0.03, sign, 0.2); say(m, "UNIVERSITY", 0.55, c + 0.9, 2.75, deep + 0.03, signRed, 0.2); m.box(0.7, 1.4, 0.05, c - 2.4, 2.75, deep + 0.02, signRed);
    m.box(w - 1, 1.2, 0.1, c, 0.5, 0.1, shade); m.box(0.5, 2, 0.12, L + 1.6, 0.5, 0.1, red);
    // Bed of young palms along the drive.
    m.box(25, 0.7, 2.6, L + 13.5, -0.5, deep + 2, slabs); for (let i = 0; i < 15; i++) rosette(m, L + 2 + i * 1.65, deep + 1.8 + (i % 3) * 0.3, 1.35, 1.9 + (i % 2) * 0.35, i % 3 ? leafLight : leaf, 12, 0.1);
  });
  // Low entrance range beyond the north-east corner: lattice between concrete frames under an open pergola.
  m.at(W / 2 - 3, 0, -D / 2 - 9.4, PI / 2, () => {
    m.box(18.6, 4.4, 8, 0, -0.8, -3, dark).box(19.4, 0.5, 11, 0, 3.6, -1.6, portal); for (let i = 0; i < 5; i++) { const x = -7.6 + i * 3.8; m.box(0.45, 4.2, 0.45, x - 1.7, -0.4, 3.4, portal); if (i !== 2) { m.box(2.6, 1.5, 0.12, x + 0.2, 0.2, 3.3, lattice).box(2.6, 0.9, 0.12, x + 0.2, 2.6, 3.3, lattice).box(2.8, 0.1, 0.16, x + 0.2, 1.7, 3.3, grid); } }
    m.box(0.45, 4.2, 0.45, 9.2, -0.4, 3.4, portal); for (let i = 0; i < 14; i++) m.box(0.12, 0.3, 3.4, -8.8 + i * 1.36, 4.1, 2.6, portal);
  });
  // Plain sides that no picture shows.
  m.at(0, 0, -D / 2, PI, () => { strip(-W / 2 + 2, -W / 2 + 26, 0, 3); strip(-W / 2 + 30, W / 2 - 24, 0, 3); });
  m.at(-W / 2, 0, 0, -PI / 2, () => strip(-12, 12, 0, 3));
  // Roof: stair heads, tanks and a mast.
  mass(m, quad(-22, -9, -14, -2), H + 2.9, wall, { foot: H - 1.2, top }); mass(m, quad(9, -10, 17, -3), H + 2.9, wall, { foot: H - 1.2, top }); for (const x of [-9, -6.4, -3.8]) water(m, x, H - 1, -8, 1, 1.9); m.cyl(0.05, 0.03, 5, 13, H + 2.8, -6, steel, 6);
  for (const [x, z] of [[8, 26], [14, 27.4], [34, 27]]) bush(m, x, z, 1.1, x % 4 ? leafLight : leaf, x, 0, 1);
});
await m.finish({ edge: 5, reach: 7 });
