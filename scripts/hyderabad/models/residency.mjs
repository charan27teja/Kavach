// British Residency, Koti, 1803 to 1806, now a women's university. A white Palladian house on a rusticated basement:
// six Corinthian columns under a pediment above twenty-two steps and two lions, bowed side porches, and a round Ionic
// colonnade on a three-arched terrace towards the garden. Front faces +Z. Plan from the mapped outline, heights scaled
// from photographs against the 20 m wide portico. The low wings are plain where no photograph shows them.
import { Model, PI, abs, arch, cos, dark, hypot, mat, max, min, mix, sin } from "./kit.mjs";
import * as T from "three";
const white = mat(0xece8df, "plaster", 0.28), trim = mat(0xf3f0e8, "plaster", 0.16), base = mat(0xe6e1d5, "plaster", 0.34), cream = mat(0xe9dfc6, "plaster", 0.32), warm = mat(0xe0bd85, "plaster", 0.3),
  shutter = mat(0x5b342a, "smooth", 0.1, 0.72), slat = mat(0x4a2a22, "smooth", 0.1, 0.75), blind = mat(0xe3dfd4, "smooth", 0.1, 0.7), iron = mat(0x3a2d28, "smooth", 0, 0.55, 0.4), step = mat(0xb9b5ab, "concrete", 0.42), stone = mat(0xc3c0b8, "ashlar", 0.4), roof = mat(0xb5afa4, "concrete", 0.6), old = mat(0xcfc3a6, "plaster", 0.62), lawn = mat(0x72833f, "grass", 0.4);
const m = new Model("residency"), side = (fn) => [-1, 1].forEach(fn);
const W = 18.2, F = 14.3, R = -14.5, B = 3.5, MID = 9.4, TOP = 15.4, CORN = 17.3, box = (w) => [[-w / 2, 0], [w / 2, 0]];
const rectangle = (w, h, x, y) => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];

/** Channelled basement of a rectangular block. */
function channels(w, d, x, z, h, material, foot = -1.5) {
  m.box(w - 0.16, h - foot, d - 0.16, x, foot, z, material);
  const n = Math.round(h / 0.5), c = (h - 0.28) / n;
  for (let i = 0; i < n; i++) m.box(w, c - 0.055, d, x, i * c, z, material);
  m.box(w + 0.3, 0.28, d + 0.3, x, h - 0.28, z, trim);
}
/** A window or door in a wall facing +Z: shutters set back, architrave, and a flat or pointed hood. */
function opening(x, y, w, h, { hood = "flat", leaf = shutter, sill = true, deep = 0.34 } = {}) {
  m.box(w, h, 0.05, x, y, -deep, leaf);
  if (leaf !== dark) { side((s) => { const n = Math.round(h / 0.2); for (let i = 1; i < n; i++) m.box(w * 0.4, 0.05, 0.03, x + (s * w) / 4, y + (i * h) / n, -deep + 0.05, leaf === blind ? trim : slat); }); m.box(0.07, h, 0.06, x, y, -deep + 0.05, leaf === blind ? trim : slat); }
  side((s) => m.box(0.24, h + 0.24, 0.1, x + s * (w / 2 + 0.12), y, 0.05, trim)); m.box(w + 0.48, 0.24, 0.1, x, y + h, 0.05, trim);
  if (sill) m.box(w + 0.7, 0.16, 0.3, x, y - 0.16, 0.1, trim);
  const t = y + h + 0.42;
  if (hood) m.box(w + 0.9, 0.18, 0.42, x, t, 0.18, trim);
  if (hood === "gable") { const a = (w + 0.9) / 2; m.panel([[-a, 0], [a, 0], [0, a * 0.52]], [], 0.14, x, t + 0.18, 0, white); side((s) => m.at(x + (s * a) / 2, t + 0.2 + a * 0.26, 0.2, 0, () => m.add(new T.BoxGeometry(hypot(a, a * 0.52) + 0.1, 0.14, 0.4).rotateZ(-s * Math.atan(0.52)), trim))); }
}
/** A two-storey wall facing +Z with paired rows of openings at the given places. `blinds` marks painted shutters. */
function face(l, xs, blinds = () => false, skip = () => false) {
  const lo = [1.35, 2.75, B + 1.15], hi = [1.35, 2.75, MID + 1.25], holes = [];
  xs.forEach((x, i) => { if (!skip(i)) holes.push(rectangle(lo[0], lo[1], x, lo[2])); holes.push(rectangle(hi[0], hi[1], x, hi[2])); });
  m.panel([[-l / 2, B], [l / 2, B], [l / 2, TOP], [-l / 2, TOP]], holes, 0.42, 0, 0, -0.42, white);
  xs.forEach((x, i) => { const leaf = blinds(i) ? blind : shutter; if (!skip(i)) opening(x, lo[2], lo[0], lo[1], { leaf }); opening(x, hi[2], hi[0], hi[1], { hood: "gable", leaf }); });
  m.box(l, 0.34, 0.22, 0, MID, 0.05, trim).box(l, 0.14, 0.4, 0, MID + 0.34, 0.1, trim).box(l, 0.5, 0.16, 0, B, 0.04, trim);
}
/** Entablature along X facing +Z: architrave, frieze, dentils and cornice. */
function entablature(l, y, h, out = 0.62, frieze = false) {
  m.box(l, h * 0.3, 0.24, 0, y, 0.06, trim).box(l, h * 0.34, 0.12, 0, y + h * 0.3, 0.02, white).box(l + 0.2, h * 0.08, 0.36, 0, y + h * 0.62, 0.12, trim);
  const n = Math.round(l / 0.42); m.row(n, l / n, (x) => m.box(0.22, h * 0.11, 0.24, x, y + h * 0.7, 0.3, trim)); m.box(l + out, h * 0.12, out, 0, y + h * 0.81, out / 2, trim).box(l + out * 1.3, h * 0.08, out * 1.3, 0, y + h * 0.93, out * 0.62, trim);
  if (frieze) { const k = Math.round(l / 0.62); m.row(k, l / k, (x) => m.ball(0.17, x, y + h * 0.47, 0.09, trim, 1.25, 7)); }
}
const shaft = (r, h, x, y, z) => { m.box(r * 2.75, 0.24, r * 2.75, x, y, z, trim); m.turn([[r * 1.34, 0.24], [r * 1.4, 0.36], [r * 1.32, 0.5], [r * 1.12, 0.56], [r * 1.2, 0.68], [r * 1.02, 0.8], [r, 1.0], [r * 1.01, h * 0.35], [r * 0.95, h * 0.7], [r * 0.86, h]], white, { seg: 20, x, y, z }); };
function corinthian(r, h, x, y, z) {
  const c = r * 2.3, s = h - c, q = r * 0.86; shaft(r, s, x, y, z);
  m.turn([[q * 1.08, 0], [q * 1.1, 0.1], [q, 0.14], [q * 1.02, c * 0.6], [q * 1.35, c * 0.88]], trim, { seg: 16, x, y: y + s, z });
  for (const [k, n, len, at] of [[0, 8, 0.42, 1.06], [1, 8, 0.7, 1.12]]) for (let i = 0; i < n; i++) m.at(x, y + s + 0.12, z, ((i + k / 2) / n) * 2 * PI, () => m.add(new T.TubeGeometry(new T.CatmullRomCurve3([[0, 0, q], [0, c * len * 0.6, q * at], [0, c * len * 0.95, q * (at + 0.28)], [0, c * len * 0.86, q * (at + 0.46)]].map((p) => new T.Vector3(...p))), 5, q * 0.19, 5, false), trim));
  for (let i = 0; i < 4; i++) m.at(x, y + s, z, PI / 4 + (i * PI) / 2, () => m.ball(q * 0.26, 0, c * 0.82, q * 1.55, trim, 1, 8));
  m.box(q * 2.9, c * 0.13, q * 2.9, x, y + h - c * 0.13, z, trim);
}
/** Ionic column whose scrolls face the direction `a`. */
function ionic(r, h, x, y, z, a = 0) {
  const s = h - r * 1.05, q = r * 0.86; shaft(r, s, x, y, z);
  m.at(x, y + s, z, a, () => { m.cyl(q * 1.05, q * 1.3, r * 0.42, 0, 0, 0, trim, 16); side((k) => m.add(new T.CylinderGeometry(q * 0.5, q * 0.5, q * 2.5, 12).rotateX(PI / 2).translate(k * q * 1.28, r * 0.42, 0), trim)); m.box(q * 2.7, r * 0.34, q * 2.45, 0, r * 0.42, 0, trim).box(q * 2.9, r * 0.24, q * 2.9, 0, r * 0.8, 0, trim); });
}

// House: basement, floors, roof, parapet.
channels(2 * W, F - R, 0, (F + R) / 2, B, base);
m.box(2 * W - 0.9, TOP - B + 0.6, F - R - 6.2, 0, B, (F + R) / 2 + 2.6, dark).box(2 * W - 0.3, 0.3, F - R - 0.3, 0, CORN - 0.32, (F + R) / 2, roof);
const crownline = (l, z, turn, x = 0) => m.at(x, 0, z, turn, () => { entablature(l, TOP, CORN - TOP); m.rail(l - 0.6, 1.25, 0, CORN, -0.25, trim, 0.44, 3.4); });
side((s) => {
  // Front beside the portico: one shuttered and one blind window on each floor.
  m.at((s * (W + 9.7)) / 2, 0, F, 0, () => { face(W - 9.7, [-s * 1.95, s * 1.85], (i) => i === 1); });
  // Flank: two, three and two windows, the middle three behind a bowed porch.
  m.at(s * W, 0, (F + R) / 2 + 1.6, (s * PI) / 2, () => {
    const xs = [-10.4, -6.9, -2.9, 0, 2.9, 6.9, 10.4]; face(F - R - 3.2, xs, () => false, () => false);
    const r = 5.6, turnTo = (a) => [r * sin(a), 0.4 + (r - 1.6) * cos(a)], pts = Array.from({ length: 21 }, (_, i) => turnTo(-PI / 2 + (i / 20) * PI));
    const ring = [[-r, -0.4], ...pts, [r, -0.4]]; m.slab(ring, [], -1.5, B + 1.4, base).slab(ring.map(([x, z]) => [x * 1.03, z * 1.04]), [], B - 0.2, 0.22, trim);
    m.slab(ring.map(([x, z]) => [x * 1.02, z * 1.03]), [], MID - 0.55, 0.65, trim).slab(ring.map(([x, z]) => [x * 1.07, z * 1.1]), [], MID + 0.1, 0.2, trim);
    for (const a of [-1.42, -0.86, -0.3, 0.3, 0.86, 1.42]) { const [x, z] = [(r - 0.45) * sin(a), 0.4 + (r - 2.05) * cos(a)]; m.at(x, B, z, a, () => { m.cyl(0.3, 0.26, MID - B - 0.95, 0, 0.2, 0, white, 12).box(0.8, 0.2, 0.8, 0, 0, 0, trim).box(0.74, 0.22, 0.74, 0, MID - B - 0.77, 0, trim); }); }
    for (let i = 0; i < 20; i++) { const [a, b] = [pts[i], pts[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1]); m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2 - 0.15, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => { m.box(l, 0.1, 0.18, 0, B + 0.86, 0, trim).box(l, 0.1, 0.18, 0, B, 0, trim); for (const u of [-0.25, 0.25]) m.cyl(0.07, 0.05, 0.78, u * l, B + 0.1, 0, trim, 6); m.box(l, 0.05, 0.05, 0, MID + 1.3, 0, iron).box(l, 0.04, 0.04, 0, MID + 0.45, 0, iron); for (const u of [-0.33, 0, 0.33]) m.box(0.03, 1, 0.03, u * l, MID + 0.3, 0, iron); }); }
  });
  crownline(W - 10.2, F, 0, (s * (W + 10.2)) / 2); crownline(F - R, (F + R) / 2, (s * PI) / 2, s * W);
  // Channelled corner strips.
  for (let i = 0; i < 11; i++) { const y = B + 0.5 + i * ((TOP - B - 0.5) / 11), h = (TOP - B - 0.5) / 11 - 0.07; if (abs(y - MID) < 0.4) continue; m.box(1.15, h, 1.15, s * (W - 0.49), y, F - 0.49, trim); }
});

// Portico: paved floor, six columns in front, one more behind each end, coffered ceiling, carved frieze and pediment.
const PZ = F + 7.2, PF = PZ + 1.15, PW = 10;
channels(2 * PW + 0.4, PF - F, 0, (PF + F) / 2, B, base); m.box(2 * PW, 0.06, PF - F, 0, B, (PF + F) / 2, step);
for (let i = 0; i < 6; i++) corinthian(0.64, TOP - B, -9.3 + i * 3.72, B + 0.02, PZ);
side((s) => {
  corinthian(0.64, TOP - B, s * 9.3, B + 0.02, PZ - 3.5);
  m.box(0.5, TOP - B, 1.2, s * 9.3, B, F + 0.6, white); m.at(s * (PW - 0.12), B, F + 2, (s * PI) / 2, () => m.rail(3.0, 1.0, 0, 0, 0, trim, 0.4, 3));
});
m.panel(rectangle(19.4, TOP - B, 0, B), [-7.44, -3.72, 0, 3.72, 7.44].flatMap((x) => [rectangle(1.5, 3.4, x, B + 0.02), rectangle(1.4, 2.9, x, MID + 1.0)]), 0.42, 0, 0, F - 0.42, white);
for (const x of [-7.44, -3.72, 0, 3.72, 7.44]) m.at(0, 0, F, 0, () => { opening(x, B + 0.02, 1.5, 3.4, { sill: false, hood: "flat" }); opening(x, MID + 1.0, 1.4, 2.9, { hood: null }); });
for (let i = 0; i < 6; i++) { const x = -9.3 + i * 3.72; m.box(1.0, TOP - B - 1.4, 0.26, x, B, F + 0.12, trim).box(1.35, 1.1, 0.4, x, TOP - 1.4, F + 0.18, trim).box(1.6, 0.3, 0.5, x, TOP - 0.3, F + 0.2, trim); }
const E = TOP + 2.55, roofline = (PZ + 0.6 + F) / 2, depth = PZ + 0.6 - F;
m.box(2 * PW - 0.2, 0.3, depth, 0, TOP + 0.35, roofline, white); for (let i = 0; i < 11; i++) m.box(0.2, 0.28, depth - 0.6, -9.3 + i * 1.86, TOP + 0.12, roofline, trim); for (let i = 1; i < 5; i++) m.box(2 * PW - 1, 0.28, 0.2, 0, TOP + 0.12, F + i * 1.55, trim);
m.box(2 * PW - 0.2, E - TOP - 0.1, 0.9, 0, TOP, PZ + 0.1, white); side((s) => m.box(0.9, E - TOP - 0.1, depth, s * (PW - 0.55), TOP, roofline, white));
m.at(0, 0, PZ + 0.55, 0, () => entablature(2 * PW - 0.1, TOP, E - TOP, 0.85, true)); side((s) => m.at(s * (PW - 0.1), 0, roofline, (s * PI) / 2, () => entablature(depth, TOP, E - TOP, 0.85, true)));
const HW = PW + 0.7, PH = 4.3;
m.add(new T.ExtrudeGeometry(new T.Shape([[-HW + 0.9, 0], [HW - 0.9, 0], [0, PH - 0.35]].map((p) => new T.Vector2(...p))), { depth: depth + 1.2, bevelEnabled: false }).translate(0, E, F - 1.2), white);
side((s) => { const a = Math.atan2(PH, HW), l = hypot(HW, PH) + 0.15; m.at(0, E + PH / 2 + 0.06, 0, 0, () => { m.add(new T.BoxGeometry(l, 0.3, depth + 2.4).rotateZ(-s * a).translate((s * HW) / 2, 0.12, roofline - 0.1), trim); m.add(new T.BoxGeometry(l, 0.22, 0.5).rotateZ(-s * a).translate((s * HW) / 2, -0.2, PZ + 0.95), trim); });
  const n = 26; for (let i = 1; i < n; i++) { const t = i / n; m.box(0.22, 0.2, 0.3, s * HW * (1 - t), E + PH * t - 0.42, PZ + 0.86, trim); } });
// Arms in the pediment: shield, crest, two supporters and scrolling leaves.
m.at(0, E + 0.35, PZ + 0.62, 0, () => { m.panel([[-0.62, 1.7], [-0.62, 0.7], [0, 0.15], [0.62, 0.7], [0.62, 1.7]], [], 0.22, 0, 0, 0, trim).box(1.5, 0.14, 0.3, 0, 0, 0.1, trim).ball(0.3, 0, 2.05, 0.1, trim, 1, 10); side((s) => { m.ball(0.34, s * 1.2, 0.9, 0.08, trim, 1.9, 10).ball(0.24, s * 1.12, 1.7, 0.12, trim, 1, 9).ball(0.2, s * 1.5, 0.35, 0.1, trim, 1, 8); for (let i = 0; i < 9; i++) m.ball(0.26 - i * 0.017, s * (2.1 + i * 0.58), 0.34 + 0.24 * abs(sin(i * 1.4)) * (1 - i / 11), 0.04, trim, 0.9, 7); }); });
m.cyl(0.06, 0.04, 7.5, 0, E + PH, PZ - 1.5, iron, 8);

// Twenty-two steps between two plinths with lions.
const N = 22, run = 0.33; for (let i = 0; i < N; i++) m.box(18.8, B - (i * B) / N + (i === N - 1 ? 0.6 : 0), run + 0.012, 0, i === N - 1 ? -0.6 : 0, PF + (i + 0.5) * run, step);
side((s) => {
  m.box(3.1, B + 1.35, 6.2, s * 10.95, -1.5, PF + 3.1, stone).box(3.4, 0.24, 6.5, s * 10.95, B - 0.2, PF + 3.1, trim);
  m.at(s * 10.95, B + 0.04, PF + 3.6, 0, () => { m.box(1.5, 0.3, 3.9, 0, 0, -0.2, trim); const y = 0.3;
    m.add(new T.SphereGeometry(1, 16, 12).scale(0.52, 0.52, 1.25).translate(0, y + 0.5, -0.5), trim); m.add(new T.SphereGeometry(1, 14, 10).scale(0.6, 0.55, 0.55).translate(0, y + 0.52, -1.35), trim);
    m.add(new T.SphereGeometry(1, 16, 12).scale(0.58, 0.72, 0.6).translate(0, y + 0.98, 0.55), trim); m.ball(0.36, 0, y + 1.38, 0.92, trim, 1.05, 12).ball(0.19, 0, y + 1.26, 1.26, trim, 0.8, 10);
    side((k) => { m.ball(0.1, k * 0.27, y + 1.72, 0.84, trim, 1, 7); m.add(new T.CapsuleGeometry(0.17, 1.15, 4, 10).rotateX(PI / 2).translate(k * 0.36, y + 0.17, 1.0), trim); m.add(new T.CapsuleGeometry(0.17, 0.7, 4, 10).rotateX(PI / 2).translate(k * 0.58, y + 0.17, -0.8), trim); }); });
});

// Garden front: open Ionic gallery with louvred screens, and the round colonnade before an oval room.
const G = R + 0.55, BC = -17.6, BR = 7.4;
m.box(2 * W - 1, TOP - B, 0.3, 0, B, R + 4.2, cream).box(2 * W - 0.6, 0.35, 4.6, 0, TOP - 0.05, R + 2.3, white);
side((s) => {
  for (const x of [W - 0.62, W - 4.1, W - 7.6]) m.at(0, 0, 0, 0, () => ionic(0.5, TOP - B - 0.02, s * x, B + 0.02, G, PI));
  m.box(0.6, TOP - B, 3.6, s * (W - 0.3), B, R + 2.7, white);
  for (const x of [W - 2.36, W - 5.85, W - 9.3]) { m.box(2.75, 7.6, 0.08, s * x, B + 2.9, R + 1.35, shutter); for (let i = 0; i < 22; i++) m.box(2.7, 0.07, 0.1, s * x, B + 3.0 + i * 0.34, R + 1.27, slat); for (const k of [-1.35, -0.45, 0.45, 1.35]) m.box(0.1, 7.7, 0.16, s * x + k, B + 2.85, R + 1.26, slat); m.box(2.8, 0.14, 0.2, s * x, B + 2.8, R + 1.3, slat).box(2.8, 0.14, 0.2, s * x, B + 6.6, R + 1.25, slat); m.at(s * x, B, R + 0.5, PI, () => m.rail(2.5, 0.95, 0, 0, 0, trim, 0.36, 2.5)); }
  crownline(W - 7.2, R, PI, (s * (W + 7.2)) / 2);
  for (const x of [11, 15.4]) m.box(1.1, 1.1, 0.14, s * x, 1.1, R - 0.02, dark);
});
const polar = (r, a) => [r * sin(a), BC - r * cos(a)], bow = (r, n = 28) => [[r, R + 1.5], ...Array.from({ length: n + 1 }, (_, i) => polar(r, PI / 2 - (i / n) * PI)), [-r, R + 1.5]];
for (let i = 0; i < 7; i++) m.slab(bow(BR), [], i * 0.46, 0.41, cream); m.slab(bow(BR - 0.08), [], -1.5, B + 1.4, cream).slab(bow(BR + 0.14), [], B - 0.28, 0.3, trim);
m.slab(bow(5.1), [], B, TOP - B + 0.3, warm); m.slab(bow(BR + 0.1), [bow(5.3).slice(1, -1).reverse()], TOP, 0.75, trim).slab(bow(BR - 0.05), [], TOP + 0.7, 0.75, cream).slab(bow(BR + 0.5), [], TOP + 1.42, 0.22, trim).slab(bow(BR + 0.75), [], TOP + 1.64, 0.18, trim).slab(bow(BR - 0.2), [], TOP + 1.8, 0.2, roof);
m.slab(bow(BR + 0.02), [bow(5.0).slice(1, -1).reverse()], TOP - 0.02, 0.1, white);
for (const a of [-83, -50, -17, 17, 50, 83]) { const r = (a * PI) / 180, [x, z] = polar(BR - 0.62, r); ionic(0.52, TOP - B - 0.02, x, B + 0.02, z, PI - r); }
for (let i = 0; i < 40; i++) { const a = -PI / 2 + ((i + 0.5) / 40) * PI, l = (PI * BR) / 40, [x, z] = polar(BR - 0.1, a), [u, v] = polar(6.1, a); m.at(x, 0, z, PI - a, () => { m.box(l + 0.02, 0.18, 0.3, 0, TOP + 3.0, 0, trim).box(l + 0.02, 0.18, 0.28, 0, TOP + 1.84, 0, trim); for (const k of [-0.25, 0.25]) m.cyl(0.08, 0.055, 1.0, k * l, TOP + 2.0, 0, trim, 6); if (i % 7 === 2) m.box(0.62, 1.5, 0.42, 0, TOP + 1.84, 0, trim); m.box(0.2, 0.22, 0.3, 0, TOP + 1.2, 0.3, trim); });
  m.at(u, 0, v, PI - a, () => { const k = (PI * 6.1) / 40; m.box(k + 0.02, 0.05, 0.05, 0, MID + 1.35, 0, iron).box(k + 0.02, 0.16, 1.1, 0, MID + 0.1, -0.5, trim); for (const q of [-0.3, 0, 0.3]) m.box(0.03, 1.1, 0.03, q * k, MID + 0.26, 0, iron); }); }
for (const a of [-50, 0, 50]) { const r = (a * PI) / 180, [x, z] = polar(5.1, r); m.at(x, 0, z, PI - r, () => { for (const [y, w, h, hood] of [[B + 0.02, 1.5, 3.1, "gable"], [MID + 0.3, 1.4, 3.3, "flat"]]) opening(0, y, w, h, { hood, sill: false, deep: -0.05 }); }); }
// Terrace on three arches.
const TZ = BC - BR + 1.2, TD = 5.6, TWD = 14.4, arches = [-4.35, 0, 4.35];
m.at(0, 0, TZ - TD, PI, () => {
  m.panel(rectangle(TWD, B + 1.5, 0, -1.5), arches.map((x) => arch(2.5, 1.9, 1.25, "round", 9).map(([a, b]) => [a + x, b + 0.01])), 0.6, 0, 0, -0.6, cream);
  arches.forEach((x) => { m.box(2.5, 3.1, 0.05, x, 0, -3.6, warm); for (let i = -4; i <= 4; i++) { const a = (i / 9) * PI, r0 = 1.42, r1 = 2.15; m.add(new T.BoxGeometry(0.05, r1 - r0, 0.05).rotateZ(-a).translate(x + ((r0 + r1) / 2) * sin(a), 1.9 + ((r0 + r1) / 2) * cos(a), 0.0), trim); } });
  for (let i = 1; i < 6; i++) for (const [x, w] of [[-6.4, 1.5], [-2.17, 1.6], [2.17, 1.6], [6.4, 1.5]]) if (i * 0.5 < 2.2) m.box(w, 0.04, 0.03, x, i * 0.5, 0, trim);
  m.box(TWD + 0.3, 0.3, 0.8, 0, B - 0.3, -0.3, trim); m.box(TWD - 0.4, 0.05, 0.05, 0, B + 1.1, -0.35, iron).box(TWD - 0.4, 0.04, 0.04, 0, B + 0.12, -0.35, iron); m.row(28, (TWD - 0.4) / 28, (x) => m.add(new T.TorusGeometry(0.27, 0.018, 4, 12).scale(0.8, 1.75, 1).translate(x, B + 0.6, -0.35), iron));
});
side((s) => { m.box(0.6, B + 1.5, TD + 2, s * (TWD / 2 - 0.3), -1.5, TZ - TD / 2 + 1, cream); m.at(s * (TWD / 2 - 0.3), 0, TZ - TD / 2 + 0.6, (s * PI) / 2, () => { m.box(TD - 1, 0.05, 0.05, 0, B + 1.1, 0, iron); m.row(10, (TD - 1) / 10, (x) => m.box(0.03, 1.1, 0.03, x, B, 0, iron)); }); });
m.box(TWD, 0.3, TD + 2, 0, B - 0.3, TZ - TD / 2 + 1, step);

/** Low arched range of the wings, a plain rendered wall with a parapet and a flat roof. */
function range(x0, x1, z0, z1, h) {
  const w = x1 - x0, d = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  m.box(w - 1, h + 1.2, d - 1, x, -1.5, z, dark).box(w - 0.2, 0.25, d - 0.2, x, h - 0.4, z, roof);
  for (const [l, px, pz, t] of [[w, x, z1, 0], [w, x, z0, PI], [d, x1, z, PI / 2], [d, x0, z, -PI / 2]]) m.at(px, 0, pz, t, () => { const n = max(2, Math.round(l / 3.5)); m.box(l, 1.5, 0.5, 0, -1.5, -0.25, old); m.arcade(n, l / n, h, 0.5, 0, 0, -0.5, old, { w: 1.6, spring: 1.9, rise: 0.75, kind: "round" }); m.box(l + 0.2, 0.22, 0.7, 0, h - 1.0, -0.2, trim).box(l + 0.1, 0.16, 0.62, 0, h, -0.25, trim); });
}
WINGS();
function WINGS() {
  range(-77.9, -W - 0.2, -22.6, -7.9, 4.9);
  range(W + 0.2, 49.6, -19.6, -9.4, 4.9);
  // End pavilion with a four-column pedimented front to the garden.
  const x0 = 49.7, x1 = 66.1, z0 = -23.2, z1 = -5.6, x = (x0 + x1) / 2, w = x1 - x0, d = z1 - z0;
  channels(w, d, x, (z0 + z1) / 2, 3.2, old); m.box(w - 1.2, 5.6, d - 4.4, x, 3.2, (z0 + z1) / 2 + 1.7, old).box(w - 0.6, 0.35, d - 0.6, x, 8.8, (z0 + z1) / 2, trim).box(w - 0.9, 0.2, d - 0.9, x, 9.15, (z0 + z1) / 2, roof);
  for (let i = 0; i < 4; i++) m.cyl(0.36, 0.31, 5.2, x - 5.4 + i * 3.6, 3.3, z0 + 0.9, white, 14).box(0.95, 0.24, 0.95, x - 5.4 + i * 3.6, 3.2, z0 + 0.9, trim).box(0.9, 0.24, 0.9, x - 5.4 + i * 3.6, 8.5, z0 + 0.9, trim);
  m.at(x, 0, z0, PI, () => { for (const u of [-3.6, 0, 3.6]) m.box(1.3, 3, 0.1, u, 3.2, -3.55, shutter); m.panel([[-6.6, 0], [6.6, 0], [0, 2.5]], [], 5, 0, 9.15, -5, white); side((s) => m.add(new T.BoxGeometry(hypot(6.9, 2.6), 0.24, 5.4).rotateZ(-s * Math.atan2(2.5, 6.6)).translate(s * 3.4, 10.5, -2.4), trim)); });
  for (const s of [-1, 1]) for (const u of [-4, 0, 4]) m.box(0.08, 2.2, 1.3, x + s * (w / 2 - 0.58), 4.4, (z0 + z1) / 2 + 1.7 + u, shutter);
  m.at(x, 0, z0, PI, () => m.steps(4.8, 8, 0.4, 0.5, 0, 0, 0, step));
}
await m.finish({ edge: 5, reach: 8, rays: 24 });
