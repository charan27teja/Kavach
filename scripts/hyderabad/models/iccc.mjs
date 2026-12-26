// Telangana Integrated Command and Control Centre, Road No. 12, Banjara Hills, opened August 2022. The state's disaster desk.
// One portal frame of blue solar glass, 104 x 62 m, with glass towers inside it and the round-cornered hub hanging in the opening.
// Plan and heights: satellite outlines and roof heights (frame 69 m, front tower about 88 m). Everything else is read from press
// photos: two aerials from the south and south-east and four from the ground. No photo shows the north and west sides: they repeat
// the known ones. The landing pad on the front tower is reported, not pictured.
// x runs east along the front, z south toward the road.
import * as T from "three";
import { Model, PI, mat, seeded, steel, sin, cos } from "./kit.mjs";
const blue = [0x2f6fc4, 0x2a62b2, 0x3f7ccf, 0x2758a2, 0x4d88d4].map((c) => mat(c, "smooth", 0, 0.16, 0.35)), joint = mat(0xc3cbe0, "smooth", 0, 0.5, 0.2),
  teal = [0x43868c, 0x3b7a82, 0x4d959a, 0x346e77].map((c) => mat(c, "smooth", 0, 0.1, 0.45)), band = mat(0xb9cfd0, "smooth", 0, 0.4, 0.3), sash = mat(0x3c6a70, "smooth", 0, 0.4, 0.4),
  mesh = [0xd0d2ce, 0xc8cbc7, 0xd6d8d4].map((c) => mat(c, "smooth", 0.05, 0.6, 0.1)), seam = mat(0x9da19f, "smooth", 0, 0.6), soffit = mat(0xaeb1b2, "smooth", 0.05, 0.5, 0.25), slat = mat(0x8b8f91, "smooth", 0, 0.5, 0.3),
  concrete = mat(0xc9c8c2, "concrete", 0.15), sheet = [mat(0xd3d4d1, "smooth", 0.1, 0.5, 0.2), mat(0xbfc1bf, "smooth", 0.1, 0.5, 0.2)], roof = mat(0xc6c5bf, "concrete", 0.3), dim = mat(0x55595a, "concrete", 0.3), white = mat(0xdddeda, "smooth", 0.05, 0.5),
  rust = mat(0xb5602d, "smooth", 0.1, 0.6), rustDark = mat(0x8c4720, "smooth", 0.1, 0.6), paving = mat(0xb9b3a8, "paving", 0.25), path = mat(0xc79a8a, "paving", 0.2), lawn = mat(0x5f8a3a, "grass", 0.15), pale = mat(0x86a052, "grass", 0.15), hedge = mat(0x3f6530, "grass", 0.2), yellow = mat(0xf0c33c, "smooth", 0, 0.6);
const m = new Model("iccc");
const W = 52, D = 31, TOP = 69, SOFFIT = 58.4, HIGH = 88, FLOOR = 4.49;

/** Solar panels on a face of the X-Y plane, from (x0, y0) to (x1, y1). */
function solar(x0, y0, x1, y1, seed = 0) {
  const nx = Math.max(1, Math.round((x1 - x0) / 1.52)), ny = Math.max(1, Math.round((y1 - y0) / 1.38)), a = (x1 - x0) / nx, b = (y1 - y0) / ny;
  m.add(new T.PlaneGeometry(x1 - x0, y1 - y0, Math.ceil(nx / 4), Math.ceil(ny / 4)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), joint);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    // Neighbouring panels come from the same batch, so the shade drifts in patches, as in the aerial photo.
    const patch = seeded(Math.floor((x0 + i * a) / 9) * 7.1 + Math.floor((y0 + j * b) / 8) * 13.7 + seed), one = seeded(i * 3.3 + j * 17.9 + seed);
    m.add(new T.PlaneGeometry(a - 0.13, b - 0.13).translate(x0 + (i + 0.5) * a, y0 + (j + 0.5) * b, 0.05), blue[Math.floor((patch * 0.72 + one * 0.28) * 4.99)]);
  }
}
/** Teal curtain wall along X facing +Z, centred, standing on y. */
function curtain(w, y, h, seed = 0) {
  const floors = Math.max(1, Math.round(h / FLOOR)), f = h / floors, n = Math.max(1, Math.round(w / 3)), a = w / n;
  for (let k = 0; k < floors; k++) {
    for (let i = 0; i < n; i++) m.add(new T.PlaneGeometry(a, f).translate(-w / 2 + (i + 0.5) * a, y + (k + 0.5) * f, 0), teal[Math.floor(seeded(i * 5.1 + k * 23.3 + seed) * 3.99)]);
    m.box(w, 0.16, 0.12, 0, y + (k + 1) * f - 0.16, 0.05, band);
    m.box(w, 0.05, 0.08, 0, y + (k + 0.3) * f, 0.03, sash);
  }
  for (let i = 0; i <= n * 2; i++) m.box(0.06, h, 0.09, -w / 2 + (i * a) / 2, y, 0.03, sash);
}
/** Perforated white cladding along X facing +Z. */
function screen(w, y, h, seed = 0) {
  const n = Math.max(1, Math.round(w / 1.5)), r = Math.max(1, Math.round(h / 2.9)), a = w / n, b = h / r;
  m.add(new T.PlaneGeometry(w, h, Math.ceil(n / 3), Math.ceil(r / 2)).translate(0, y + h / 2, 0), seam);
  for (let i = 0; i < n; i++) for (let j = 0; j < r; j++) m.add(new T.PlaneGeometry(a - 0.07, b - 0.07).translate(-w / 2 + (i + 0.5) * a, y + (j + 0.5) * b, 0.04), mesh[Math.floor(seeded(i * 9.1 + j * 4.7 + seed) * 2.99)]);
}
/** The same wall on chosen sides of a rectangle: s(outh), e(ast), n(orth), w(est). */
function sides(which, x0, z0, x1, z1, fn) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (which.includes("s")) m.at(cx, 0, z1, 0, () => fn(x1 - x0, 1));
  if (which.includes("n")) m.at(cx, 0, z0, PI, () => fn(x1 - x0, 2));
  if (which.includes("e")) m.at(x1, 0, cz, PI / 2, () => fn(z1 - z0, 3));
  if (which.includes("w")) m.at(x0, 0, cz, -PI / 2, () => fn(z1 - z0, 4));
}
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// ---- The blue frame. Front: a wide west leg that carries on up as the front tower, the beam and a slim east leg.
const WEST = -36.2, EAST = 42.4, BACK = 21.2, HEEL = -25.6, TB = 5;
m.at(0, 0, D, 0, () => { solar(-W, 0, WEST, HIGH, 1); solar(WEST, SOFFIT, EAST, TOP, 1); solar(EAST, 0, W, TOP, 1); });
m.at(W, 0, 0, PI / 2, () => { solar(-D, 0, -BACK, TOP, 2); solar(-BACK, SOFFIT, -HEEL, TOP, 2); solar(-HEEL, 0, D, TOP, 2); });
m.at(-W, 0, 0, -PI / 2, () => { solar(TB, 0, D, HIGH, 3); solar(HEEL, SOFFIT, TB, TOP, 3); solar(-D, 0, HEEL, TOP, 3); });
m.at(0, 0, -D, PI, () => { solar(-W, 0, -46.5, TOP, 4); solar(-46.5, SOFFIT, 46.5, TOP, 4); solar(46.5, 0, W, TOP, 4); });
// Inner faces of the legs.
m.at(EAST, 0, (D + BACK) / 2, -PI / 2, () => solar(-4.9, 0, 4.9, SOFFIT, 5));
m.at((EAST + W) / 2, 0, BACK, PI, () => solar(-4.8, 0, 4.8, SOFFIT, 6));
m.at(WEST, 0, D - 2, PI / 2, () => solar(-2, 0, 2, SOFFIT, 7));
m.at((46.5 + W) / 2, 0, HEEL, 0, () => solar(-2.75, 0, 2.75, SOFFIT, 8));
m.at(46.5, 0, (HEEL - D) / 2, -PI / 2, () => solar(-2.7, 0, 2.7, SOFFIT, 9));
m.at(-(46.5 + W) / 2, 0, HEEL, 0, () => solar(-2.75, 0, 2.75, SOFFIT, 10));

// Soffit of grey slats, the roof deck behind a parapet, and its folded metal sheets with the plant zone at the east end.
m.slab(rect(-W + 0.1, -D + 0.1, W - 0.1, D - 0.1), [], SOFFIT - 0.1, 0.1, soffit);
for (let z = -D + 2; z < D - 1; z += 2.1) m.box(2 * W - 1, 0.05, 0.12, 0, SOFFIT - 0.16, z, slat);
for (let x = -45; x < 50; x += 7.5) m.box(0.14, 0.06, 2 * D - 1, x, SOFFIT - 0.17, 0, slat);
m.slab(rect(-W + 0.1, -D + 0.1, W - 0.1, D - 0.1), [], TOP - 1.3, 0.3, roof);
m.cornice(2 * W, 2 * D, [[0.04, -0.3], [0.04, 0.1], [-0.6, 0.1], [-0.6, -1.1]], joint, 0, TOP, 0);
for (let i = 0; i < 34; i++) { const x = -18.5 + i * 1.45, lift = i % 12 < 6 ? 0.5 : 0.85; m.box(1.36, lift, 50, x, TOP - 1, -2, sheet[Math.floor(i / 6) % 2]); m.box(0.1, 0.14, 50, x + 0.7, TOP - 1 + lift, -2, sheet[1]); }
for (let x = 33; x < 50; x += 4) for (let z = -26; z < 27; z += 5.3) if (seeded(x * 3 + z) > 0.25) m.box(2.6, 0.7 + seeded(z) * 0.9, 3.2, x, TOP - 1, z, seeded(x + z) > 0.5 ? steel : white);
for (let x = 31; x < 51; x += 4) m.box(0.16, 0.16, 56, x, TOP + 0.25, 0, steel);

// ---- Front tower above the roof: blue skin to the west, a glass box to the east, flat white roof.
const GX = -19.6, GZ = 27.2;
m.at(WEST, 0, D - 1.9, PI / 2, () => solar(-1.9, TOP, 1.9, HIGH, 11));
m.at((WEST + GX) / 2, 0, GZ, 0, () => curtain(GX - WEST, TOP - 0.6, HIGH - TOP - 0.6, 1));
m.at(GX, 0, (GZ + 12) / 2, PI / 2, () => curtain(GZ - 12, TOP - 0.6, HIGH - TOP - 0.6, 2));
m.at(GX, 0, 8.5, PI / 2, () => screen(7, TOP - 1, HIGH - TOP - 0.2, 3));
m.at((GX - W) / 2, 0, TB, PI, () => screen(GX + W, TOP - 1, HIGH - TOP + 1, 4));
m.slab([[-W + 0.1, TB], [GX, TB], [GX, GZ], [WEST, GZ], [WEST, D - 0.1], [-W + 0.1, D - 0.1]], [], HIGH - 1.2, 0.4, white);
for (const [x, z, w, d] of [[(GX + WEST) / 2, GZ, GX - WEST, 0.4], [GX, (GZ + TB) / 2, 0.4, GZ - TB], [(GX - W) / 2, TB, GX + W, 0.4], [-W + 0.15, (D + TB) / 2, 0.3, D - TB], [(-W + WEST) / 2, D - 0.15, WEST + W, 0.3]]) m.box(w, 1, d, x, HIGH - 0.9, z, white);
m.at(-35.8, HIGH - 0.8, 16, 0, () => {
  m.cyl(9.2, 9.2, 0.14, 0, 0, 0, dim, 48);
  m.add(new T.RingGeometry(7.6, 8.1, 48).rotateX(-PI / 2).translate(0, 0.16, 0), white); m.add(new T.RingGeometry(8.7, 9, 48).rotateX(-PI / 2).translate(0, 0.16, 0), yellow);
  for (const x of [-1.7, 1.7]) m.box(0.8, 0.02, 5.6, x, 0.15, 0, white); m.box(3, 0.02, 0.8, 0, 0.15, 0, white);
});

// ---- Glass towers under the frame, with the white perforated cores beside them.
sides("se", WEST, TB, GX, GZ, (w, s) => curtain(w, 0, SOFFIT - 0.1, s * 11));
sides("wn", -W + 2.4, -D + 2.4, GX, TB, (w, s) => curtain(w, 0, SOFFIT - 0.1, s * 17));
sides("esn", GX, -23, -14.6, 5.6, (w, s) => screen(w, 0, SOFFIT - 0.1, s * 5));
sides("sen", 27.4, -D + 2, W - 2.6, -6, (w, s) => curtain(w, 0, SOFFIT - 0.1, s * 19));
sides("swn", 19.4, -23, 27.4, -7.2, (w, s) => screen(w, 0, SOFFIT - 0.1, s * 7));

// ---- The hub: five glass floors with a large round corner and a white screen, raised on columns above the podium roof.
const LOW = 16.6, UP = 37.2, HX = 21.5, HZ = 17, HB = -11, HW = -14.6, R = 8.5;
m.at((-1.2 + HX - R) / 2, 0, HZ, 0, () => curtain(HX - R + 1.2, LOW, UP - LOW, 31));
m.at(HX, 0, (HZ - R + HB) / 2, PI / 2, () => curtain(HZ - R - HB, LOW, UP - LOW, 32));
m.at((HW + HX) / 2, 0, HB, PI, () => curtain(HX - HW, LOW, UP - LOW, 33));
for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7) * (PI / 2), w = 2 * R * Math.tan(PI / 28) + 0.02; m.at(HX - R + sin(a) * R * cos(PI / 28), 0, HZ - R + cos(a) * R * cos(PI / 28), a, () => curtain(w, LOW, UP - LOW, 40 + i)); }
m.at((HW - 1.2) / 2, 0, HZ + 1.6, 0, () => screen(13.4, LOW - 0.6, UP - LOW + 1.4, 21));
m.at(-1.2, 0, HZ + 0.8, PI / 2, () => screen(1.6, LOW - 0.6, UP - LOW + 1.4, 22)); m.at(HW, 0, (HZ + 1.6 + 5.6) / 2, -PI / 2, () => screen(HZ + 1.6 - 5.6, LOW - 0.6, UP - LOW + 1.4, 23));
const curve = Array.from({ length: 8 }, (_, i) => { const a = (i / 7) * (PI / 2); return [HX - R + sin(a) * R, HZ - R + cos(a) * R]; }), hub = [[HW, HB], [HX, HB], ...curve.reverse(), [HW, HZ]];
m.slab(hub, [], LOW - 0.35, 0.35, soffit).slab(hub, [], UP, 0.35, dim).slab([[HW, HZ - 0.2], [-1.2, HZ - 0.2], [-1.2, HZ + 1.6], [HW, HZ + 1.6]], [], UP + 0.4, 0.4, white);
for (const [x, z, w, d, h] of [[-6, 0, 7, 5, 1.8], [5, -4, 9, 4, 1.4], [13, 5, 4, 4, 1.1]]) m.box(w, h, d, x, UP + 0.35, z, sheet[1]);
for (const x of [-11, -2, 7, 15.5]) for (const z of [-7, 3, 12]) m.cyl(0.55, 0.55, LOW - 10, x, 10, z, concrete, 16);

// ---- Podium: two storeys behind a deep white roof edge, entrance glass at its west end, a small block at the east end.
const PF = 26.4, PH = 10;
m.slab(rect(GX, -20, EAST + 0.2, PF + 1.6), [], PH - 1.1, 1.1, white).slab(rect(GX + 0.6, -19.6, EAST - 0.4, PF + 1), [], PH, 0.06, roof);
m.at((GX + EAST) / 2, 0, PF, 0, () => curtain(EAST - GX, 0, PH - 1.1, 51));
m.at((GX + EAST) / 2, 0, -20, PI, () => curtain(EAST - GX, 0, PH - 1.1, 52));
for (let i = 0; i < 9; i++) if (i !== 1 && i !== 2) m.box(2.6, PH - 1.2, 0.5, GX + 4.2 + i * 6.8, 0, PF + 0.2, concrete);
m.slab(rect(-9, 9.5, -3.4, PF + 1.2), [], PH + 0.06, 0.25, teal[2]);
m.box(16, 0.35, 5, -8.4, 4.6, PF + 3.4, white); for (const x of [-15.4, -1.4]) m.cyl(0.22, 0.22, 4.6, x, 0, PF + 5.3, steel, 12);
m.box(15.5, 6.6, 11, 33.4, PH, 11.5, concrete); m.box(8, 0.3, 6, 36.4, PH + 6.6, 13, teal[2]); m.box(5, 3.6, 0.12, 30.6, PH + 1, 17.05, teal[1]);
for (let x = GX + 1; x < EAST - 1; x += 2.6) m.box(0.05, 1.05, 0.05, x, PH, PF + 1.3, steel); m.box(EAST - GX - 1, 0.06, 0.06, (EAST + GX) / 2, PH + 1.05, PF + 1.3, steel);
for (let i = 0; i < 4; i++) m.box(24 - i * 1.4, 0.16, 5 - i * 1.1, -8.4, i * 0.16, PF + 3.4 - i * 0.55, concrete);

// ---- Gate portal on the east side and the rust-coloured walkway that leads down to the road.
m.slab(rect(W + 0.2, -6.4, 80, 10.6), [], 15.2, 2.3, concrete).slab(rect(W + 0.9, -5.7, 79.3, 9.9), [], 17.5, 0.08, teal[2]);
for (const [x0, x1] of [[W + 0.2, 57.6], [62.4, 66.6], [74.2, 80]]) m.box(x1 - x0, 15.2, 16.4, (x0 + x1) / 2, 0, 2.1, concrete);
m.box(4.8, 15.2, 0.3, 60, 0, -4, teal[1]);
for (const [z0, z1] of [[29.5, 40.5], [43.5, 86]]) {
  for (const x of [51.6, 61.4]) { m.box(0.3, 0.45, z1 - z0, x, 4.1, (z0 + z1) / 2, rustDark); for (let z = z0 + 0.6; z < z1; z += 5.2) m.box(0.28, 4.1, 0.28, x, 0, z, steel); }
  for (let z = z0 + 0.3, i = 0; z < z1; z += 0.62, i++) m.box(10.4, 0.1, i % 8 === 7 ? 0.1 : 0.42, 56.5, 4.55, z, i % 16 < 8 ? rust : rustDark);
}

// ---- Forecourt, the sloping lawn with its half-round garden, low planting along the front.
m.slab([[-57, -36], [83, -36], [83, 89], [48, 89], [6, 83], [-40, 50], [-57, 42]], [], -0.5, 0.55, paving);
m.slab([[-47, 37.5], [48.5, 37.5], [48.5, 82], [10, 80], [-34, 49.5], [-47, 43]], [], 0.05, 0.16, lawn);
const arc = (r, n = 26) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * PI; return [2 - cos(a) * r * 1.7, 37.6 + sin(a) * r]; });
m.slab([...arc(14.6), ...arc(13).reverse()], [], 0.21, 0.05, path).slab(arc(12.9), [], 0.21, 0.04, pale);
for (let i = 0; i < 26; i++) { const x = -48 + i * 3.7; if (x < -20 || x > 6) { m.box(2.6, 0.5, 1.4, x, 0.05, 34.4, white); m.ball(0.85, x, 0.95, 34.4, hedge, 0.9, 8); } }
await m.finish({ edge: 5.5, reach: 12 });
