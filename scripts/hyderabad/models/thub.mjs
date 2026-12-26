// T-Hub 2.0, Raidurg, opened June 2022. Two boxes clad in square perforated panels, held apart by an open terrace storey
// and carried on a much smaller glass base, so the north-east end overhangs by 34 m.
// Plan: the mapped outline, 94 x 45.3 m. Panel counts (66 and 32 across, 9, 5 and 4 rows) and all heights come from fitting
// a camera to the published aerial photo and two street photos; the panel count confirms the mapped proportions.
// Drawn from the west corner: x runs north-east along the long front, z south-east along the short road front.
import * as T from "three";
import { Model, PI, mat, seeded, steel } from "./kit.mjs";
import { beam } from "./hitec/parts.mjs";
const pale = [0xcfd3d5, 0xc9cdd0, 0xd5d8d9].map((c) => mat(c, "smooth", 0.05, 0.42, 0.35)), deep = [mat(0xaeb3b6, "smooth", 0.05, 0.5, 0.3), mat(0xb6babd, "smooth", 0.05, 0.5, 0.3)],
  cap = mat(0xe3e6e7, "smooth", 0.05, 0.4, 0.3), under = mat(0x9b9fa1, "smooth", 0.05, 0.35, 0.4), joint = mat(0x54585b, "smooth", 0, 0.6), pane = mat(0x2f474f, "smooth", 0, 0.1, 0.45), sash = mat(0x4a585e, "smooth", 0, 0.45, 0.4),
  clear = mat(0x8fa6ac, "smooth", 0, 0.1, 0.3), roof = mat(0xb5b2aa, "concrete", 0.45), deck = mat(0xc4c3bf, "paving", 0.2), white = mat(0xebebe8, "smooth", 0.08, 0.55), stone = mat(0x34383a, "smooth", 0.1, 0.5),
  paving = mat(0xb4aea4, "paving", 0.3), strip = mat(0x8f867a, "paving", 0.35), lawn = mat(0x5b7a3a, "grass", 0.2), hedge = mat(0x3f6230, "grass", 0.2), red = mat(0xd23a3c, "smooth", 0, 0.5), seal = mat(0x5f8f72, "smooth", 0, 0.5), brown = mat(0x7d5f4c, "smooth", 0.1, 0.7);
const m = new Model("thub");
const L = 94, D = 45.3, ROW = 1.9, Y = { deck: 4.8, low: 9.8, slot: 19.3, up: 23.2, top: 40.3, crown: 47.9 };
const ring = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Panels on every side of a rectangle, `rows` high from y. The dark ones step one panel sideways on each row. */
function clad(r, y, rows, start, skip) {
  m.walls(r, (w, side) => {
    const n = Math.round(w / 1.4242), a = w / n;
    for (let k = 0; k < rows; k++) for (let c = 0; c < n; c++) {
      const shade = (c + k + start) % 3 === 2, tone = shade ? deep[k % 2] : pale[Math.floor(seeded(c * 7.3 + k * 31 + side * 97) * 3)];
      const gone = skip?.(side, c / n, k);
      if (skip) { if (!gone) m.box(a - 0.03, ROW - 0.03, 0.06, -w / 2 + (c + 0.5) * a, y + (rows - 1 - k) * ROW, -0.03, tone); continue; }
      m.add(new T.PlaneGeometry(a, ROW).translate(-w / 2 + (c + 0.5) * a, y + (rows - 0.5 - k) * ROW, 0), tone);
    }
  });
}
/** One raised box: panels, metal edges, panelled soffit. */
function crate(y0, rows, start, i = 0) {
  const y1 = y0 + rows * ROW;
  clad(ring(i, i, L - i, D - i), y0, rows, start);
  m.slab(ring(i + 0.05, i + 0.05, L - i - 0.05, D - i - 0.05), [], y0 - 0.12, 0.12, under);
  for (let x = 3; x < L - 1; x += 2.85) m.box(0.06, 0.02, D - 2 * i - 0.2, x, y0 - 0.135, D / 2, joint);
  for (let z = 2.83; z < D - 1; z += 2.83) m.box(L - 2 * i - 0.2, 0.02, 0.06, L / 2, y0 - 0.135, z, joint);
  m.cornice(L - 2 * i, D - 2 * i, [[0, -0.12], [0.03, 0], [0.03, 0.14], [-0.5, 0.14], [-0.5, -0.9]], cap, L / 2, y1, D / 2);
  return y1;
}
/** Dark glass wall along X facing +Z, leaning by `lean` metres at the top. */
const glazed = (w, h, rows, y, bay = 1.9, low = 0, high = 0) => {
  m.panel([[-w / 2 + low, 0], [w / 2 - high, 0], [w / 2, h], [-w / 2, h]], [], 0.05, 0, y, -0.05, pane);
  const n = Math.round(w / bay);
  for (let i = 1; i < n; i++) { const x = -w / 2 + (i * w) / n; if (x > -w / 2 + low + 0.2 && x < w / 2 - high - 0.2) m.box(0.07, h, 0.1, x, y, 0.02, sash); }
  for (let i = 0; i <= rows; i++) m.box(w - (low + high) * (1 - i / rows), 0.08, 0.1, (low - high) * 0.5 * (1 - i / rows), y + (i * h) / rows - (i ? 0.08 : 0), 0.02, sash);
};

m.at(-L / 2, 0, -D / 2, 0, () => {
  // Glass base, two storeys. Its road end leans out over the lower deck between raking steel legs.
  const X0 = 15.2, X1 = 12.6, E = 60, Z0 = 5.5, Z1 = 39.8, h = Y.low - 0.12;
  const wide = E - X1, off = X0 - X1;
  m.at((X1 + E) / 2, 0, Z0, PI, () => glazed(wide, h, 6, 0, 1.9, 0, off));
  m.at((X1 + E) / 2, 0, Z1, 0, () => glazed(wide, h, 6, 0, 1.9, off, 0));
  m.at(E, 0, (Z0 + Z1) / 2, PI / 2, () => glazed(Z1 - Z0, h, 6, 0));
  const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute([X0, 0, Z0, X0, 0, Z1, X1, h, Z0, X1, h, Z0, X0, 0, Z1, X1, h, Z1], 3)); g.computeVertexNormals(); m.add(g, pane);
  const at = (t, z, o = 0.06) => [X0 + (X1 - X0) * t - o, h * t, z];
  for (let i = 1; i < 18; i++) { const z = Z0 + ((Z1 - Z0) * i) / 18; beam(m, at(0, z), at(1, z), 0.07, 0.1, [-1, 0, 0], sash); }
  for (let i = 1; i < 6; i++) beam(m, at(i / 6, Z0), at(i / 6, Z1), 0.07, 0.1, [-1, 0, 0], sash);
  // The four raking legs: one at each road corner and one behind each end of the glass.
  for (const [z, w] of [[Z0 + 0.1, 0], [Z1 - 0.1, 0]]) beam(m, at(0, z), at(1, z), 0.55, 0.6, [-1, 0, 0], steel);
  beam(m, at(0.5, Z1 - 9, 0.12), at(1, Z1 - 3.6, 0.12), 0.5, 0.3, [-1, 0, 0], steel); beam(m, at(0.5, Z0 + 9, 0.12), at(1, Z0 + 3.6, 0.12), 0.5, 0.3, [-1, 0, 0], steel);

  // Lower storey toward the road, with an open deck on its roof and round white columns up to the soffit.
  m.at(5, 0, 25.2, -PI / 2, () => glazed(29.2, Y.deck - 0.5, 2, 0, 1.95)); m.at(9.9, 0, 10.6, PI, () => glazed(9.8, Y.deck - 0.5, 2, 0)); m.at(9.9, 0, 39.8, 0, () => glazed(9.8, Y.deck - 0.5, 2, 0));
  m.slab(ring(4.6, 10.2, 14, 40.2), [], Y.deck - 0.5, 0.5, white).slab(ring(4.9, 10.5, 13.9, 39.9), [], Y.deck, 0.02, deck);
  m.box(0.25, 0.7, 30, 4.75, Y.deck, 25.2, white);
  for (const z of [17, 31]) m.cyl(0.42, 0.42, Y.low - Y.deck, 8.6, Y.deck, z, white, 20);
  // Entrance on the long front: dark portal over black steps.
  m.box(8.4, 3.6, 0.5, 34, 0.3, Z0 - 0.2, stone); m.box(5.6, 3, 0.1, 34, 0.3, Z0 - 0.5, clear); for (const x of [-2.8, -1.4, 0, 1.4, 2.8]) m.box(0.08, 3, 0.16, 34 + x, 0.3, Z0 - 0.52, sash);
  for (let i = 0; i < 2; i++) m.box(30 - i * 2, 0.15, 6.6 - i * 1.6, 39.5, i * 0.15, 2.2 + i * 0.8, stone);

  // Lower box and its roof terrace, planted along the edge behind a glass rail.
  crate(Y.low, 5, 0, 0.7);
  m.slab(ring(1.1, 1.1, L - 1.1, D - 1.1), [], Y.slot - 0.7, 0.3, deck);
  const rail = ring(1.6, 1.6, L - 1.6, D - 1.6);
  m.walls(rail, (w) => { for (const h of [0.45, 0.95]) m.box(w, 0.04, 0.05, 0, Y.slot + h, 0, steel); const n = Math.round(w / 2.8); m.row(n + 1, w / n, (x) => m.box(0.05, 1.3, 0.05, x, Y.slot - 0.35, 0, steel)); m.box(w - 6, 0.6, 1.3, 0, Y.slot - 0.4, -2.2, hedge); });
  // Set-back glass storey between the boxes.
  m.at(40.45, 0, 22.65, 0, () => { m.walls(ring(-31.95, -14.15, 31.95, 14.15), (w) => glazed(w, Y.up - Y.slot + 0.3, 1, Y.slot - 0.42, 2.1)); });

  // Upper box, roof terrace and the panelled screen round the roof plant, with some of its panels left out.
  crate(Y.up, 9, 0);
  m.slab(ring(0.4, 0.4, L - 0.4, D - 0.4), [], Y.top - 0.5, 0.3, roof);
  m.walls(ring(0.7, 0.7, L - 0.7, D - 0.7), (w) => { m.box(w, 0.05, 0.05, 0, Y.top + 0.95, 0, steel); m.box(w, 0.04, 0.04, 0, Y.top + 0.5, 0, steel); const n = Math.round(w / 2.8); m.row(n + 1, w / n, (x) => m.box(0.05, 1.2, 0.05, x, Y.top - 0.2, 0, steel)); });
  const screen = ring(5.8, 5.8, L - 5.8, D - 5.8), base = Y.top - 0.2, open = (side, t, k) => (side === 0 ? ((k === 1 || k === 2) && (t < 0.09 || (t > 0.4 && t < 0.52) || (t > 0.68 && t < 0.87))) : side === 3 ? k === 1 && Math.floor(t * 23) % 4 === 1 : false);
  clad(screen, base, 4, 0, open);
  m.walls(screen, (w) => { const n = Math.round(w / 1.4242); m.row(n + 1, w / n, (x) => m.box(0.07, 4 * ROW, 0.07, x, base, -0.12, steel)); for (let k = 0; k <= 4; k++) m.box(w, 0.08, 0.08, 0, base + k * ROW - 0.04, -0.12, steel); });
  m.slab(ring(9, 9, L - 9, D - 9), [], base, 3.4, roof);
  for (const [x, z, y] of [[44, 12, 9], [54, 16, 5]]) m.rod([x, base + 3.4, z], [x, base + 6 + y, z], 0.07, steel, 6);

  // The two round signs by the west corner: the T-Hub mark on the long front, the state seal on the short one.
  const disc = (r, z, d, w) => m.add(new T.CylinderGeometry(r, r, d, 40).rotateX(PI / 2).translate(0, 0, z), w);
  m.at(3.4, Y.up + 11.3, 0, PI, () => {
    disc(2.6, 0.2, 0.3, white); m.add(new T.TorusGeometry(2.35, 0.14, 8, 48).translate(0, 0, 0.38), red);
    const s = 0.36, ink = (p, x) => m.ribbon(p.map(([a, b]) => [a * s, b * s]), 0.2, 0.1, x, -0.85, 0.35, red);
    ink([[0, 0], [0, 5]], -1.25); ink([[0, 2], [0.6, 3], [1.6, 3], [2, 2.2], [2, 0]], -1.25); ink([[0, 3], [0, 0.8], [0.6, 0], [1.5, 0], [2, 0.8], [2, 3]], -0.28); ink([[0, 5], [0, 0], [1.6, 0], [2, 0.7], [2, 2.3], [1.6, 3], [0, 3]], 0.7);
    m.box(0.5, 0.2, 0.12, -2.55, -0.2, 0.35, red); ink([[0, 4.2], [0, 0.6], [0.5, 0], [1, 0]], -3.3); m.box(0.7, 0.2, 0.12, -3.2, 0.2, 0.35, red);
  });
  m.at(0, Y.up + 11.3, 4.4, -PI / 2, () => { disc(2.6, 0.2, 0.3, white); m.add(new T.TorusGeometry(2.3, 0.12, 8, 48).translate(0, 0, 0.36), seal); m.add(new T.TorusGeometry(1.55, 0.08, 8, 40).translate(0, 0, 0.36), seal); disc(0.8, 0.24, 0.26, seal); });

});

// Forecourt inside the boundary wall, in metres from the middle of the building. Measured on two aerial photos of 2022
// laid flat with fitted cameras, which agree within a metre.
const pave = (ring, h, w) => m.slab(ring, [], -0.4, 0.4 + h, w), quad = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
pave([[-61, -38], [60, -38], [70, -20], [70, 6], [53, 24.5], [-61, 24.5]], 0.05, paving);
// Boards of dark and light stone on the way in from the gate.
for (let i = 0; i < 15; i++) m.box(1.1, 0.03, 9.6, -51 + i * 2.1, 0.05, -30.6, strip);
const bed = (u0, v0, u1, v1, h = 0.7, w = hedge) => { m.box(u1 - u0 + 0.5, 0.35, v1 - v0 + 0.5, (u0 + u1) / 2, 0, (v0 + v1) / 2, stone); m.box(u1 - u0, h, v1 - v0, (u0 + u1) / 2, 0.1, (v0 + v1) / 2, w); };
for (const [u0, v0, u1, v1] of [[-11, -31.6, 9, -29.2], [17.6, -31.8, 23.4, -30], [16, -23.8, 45, -21.8], [16.4, -20.8, 25.6, -19.4], [28, -19, 47.4, -16.8], [5.4, -18, 16.4, -13.4], [-24.4, -18, -13, -15.4], [-38, -16.4, -26, -13], [-45, -20.6, -39, -15.6], [25, -12, 33, -10.2], [36, -12, 44, -10.2]]) bed(u0, v0, u1, v1);
// White beds with flowers in three colours, and the lawns.
m.box(29.5, 0.95, 8.6, 38.5, 0, -31.4, white);
[[0x8a4a72, 25, 34.2], [0xc9cdb0, 34.4, 43], [0x7a4a86, 43.2, 52.4]].forEach(([c, a, b], i) => m.box(b - a, 0.55, 7, (a + b) / 2, 0.75, -31.2 - i * 0.05, mat(c, "grass", 0.2)));
pave([[-58, -17], [-46.6, -17], [-46.6, 22], [-58, 22]], 0.12, lawn); pave([[53.6, -19], [68, -19], [68, -2], [61, 8], [53.6, 8]], 0.12, lawn);
m.box(2.6, 0.06, 7, -56.4, 0.12, -5, deck);
// Gate house, long pergola, guest pavilion and the shed for the substation.
m.box(5.4, 3, 3.4, -56.6, 0, -21.4, white); m.box(4.2, 1.3, 3.5, -56.6, 1.1, -21.4, pane); m.box(6.4, 0.25, 4.4, -56.6, 3, -21.4, white);
for (let i = 0; i < 8; i++) for (const v of [-35.6, -33.4]) m.box(0.12, 2.6, 0.12, -50.4 + i * 2.6, 0, v, stone);
m.box(19.4, 0.12, 2.8, -41.4, 2.6, -34.5, brown);
m.box(6.6, 3.1, 6, -29.4, 0, -33, white); m.box(6.8, 0.15, 6.2, -29.4, 3.1, -33, roof); m.box(4.2, 2.8, 5.8, -24, 0, -31.8, white); m.box(3.4, 0.05, 5, -24, 2.8, -31.8, brown); m.box(2.2, 2.1, 0.1, -30, 0.2, -29.96, pane);
m.box(11.6, 0.4, 5, -39.2, 2.5, -21, white); for (const u of [-44.6, -39.2, -33.8]) m.box(0.3, 2.5, 4.6, u, 0, -21, white); m.box(11, 0.8, 1.2, -39.2, 0, -19.4, hedge);
m.box(6.4, 2.9, 9, 65, 0, -28.4, white); m.box(4.6, 2.6, 6.4, 57.4, 0, -33.4, pane);
// Dark steps to the door, broad in front and narrow above.
for (let i = 0; i < 4; i++) m.slab([[-15 + i * 1.4, -22.4 + i * 1.5], [8.4 - i * 1.4, -22.4 + i * 1.5], [3.4, -13.4], [-9.4, -13.4]], [], 0, 0.08 + i * 0.09, stone);
// Two white walls along the drive with a hedge between them, and the pale fence towards the road.
m.box(121, 1.5, 0.25, -0.5, 0, -39.9, white); m.box(117, 0.9, 0.3, 0.5, 0, -37.9, white); m.box(118, 1.25, 1.3, 0, 0, -38.9, hedge);
m.box(0.12, 1.9, 60, -61.4, 0, -7.6, white); m.row(24, 2.5, (v) => m.box(0.2, 2, 0.1, -61.4, 0, v - 7.6, cap)); m.box(2.2, 0.9, 52, -63.4, 0, -4, hedge);
// Hedges in the car park in front, on the strips that campus/thub.mjs plants with trees, and along the drive to T-Works.
[-50, -34.5, -19.3, -4, 11.2, 26.4, 41.6, 56.8].forEach((u, i) => { m.box(1.3, 0.6, 29.6, u, 0, -68.2, hedge); if (i % 2) for (const v of [-52.4, -84]) m.box(10.4, 0.55, 1.2, u, 0, v, hedge); });
for (const [u0, u1, v] of [[-52, 22, -95.4], [32, 66, -95.4], [-34, 20, -109.2], [34, 66, -109.2]]) m.box(u1 - u0, 1.1, 1.3, (u0 + u1) / 2, 0, v, hedge);
// Roof plant: two green cooling towers, pale air handlers and dark steel frames, behind the screen.
const top = Y.top + 3.2, lime = mat(0x9db52f, "smooth", 0.05, 0.5), plant = mat(0xd3d3cd, "smooth", 0.15, 0.5, 0.1);
for (const u of [0.6, -6.4]) { m.box(5, 3.6, 5, u, top, 3, lime); m.cyl(1.9, 1.9, 0.5, u, top + 3.6, 3, stone, 20); }
for (const [u, v, w, d, h] of [[9, 1, 6, 5, 3.2], [15, -3, 4, 7, 2.2], [-14, 2, 7, 5, 2.6], [-20, -4, 4, 4, 1.8], [2, -6, 12, 2.4, 1.6], [-30, 4, 6, 3, 1.6]]) m.box(w, h, d, u, top, v, plant);
for (const [a, b] of [[12, 24], [-26, -14]]) { for (const u of [a, (a + b) / 2, b]) for (const v of [-9, 9]) m.box(0.22, 5, 0.22, u, top, v, stone); for (const v of [-9, 9]) m.box(b - a, 0.22, 0.22, (a + b) / 2, top + 4.8, v, stone); for (const u of [a, b]) m.box(0.22, 0.22, 18, u, top + 4.8, 0, stone); }
/** Slender lamp post with a flat double head. */
for (const [u, v] of [[-44, -27.6], [-22, -26.8], [0, -27.4], [22, -26.6], [44, -26], [-52, -10], [-52, 8]]) { m.cyl(0.07, 0.05, 4.6, u, 0, v, stone, 6); m.box(1.3, 0.07, 0.2, u, 4.6, v, stone); }
await m.finish({ edge: 5, reach: 9 });
