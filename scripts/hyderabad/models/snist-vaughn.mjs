// East block of Sreenidhi Institute (SNIST), mapped as Vaughn College: grey render with terracotta panels, in three
// ranges joined on the east side. Points are [u, v] on the campus grid. Plan and heights come from drone stills with
// fitted cameras. The west side, from the grille wall to the red box, follows four ground photographs, one of which
// labels the block I. Its east side is hidden in every picture, so those windows are plain guesses.
import { Model, PI, cos, mat, sin } from "./kit.mjs";
import { bush, grass, hedge, leaf, kerb, leafDark, leafLight, mass, quad, roof, shade, slabs, steel, strip, tree, water, win } from "./snist-kit.mjs";
const m = new Model("snist-vaughn");
const grey = mat(0x989690, "stucco", 0.18), dim = mat(0x7f7d77, "stucco", 0.2), clay = mat(0x9e5e4e, "stucco", 0.16), clayDark = mat(0x7d463a, "smooth", 0.05, 0.6), trim = mat(0xa7a198, "stucco", 0.12), frame = mat(0xd9d7d0, "smooth", 0.05, 0.45), glass = mat(0x4a5866, "smooth", 0, 0.12, 0.45), blue = mat(0x8fb4c9, "smooth", 0, 0.1, 0.45), pink = mat(0xb87f78, "paving", 0.25), bars = mat(0xc9c6bf, "smooth", 0.05, 0.5);
const opt = { top: roof, up: 0.9 };
/** Ribbon window with a dark sheet of glass and white mullions. */
const ribbon = (x, y, w, h, n) => { m.box(w + 0.2, h + 0.2, 0.1, x, y - 0.1, 0.03, frame).box(w, h, 0.08, x, y, 0.07, glass); m.row(n + 1, w / n, (u) => m.box(0.08, h, 0.1, x + u, y, 0.12, frame)); m.box(w, 0.06, 0.1, x, y + h * 0.62, 0.12, frame); };
/** Terracotta panel with paired windows above and below. */
const panels = (x, y0, y1, w, n = 2, k = 2) => { m.box(w + 0.3, y1 - y0 + 0.3, 0.12, x, y0 - 0.15, 0.02, dim).box(w, y1 - y0, 0.14, x, y0, 0.05, clay); const f = (y1 - y0) / k, b = w / n; for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) win(m, x + (i - (n - 1) / 2) * b, y0 + (j + 1) * f - 1.75, b - 0.4, 1.55, { frame, glass, bars: 2, cross: 0.5, sill: 0.1, z: 0.11 }); for (let i = 1; i < n; i++) m.box(0.16, y1 - y0, 0.22, x - w / 2 + i * b, y0, 0.08, dim); };
const face = (a, b, fn) => m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => fn(Math.hypot(b[0] - a[0], b[1] - a[1])));

m.at(-112, 0, -6.3, 0, () => {
  /** Perforated terracotta wall, drawn as a panel with a grid of joints. */
  const grille = (w, y0, y1, x = 0) => { m.box(w, y1 - y0, 0.14, x, y0, 0.05, clay); const n = Math.max(2, Math.round(w / 0.62)), k = Math.max(2, Math.round((y1 - y0) / 0.62)); m.row(n + 1, w / n, (u) => m.box(0.05, y1 - y0, 0.06, x + u, y0, 0.14, clayDark)); for (let i = 0; i <= k; i++) m.box(w, 0.05, 0.06, x, y0 + ((y1 - y0 - 0.05) * i) / k, 0.14, clayDark); };
  // North range, as long as both satellite sets of roof outlines show it: windows and panels at its far end, then blank walls below an open terrace with a long slab over it.
  mass(m, [[102.4, -55], [131.6, -55], [131.6, -42], [133.8, -42], [133.8, -24], [108, -24], [108, -20.5], [102.4, -21]], 12.5, grey, opt); mass(m, quad(108, -24.1, 133.8, -9), 12.2, grey, opt); mass(m, quad(106.5, -52, 117, -46), 14.6, grey, opt); mass(m, quad(125, -48, 131.5, -43), 13.8, dim, opt); mass(m, quad(106.8, -17.6, 117.5, -9), 14.3, grey, opt);
  m.at(112, 0, -9, 0, () => m.row(3, 2.9, (x) => m.box(0.8, 1.2, 0.08, x, 12.55, 0.03, shade)));
  for (const z of [-55, -47]) face([102.4, z], [102.4, z + 8], () => { for (const y of [1, 4.5, 8.2]) { ribbon(1.9, y, 2.9, 1.6, 3); m.box(3, 2.5, 0.14, -1.6, y - 0.3, 0.05, y > 8 ? grey : clay); } for (const x of [-3.4, 0.2, 3.7]) m.box(0.4, 11, 0.5, x, 0, 0.2, dim); m.box(8, 0.35, 0.6, 0, 3.8, 0.25, dim); });
  const drum = [[99.4, -39], [102.5, -39], [103.2, -19.4], [102.2, -19.4], [97, -22.2]]; mass(m, drum, 8, grey, { up: 0.75 });
  face([99.4, -39], [97, -22.2], (l) => { grille(2.6, 0.2, 7.3, -l / 2 + 6.7); for (const y of [2.5, 4.9]) m.box(2.6, 0.12, 0.2, -l / 2 + 6.7, y, 0.12, frame); m.box(0.12, 8, 0.12, -l / 2 + 5.35, 0, 0.05, dim).box(0.12, 8, 0.12, -l / 2 + 8.05, 0, 0.05, dim); });
  m.slab([[98.8, -39.3], [104, -39.3], [104, -21.2], [97.2, -23]], [], 9.75, 0.95, grey); m.at(102.35, 0, -30.5, -PI / 2, () => { m.box(5.5, 1.8, 0.1, -1.5, 7.9, 0.05, glass); m.row(5, 1.3, (x) => m.box(0.08, 1.8, 0.12, x - 1.5, 7.9, 0.1, frame)); }); for (const v of [-36.5, -31, -25.5]) m.box(0.4, 2.6, 0.4, 99.3, 7.2, v, grey);
  // Tall fin with a sloping top, a glazed slot, and open landings over the entrance.
  face([97, -22.2], [102.4, -19.4], (l) => { m.panel([[-l / 2, -0.6], [l / 2, -0.6], [l / 2, 12], [-l / 2, 13.6]], [], 0.45, 0, 0, -0.1, grey); m.box(2.3, 1.7, 0.1, -l / 2 + 2.3, 8.5, 0.33, frame).box(2.1, 1.5, 0.1, -l / 2 + 2.3, 8.6, 0.36, glass); });
  m.at(103.9, 0, -19.1, 0, () => { m.box(2.6, 11.4, 0.1, 0.2, 0.2, 0.05, glass); for (const x of [-1.1, 0.2, 1.5]) m.box(0.09, 11.4, 0.14, x, 0.2, 0.09, frame); for (let i = 0; i <= 14; i++) m.box(2.6, 0.07, 0.14, 0.2, 0.2 + i * 0.8, 0.09, frame); for (const y of [3.5, 7.1]) m.box(3, 0.4, 0.5, 0.2, y, 0.1, grey); });
  for (const y of [3.35, 7, 9.8]) m.box(6.2, 0.32, 6.8, 105, y, -15.7, grey); m.box(0.25, 1.3, 6.6, 101.95, 3.3, -15.7, grey); for (const y of [7.3, 10.1]) { for (let i = 1; i < 4; i++) m.box(0.05, 0.05, 6.6, 102, y + i * 0.3, -15.7, steel); for (let i = 0; i < 5; i++) m.box(0.05, 0.95, 0.05, 102, y, -18.8 + i * 1.55, steel); } m.box(0.5, 9.8, 0.5, 102.4, 0, -13.4, grey).box(0.1, 9.6, 6.6, 107.95, 0.1, -15.7, shade).box(0.16, 2.3, 1.8, 107.85, 0.1, -16, glass);

  // Middle range. The tower with three round windows stands at its corner, beside a strip of louvres.
  mass(m, [[101.8, -9.1], [133.9, -9.1], [133, 18.5], [131, 22.6], [106, 22.6], [101.8, 7]], 12.7, grey, opt); mass(m, quad(100, -12.6, 105.2, -8.9), 13.7, grey, opt); mass(m, quad(105.8, -2.5, 109.5, 1.5), 14.2, dim, opt);
  const round = (d) => Array.from({ length: 28 }, (_, i) => [d * cos((i * PI) / 14), d * sin((i * PI) / 14)]);
  m.at(100, 0, -10.75, -PI / 2, () => { for (const y of [3.9, 7.4, 10.9]) m.at(-0.1, y, 0, 0, () => { m.panel(round(0.98), [round(0.8)], 0.12, 0, 0, 0, dim).panel(round(0.82), [], 0.05, 0, 0, 0.01, blue).box(0.05, 1.6, 0.05, 0.25, -0.8, 0.06, dim); }); });
  m.at(100.9, 0, -8.2, -PI / 2, () => { m.box(1.3, 12.4, 0.5, 0, 0, -0.3, dim); for (let i = 0; i < 5; i++) for (let k = 0; k < 8; k++) m.box(0.85, 0.09, 0.14, 0, 1.2 + i * 2.3 + k * 0.2, 0, bars); });
  // Heavy box hanging over a long band of glass, with the sill wall below it, and the screen wall in front.
  m.box(3.2, 4.4, 11, 100.6, 6.2, -1.1, grey).box(3.2, 1, 11, 100.6, 2.9, -1.1, grey).box(2.4, 2.4, 0.5, 100.9, 3.9, -6.3, grey).box(2.4, 2.4, 0.5, 100.9, 3.9, 4.1, grey);
  m.at(99.75, 0, -1.1, -PI / 2, () => { m.box(9.9, 2.3, 0.1, 0, 3.9, 0, glass); m.row(10, 1.1, (x) => m.box(0.07, 2.3, 0.12, x, 3.9, 0.05, frame)); for (const y of [4.4, 4.95, 5.5]) m.box(9.9, 0.06, 0.12, 0, y, 0.05, frame); }); for (const v of [3.2, 1.8]) m.box(0.5, 0.75, 1, 101.4, 11.3, v, frame);
  const screen = [[96.8, -11.6], [95.6, -6.4], [95.3, -0.6], [95.9, 4.8], [97, 9.2]], gaps = [[[-1.1, 1.3, -0.58, 2.5]], [[-1.9, 1.5, -0.58, 1.9]], [[-2.2, 1.5, 1.6, 1.85]], [[0.4, 1.3, -0.2, 1.1]]]; for (let i = 0; i < 4; i++) face(screen[i], screen[i + 1], (l) => m.panel([[-l / 2 - 0.06, -0.6], [l / 2 + 0.06, -0.6], [l / 2 + 0.06, 3.4], [-l / 2 - 0.06, 3.4]], gaps[i].map(([a, b, c, d]) => [[a, c], [b, c], [b, d], [a, d]]), 0.32, 0, 0, -0.16, grey));
  // Panel wing: two columns with a large window on top, terracotta below, and two thin strips of glass between.
  mass(m, [[98.9, 7.2], [106.4, 7.2], [106.4, 20.6], [99.3, 20.6]], 13.4, grey, opt); m.at(101.7, 0, 5.9, -PI / 2, () => ribbon(0, 7, 1.8, 2, 2)); for (const v of [6.9, 6.6]) m.rod([98.95, 0, v], [98.95, 13.4, v], 0.07, clayDark);
  face([98.9, 7.2], [99.3, 20.6], (l) => { for (const k of [3.3, 7.2]) { const x = -l / 2 + k; m.box(3.7, 10.7, 0.12, x, 0.35, 0.02, clayDark); ribbon(x, 8.5, 3.4, 2.1, 3); m.box(3.4, 2.75, 0.2, x, 5.4, 0.1, clay).box(3.4, 2.55, 0.2, x, 1.75, 0.1, clay); ribbon(x, 4.45, 3.4, 0.75, 4); ribbon(x, 0.6, 3.4, 0.95, 4); } m.box(0.36, 10.8, 0.4, -l / 2 + 5.25, 0.3, 0.12, grey); });
  mass(m, quad(101.4, 20.4, 107, 23.6), 11.4, grey, opt); m.at(101.4, 0, 22, -PI / 2, () => win(m, 0, 8.6, 1.1, 1.2, { frame, glass }));
  // Hidden sides, not shown clearly in any still: plain rows of windows at the same floor levels.
  for (const [a, b, n] of [[[131.6, -55], [102.4, -55], 7], [[131.6, -42], [131.6, -55], 4], [[133.8, -24], [133.8, -42], 5], [[133, 18.5], [133.9, -9.1], 7], [[133.8, -9], [133.8, -24], 3]]) face(a, b, (l) => { for (const y of [1.2, 4.9, 8.6]) m.row(n, l / n, (x) => win(m, x, y, 1.9, 1.5, { frame, glass, bars: 2 })); });
  // Lower ranges between the middle and south ranges: stair tower, terraces and a court with a slatted roof.
  mass(m, quad(106.8, 22, 112.8, 30.6), 12.6, grey, opt); mass(m, quad(119.5, 22, 131.6, 33), 11, grey, opt); mass(m, quad(121.5, 25, 126, 31.5), 13.6, dim, opt); mass(m, quad(104, 36.5, 132, 43.6), 6.8, grey, opt); mass(m, quad(110, 30.5, 119.6, 36.6), 7.4, dim, opt);
  m.at(109.8, 0, 30.6, 0, () => { for (const y of [5.6, 9]) win(m, 1, y, 1.1, 1.2, { frame, glass, bars: 0 }); win(m, -1.6, 7, 0.8, 1.2, { frame, glass, bars: 0 }); }); m.at(125.5, 0, 33, 0, () => ribbon(0, 7.4, 8, 1.6, 6)); m.at(106.8, 0, 26.3, -PI / 2, () => { for (const y of [1.2, 4.6, 8]) m.box(1.9, 2.5, 0.12, 0, y, 0.03, bars); });

  m.at(0, 0, 0, 0, () => {
  // South range: five rows of windows in a raised grey surround on the left, a grid on the right, a dark-red slot between.
  mass(m, [[97, 57.4], [148.2, 57.4], [148.2, 43.5], [110, 43.5], [110, 47.6], [97, 47.6]], 17, grey, opt);
  m.at(0, 0, 57.4, 0, () => {
    m.box(50.6, 2, 0.14, 122.8, 0.6, 0.02, shade); m.row(20, 2.5, (x) => m.box(0.24, 2, 0.22, 122.8 + x, 0.6, 0.08, bars)); m.box(51.6, 0.45, 1.3, 122.7, 2.7, 0.5, trim).box(51.4, 0.7, 0.3, 122.7, 0, 0.1, dim);
    for (const x of [100, 106, 113.5, 119, 121.6, 124.2, 127, 131, 139]) m.box(0.95, 0.7, 0.5, x, 1.7, 0.4, frame); // Outdoor air-conditioning units along the ledge.
    m.box(15.2, 13.2, 0.55, 106.2, 3.15, 0.2, grey); m.at(107.8, 0, 0.5, 0, () => { m.box(11.6, 11.8, 0.1, 0, 3.6, 0, trim); for (let i = 0; i < 5; i++) { ribbon(0, 3.95 + i * 2.32, 10.9, 1.35, 9); m.box(11.6, 0.1, 0.55, 0, 5.45 + i * 2.32, 0.25, trim); } });
    m.box(2.5, 13.4, 0.12, 115.2, 3.15, -0.02, clayDark); for (let i = 0; i < 9; i++) m.box(2.2, 0.22, 0.2, 115.2, 4 + i * 1.4, 0.08, clay);
    m.box(31.6, 13.2, 0.5, 132.4, 3.15, 0.2, grey); m.at(133.4, 0, 0.46, 0, () => { m.box(19, 9.6, 0.12, 0, 4.6, 0, trim); for (let i = 0; i < 2; i++) for (let j = 0; j < 8; j++) for (const k of [0, 1]) win(m, (j - 3.5) * 2.32, 4.95 + i * 4.75 + k * 2.1, 2.05, 1.75, { frame, glass, bars: 1, sill: 0, z: 0.05 }); m.box(19.2, 0.3, 0.6, 0, 9.2, 0.25, trim); });
  });
  // Thin roof slab reaching past the east end, on two fins.
  m.slab([[122.6, 58.9], [155, 58.9], [155, 47.5], [147.8, 47.5], [147.8, 54.6], [122.6, 54.6]], [], 16.2, 0.45, trim).slab([[136, 43.6], [148, 43.6], [148, 47.4], [136, 47.4]], [], 17, 0.9, grey); m.box(0.5, 16.2, 6, 148.6, 0, 54.2, grey); for (const x of [150.2, 152.4, 154.6]) m.box(0.28, 0.35, 10.8, x, 15.9, 53.2, trim);
  face([110, 43.5], [148.2, 43.5], () => m.at(0, 0, 0, PI, () => { for (let i = 0; i < 2; i++) ribbon(-3, 8.6 + i * 3.7, 25, 1.7, 18); m.box(5, 16, 0.6, 14.5, 0, 0.2, dim); })); m.at(148.2, 0, 47.4, PI / 2, () => { for (let i = 0; i < 4; i++) win(m, 0, 2 + i * 3.6, 2.4, 1.6, { frame, glass, bars: 2 }); });
  water(m, 104, 16.1, 52.4, 0.8, 1.4); water(m, 118.5, 13.6, 4.6, 0.8, 1.4); water(m, 118.5, 13.6, 6.8, 0.8, 1.4);

  }, [1, 0.885, 1]);
  // Terracotta stair tower, square and set at an angle, and the grille walls that face the court behind it.
  const tower = [[87.2, 53.4], [93.6, 59.2], [98.4, 54.6], [93.2, 47.2]]; mass(m, tower, 17.2, clay, { up: 0.6, cope: clayDark }); m.walls(tower, (l, i) => { m.box(1.1, 0.42, 0.1, -0.6, 15.3, 0.01, shade).box(0.5, 0.42, 0.1, 1.6, 15.3, 0.01, shade); if (i > 1) for (let k = 1; k < 25; k++) m.box(l, 0.05, 0.05, 0, k * 0.68, 0.02, clayDark); });
  m.at(103.6, 0, 47.5, PI, () => { grille(12.6, 5.8, 13.2); m.box(13, 5.8, 0.2, 0, 0, 0.02, dim); }); m.at(110, 0, 45.5, -PI / 2, () => grille(3.6, 5.8, 13.2));
  for (let i = 0; i < 4; i++) { const a = -2.2 + i * 0.42, x = 105.8 + 5.2 * cos(a), z = 42.6 + 5.2 * sin(a); m.at(x, 0, z, PI / 2 - a, () => { if (i === 1 || i === 2) { m.panel([[-1.1, 0], [1.1, 0], [1.1, 4.8], [-1.1, 4.8]], [i === 1 ? [[-0.9, 0.3], [1.1, 0.3], [1.1, 2.7], [0.4, 2.55], [-0.4, 1.9], [-0.8, 1.2]] : [[-1.1, 0.3], [0.9, 0.3], [0.8, 1.2], [0.4, 1.9], [-0.4, 2.55], [-1.1, 2.7]]], 0.16, 0, 0, -0.05, clay); m.box(2.1, 2.7, 0.05, 0, 0.1, -0.2, shade); } else grille(2.2, 0.2, 4.8); }); }
  // South-west wing. A red box hangs over a row of windows; the wall below it runs on north as a tall screen with a door.
  const prow = [[64, 56.4], [80.4, 57.7], [97.6, 40.6], [90.6, 30.6]]; m.slab([[64.6, 56], [80.1, 57.2], [97.1, 40.6], [90.6, 31.2]], [], -1.2, 3.3, dim); mass(m, prow, 10.2, grey, { foot: 2, up: 0.7 });
  /** Scattered horizontal slots over a blank wall. */
  const slots = (l, seed, from = 0, to = l, up = 3.4) => { for (let j = 0; j < 6; j++) for (let i = 0; i < Math.floor(l / 3.2); i++) { const r = sin(seed + j * 12.9 + i * 78.2) * 43758.5, f = r - Math.floor(r), x = 2 + i * 3.2 + (j % 2) * 1.3; if (f > 0.28 && x > from && x < to) m.box(1.4 + f, 0.26, 0.1, x - l / 2, up + j * 1.02, 0.01, shade); } };
  m.walls(prow, (l, i) => {
    if (i < 2) slots(l, 3 + i); if (i === 0) { for (const x of [-3.4, 3.2]) m.box(1.8, 1.9, 0.1, x, 0, -0.3, clayDark); }
    if (i !== 3) return;
    // Seen from the lawn, the north end is on the left.
    const X = (d) => d - l / 2; m.box(23, 3.9, 0.9, X(16.4), 5.75, 0.35, clay).box(23, 0.08, 0.94, X(16.4), 5.7, 0.35, clayDark); m.box(15.6, 2.35, 0.12, X(19.6), 3.35, 0.02, shade); for (let k = 0; k < 6; k++) m.box(0.42, 2.4, 0.5, X(12 + k * 3.05), 3.3, 0.2, grey); for (let k = 0; k < 4; k++) win(m, X(13.5 + k * 3.05), 3.75, 2.2, 1.45, { frame, glass, bars: 2, z: 0.06 }); m.box(1.2, 1.9, 0.1, X(25.7), 3.35, 0.08, bars);
    m.box(l - 8.8, 3.9, 0.45, X(8.6 + (l - 8.8) / 2), -0.6, 0.15, dim).box(13.4, 0.75, 0.1, X(11.6), 2.3, 0.38, clay).box(1.4, 3, 0.12, X(19.6), 0.05, 0.36, frame).box(1.2, 2.85, 0.12, X(19.6), 0.1, 0.38, shade); m.box(4, 3, 0.12, X(4.2), 0.1, 0.03, glass); for (const x of [2.3, 4.2, 6.1]) m.box(0.12, 3, 0.18, X(x), 0.1, 0.06, frame);
    for (const [x, y, w] of [[2, 9], [3.4, 6.6], [3.2, 4.7]].map(([x, y]) => [x, y, 1.3]).concat([[30.2, 8.2, 0.4], [31.6, 8.2, 0.9], [29.6, 7, 1.1], [31.8, 7, 0.9], [29, 5, 0.9], [35.4, 8.8, 2.4], [35.8, 6.9, 1.9], [35, 5, 1.5]])) m.box(w, 0.26, 0.1, X(x), y, 0.02, shade);
  });
  mass(m, [[92.2, 26.5], [98.4, 26.5], [100.4, 33.4], [93.6, 34.4]], 7.6, grey, opt); face([92.2, 26.5], [93.6, 34.4], () => { m.box(4.6, 2.6, 0.1, 0.6, 4.2, 0.03, clay); ribbon(0.6, 4.35, 4.2, 1.7, 4); }); m.slab([[91.6, 25.6], [99, 25.6], [101, 34], [93, 35]], [], 8.6, 0.3, grey);
  const hall = [[95.4, 17.4], [92.6, 21.6], [90.8, 26.2], [90.2, 31]]; for (let i = 0; i < 3; i++) face(hall[i], hall[i + 1], (l) => m.panel([[-l / 2 - 0.05, -0.6], [l / 2 + 0.05, -0.6], [l / 2 + 0.05, 5.6], [-l / 2 - 0.05, 5.6 + (i ? 0 : 0.3)]], i === 1 ? [[[-0.8, -0.58], [0.9, -0.58], [0.9, 3], [-0.8, 3]]] : [], 0.35, 0, 0, -0.17, grey)); m.at(92.2, 0, 23.9, -PI / 2 + 0.36, () => m.box(1.8, 3, 0.08, 0, 0, -0.35, shade));

  // Paved court along the front, a narrow lawn between it and the road, planting, and the kerb along the campus road.
  m.slab([[98.9, -20.6], [103.2, -19.4], [108, -19], [108, -12.6], [100, -12], [101.6, 7], [99, 7], [99, 24], [106.8, 24], [106.8, 43], [96, 41], [91, 31], [92.6, 21.6], [94.9, 17.6], [95, 8], [94.6, 0], [95.4, -9]], [], -0.6, 0.74, slabs);
  m.slab([[86.4, -4.8], [85.2, 6], [83, 15], [75, 25.5], [64, 38], [55, 47], [57.5, 53.5], [64.6, 55.6], [90.4, 30.6], [90.6, 26], [92.4, 21.4], [94.8, 17.4], [94.9, 8], [94.5, 0], [95.3, -9], [98, -20.8], [96, -22], [87.6, -22.6], [86.6, -8]], [], -0.4, 0.53, grass).slab([[87.4, -47], [101.8, -47], [101.8, -39.4], [99, -39.4], [96.8, -23], [87.6, -22.8]], [], -0.4, 0.55, grass);
  strip(m, [[87, -48], [86.8, -5.4], [85, 6.6], [82.6, 15.8]], 1.3, 0.14, pink, 0.06); kerb(m, [[86.3, -48], [86.1, -5.6], [84.3, 6.4], [81.9, 15.4], [74, 26], [63, 38.6], [53, 49]]); 
  // Trees in front of the red box and along the south side, as photographed; their heights are estimates.
  for (const [i, [u, v, h, r]] of [[87.4, 26.8, 8, 3.3], [79.6, 35.8, 10, 2.5], [67.6, 48.6, 8, 3.4], [70, 61.4, 4.2, 2.2], [75.4, 62, 3.8, 1.9], [81, 62.4, 4, 2], [87, 63.4, 4.4, 2.2], [101, 62.6, 3.6, 1.7], [121.6, 63.4, 5.6, 2.5], [130.6, 63.2, 5.4, 2.4], [135.8, 63, 5.8, 2.6], [144, 62.6, 5.8, 2.6]].entries()) tree(m, u, v, h, r, 120 + i);
  for (let i = 0; i < 4; i++) m.box(35, 0.14 * (4 - i), 0.45, 129.6, 0, 58.9 + i * 0.4, slabs); m.box(35, 0.58, 1.4, 129.6, 0, 58.1, slabs);
  for (const [u, v, r] of [[96, -30, 1.2], [97, -38, 1.2], [96.6, -44.5, 1], [94, -14, 0.6], [94.2, 3, 0.6], [93.6, 12, 0.6], [77, 38.5, 1.5], [83.5, 31, 1.3], [69, 47.5, 1.3]]) bush(m, u, v, r, u % 2 > 1 ? leafLight : leafDark, u, 0.1);
});
await m.finish({ edge: 5, reach: 7 });
