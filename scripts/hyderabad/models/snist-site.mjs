// Building under construction between the library and the Sreenidhi University block (SNIST campus). The December 2026
// satellite scenes show white and pink floors on about 60 by 75 m where there was open ground until 2024. Its outline is
// read from them to about 8 m. The number of floors and everything else about it is assumed, so it is drawn as a bare frame.
import { Model, PLACE, grid, mat, quad, steel } from "./snist-kit.mjs";
const m = new Model("snist-site"), raw = mat(0xb9b3a8, "concrete", 0.5), pale = mat(0xd6d1c6, "concrete", 0.4), brick = mat(0xb06a52, "masonry", 0.4), rod = mat(0x7a5a48, "smooth", 0.2, 0.6, 0.3), net = mat(0x3f6f57, "smooth", 0.1, 0.8), sheet = mat(0x76899a, "smooth", 0.1, 0.5, 0.2), sand = mat(0xb99a6d, "dirt", 0.3), F = 3.7, [ox, oz] = grid(...PLACE.site);
m.at(-ox, 0, -oz, 0, () => {
  const wing = (a, b, c, d, floors) => {
    const nx = Math.round((c - a) / 6.2), nz = Math.round((d - b) / 6.2), dx = (c - a) / nx, dz = (d - b) / nz;
    m.slab(quad(a - 0.6, b - 0.6, c + 0.6, d + 0.6), [], -0.8, 1.1, raw);
    for (let k = 0; k <= floors; k++) {
      if (k) m.slab(quad(a - 0.9, b - 0.9, c + 0.9, d + 0.9), [], k * F - 0.2, 0.22, k === floors ? pale : raw);
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = a + i * dx, z = b + j * dz; if (k < floors) m.box(0.45, F - 0.2, 0.45, x, k * F + 0.02, z, raw); else for (const s of [-0.13, 0.13]) m.box(0.035, 1.1, 0.035, x + s, k * F, z + s, rod).box(0.035, 1.1, 0.035, x + s, k * F, z - s, rod); }
      if (k && k <= floors) for (let j = 0; j <= nz; j++) m.box(c - a, 0.4, 0.3, (a + c) / 2, k * F - 0.6, b + j * dz, raw);
      // Brick is laid from the bottom up.
      if (k < floors - 1) for (let i = 0; i < nx; i++) for (const z of [b, d]) if ((i * 5 + k * 3) % 4) m.box(dx - 0.45, k ? 1.1 + ((i + k) % 3) * 0.9 : F - 0.6, 0.22, a + (i + 0.5) * dx, k * F, z, brick);
      if (k < floors - 1) for (let j = 0; j < nz; j++) for (const x of [a, c]) if ((j * 3 + k) % 3) m.box(0.22, k ? 1.1 + ((j + k) % 3) * 0.9 : F - 0.6, dz - 0.45, x, k * F, b + (j + 0.5) * dz, brick);
    }
    // Props under the newest floor, and scaffolding with a green net on the south side.
    for (let i = 0; i < nx * 2; i++) for (let j = 0; j < nz * 2; j++) if ((i + j) % 2) m.box(0.07, F - 0.4, 0.07, a + (i + 0.5) * (dx / 2), (floors - 1) * F, b + (j + 0.5) * (dz / 2), steel);
    const n = Math.round((c - a) / 2.4); for (let i = 0; i <= n; i++) for (const z of [d + 1.4, d + 2.4]) m.box(0.06, floors * F + 1, 0.06, a + ((c - a) * i) / n, -0.3, z, steel); for (let k = 1; k <= floors * 2; k++) for (const z of [d + 1.4, d + 2.4]) m.box(c - a, 0.05, 0.05, (a + c) / 2, (k * F) / 2, z, steel); m.box((c - a) * 0.55, floors * F - 3, 0.04, a + (c - a) * 0.3, 3, d + 2.5, net);
  };
  wing(-92, -151, -42, -118, 4); wing(-74, -111, -46, -97, 2);
  // Blue sheets round the plot, sand and bricks.
  for (const [p, q] of [[[-97, -156], [-97, -92]], [[-97, -92], [-60, -92]]]) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(l / 2.4), t = -Math.atan2(q[1] - p[1], q[0] - p[0]); for (let i = 0; i < n; i++) if (i !== 9) { const f = (i + 0.5) / n; m.box(l / n - 0.05, 2.3, 0.06, p[0] + (q[0] - p[0]) * f, -0.2, p[1] + (q[1] - p[1]) * f, sheet, t); } }
  for (const [x, z, r] of [[-86, -104, 3], [-81, -101, 2.2]]) m.cyl(r, 0.3, r * 0.6, x, 0, z, sand, 14); for (const [x, z] of [[-90, -112], [-87, -112], [-84, -112]]) m.box(2.2, 1.1, 1.2, x, 0, z, brick);
});
await m.finish({ edge: 5, reach: 7 });
