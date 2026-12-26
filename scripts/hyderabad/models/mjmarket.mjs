// Moazzam Jahi Market, 1933 to 1935: rock-faced granite ranges around a round court, two arms that end in domed
// gateways, a stepped front on the crossroads and a tall octagonal clock tower. Plan from the mapped outline,
// averaged about its axis. Heights scaled from photographs against the 9.7 m wide front gateway.
import { Model, PI, abs, arch, cos, dark, dome, hypot, mat, sin } from "./kit.mjs";
import { clock } from "./deccan.mjs";
const stone = mat(0xa08c78, "masonry", 0.42), dress = mat(0xb19c87, "ashlar", 0.3), ring = mat(0x9b8170, "ashlar", 0.35), slab = mat(0x93836f, "concrete", 0.5), roof = mat(0xa89c8a, "concrete", 0.6), shell = mat(0xeadfcf, "plaster", 0.38), petal = mat(0xf3eadc, "plaster", 0.25), inner = mat(0x8d7c69, "stucco", 0.4), floor = mat(0xb3a899, "paving", 0.35), frame = mat(0x5c6a56, "smooth", 0, 0.6), iron = mat(0x1f1d1b, "smooth", 0, 0.5, 0.4), brass = mat(0xb98e3e, "smooth", 0, 0.4, 0.7), wood = mat(0x75543a, "smooth", 0, 0.6);
const m = new Model("mjmarket"), E = 5.6, side = (fn) => [-1, 1].forEach(fn);

/** Visit the faces of an open wall line. The outside lies to the right hand when walking from the first point on. */
const run = (pts, fn) => pts.slice(1).forEach((b, i) => { const a = pts[i], l = hypot(b[0] - a[0], b[1] - a[1]); m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => fn(l, i)); });
const flip = (pts) => pts.map(([x, z]) => [-x, z]).reverse();
/** Round-headed battlements on two courses of stone. */
function parapet(l, y, h = 1.35, z = 0) {
  m.box(l, h * 0.5, 0.42, 0, y, z - 0.21, stone);
  const n = Math.max(2, Math.round(l / 0.86)), w = (l / n) * 0.34, k = h * 0.5;
  m.row(n, l / n, (x) => m.panel([[-w, 0], [w, 0], [w, k * 0.55], [w * 0.8, k * 0.82], [w * 0.4, k * 0.97], [-w * 0.4, k * 0.97], [-w * 0.8, k * 0.82], [-w, k * 0.55]], [], 0.36, x, y + h * 0.5, z - 0.39, stone));
}
/** Sloping stone eave on paired brackets. */
function eave(l, y, out = 1, step = 1.5) {
  m.corbels(l * 0.98, step, 0.62, out * 0.66, 0, y - 0.62, 0, dress, 0.24);
  m.at(l / 2, y, 0, -PI / 2, () => m.panel([[-0.02, 0.2], [-0.02, 0], [out, -0.2], [out, -0.08]], [], l, 0, 0, 0, slab));
}
/** Pointed fanlight over a door, with interlaced glazing bars. */
function light(w, s, r, x, y, z, door) {
  m.panel(arch(w, s, r, "pointed", 7), [], 0.05, x, y, z, dark);
  if (door) m.box(w * 0.98, s, 0.08, x, y, z + 0.04, wood).box(0.05, s, 0.04, x, y, z + 0.11, dark);
  m.box(w, 0.12, 0.1, x, y + s - 0.06, z + 0.05, frame);
  for (const k of [-0.25, 0, 0.25]) m.box(0.06, r * (k ? 0.72 : 0.95), 0.06, x + k * w, y + s, z + 0.06, frame);
  m.ribbon(arch(w * 0.52, 0.01, r * 0.58, "pointed", 5), 0.06, 0.06, x, y + s, z + 0.06, frame);
}
/** Arched bays of the low ranges. `open` bays show the shaded verandah and the shop behind it. */
function low(l, { step = 3.1, open = true, w = 0.66, top = E, tail = true } = {}) {
  const n = Math.max(1, Math.round(l / step)), bay = l / n, a = bay * w, s = 2.5, r = Math.min(a * 0.62, 1.45), holes = [];
  m.row(n, bay, (x) => holes.push(arch(a, s, r, "pointed", 7).map(([p, q]) => [p + x, q + 0.02])));
  m.panel([[-l / 2, 0], [l / 2, 0], [l / 2, top], [-l / 2, top]], holes, 0.55, 0, 0, -0.55, stone);
  m.row(n, bay, (x) => { m.ribbon(arch(a * 1.2, s, r * 1.2, "pointed", 7), 0.42, 0.05, x, 0.02, 0, ring); if (!open) light(a, s, r, x, 0.02, -0.4, true); });
  if (open) { m.box(l * 0.94, 4.4, 0.08, 0, 0, -2.6, inner); m.row(n, bay, (x) => m.box(a * 0.8, 2.6, 0.06, x, 0, -2.5, dark)); }
  side((k) => m.box(0.55, top, 0.14, k * (l / 2 - 0.24), 0, 0, dress));
  if (tail) { eave(l, top); parapet(l, top + 0.12); }
}
const back = (l, top = E) => { m.box(l, top, 0.5, 0, 0, -0.25, stone); eave(l, top, 0.7, 3); parapet(l, top + 0.12); };

/** Octagon capped by a stone eave, petal belt, ribbed crown and spike. Drawn for a dome 8.9 m across, then scaled. */
function cap(big) {
  const seg = big ? 48 : 20, n = big ? 30 : 14;
  m.turn([[4.55, -1.5], [5.0, -1.1], [6.55, -0.62], [6.6, -0.4], [4.7, 0.12]], slab, { seg: 8, crisp: true });
  m.ring(8, () => m.row(big ? 3 : 2, big ? 1.35 : 1.8, (x) => m.at(x, -1.75, 4.28, -PI / 2, () => m.panel([[0, 0], [0.5, 0.1], [1.45, 0.62], [1.45, 0.9], [0, 1.2]], [], 0.36, 0, 0, -0.18, dress))));
  m.cyl(4.75, 4.6, 0.55, 0, 0, 0, petal, 8).turn([[4.6, 0.5], [4.72, 0.62], [4.6, 0.8], [4.3, 0.95]], petal, { seg });
  m.turn([[4.3, 0.9], [4.42, 2.2], [4.48, 3.2], [4.4, 4.2], [4.12, 5.2], [3.62, 6.1], [2.9, 6.95], [2.05, 7.6], [1.3, 8.0]], shell, { seg });
  // Two rows of looped petals.
  const leaf = (w, h) => [[-w * 0.32, 0], [w * 0.32, 0], [w / 2, h * 0.45], [w * 0.36, h * 0.82], [0, h], [-w * 0.36, h * 0.82], [-w / 2, h * 0.45]];
  const w = (2 * PI * 4.4) / n;
  m.ring(n, () => { m.panel(leaf(w * 0.96, 1.25), big ? [leaf(w * 0.5, 0.75).map(([a, b]) => [a, b + 0.2])] : [], 0.16, 0, 0.95, 4.32, petal); if (big) m.panel(leaf(w * 0.8, 0.9), [leaf(w * 0.4, 0.5).map(([a, b]) => [a, b + 0.18])], 0.14, 0, 1.85, 4.36, petal); });
  m.turn([[2.35, 7.32], [2.3, 7.5], [1.75, 7.95], [1.05, 8.5], [0.5, 9.1], [0.32, 9.35]], petal, { flutes: big ? 14 : 8, depth: 0.14 });
  m.turn([[0.3, 9.3], [0.46, 9.55], [0.44, 9.8], [0.18, 10.1], [0.32, 10.4], [0.15, 10.75], [0.22, 11.0], [0.09, 11.3], [0.02, 12.6]], big ? brass : slab, { seg: 8 });
}
/** Open lantern: eight piers with pointed openings between them. */
function lantern(r, h, y, { w = 0.42, sill = 0.16, thick = 0.5 } = {}) {
  const a = r * cos(PI / 8), f = 2 * r * sin(PI / 8);
  m.ring(8, () => m.panel([[-f / 2, 0], [f / 2, 0], [f / 2, h], [-f / 2, h]], [arch(f * w, h * 0.42, f * w * 0.62, "pointed", 6).map(([p, q]) => [p, q + h * sill])], thick, 0, y, a - thick, stone));
  m.ring(8, () => m.box(f * 0.15, h, f * 0.12, 0, y, r * 0.985, dress), PI / 8);
}

// Round court: twenty-four bays facing in, nine a side facing out, flat roof between.
const polar = (r, a) => [r * sin(a), r * cos(a)], deg = PI / 180, R0 = 18, R1 = 31;
const arc = (r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => polar(r, (a + ((b - a) * i) / n) * deg));
const inside = arc(R0, 117, -117, 24), outside = arc(R1, 30, 84, 9);
run(inside, (l) => low(l, { step: l }));
run(outside, (l) => low(l, { step: l })); run(flip(outside), (l) => low(l, { step: l }));
m.slab([...arc(R0 + 0.4, 117, -117, 36), ...arc(R1 - 0.4, -86, 86, 36)], [], E - 0.1, 0.24, roof);
// Arms and the gateways at their ends.
const arm = [[30.9, 3.2], [41, 2.8], [49.6, 9.6], [55.2, 1.2], [56, -2.4]], north = [[56, -8.2], [55, -12.6], [46.3, -19.6], [40.6, -10.8], [17, -9]];
side((s) => {
  const at = (p) => (s > 0 ? p : flip(p));
  // Walk anticlockwise on the right hand side, mirrored on the left.
  run(at(arm), (l) => low(l, { step: 3.4 })); run(at(north), (l) => low(l, { step: 3.4 }));
  m.slab([[17, -8.6], ...[...north].reverse().slice(1).map(([x, z]) => [x - 0.4, z + 0.2]), ...[...arm].reverse().map(([x, z]) => [x - 0.4, z - 0.2]), [28, 3]].map(([x, z]) => [s * x, z]), [], E - 0.1, 0.24, roof);
  m.at(s * 57.1, 0, -5.3, (s * PI) / 2, () => {
    const W = 5.8, H = 7;
    m.panel([[-W / 2, 0], ...arch(2.9, 3.5, 1.85, "pointed", 9), [W / 2, 0], [W / 2, H], [-W / 2, H]], [], 0.7, 0, 0, -0.75, stone).ribbon(arch(3.5, 3.5, 2.2, "pointed", 9), 0.62, 0.06, 0, 0, -0.05, ring);
    side((k) => { m.box(1.05, H, 0.5, k * 2.4, 0, -0.1, stone); for (const y of [0.5, 1.6, 2.7, 3.8, 4.9, 6]) m.box(1.09, 0.5, 0.54, k * 2.4, y, -0.1, dress); m.at(k * W / 2, 0, -3.4, (k * PI) / 2, () => { m.box(6.6, H, 0.4, 0, 0, -0.2, stone); eave(6.6, H, 0.95, 1.6); parapet(6.6, H + 0.12, 1.4); }); });
    m.box(2.9, 5.4, 0.1, 0, 0, -3.2, dark).box(W - 0.5, 0.3, 6.6, 0, H - 0.1, -3.4, roof).at(0, 0, -6.7, PI, () => { m.box(W, H, 0.4, 0, 0, -0.2, stone); eave(W, H, 0.95, 1.6); parapet(W, H + 0.12, 1.4); });
    m.at(0, 0, 0.15, 0, () => { eave(W, H, 1, 1.45); parapet(W, H + 0.12, 1.4); });
    m.at(0, 0, -3.5, 0, () => { m.cyl(2, 2, 0.6, 0, H, 0, stone, 8); lantern(2, 3.1, H + 0.6, { w: 0.5, sill: 0.2, thick: 0.35 }); m.cyl(1.2, 1.2, 3.1, 0, H + 0.6, 0, inner, 8); m.at(0, H + 4.45, 0, 0, () => cap(false), 0.432); });
  });
});

// North crescent, after the aerial picture: a range 11 m deep on the axis that thins into two curled wings. Behind it runs a
// sunken service lane, held by a curved wall with small stores at its ends, and the bank with old trees.
const mouth = [[-12.4, -12.8], ...[-9, -5.4, -1.8].map((x) => [x, -Math.sqrt(17.4 ** 2 - x * x)])], wing = [[-31, -20.6], [-29.6, -16.6], [-26, -14.2], [-21.4, -13.6], [-16.6, -15.2]], rear = [[27.4, -23.4], [23.6, -20.8], [19, -20], [13.6, -21.6], [7, -24.2], [0, -25.2], [-7, -24.2], [-13.6, -21.6], [-19, -20], [-23.6, -20.8], [-27.4, -23.4]];
for (const f of [(q) => q, flip]) { run(f(wing), (l) => low(l, { step: 3.1, open: false })); run(f([[-16.6, -15.2], [-12.4, -12.8]]), (l) => low(l, { step: 5, open: false, w: 0.4 })); run(f(mouth), (l) => low(l, { step: l, open: false })); }
run([[31, -20.6], [27.4, -23.4]], (l) => back(l)); run(rear, (l) => back(l)); run([[-27.4, -23.4], [-31, -20.6]], (l) => back(l));
{ const front = [...wing, ...mouth, ...flip(mouth), ...flip(wing)]; m.slab([...front.map(([x, z]) => [x, z - 0.3]), ...rear.map(([x, z]) => [x * 0.99, z + 0.3])], [], E - 0.1, 0.24, roof); }
const bank = Array.from({ length: 17 }, (_, i) => { const x = -36 + i * 4.5; return [x, -30.6 + 0.0072 * x * x]; });
run([...bank].reverse(), (l) => { m.box(l + 0.1, 3.4, 0.45, 0, -0.6, -0.2, stone).box(l + 0.1, 0.16, 0.6, 0, 2.8, -0.2, slab); }); m.slab([...bank.map(([x, z]) => [x * 0.985, z + 0.4]), ...rear.map(([x, z]) => [x, z - 0.5])], [], 0, 0.05, slab);
for (const [x, z, w, d, t] of [[-33.6, -26, 7.6, 5, 0.42], [-41.4, -20.4, 8, 5.6, 0.62], [24, -30.4, 7, 5, -0.36], [32.6, -26.8, 9.4, 5.4, -0.44]]) m.at(x, 0, z, t, () => { m.box(w, 3.7, d, 0, -0.4, 0, stone).box(w - 0.6, 0.2, d - 0.6, 0, 3.32, 0, roof); for (const k of [0, 1]) m.at(0, 0, 0, k * PI, () => { m.box(w + 0.3, 0.14, 0.5, 0, 3.3, d / 2 - 0.1, slab); for (const u of [-w / 4, w / 4]) m.box(1.4, 2, 0.05, u, 0, d / 2, dark); }); });
/** Taller gate bay on an axis of the court, facing +Z. */
const gate = (D) => { const W = 5.6, H = 7; m.panel([[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]], [arch(3, 3, 2.3, "pointed", 9).map(([a, b]) => [a, b + 0.02])], 0.7, 0, 0, -0.7, stone).ribbon(arch(3.6, 3, 2.65, "pointed", 9), 0.62, 0.06, 0, 0, 0, ring); light(3, 3, 2.3, 0, 0.02, -0.5, true); side((k) => { m.box(0.95, H, 0.3, k * 2.4, 0, 0, dress); m.at(k * W / 2, 0, -D / 2, (k * PI) / 2, () => { m.box(D, H, 0.4, 0, 0, -0.2, stone); eave(D, H, 0.9, 1.6); parapet(D, H + 0.12, 1.4); }); }); m.box(W - 0.4, 0.3, D, 0, H - 0.1, -D / 2, roof).at(0, 0, -D, PI, () => { m.box(W, H, 0.4, 0, 0, -0.2, stone); parapet(W, H + 0.12, 1.4); }); m.at(0, 0, 0.1, 0, () => { eave(W, H, 1, 1.45); parapet(W, H + 0.12, 1.4); }); };
m.at(0, 0, -16.7, 0, () => gate(6)); m.at(0, 0, 17.5, PI, () => gate(5)); side((s) => m.at(s * 17.5, 0, -0.4, (-s * PI) / 2, () => gate(5)));
// Tables and red chairs of the ice cream shops in the south of the court.
{ const seat = mat(0xa8322c, "smooth", 0.1, 0.6), top = mat(0xd9d4c8, "smooth", 0.1, 0.5); for (let i = 0; i < 26; i++) { const a = (-70 + (i % 13) * 11.6) * deg, r = i < 13 ? 14.2 : 11; if (abs(a) < 0.16) continue; const x = r * sin(a), z = r * cos(a); m.at(x, 0.08, z, a, () => { m.cyl(0.05, 0.05, 0.7, 0, 0, 0, iron, 6).box(0.85, 0.05, 0.85, 0, 0.7, 0, top); for (let k = 0; k < 4; k++) m.at(0, 0, 0, (k * PI) / 2 + 0.3, () => m.box(0.42, 0.06, 0.42, 0, 0.42, 0.78, seat).box(0.42, 0.42, 0.05, 0, 0.46, 0.98, seat).box(0.36, 0.42, 0.05, 0, 0, 0.92, seat)); }); } }

// Neck and stepped front on the crossroads. Each step turns towards the side street, then returns.
const A = [5.4, 58], B = [18.3, 46.9], L = hypot(A[0] - B[0], A[1] - B[1]), u = [(A[0] - B[0]) / L, (A[1] - B[1]) / L], o = [-u[1] * -1, u[0] * -1], teeth = [];
for (let i = 0; i < 3; i++) { const p = [B[0] + (u[0] * i * L) / 3, B[1] + (u[1] * i * L) / 3]; teeth.push(p, [p[0] + (u[0] * L) / 3 * 0.92 + o[0] * 1.5, p[1] + (u[1] * L) / 3 * 0.92 + o[1] * 1.5]); } teeth.push(A);
/** Shop front: a glazed door between two lancets. */
const shop = (l) => { if (l < 2.6) { m.box(l, E, 0.5, 0, 0, -0.25, stone); eave(l, E); parapet(l, E + 0.12); return; } low(l, { step: l, open: false, w: 0.36 }); side((k) => { for (const x of [0.27, 0.44]) m.box(0.3, E - 0.5, 0.16, k * l * x, 0, 0, dress); m.panel(arch(0.5, 1.6, 0.45, "pointed", 5), [], 0.04, k * l * 0.355, 2.1, 0.01, dark).ribbon(arch(0.66, 1.6, 0.55, "pointed", 5), 0.12, 0.08, k * l * 0.355, 2.1, 0, dress); }); m.box(l, 0.55, 0.2, 0, 0, 0.05, dress); };
const flank = [...teeth].reverse(), hip = [[18.3, 46.9], [10.3, 40], [10.3, 29.2]];
side((s) => {
  run(s > 0 ? flank : flip(flank), shop); run(s > 0 ? hip : flip(hip), (l) => low(l, { step: 3.6, open: false, w: 0.5 }));
});
m.slab([[-10, 28], ...flip(hip).slice(1, 2), ...flip(flank).map(([x, z]) => [x * 0.98, z - 0.3]), ...flank.map(([x, z]) => [x * 0.98, z - 0.3]), [10, 40], [10, 28]], [], E - 0.1, 0.24, roof);
// Upper storey around the tower.
const U = 8.9, upper = [[-3.2, 25.6], [-8, 28], [-10.2, 32.6], [-10.2, 48.2], [-5.4, 54]];
const crown = [...upper, ...flip(upper)];
run(upper, (l) => tier(l)); run(flip(upper), (l) => tier(l)); run([[3.2, 25.6], [-3.2, 25.6]], (l) => tier(l));
function tier(l) {
  m.box(l, U, 0.5, 0, 0, -0.25, stone); const n = Math.max(1, Math.round(l / 2.6));
  m.row(n, l / n, (x) => { m.ribbon([[-0.8, 0], [-0.8, 2], [0.8, 2], [0.8, 0]], 0.14, 0.07, x, 6.05, 0, dress); m.panel(arch(0.75, 0.75, 0.5, "pointed", 5), [], 0.04, x, 6.3, 0.01, dark); });
  eave(l, U, 1.05); parapet(l, U + 0.12, 1.5);
}
m.slab(crown.map(([x, z]) => [x * 0.98, 40 + (z - 40) * 0.98]), [], U - 0.1, 0.25, roof);
// Front gateway: two buttresses, deep pointed arch, peacock gates and a kiosk on each corner.
m.at(0, 0, 59.4, 0, () => {
  const W = 10.2, H = 9.2;
  m.panel([[-W / 2, 0], ...arch(4.4, 3.9, 2.5, "pointed", 12), [W / 2, 0], [W / 2, H], [-W / 2, H]], [], 0.9, 0, 0, -1.6, stone).ribbon(arch(5.3, 3.9, 3.05, "pointed", 12), 0.85, 0.06, 0, 0, -0.7, ring);
  m.ribbon([[-2.95, 0.1], [-2.95, 7.7], [2.95, 7.7], [2.95, 0.1]], 0.3, 0.16, 0, 0, -0.7, dress);
  side((k) => { m.box(1.9, H, 1.1, k * 4.15, 0, -0.55, stone); for (let y = 0.4; y < H - 0.6; y += 1.05) m.box(1.94, 0.52, 1.14, k * 4.15, y, -0.55, dress); m.at(k * W / 2, 0, -3.4, (k * PI) / 2, () => { m.box(6.6, H, 0.4, 0, 0, -0.2, stone); eave(6.6, H, 1, 1.6); parapet(6.6, H + 0.12, 1.6); }); });
  m.panel(arch(4.4, 3.9, 2.5, "pointed", 12), [], 0.08, 0, 0, -2.4, dark).box(4.5, 0.3, 0.3, 0, 3.5, -2.2, slab);
  for (const y of [1.7, 4.1]) { for (let i = 0; i <= 12; i++) { const a = (i / 12 - 0.5) * PI * 1.05; m.rod([sin(a) * 0.35, y + cos(a) * 0.35, -2.24], [sin(a) * 1.35, y + cos(a) * 1.35, -2.24], 0.035, brass, 4); m.ball(0.11, sin(a) * 1.45, y + cos(a) * 1.45, -2.24, brass, 1, 6); } m.ball(0.24, 0, y + 0.1, -2.24, brass, 1.3, 8); }
  m.jali(4.3, 3.4, 0, 0.05, -2.28, iron, 0.36, 0.045, 0.05);
  m.box(W - 0.6, 0.3, 6.4, 0, H - 0.1, -3.6, roof).at(0, 0, 0.05, 0, () => { eave(W, H, 1.15, 1.7); parapet(W, H + 0.12, 1.6); });
  side((k) => m.at(k * 4.25, H, -0.95, 0, () => { m.box(1.75, 3.1, 1.75, 0, 0, 0, stone).box(1.9, 0.18, 1.9, 0, 2.2, 0, dress).cyl(0.86, 0.86, 0.4, 0, 3.1, 0, stone, 8); lantern(0.84, 1.45, 3.4, { w: 0.56, sill: 0.06, thick: 0.16 }); m.cyl(0.4, 0.4, 1.4, 0, 3.4, 0, dark, 8); m.at(0, 5.05, 0, 0, () => cap(false), 0.185); }));
});

// Clock tower: slits, four clocks, bell openings and the great dome.
m.at(0, 0, 43, 0, () => {
  const r = 4.72, a = r * cos(PI / 8), f = 2 * r * sin(PI / 8), T = 27.4;
  m.cyl(r, r, 12.4 + U, 0, 0, 0, stone, 8);
  m.cyl(2.6, 2.6, T - 20, 0, 20, 0, inner, 8); lantern(r, T - 21.2, 21.2, { w: 0.44, sill: 0.06, thick: 0.7 });
  m.ring(8, (i) => {
    m.box(0.52, 5.6, 0.05, 0, 12, a - 0.01, dark); side((k) => m.box(0.16, 6, 0.1, k * 0.4, 11.8, a, dress)); m.box(0.96, 0.2, 0.12, 0, 11.6, a, dress).box(0.96, 0.3, 0.12, 0, 17.7, a, dress);
    m.box(f * 0.84, 0.28, 0.22, 0, 18.4, a, dress).box(f * 0.84, 0.28, 0.26, 0, 21.1, a, dress).ribbon(arch(1.95, 2.6, 1.15, "pointed", 8), 0.3, 0.08, 0, 21.55, a, ring);
    if (i % 2 === 0) clock(m, 0.88, 0, 19.85, a + 0.02);
    // Rebated corner strips.
    side((k) => m.box(0.62, T, 0.2, k * (f / 2 - 0.3), 0, a - 0.03, stone));
  });
  m.ring(8, () => { for (let y = 11; y < T - 0.7; y += 0.86) m.box(0.72, 0.43, 0.34, 0, y, r * 0.965, dress); }, PI / 8);
  m.cyl(r, r, 0.6, 0, T - 0.4, 0, stone, 8); m.at(0, T + 1.1, 0, 0, () => cap(true));
});

// Paved court with the flag mast put up in the 2020 restoration.
m.slab(arc(R0 + 0.2, 0, 360, 48).slice(0, -1), [], 0, 0.08, floor); m.cyl(2.6, 2.6, 0.45, 0, 0.05, 0, dress, 24).cyl(1.7, 1.7, 0.4, 0, 0.5, 0, dress, 24).cyl(0.16, 0.07, 26, 0, 0.8, 0, mat(0xd9d9d6, "smooth", 0, 0.4, 0.5), 10).ball(0.18, 0, 26.9, 0, brass, 1, 8);
[[0xe58a2f, 0], [0xf1efe8, 1], [0x2f7d3b, 2]].forEach(([c, i]) => { const p = []; for (let k = 0; k <= 10; k++) p.push([k * 0.54, 0.22 * sin(k * 0.9)]); m.slab([...p, ...[...p].reverse().map(([x, z]) => [x, z - 0.03])], [], 26.2 - (i + 1) * 1.15, 1.15, mat(c, "smooth", 0, 0.8)); });
// Granite piers and iron railing along both side streets.
side((s) => m.at((s * (50.2 + 20)) / 2, 0, (12.6 + 47.4) / 2, s * Math.atan2(34.8, 30.2), () => { const l = 44; m.box(l, 0.35, 0.4, 0, 0, 0, dress); m.row(12, l / 11, (x) => m.box(0.75, 1.55, 0.75, x, 0, 0, dress).box(0.9, 0.14, 0.9, x, 1.55, 0, slab)); m.row(11, l / 11, (x) => { m.box(3.2, 0.07, 0.07, x, 1.28, 0, iron).box(3.2, 0.06, 0.06, x, 0.98, 0, iron).box(3.2, 0.06, 0.06, x, 0.42, 0, iron); m.row(11, 0.29, (v) => m.box(0.05, 0.92, 0.05, x + v, 0.4, 0, iron)); }); }));
await m.finish({ edge: 5, reach: 7, rays: 24 });
