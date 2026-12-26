// The buildings south-east of Charminar: the Nizamia hospital with its domes along the road, the apricot wing behind it, the
// white house at the gate and the domed kiosk on its terrace. Places and heights come from pairs of rays through three
// drone photographs of 2022 and 2026, fitted to the minarets: domes and turrets good to about a metre. The ground there lies
// about 2.5 m above Charminar's, which the heights allow for. Fronts to the south, which no photograph shows, repeat the north.
import { Model, PI, arch, cos, mat, sin } from "./kit.mjs";
import { chhatri, crown, finial, onion } from "./deccan.mjs";
import { parch, rect, shift, wall } from "./parts/oldcity.mjs";

const cream = mat(0xdbd0b8, "stucco", 0.5), band = mat(0xcabd9f, "stucco", 0.6), slate = mat(0x9b9385, "stucco", 0.9), roof = mat(0x7d776c, "concrete", 0.9), dark = mat(0x2c2a28, "smooth", 0, 0.6),
  apricot = mat(0xdcb18a, "stucco", 0.5), sand = mat(0xe3cfae, "stucco", 0.5), white = mat(0xcfcfc6, "stucco", 0.75), grey = mat(0x8f938f, "stucco", 0.7), wood = mat(0x6b4632, "smooth", 0.3, 0.6), stone = mat(0xa89f8f, "ashlar", 0.6), earth = mat(0xb7a78c, "paving", 0.4), pale = mat(0xe6dcc8, "stucco", 0.4), gold = mat(0xc89a3a, "smooth", 0, 0.3, 0.7);
const m = new Model("nizamia"), OU = 30, OV = 90; // origin of the model on Charminar's grid

/** A block on the grid: walls, string courses and a parapet of leaf-shaped battlements. */
function block(u0, v0, u1, v1, H, k, { base = 0, step = 0.62, leaf = 0.85, up = 0.55, coping = band } = {}) {
  const w = u1 - u0, d = v1 - v0, x = (u0 + u1) / 2 - OU, z = (v0 + v1) / 2 - OV;
  m.box(w, H - base + 1.5, d, x, base - 1.5, z, k).box(w - 0.6, 0.06, d - 0.6, x, H + 0.02, z, roof);
  for (const [l, a, s] of [[w, 0, d], [d, PI / 2, w], [w, PI, d], [d, -PI / 2, w]]) m.at(x, 0, z, a, () => {
    m.box(l + 0.5, 0.18, 0.5, 0, H - 0.5, s / 2 - 0.02, coping).box(l + 0.24, 0.16, 0.24, 0, H - 0.95, s / 2, coping).box(l, up, 0.26, 0, H, s / 2 - 0.13, k).merlons(l - 0.1, step, leaf, 0, H + up, s / 2 - 0.13, k, 0.2);
  });
}
/** Pointed window with a raised surround on a face looking along +z of the frame. */
function pointed(x, y, w, h, k, { glass = dark, frame = band, deep = 0.12 } = {}) {
  const a = arch(w, h * 0.62, h * 0.38, "pointed", 8), b = arch(w + 0.34, h * 0.64, h * 0.44, "pointed", 8);
  m.panel(b, [], 0.12, x, y, -0.02, frame).panel(a, [], 0.05, x, y, 0.1, glass);
}
const face = (u, v, turn, fn) => m.at(u - OU, 0, v - OV, turn, fn);
const NORTH = PI, SOUTH = 0, EAST = PI / 2, WEST = -PI / 2;
/** Small eight-sided pavilion with a dome and four little kiosks at its feet, as on both corners of the front. */
function lantern(u, v, y, r = 2.15) {
  m.at(u - OU, y, v - OV, 0, () => {
    m.cyl(r * 1.12, r * 1.1, 0.5, 0, 0, 0, band, 8); const bay = 2 * r * Math.tan(PI / 8);
    m.ring(8, () => { m.panel(rect(-bay / 2, 0.4, bay / 2, 3.2), [shift(parch(bay * 0.5, 0.95, 0.6), 0, 0.85)], 0.25, 0, 0, r - 0.25, cream); m.box(bay * 0.6, 1.8, 0.05, 0, 0.8, r - 0.5, dark); }, PI / 8);
    m.turn([[r, 3.2], [r * 1.28, 3.28], [r * 1.3, 3.4], [r * 1.05, 3.6], [r * 0.98, 3.75]], band, { seg: 32 }); crown(m, r * 1.06, 0.4, 20, 3.55, cream, 0.1);
    onion(m, r * 0.98, r * 1.25, 3.8, slate, { petals: 16, tip: 1.5, finish: slate, flutes: 0 });
  });
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.at(u - OU + a * 2.55, y, v - OV + b * 2.55, 0, () => { m.box(1.15, 0.9, 1.15, 0, 0, 0, cream); m.at(0, 0.9, 0, 0, () => chhatri(m, 0.52, 1.15, cream, slate, { n: 6, tip: 0.6, finish: slate })); });
}

// ---- Hospital along the road: front block with two lanterns, long wing, the great dome in the middle, and the same again.
const W0 = 23.8, W1 = 34.6, MID = 101.9, H = 11.8;
for (const s of [-1, 1]) {
  const at = (d) => MID + s * d, span = (a, b) => [Math.min(at(a), at(b)), Math.max(at(a), at(b))];
  // Wing between the dome and the front, with a lower arcade on both sides.
  let [a, b] = span(6.6, 17); block(W0, a, W1, b, H, cream);
  for (const [u, turn] of [[W0, WEST], [W1, EAST]]) face(u, (a + b) / 2, turn, () => { m.row(5, 2.05, (x) => { pointed(x, 1.0, 1.25, 3.3, cream); pointed(x, 6.6, 1.1, 2.7, cream, { glass: wood }); }); m.box(b - a, 0.2, 0.7, 0, 5.4, 0.25, band); });
  // Front block: two square towers and the bay between them set back.
  [a, b] = span(17, 24.6);
  block(20.2, a, 26.6, b, H, cream); block(32.2, a, 38.6, b, H, cream); const [c, d] = span(17, 23.2); block(26.6, c, 32.2, d, H - 0.6, cream);
  const v = at(24.6), turn = s < 0 ? NORTH : SOUTH;
  for (const u of [23.4, 35.4]) {
    lantern(u, at(20.8), H + 0.1);
    face(u, v, turn, () => { pointed(0, 5.6, 2.6, 4.8, cream); m.box(4.6, 0.2, 0.3, 0, 5.1, 0.1, band); pointed(-1.4, 0.8, 1.15, 2.9, cream, { glass: wood }); pointed(1.4, 0.8, 1.15, 2.9, cream, { glass: wood }); for (const x of [-3, 3]) m.box(0.35, H, 0.16, x, 0, 0.04, band); });
    for (const [q, t] of [[u - 3.2, WEST], [u + 3.2, EAST]]) if ((q < 21) || (q > 38)) face(q, at(20.8), t, () => { pointed(0, 5.6, 2.2, 4.4, cream); pointed(0, 0.8, 1.6, 3.2, cream, { glass: wood }); });
  }
  face(29.4, at(23.2), turn, () => { for (const x of [-1.5, 1.5]) { pointed(x, 6.2, 1.0, 2.2, cream, { glass: wood }); m.box(1.7, 0.12, 0.8, x, 8.7, 0.3, band); } pointed(0, 0.3, 2.6, 4.3, cream); m.box(5.4, 0.2, 0.5, 0, 5.2, 0.15, band); });
}
block(21.4, MID - 6.6, 37, MID + 6.6, H + 0.4, cream);
for (const [u, turn] of [[21.4, WEST], [37, EAST]]) face(u, MID, turn, () => { pointed(0, 0.2, 3.6, 7.6, cream); m.box(5.6, 0.25, 0.4, 0, 8.2, 0.1, band); for (const x of [-4.5, 4.5]) { pointed(x, 1.0, 1.5, 3.6, cream, { glass: wood }); pointed(x, 6.3, 1.4, 3.2, cream); } });
// Drum with eight tall windows, a skirt of leaves and the grey dome under its gilded spire.
m.at(29.2 - OU, H + 0.4, MID - OV, 0, () => {
  const r = 5.3, bay = 2 * r * Math.tan(PI / 8); m.cyl(6.1, 6.0, 0.7, 0, 0, 0, band, 8);
  m.ring(8, () => { m.panel(rect(-bay / 2, 0.6, bay / 2, 5.6), [shift(parch(1.35, 1.8, 0.95), 0, 1.2)], 0.35, 0, 0, r - 0.35, cream); m.box(1.6, 3.2, 0.05, 0, 1.1, r - 0.7, dark); m.ribbon(shift(parch(1.7, 1.85, 1.15), 0, 1.2), 0.12, 0.08, 0, 0, r, band); m.box(0.28, 5, 0.2, bay / 2 - 0.12, 0.6, r - 0.08, band); }, PI / 8);
  m.turn([[r, 5.5], [r * 1.2, 5.62], [r * 1.22, 5.8], [r * 1.04, 6.05], [r * 1.02, 6.4]], band, { seg: 48 }); crown(m, r * 1.09, 0.75, 44, 6.0, cream, 0.14); m.turn([[r * 1.0, 6.3], [r * 1.05, 6.6], [r * 1.0, 6.9]], band, { seg: 48 });
  onion(m, r * 0.97, 6.6, 6.9, slate, { petals: 40, tip: 0, bulge: 1.08 });
  m.turn([[2.5, 12.7], [1.7, 13.2], [0.7, 13.75], [0.42, 14.1]], slate, { seg: 32, flutes: 16, depth: 0.12 }); finial(m, 0, 14.0, 0, 2.6, gold);
});
for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.at(29.2 - OU + a * 6.1, H + 0.4, MID - OV + b * 5.2, 0, () => {
  m.box(1.9, 4.6, 1.9, 0, 0, 0, cream); m.ring(4, () => { pointed(0, 1.0, 0.75, 1.9, cream); m.box(2.2, 0.16, 0.3, 0, 3.4, 0.95, band); for (const y of [0]) void y; }); m.at(0, 0, 0, 0, () => m.ring(4, () => m.at(0, 0, 0.95, 0, () => pointed(0, 1.0, 0.75, 1.9, cream))));
  m.box(2.4, 0.2, 2.4, 0, 4.5, 0, band); m.at(0, 4.7, 0, 0, () => chhatri(m, 0.95, 1.5, cream, slate, { n: 8, tip: 1.1, finish: slate }));
});

// ---- Apricot wing: square corner towers in the north, a tall middle roof and lower aisles with arcades.
const turret = (u, v, y, k = apricot) => m.at(u - OU, y, v - OV, 0, () => { m.box(0.85, 1.5, 0.85, 0, 0, 0, k).box(1.05, 0.14, 1.05, 0, 1.45, 0, band); m.cyl(0.36, 0.32, 0.7, 0, 1.55, 0, k, 8); onion(m, 0.42, 0.62, 2.25, sand, { petals: 8, tip: 0.45, finish: sand }); });
block(61, 68.6, 69, 96.4, 11.4, sand); block(58.8, 68.6, 61, 96.4, 8.4, apricot, { leaf: 0.7 }); block(69, 68.6, 71.4, 96.4, 8.4, apricot, { leaf: 0.7 });
block(57.7, 62, 62.2, 68.6, 12.6, apricot); block(67.7, 62, 72.2, 68.6, 12.6, apricot); block(62.2, 63, 67.7, 68.6, 11.8, apricot);
for (const [u, v] of [[57.9, 62.2], [62, 62.2], [57.9, 68.4], [62, 68.4], [67.9, 62.2], [72, 62.2], [67.9, 68.4], [72, 68.4]]) turret(u, v, 12.7);
for (const u of [59.95, 69.95]) face(u, 62, NORTH, () => { pointed(0, 5.8, 1.9, 3.6, apricot, { frame: sand }); pointed(0, 0.9, 1.5, 3.2, apricot, { frame: sand, glass: wood }); m.box(4.4, 0.2, 0.3, 0, 5.1, 0.08, sand); for (const x of [-2.1, 2.1]) m.box(0.3, 11.4, 0.14, x, 0, 0.03, sand); });
face(64.95, 63, NORTH, () => { pointed(0, 5.8, 1.7, 3.8, apricot, { frame: sand }); for (const x of [-1.9, 1.9]) { pointed(x, 5.8, 0.9, 2.9, apricot, { frame: sand }); m.box(0.3, 11, 0.4, x - Math.sign(x) * 0.85, 0, 0.1, sand); } pointed(0, 0.2, 2.2, 4.4, apricot, { frame: sand }); m.box(5.4, 0.2, 0.6, 0, 5.1, 0.15, sand); });
for (const [u, turn] of [[57.7, WEST], [72.2, EAST]]) face(u, 65.3, turn, () => { pointed(0, 5.8, 2.1, 3.8, apricot, { frame: sand }); pointed(0, 0.9, 1.6, 3.2, apricot, { frame: sand, glass: wood }); });
for (const [u, turn] of [[58.8, WEST], [71.4, EAST]]) face(u, 82.5, turn, () => m.row(9, 3.05, (x) => { pointed(x, 4.9, 1.9, 2.7, apricot, { frame: sand, glass: wood }); pointed(x, 0.5, 1.8, 3.3, apricot, { frame: sand }); m.box(0.3, 8.2, 0.16, x + 1.52, 0, 0.03, sand); }));
for (const [u, turn] of [[61, WEST], [69, EAST]]) face(u, 82.5, turn, () => m.row(9, 3.05, (x) => m.box(1.2, 0.8, 0.06, x, 9.6, 0.02, dark)));

// ---- White house at the gate: two storeys round a lower terrace in the north-west, hoods over the windows.
block(43.3, 33.5, 59.2, 48.8, 10.4, white, { coping: grey }); block(51.4, 21, 59.2, 33.5, 10.4, white, { coping: grey }); block(43.3, 21, 51.4, 33.5, 6.2, white, { coping: grey });
const hood = (x, y, w = 1.05, h = 1.5) => { m.box(w, h, 0.05, x, y, 0.02, dark).box(w + 0.24, 0.1, 0.1, x, y - 0.1, 0.05, grey); m.at(x, y + h + 0.35, 0, 0, () => m.panel([[-w / 2 - 0.2, 0], [w / 2 + 0.2, 0], [w / 2 + 0.2, 0.08], [-w / 2 - 0.2, 0.08]], [], 0.65, 0, 0, 0, grey)); };
face(51.25, 48.8, SOUTH, () => { for (const x of [-6.6, -4.2, 4.2, 6.6]) { hood(x, 6.6); hood(x, 1.7); } for (const x of [-2, 0, 2]) { pointed(x, 0.3, 1.35, 3.6, white, { frame: grey }); hood(x, 6.6); } m.box(15.9, 0.18, 0.3, 0, 5.2, 0.08, grey); });
face(59.2, 34.9, EAST, () => { m.row(8, 3.35, (x) => { hood(x, 6.6); hood(x, 1.7); }); m.box(27.8, 0.18, 0.3, 0, 5.2, 0.08, grey); });
face(43.3, 41.1, WEST, () => { m.row(5, 2.9, (x) => { hood(x, 6.6); hood(x, 1.7); }); m.box(15.3, 0.18, 0.3, 0, 5.2, 0.08, grey); }); face(43.3, 27.2, WEST, () => m.row(4, 2.9, (x) => hood(x, 1.7)));
face(55.3, 21, NORTH, () => { for (const x of [-2.6, 0, 2.6]) { hood(x, 6.6); hood(x, 1.7); } });
for (const [u, v, y] of [[43.5, 48.6, 10.4], [49.2, 48.6, 10.4], [54.2, 48.6, 10.4], [59, 48.6, 10.4], [59, 41, 10.4], [59, 33.5, 10.4], [59, 21.2, 10.4], [51.6, 21.2, 10.4], [51.6, 33.3, 10.4], [43.5, 33.7, 10.4], [43.5, 41, 10.4], [43.5, 21.2, 6.2], [47.4, 21.2, 6.2], [43.5, 27, 6.2]]) turret(u, v, y + 0.1, white);

// ---- Kiosk on its terrace beside the gate, the curved garden wall and the gate piers.
const terrace = [[20.4, 57.6], [24.2, 50.4], [29.6, 51.2], [31, 60.8], [24, 65.6]].map(([u, v]) => [u - OU, v - OV]);
m.slab(terrace, [], -1.5, 2.1, earth); m.walls(terrace, (l) => m.box(l + 0.1, 0.5, 0.25, 0, 0.55, -0.12, pale));
m.at(27.1 - OU, 0.6, 55.7 - OV, 0, () => { m.cyl(2.35, 2.3, 0.35, 0, 0, 0, stone, 8); m.ring(8, () => m.cyl(0.2, 0.17, 2.9, 0, 0.35, 1.9, pale, 10), PI / 8); m.turn([[1.7, 3.1], [2.15, 3.2], [2.7, 3.3], [2.72, 3.42], [2.2, 3.65], [2.1, 3.8]], pale, { seg: 32 }); m.cyl(1.7, 1.7, 0.4, 0, 3.1, 0, pale, 24); onion(m, 2.05, 2.7, 3.8, pale, { petals: 20, tip: 0.8, finish: pale }); });
const curve = Array.from({ length: 13 }, (_, i) => { const a = PI * (0.08 + (0.84 * i) / 12); return [31.5 - 8 * cos(a) - OU, 72.6 - 0 - 6.5 * sin(a) + 3.4 - OV]; });
curve.slice(1).forEach((b, i) => { const a = curve[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), () => m.box(l + 0.06, 1.0, 0.3, 0, -0.4, 0, pale).box(l + 0.1, 0.12, 0.42, 0, 0.6, 0, band)); });
void wall;
await m.finish({ edge: 4, reach: 6 });
