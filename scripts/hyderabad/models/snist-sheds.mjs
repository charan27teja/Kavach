// Workshop and storage sheds in the north-east corner of Sreenidhi Institute (SNIST).
// Outlines are measured on the Google and Microsoft roof outlines; walls, windows and the workshop's lettering come from
// walk-through video frames, the low roofs and the trees from drone stills. Eaves of 4.4 m are measured roughly.
import { Model, bush, gable, leafDark, mat, say, shade, slabs, steel, strip, tree, white, win } from "./snist-kit.mjs";
const m = new Model("snist-sheds"), PI = Math.PI, sheet = mat(0xdcdcd6, "smooth", 0.2, 0.5, 0.15), worn = mat(0xc2bfb6, "smooth", 0.4, 0.55, 0.15), wall = mat(0xeceae3, "plaster", 0.3), ink = mat(0x7a2f2a, "smooth", 0, 0.6), shutter = mat(0xd8cfa8, "smooth", 0.2, 0.5, 0.2);
m.at(-109, 0, 227.6, 0, () => {
  const shed = (a, b, c, d, eave, rise, top, n, m2 = false) => {
    m.box(c - a, eave + 1.1, d - b, (a + c) / 2, -1, (b + d) / 2, wall).box(c - a + 1.6, 0.9, d - b + 1.6, (a + c) / 2, -0.85, (b + d) / 2, slabs); gable(m, a, b, c, d, eave, rise, top, wall);
    for (const [x, z, t, l, k] of [[(a + c) / 2, d, 0, c - a, n], [(a + c) / 2, b, PI, c - a, n], [c, (b + d) / 2, PI / 2, d - b, 4], [a, (b + d) / 2, -PI / 2, d - b, 4]]) m.at(x, 0, z, t, () => m.row(k, l / k, (u, i) => { if (m2 && t === 0 && Math.abs(u) < 3.5) return; if (i % 5 === 4 && t !== PI) m.box(1.2, 2.2, 0.1, u, 0, 0.03, shade); else win(m, u, 1.35, 1.15, 1.25, { frame: white, glass: shade, bars: 2, sill: 0.12 }); }));
  };
  shed(42.5, -205.4, 73.6, -195.1, 4.2, 1.5, worn, 11, true); shed(47.4, -230.9, 83, -208.4, 4.6, 2.1, sheet, 13); shed(51.1, -260.5, 84.1, -236.5, 4.6, 2.1, worn, 12); shed(109.1, -221.9, 163.7, -201.4, 4.6, 2.1, sheet, 19); shed(110.2, -248.6, 165.2, -228.9, 4.6, 2.1, worn, 19);
  // Roller shutter and the name painted above it.
  m.at(58.05, 0, -195.1, 0, () => { m.box(4.2, 3.1, 0.12, 0, 0, 0.04, shutter); for (let i = 0; i < 12; i++) m.box(4.2, 0.05, 0.05, 0, 0.15 + i * 0.25, 0.12, steel); m.box(6.4, 0.75, 0.06, 0, 3.3, 0.02, white); say(m, "MACHINE TOOL LAB", 0.42, 0, 3.45, 0.08, ink); });
  strip(m, [[41, -192.4], [90, -192.4]], 3, 0.6, slabs, -0.5);
  for (const [x, z, h, r] of [[43, -188.7, 6, 2.4], [50.5, -188.6, 6.5, 2.5], [66, -188.7, 6, 2.4], [74.5, -188.6, 6.5, 2.5], [103.6, -205, 9, 3.9], [103.4, -217.5, 9, 3.9], [105, -231, 8.5, 3.8], [88.4, -213, 8.5, 3.5], [89, -226, 8, 3.5]]) tree(m, x, z, h, r, x, 0); for (const x of [112, 126, 141, 156]) bush(m, x, -199.1, 0.8, leafDark, x, 0);
});
await m.finish({ edge: 6, reach: 6 })
