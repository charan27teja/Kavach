// North of Charminar: the Jama Masjid of 1597 with its two stone and two slender new minarets, the shops under blue sheets
// before it, and the white temple in the north-west with its rows of small domes. Tips of the minarets and domes are
// measured on two drone photographs of 2022 and 2026 to about a metre, the plans follow the mapped outlines. Walls that the
// photographs do not show, such as the front of the prayer hall, are plain or typical.
import { Model, PI, arch, cos, mat, sin } from "./kit.mjs";
import { finial, onion } from "./deccan.mjs";
import { parch, rect, shift } from "./parts/oldcity.mjs";

const lime = mat(0xd8d2c2, "stucco", 0.6), aged = mat(0xb8b0a0, "stucco", 0.9), roof = mat(0x8d877c, "concrete", 0.9), dark = mat(0x2b2a29, "smooth", 0, 0.6), apricot = mat(0xdcb58d, "stucco", 0.35), pale = mat(0xe8d3b2, "stucco", 0.3), blue = mat(0x4d8fbd, "smooth", 0.35, 0.5),
  white = mat(0xe9e8e2, "stucco", 0.4), tar = mat(0x5d5953, "concrete", 0.9), ochre = mat(0xb79a56, "concrete", 0.7), saffron = mat(0xd9642a, "smooth", 0.1, 0.6), wood = mat(0x5d4030, "smooth", 0.3, 0.6), shop = [0x39424b, 0x8c3a34, 0x2f5f86, 0xb58b35, 0x4a6b52].map((c) => mat(c, "smooth", 0.3, 0.6)), tin = mat(0x9aa0a2, "smooth", 0.4, 0.5);
const m = new Model("charkaman-side"), OU = 0, OV = -65; // origin on Charminar's grid
const put = (u, v, y, turn, fn) => m.at(u - OU, y, v - OV, turn, fn);
function mass(u0, v0, u1, v1, H, k, { up = 0.7, top = roof, base = -1.2 } = {}) {
  const w = u1 - u0, d = v1 - v0;
  put((u0 + u1) / 2, (v0 + v1) / 2, 0, 0, () => { m.box(w, H - base, d, 0, base, 0, k).box(w - 0.5, 0.05, d - 0.5, 0, H + 0.01, 0, top); if (up) for (const [l, a, s] of [[w, 0, d], [d, PI / 2, w], [w, PI, d], [d, -PI / 2, w]]) m.at(0, 0, 0, a, () => m.box(l, up, 0.22, 0, H, s / 2 - 0.11, k).box(l + 0.12, 0.1, 0.32, 0, H + up, s / 2 - 0.11, k)); });
}
const pointed = (x, y, w, h, glass = dark, frame = aged) => m.panel(arch(w + 0.34, h * 0.62, h * 0.45, "pointed", 8), [], 0.1, x, y, -0.02, frame).panel(arch(w, h * 0.62, h * 0.38, "pointed", 8), [], 0.05, x, y, 0.08, glass);

// ---- Jama Masjid ------------------------------------------------------------------------------------------------------
mass(14.6, -92.4, 28.2, -65.6, 7.2, lime, { up: 0.9 });
put(28.2, -79, 0, PI / 2, () => { m.row(7, 3.5, (x) => pointed(x, 3.6, 2.5, 3.6)); m.box(26.6, 0.2, 0.9, 0, 7.0, 0.35, aged); m.merlons(26.4, 0.7, 0.7, 0, 8.1, -0.1, lime, 0.2); });
mass(28.2, -91, 44, -69.8, 3.5, aged, { up: 0.9, top: mat(0xb9b6ae, "paving", 0.5) });
for (const v of [-88, -82.5, -77]) put(34, v, 3.5, 0, () => m.box(0.8, 0.5, 1.5, 0, 0, 0, tin));
/** Stone minaret: an arcaded balcony, a square lantern shaft and a bulb. */
const old = (u, v, H) => put(u, v, 0, 0, () => {
  m.cyl(1.15, 1.05, 8.2, 0, 0, 0, aged, 8); m.turn([[1.05, 8.0], [1.75, 8.6], [1.75, 8.85], [1.55, 8.95]], lime, { seg: 24 });
  m.ring(8, () => { const b = 2 * 1.55 * Math.tan(PI / 8); m.panel(rect(-b / 2, 0, b / 2, 1.75), [shift(parch(b * 0.62, 0.6, 0.65), 0, 0.12)], 0.14, 0, 8.95, 1.4, lime); }, PI / 8); m.cyl(0.95, 0.95, 1.7, 0, 8.95, 0, aged, 8);
  m.turn([[1.6, 10.65], [1.8, 10.75], [1.8, 10.9], [1.0, 11.0]], lime, { seg: 24 });
  m.cyl(0.92, 0.8, 2.9, 0, 11.0, 0, lime, 8); m.ring(4, () => m.box(0.5, 0.8, 0.06, 0, 12.3, 0.78, dark)); m.turn([[0.85, 13.8], [1.05, 13.95], [0.85, 14.1]], lime, { seg: 20 });
  onion(m, 0.86, 1.5, 14.05, lime, { petals: 12, tip: Math.max(0.6, H - 15.4), finish: lime });
});
old(30.2, -66.6, 16.6); old(26.8, -91.6, 16.2);
/** New minaret: a slender shaft with five eight-sided balconies and a ball. */
const slim = (u, v, H) => put(u, v, 0, 0, () => {
  m.cyl(1.0, 0.9, 6.2, 0, 0, 0, apricot, 8); m.cyl(0.62, 0.55, H - 9, 0, 6.2, 0, pale, 8); m.ring(8, () => m.box(0.12, H - 9, 0.12, 0, 6.2, 0.66, apricot));
  for (let i = 0; i < 5; i++) { const y = 6.0 + i * ((H - 10) / 4.4); m.cyl(0.75, 1.05, 0.4, 0, y, 0, apricot, 8).cyl(1.05, 1.05, 0.75, 0, y + 0.4, 0, apricot, 8); m.ring(8, () => m.box(0.42, 0.4, 0.05, 0, y + 0.56, 0.99, pale), PI / 8); }
  m.cyl(0.55, 0.35, 1.9, 0, H - 3.4, 0, apricot, 12).ball(0.62, 0, H - 1.1, 0, apricot, 1, 14); finial(m, 0, H - 0.6, 0, 0.9, apricot);
});
slim(45.1, -71.9, 20); slim(42.5, -89.7, 19.6);
// Shops along the lane, one storey under blue sheets that lean to the street, and their shutters.
mass(6.2, -88.5, 14.4, -69, 4.1, aged, { up: 0 });
put(10.3, -78.75, 0, 0, () => { m.row(5, 3.9, (z, i) => m.at(0, 4.1, z, 0, () => m.panel([[-4.5, 0.05], [4.3, 0.75], [4.3, 0.83], [-4.5, 0.13]], [], 3.55, 0, 0, -1.78, i % 4 === 3 ? tin : blue))); });
put(6.2, -78.75, 0, -PI / 2, () => m.row(6, 3.2, (x, i) => { m.box(2.9, 2.6, 0.1, x, 0.1, 0.03, shop[(i * 3) % 5]); m.box(3.1, 0.75, 0.14, x, 2.95, 0.1, shop[(i * 2 + 1) % 5]); }));

// ---- White temple -----------------------------------------------------------------------------------------------------
mass(-53, -74.6, -37.6, -32, 5.2, white, { up: 0.4, top: ochre }); mass(-50, -74.6, -40.8, -32.4, 7.8, white, { up: 0, top: tar });
for (const [u, t] of [[-53, -PI / 2], [-37.6, PI / 2]]) put(u, -53.3, 0, t, () => m.row(12, 3.4, (x) => { pointed(x, 0.8, 1.3, 2.8, wood, white); m.box(0.25, 5.2, 0.16, x + 1.7, 0, 0.04, white); }));
// Parapet of balusters round the middle roof, with a small dome and a flag at every bay.
const flag = (x, y, z, h = 1.5) => m.cyl(0.03, 0.02, h, x, y, z, wood, 6).panel([[0, 0], [0.62, 0.2], [0, 0.42]], [], 0.02, x, y + h - 0.45, z, saffron);
for (const u of [-49.9, -40.9]) put(u, -54, 7.8, PI / 2, () => { m.rail(40, 0.85, 0, 0, 0, white, 0.36, 3.2); });
for (const s of [-1, 1]) for (let i = 0; i < 5; i++) put(-45.4 + s * 5.4, -66.5 + i * 5.1, 7.6, 0, () => { m.box(2.7, 0.9, 2.7, 0, -1.9, 0, white).box(2.4, 1.0, 2.4, 0, -1.0, 0, white); m.cyl(1.2, 1.1, 0.8, 0, 0, 0, white, 8); onion(m, 1.12, 1.55, 0.8, white, { petals: 10, tip: 0.6, finish: white, flutes: 12, depth: 0.07 }); flag(0, 2.8, 0); });
put(-46, -71.4, 7.8, 0, () => { m.cyl(2.3, 2.2, 0.8, 0, 0, 0, white, 24); onion(m, 2.15, 2.5, 0.8, white, { petals: 18, tip: 0.8, finish: white, flutes: 18, depth: 0.06 }); flag(0.3, 3.6, 0); });
// Curved spire over the shrine at the southern end.
put(-48.6, -34.8, 5.2, 0, () => {
  m.box(4.6, 2.6, 4.6, 0, 0, 0, white); const plan = [[-2.1, -1.2], [-1.2, -2.1], [1.2, -2.1], [2.1, -1.2], [2.1, 1.2], [1.2, 2.1], [-1.2, 2.1], [-2.1, 1.2]];
  m.loft(plan, [[1, 2.6], [0.98, 3.6], [0.9, 4.9], [0.76, 6.1], [0.56, 7.2], [0.38, 7.9]], white); for (let y = 3; y < 7.4; y += 0.55) { const k = 1.03 * (y < 4.9 ? 1 - (y - 2.6) * 0.044 : 0.9 - (y - 4.9) * 0.16); m.loft(plan, [[k, y], [k, y + 0.12]], aged); }
  m.turn([[0.75, 7.9], [1.0, 8.05], [1.0, 8.35], [0.6, 8.5], [0.35, 8.8], [0.42, 9.0], [0.05, 9.4]], white, { seg: 20 }); flag(0, 8.9, 0, 1.6);
});
// Northern front: a deep balcony on two pairs of columns over curved stairs, and the small gate shrine before it.
put(-45.4, -76.6, 0, PI, () => {
  m.box(12.2, 0.35, 4.6, 0, 7.3, -0.2, white).box(12.6, 0.8, 0.3, 0, 7.65, 2.0, white); m.merlons(12.2, 0.8, 0.45, 0, 8.45, 2.0, white, 0.14); m.panel(arch(3.4, 0.5, 1.2, "round", 10), [], 0.2, 0, 8.4, 2.0, white);
  for (const x of [-4.6, 4.6]) { m.box(0.7, 7.3, 0.7, x, 0, 1.5, white).box(1.1, 0.4, 1.1, x, 6.9, 1.5, white).box(1.1, 0.5, 1.1, x, 0, 1.5, white); }
  m.box(4.2, 3.6, 0.1, 0, 0.6, -2.0, wood).box(9.2, 0.5, 4.4, 0, 0, 0, aged);
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const a = (i / 10) * 1.9 - 0.35; m.box(1.5, 0.16, 0.42, s * (3.1 + 1.7 * sin(a)), 0.5 + i * 0.34, 1.9 - 3.1 * (1 - cos(a * 0.8)), white, s * a * 0.6).box(0.06, 0.95, 0.06, s * (3.8 + 1.9 * sin(a)), 0.66 + i * 0.34, 1.9 - 3.1 * (1 - cos(a * 0.8)), white); }
});
put(-44.8, -80.6, 0, PI, () => { m.box(4.4, 3.9, 3.6, 0, 0, 0, white).box(5, 0.25, 4.2, 0, 3.9, 0, white); pointed(0, 0.1, 1.9, 3.1, wood, aged); for (let i = 0; i < 4; i++) m.box(3.9 - i * 0.95, 0.42, 3.1 - i * 0.75, 0, 4.15 + i * 0.42, 0, i % 2 ? aged : white); onion(m, 0.5, 0.7, 5.85, white, { petals: 8, tip: 0.5, finish: white }); });
await m.finish({ edge: 4, reach: 6 });
