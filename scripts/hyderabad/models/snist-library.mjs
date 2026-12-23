// Central library of Sreenidhi Institute (SNIST): white, about four storeys, with stepped terraces on the left, a tall
// fin wall in the middle and a quarter-round front stepping back on the right. Plan from the mapped outline and drone
// stills. The tall glazed bays on the right follow a photograph that matches the drone stills but carries no label. Trees
// hide the entrance in every picture, so its openings are simplified.
import { PI } from "./kit.mjs";
import { Model, ark, bush, grass, leafDark, leafLight, mass, mat, pane, quad, roof, shade, slabs, solar, steel, strip, tree, water, white, win } from "./snist-kit.mjs";
const m = new Model("snist-library"), beige = mat(0xcabfa9, "concrete", 0.5), frame = mat(0xdfe3e3, "smooth", 0.05, 0.45);
m.at(-5.4, 0, 117.9, 0, () => {
  // Left half: slanted west side and terraces rising from the front.
  mass(m, [[-15, -153], [-2.6, -153], [-2.6, -113], [-25.2, -113]], 15.6, white); mass(m, [[-25.3, -113.1], [-2.6, -113.1], [-2.6, -106.4], [-26.6, -106.4]], 12.4, white); mass(m, [[-26.6, -106.5], [-2.6, -106.5], [-2.6, -100], [-25, -100]], 9.2, white); mass(m, [[-19, -100.1], [-11.6, -100.1], [-11.6, -94.6], [-19, -94.6]], 5.8, white, { top: beige });
  const low = [[-25, -100], [-23.6, -96.6], [-20.6, -93.8], [-16.4, -92.2], [-11.6, -91.8]]; for (let i = 0; i < 4; i++) { const [a, b] = [low[i], low[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); m.box(l + 0.3, 5.4, 0.35, (a[0] + b[0]) / 2, -1, (a[1] + b[1]) / 2, white, -Math.atan2(b[1] - a[1], b[0] - a[0])); }
  // Entrance under a deep slab on columns.
  m.box(10, 0.6, 9, -7.4, 5.2, -96, white).box(10.2, 0.1, 9.2, -7.4, 5.8, -96, beige); for (const u of [-11.4, -8.6, -5.8]) m.box(0.6, 5.2, 0.6, u, 0, -92.2, white); m.box(8.8, 4.6, 0.12, -7.4, 0.3, -99.9, pane); m.row(6, 1.7, (x) => m.box(0.1, 4.6, 0.16, -7.4 + x, 0.3, -99.8, frame)); m.steps(8.6, 3, 0.14, 0.4, -7.4, 0, -91.6, slabs);
  m.at(-14, 0, -100, 0, () => { m.box(12, 1.2, 0.1, -2, 6.9, 0.03, shade); m.row(7, 1.9, (x) => m.box(0.14, 1.2, 0.14, -2 + x, 6.9, 0.06, white)); }); m.at(-14.5, 0, -106.4, 0, () => { m.box(17, 1.5, 0.1, 0, 9.6, 0.03, shade); m.row(9, 2.1, (x) => m.box(0.18, 1.5, 0.16, x, 9.6, 0.06, white)); }); m.at(-14.5, 0, -113, 0, () => { m.box(14, 1.4, 0.1, 0, 12.9, 0.03, pane); m.row(8, 2, (x) => m.box(0.16, 1.4, 0.14, x, 12.9, 0.06, white)); });
  // Slanted west side and plain rear.
  m.at(-20.1, 0, -133, -PI / 2 - 0.25, () => { for (const y of [1.3, 5, 8.7, 12]) for (const x of [-15, -10.5, -6, 6, 10.5, 15]) win(m, x, y, 1.9, 1.5, { bars: 2, hood: 0.4 }); m.box(4.4, 14.4, 0.7, 0, 0, 0.2, white); }); m.at(6.8, 0, -153, PI, () => { for (const y of [1.3, 5, 8.7, 12]) m.row(9, 4.4, (x) => win(m, x, y, 1.9, 1.5, { bars: 2, hood: 0.4 })); });
  // Fin wall, taller than everything beside it.
  m.box(0.7, 18, 21.5, -2.5, -1, -102.6, white).box(2, 17, 0.7, -3.2, -1, -91.9, white);

  // Right half: main block, then three curved steps towards the front.
  mass(m, [[-2.7, -153], [28.4, -153], [27.6, -121.4], [-2.7, -121.4]], 14.8, white); const c = [-2.4, -121.6], A = PI / 2 - 0.02, B = 0.0;
  const wedge = (r) => [c, ...ark(c[0], c[1], r, B, A, 22)];
  mass(m, wedge(29.6), 7.4, white, { top: beige, up: 0.7 }); mass(m, wedge(24.6), 10.2, white, { top: beige, up: 0.7 }); mass(m, wedge(19.4), 13, white, { top: beige, up: 0.7 });
  // Right front: glazed bays two storeys high, each beside a white wall that stands forward, and a strip of windows above.
  const spin = (r, a, fn) => m.at(c[0] + r * Math.cos(a), 0, c[1] + r * Math.sin(a), PI / 2 - a, fn), arc = A - B;
  for (let i = 0; i < 5; i++) {
    const a = B + arc * (0.12 + i * 0.19);
    spin(29.6, a, () => { for (const y of [0.5, 4.25]) { m.box(4.7, 2.95, 0.12, 0, y, -0.02, pane); for (let k = 0; k <= 4; k++) m.box(k % 4 ? 0.07 : 0.2, 2.95, 0.16, -2.35 + k * 1.175, y, 0.03, frame); for (let k = 0; k <= 5; k++) m.box(4.7, 0.06, 0.14, 0, y + k * 0.58, 0.03, frame); } m.box(5.2, 0.8, 0.5, 0, 3.45, 0.1, white).box(5.2, 0.4, 0.5, 0, 7.2, 0.1, white); });
    spin(29.9, a - 0.105, () => m.box(1.1, 8.4, 1.5, 0, -0.8, 0.1, white)); if (i < 4) spin(29.5, a + 0.098, () => { m.box(0.95, 1.5, 0.3, 0, 5.4, 0.05, shade); for (const x of [-0.3, 0, 0.3]) m.box(0.05, 1.5, 0.34, x, 5.4, 0.06, frame); });
  }
  for (const [r, y] of [[24.6, 7.7], [19.4, 10.6]]) for (let i = 1; i < 16; i++) { const a = B + ((A - B) * i) / 16; m.at(c[0] + r * Math.cos(a), 0, c[1] + r * Math.sin(a), PI / 2 - a, () => m.box(r / 14, 1.2, 0.1, 0, y, 0.03, i % 4 ? pane : white)); }
  // The east wall is almost blank in the drone stills, with a few narrow slots near its south end.
  m.at(28, 0, -137, PI / 2 + 0.02, () => { for (const x of [11.2, 13]) for (const y of [2.2, 6, 9.8]) m.box(0.55, 2.3, 0.1, x, y, 0.02, shade); }); m.at(27.4, 0, -119.5, PI / 2, () => { for (const y of [2, 5.2]) win(m, 0, y, 1.5, 1.7, { bars: 1 }); });

  // Roofs: solar panels as in the 2019 stills, a stair head and tanks.
  solar(m, -23.4, -105.7, -4, -101.4, 8.4); solar(m, -22, -112.4, -9, -108.4, 11.6); solar(m, -12.5, -151.6, -4, -143, 14.8); solar(m, 0, -151.4, 26, -138.4, 14); solar(m, 10, -136.6, 26, -132, 14); solar(m, 0, -118.6, 9.6, -108.6, 12.2);
  mass(m, quad(-16.4, -136, -6, -124), 18, white, { foot: 14.6 }); mass(m, quad(-20.4, -122.4, -15, -116.6), 17, white, { foot: 14.6 }); water(m, -8.4, 14.9, -119, 0.9, 1.6); water(m, 3.2, 14.1, -128.8, 0.9, 1.6); m.box(7, 1.3, 5, 14, 13.9, -127, white); m.cyl(0.05, 0.03, 5, -7.6, 18, -130, steel, 6);
  // Ground in front.
  m.slab([[-28, -99], [-22, -90], [4, -88.6], [20, -97], [30.4, -112], [30.4, -122], [28, -122], [-2, -92], [-26, -100]], [], -0.6, 0.72, grass); strip(m, [[-7.4, -90.6], [-6.6, -84], [-3, -78.6]], 3.4, 0.16, slabs, 0.02);
  for (const [u, v, r] of [[-20.5, -89.8, 1.2], [-14, -88.6, 1], [3.5, -89.6, 1.3], [9.6, -91.2, 1.1], [15, -94.2, 1.2], [21.8, -99.4, 1.4]]) bush(m, u, v, r, u % 2 ? leafDark : leafLight, u, 0.1); for (const [i, [u, v, h, r]] of [[24.8, -92, 7.5, 3.8], [29.5, -102.6, 7.5, 3.3], [-31, -96, 7, 3.6]].entries()) tree(m, u, v, h, r, 80 + i);
});
await m.finish({ edge: 3.2, reach: 7 });
