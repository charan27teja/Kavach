// Telangana High Court (Vincent Esch, 1915–19). The great arch faces NORTH to the Musi.
// Length 362.5 ft, depth 154 ft and the 58 ft arch are published. Everything else was measured from seven photographs solved together.
// Heights below are above the court floor, which stands 2.9 m over the garden.
import { Model, PI, arch, cos, dark, gold, hypot, mat } from "./kit.mjs";
import { portal, rosette } from "./deccan.mjs";
import { leafLight, pot } from "./musi-kit.mjs";
import { BufferGeometry, Float32BufferAttribute } from "three";
const stone = mat(0xb7a699, "ashlar", 0.4), trim = mat(0xc0b1a3, "ashlar", 0.35), sand = mat(0xa04a3c, "stucco", 0.3), crimson = mat(0xb04a45, "stucco", 0.55), white = mat(0xdad5ca, "stucco", 0.35), roof = mat(0x9c9288, "concrete", 0.7), inner = mat(0x8c7f75, "ashlar", 0.5), blind = mat(0x2c6450, "smooth", 0, 0.9), step = mat(0xbdb1a3, "ashlar", 0.5), rust = mat(0x7a5134, "concrete", 0.6);
const { tan } = Math, m = new Model("highcourt"), k8 = 1 / cos(PI / 8), FLOOR = 2.9;
m.top.setPosition(0, FLOOR, 0); // heights are measured from the court floor
/** Sweep a moulding round a plan ring with mitred corners. `skip` leaves out walls by index. */
const sweep = (ring, profile, material, skip = []) => {
  const n = ring.length, dir = ring.map((p, i) => { const q = ring[(i + 1) % n], l = hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
  const at = (i, o, y) => { const a = dir[(i + n - 1) % n], b = dir[i % n], na = [-a[1], a[0]], nb = [-b[1], b[0]], k = o / (1 + na[0] * nb[0] + na[1] * nb[1]); return [ring[i % n][0] + (na[0] + nb[0]) * k, y, ring[i % n][1] + (na[1] + nb[1]) * k]; };
  for (let i = 0; i < n; i++) if (!skip.includes(i)) for (let j = 0; j < profile.length - 1; j++) {
    const [o0, y0] = profile[j], [o1, y1] = profile[j + 1], A = at(i, o0, y0), B = at(i + 1, o0, y0), C = at(i, o1, y1), D = at(i + 1, o1, y1);
    m.add(quad(A, B, C, D), material);
  }
};
const quad = (a, b, c, d) => { const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute([...a, ...b, ...c, ...c, ...b, ...d], 3)); g.computeVertexNormals(); return g; };
const oct = (profile, material, y = 0) => m.at(0, y, 0, PI / 8, () => m.turn(profile.map(([r, h]) => [r * k8, h]), material, { seg: 8 }));
/** Crimson dome with a flared white lotus cap, white petals at its foot and a spike of stacked bulbs. R is the widest radius. */
const bulb = (R, y, tip, fine = 0) => m.at(0, y, 0, 0, () => {
  m.turn([[0.965, 0], [0.99, 0.16], [1, 0.35], [0.985, 0.55], [0.93, 0.74], [0.82, 0.92], [0.68, 1.07], [0.5, 1.2], [0.3, 1.3]].map(([r, h]) => [r * R, h * R]), crimson, { seg: fine ? 48 : 20 });
  m.turn([[0.5, 1.17], [0.56, 1.165], [0.55, 1.2], [0.43, 1.28], [0.3, 1.39], [0.18, 1.52], [0.09, 1.67], [0.035, 1.8]].map(([r, h]) => [r * R, h * R]), white, fine ? { flutes: fine, depth: 0.08 } : { seg: 14 });
  m.turn([[0.9, -0.2], [0.93, -0.19], [0.95, -0.08], [1.02, 0.03], [0.99, 0.07], [0.95, 0.05]].map(([r, h]) => [r * R, h * R]), white, fine ? { flutes: fine * 2, depth: 0.05 } : { seg: 20 });
  const p = [[0.24, 0]], w = [1, 0.9, 0.74, 0.62, 0.5]; w.forEach((r, i) => { const a = 0.04 + i * 0.15; p.push([r * 0.22, a], [r, a + 0.045], [r, a + 0.075], [r * 0.22, a + 0.12]); });
  m.turn([...p, [0.1, 0.84], [0.02, 1]].map(([r, h]) => [r * tip * (fine ? 0.062 : 0.075), h * tip + 1.78 * R]), white, { seg: 8 });
});
/** Octagonal turret: plain shaft, shelf, open stage of slender piers, eave and a small dome. Total height to the dome top is about shaft + 5.3 r + open. */
const turret = (r, shaft, open, { tip = r, below = null } = {}) => {
  m.cyl(r * k8, r * k8 * 0.98, shaft, 0, 0, 0, stone, 8);
  oct([[r, -0.28], [r * 1.34, -0.1], [r * 1.36, 0], [r, 0.06]], trim, shaft);
  if (below) below();
  const w = 2 * r * 0.94 * tan(PI / 8), a = arch(w * 0.62, open * 0.62, w * 0.5, "pointed", 4).map(([x, y]) => [x, y + open * 0.12]);
  m.ring(8, () => m.panel([[-w / 2, 0], [w / 2, 0], [w / 2, open], [-w / 2, open]], [a], r * 0.16, 0, shaft, r * 0.78, stone));
  oct([[r * 0.5, 0], [r, 0], [r * 1.38, -0.12 * r], [r * 1.42, -0.02], [r * 1.02, 0.14 * r], [r * 0.98, r * 0.5], [r, r * 0.55]], trim, shaft + open);
  bulb(r * 1.0, shaft + open + r * 0.68, tip);
};
/** Drum with four corner turrets. `d` is the turret offset from the middle. */
const cluster = (R, d, base, drum, tr, tShaft, tOpen, tip) => {
  const y = base;
  m.cyl(R * 0.96, R * 0.96, drum, 0, y, 0, stone, 32);
  m.turn([[R * 0.96, -0.5], [R * 1.16, -0.32], [R * 1.17, -0.22], [R * 0.98, 0], [R * 0.98, 0.3], [R * 1.03, 0.36], [R * 1.03, 0.5], [R * 0.9, 0.52]].map(([r, h]) => [r, h]), trim, { seg: 32, y: y + drum - 0.62 });
  m.ring(4, () => { const w = R * 0.62, h = drum - 1.5; m.panel(arch(w, h * 0.62, w * 0.55, "pointed", 6), [], 0.1, 0, y + 0.25, R * 0.95, sand).panel(arch(w * 0.74, h * 0.6, w * 0.4, "pointed", 6), [], 0.06, 0, y + 0.3, R * 0.95 + 0.08, dark).jali(w * 0.7, h * 0.72, 0, y + 0.3, R * 0.95 + 0.17, sand, w * 0.18, 0.05, 0.05); });
  for (const [x, z] of [[d, d], [-d, d], [d, -d], [-d, -d]]) m.at(x, y, z, 0, () => turret(tr, tShaft, tOpen, { tip: tip * 0.34 }));
  m.at(0, y + drum + R * 0.16, 0, 0, () => bulb(R, 0, tip, 14));
};
/** Round-headed battlements with sunk linking wall, along X. */
const teeth = (l, step, h, x, y, z) => { const n = Math.max(1, Math.round(l / step)), w = (l / n) * 0.72; m.box(l, h * 0.3, 0.34, x, y, z, stone); m.row(n, l / n, (u) => m.panel([[-w * 0.36, 0], [w * 0.36, 0], [w * 0.5, h * 0.24], [w * 0.5, h * 0.44], [w * 0.32, h * 0.64], [0, h * 0.74], [-w * 0.32, h * 0.64], [-w * 0.5, h * 0.44], [-w * 0.5, h * 0.24]], [], 0.3, x + u, y + h * 0.28, z - 0.15, stone)); };
/** Red latticed box window on brackets. */
const jharokha = (x, y, w, h, out = 0.75) => m.at(x, y, 0, 0, () => {
  m.box(w, 0.85, out, 0, 0, out / 2, sand).box(w + 0.16, 0.12, out + 0.1, 0, 0.8, out / 2, trim).box(w * 0.92, h - 1.5, out * 0.8, 0, 0.9, out * 0.4, dark);
  m.row(4, w * 0.3, (u) => m.box(0.1, h - 1.5, 0.1, u, 0.9, out - 0.1, sand)); m.row(3, w * 0.3, (u) => m.panel(arch(w * 0.24, 0.42, 0.18, "pointed", 3).map(([a, b]) => [a, b + 0.2]), [], 0.03, u, 0, out, trim));
  m.box(w, h * 0.16, out, 0, h - 0.62, out / 2, sand); m.add(quad([-w / 2 - 0.25, h - 0.1, out + 0.35], [w / 2 + 0.25, h - 0.1, out + 0.35], [-w / 2 - 0.1, h + 0.3, 0], [w / 2 + 0.1, h + 0.3, 0]), sand).box(w + 0.5, 0.07, out + 0.35, 0, h - 0.17, (out + 0.35) / 2, sand);
  m.row(3, w * 0.4, (u) => m.box(0.18, 0.45, out * 0.6, u, -0.45, out * 0.3, sand));
});
/** Carved red panel sunk in a plain frame. */
const carved = (w, h, x, y, z) => { m.box(w, h, 0.05, x, y, z, sand); m.ribbon([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h], [-w / 2, 0]], 0.1, 0.09, x, y, z, trim); };
const frame = (w, h, x, y, z = 0) => m.ribbon([[-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0]], 0.13, 0.07, x, y, z, trim);
const EAVE = [[0, 12.62], [0.12, 12.62], [1.5, 12.68], [1.52, 12.8], [0, 13.45], [0.1, 13.5], [0.1, 13.72], [0, 13.75]], STRING = [[0, 5.38], [0.16, 5.44], [0.16, 5.6], [0, 5.66], [0, 6.36], [0.2, 6.44], [0.2, 6.6], [0, 6.66]];
/** A wall of the wings: ground arches, balustraded loggia over. ops: [x, kind, width]. */
const wall = (l, ops, { base = 0, solid = 0, small = false } = {}) => {
  const low = [], high = [];
  for (const [x, kind, w] of ops) {
    const shift = (y) => ([a, b]) => [a + x, b + y];
    if (kind === "arch") { low.push(arch(w, 3.05, w * 0.66, "pointed", 6).map(shift(0.02))); high.push(arch(w, 2.9, w * 0.66, "pointed", 6).map(shift(6.72))); }
    if (kind === "window") { low.push([[x - w / 2, 0.9], [x + w / 2, 0.9], [x + w / 2, 4], [x - w / 2, 4]]); high.push(arch(w, 2.9, w * 0.66, "pointed", 6).map(shift(6.72))); }
    if (kind === "slit") { low.push([[x - 0.95, 0.9], [x + 0.95, 0.9], [x + 0.95, 4], [x - 0.95, 4]]); high.push([[x - 0.5, 8.3], [x + 0.5, 8.3], [x + 0.5, 10.1], [x - 0.5, 10.1]]); }
  }
  m.panel([[-l / 2, 0], [l / 2, 0], [l / 2, 5.4], [-l / 2, 5.4]], low, 0.7, 0, 0, -0.7, stone).panel([[-l / 2, 5.4], [l / 2, 5.4], [l / 2, 12.7], [-l / 2, 12.7]], high, 0.7, 0, 0, -0.7, stone);
  m.box(l, 5.4, 0.1, 0, 0, -3.1, inner).box(l, 6, 0.1, 0, 6.6, -3.1, inner).box(l, 0.2, 2.6, 0, 6.42, -1.8, trim).box(l, 0.15, 2.6, 0, 0, -1.8, step);
  m.box(l, FLOOR, 0.7, 0, -FLOOR, -0.32, stone).box(l, 0.24, 0.9, 0, -0.26, -0.3, trim);
  for (const [x, kind, w] of ops) {
    const spring = w * 0.66 * 1.1;
    if (kind === "arch") for (const y of [0, 6.7]) {
      m.ribbon(arch(w * 1.09, y ? 2.9 : 3.05, spring, "pointed", 6).map(([a, b]) => [a, b + y]), 0.16, 0.09, x, 0, 0, trim); frame(w + 0.5, y ? 5.1 : 5.1, x, y ? 6.72 : 0);
      m.box(w * 0.98, y ? 2.2 : 1.7, 0.06, x, y + (y ? 2.5 : 3.2), -0.6, blind); if (!y) m.box(w * 0.5, 3, 0.06, x, 0, -3.04, dark);
      for (const s of [-1, 1]) m.box(0.3, 0.3, 0.05, x + s * w * 0.42, y + 5 - (y ? 0.1 : 0.55), 0, sand);
    }
    if (kind === "arch") { m.box(w, 0.14, 0.22, x, 7.62, -0.25, sand).box(w, 0.12, 0.2, x, 6.75, -0.25, sand); m.row(Math.round(w / 0.36), w / Math.round(w / 0.36), (u) => m.box(0.13, 0.8, 0.1, x + u, 6.82, -0.25, sand)); }
    if (kind === "window") { m.box(w, 5, 0.06, x, 6.7, -0.55, dark).jali(w * 0.94, 3, x, 6.8, -0.4, white, 0.42, 0.08).ribbon(arch(w * 1.12, 2.9, spring, "pointed", 6), 0.16, 0.09, x, 6.7, 0, trim); frame(w + 0.7, 5.1, x, 6.72); }
    if (kind === "slit") { m.box(1, 1.8, 0.05, x, 8.3, -0.45, dark).box(1.35, 0.16, 0.35, x, 10.3, 0.1, sand).box(1.35, 0.14, 0.3, x, 8.12, 0.1, trim); frame(2.4, 5.1, x, 6.72); m.box(0.28, 1.1, 0.05, x, 11, 0.01, dark); }
    if (kind !== "arch") { m.box(1.9, 3.1, 0.05, x, 0.9, -0.5, dark); jharokha(x, 0.95, 2.05, 3.0); }
    m.box(0.9, 0.55, 0.1, x, -1.9, 0, dark);
  }
  m.row(Math.max(1, Math.round(l / 1.1)), l / Math.max(1, Math.round(l / 1.1)), (u) => m.box(0.16, 0.5, 0.95, u, 12.2, 0.42, trim)); m.box(l, 0.16, 0.12, 0, 12.1, 0.02, trim);
  if (small) return;
  // Solid parapet with carved panels under the corner domes, battlements between.
  const s = solid;
  for (const e of solid ? [-1, 1] : []) { m.box(s, 1.35, 0.4, e * (l / 2 - s / 2), 13.7, -0.2, stone).box(s + 0.1, 0.16, 0.55, e * (l / 2 - s / 2), 15, -0.2, trim); for (const u of [-1, 0, 1]) m.box(0.42, 1.5, 0.12, e * (l / 2 - s / 2) + u * (s / 2 - 0.25), 13.7, 0.02, trim); for (const u of [-1, 1]) carved(s * 0.34, 0.7, e * (l / 2 - s / 2) + u * s * 0.25, 13.98, 0); }
  if (l - 2 * s > 1) teeth(l - 2 * s, 0.9, 1.0, 0, 13.7, -0.2);
};
// ---- Wings: a deep pavilion at each end joined to the centre by a two-storey range.
const X0 = 12.1, X1 = 35.4, X2 = 55.25, X3 = 57.45, Z1 = 12.2, Z2 = 23.4;
const plan = [[X0, Z1], [X1, Z1], [X1, Z2], [X2, Z2], [X2, 6], [X3, 6], [X3, -6], [X2, -6], [X2, -Z2], [X1, -Z2], [X1, -Z1], [X0, -Z1]];
const three = (c, d, w) => [-1, 0, 1].map((i) => [c + i * d, "arch", w]);
const wing = () => {
  m.slab(plan, [], -FLOOR, FLOOR, inner).slab(plan.map(([x, z]) => [x > 50 ? x - 3.2 : x < 20 ? x : x + 3.2, z > 0 ? z - 3.2 : z + 3.2]), [], 0, 13.3, inner).slab(plan, [], 13.2, 0.35, roof);
  sweep(plan, EAVE, trim, [11]); sweep(plan, STRING, trim, [11]);
  m.walls(plan, (l, i) => {
    if (i === 11) return;
    if (i === 0 || i === 10) { const s = i ? -1 : 1; wall(l, Array.from({ length: 7 }, (_, k) => [s * (0.45 + (k - 3) * 3.2), "arch", 2.45])); }
    else if (i === 1 || i === 9) { const s = i === 1 ? 1 : -1; wall(l, [[s * 2.9, "window", 1.9], [s * -0.6, "arch", 2.2], [s * -3.6, "arch", 2.2]], { solid: 0 }); }
    else if (i === 2 || i === 8) { wall(l, [[-7.15, "window", 1.95], ...three(0, 2.95, 2.3), [7.15, "window", 1.95]], { solid: 6.2 }); m.steps(9.4, 16, FLOOR / 16, 0.34, 0, -FLOOR, 0, step); for (const s of [-1, 1]) m.box(0.5, 1.6, 5.6, s * 4.95, -FLOOR, 2.8, stone); }
    else if (i === 3 || i === 7) { const s = i === 3 ? -1 : 1; wall(l, [[s * 6.0, "window", 2.3], ...three(s * -2.8, 3.3, 2.9)], { solid: 0 }); m.at(s * 5.6, 0, 0, 0, () => { m.box(6.2, 1.35, 0.4, 0, 13.7, -0.2, stone).box(6.3, 0.16, 0.55, 0, 15, -0.2, trim); for (const u of [-1, 1]) carved(2.1, 0.7, u * 1.5, 13.98, 0); }); }
    else if (i === 5) {
      wall(l, [[-4.05, "slit"], [0, "arch", 2.4], [4.05, "slit"]], { solid: 3.2 });
      // Double stair up to the end entrance.
      m.box(5.2, FLOOR, 2.2, 0, -FLOOR, 1.1, stone); for (const s of [-1, 1]) for (let k = 0; k < 15; k++) m.box(0.34, FLOOR * (1 - (k + 1) / 16), 2.2, s * (2.77 + k * 0.34), -FLOOR, 1.1, step); m.rail(5, 0.9, 0, 0, 2.1, trim, 0.5, 2.4);
    } else wall(l, [], { small: true });
  });
  for (const z of [21, -21]) for (const x of [38.6, 53.0]) { m.at(x, 0, z > 0 ? 20.9 : -20.9, 0, () => cluster(2.29, 2.17, 13.5, 5.2, 0.6, 1.55, 2.0, 2.3)); }
  for (const z of [3.85, -3.85]) m.at(55.9, 13.5, z, 0, () => { m.cyl(1.3, 1.15, 1.3, 0, 0, 0, stone, 8); turret(0.98, 1.4, 2.0, { tip: 0.9 }); });
  m.box(3, 1.7, 0.4, 57.2, 13.7, 0, stone, PI / 2);
};
wing(); m.at(0, 0, 0, 0, wing, [-1, 1, 1]);
// ---- Centre: the great arch to the river, four tall minarets round the main dome, two lesser domes behind.
const TOP = 20.9, ZN = -19.4, ZS = 20.4, C = [[-X0, ZS], [X0, ZS], [X0, ZN], [-X0, ZN]], HEAD = [[0, -0.5], [0.22, -0.36], [0.25, -0.1], [0.5, 0.02], [0.5, 0.16], [0, 0.24]].map(([o, y]) => [o, y + TOP]);
m.slab([[-X0, ZS], [X0, ZS], [X0, ZN + 5.3], [-X0, ZN + 5.3]], [], -FLOOR, TOP + FLOOR, stone).slab(C, [], -FLOOR, FLOOR, stone).slab(C, [], TOP - 0.1, 0.35, roof);
sweep(C, HEAD, trim); sweep(C, STRING.slice(4), trim, [2]); sweep(C, [[0, 13.7], [0.16, 13.78], [0.16, 13.95], [0, 14.05]], trim, [2]);
m.at(0, 0, ZN, PI, () => {
  // +Z now points to the river; x runs west.
  portal(m, 2 * X0, TOP, 10.4, 12.2, 5.2, 2.6, 0, 0, -2.6, stone, { n: 16 });
  for (const s of [-1, 1]) m.box(0.5, 14.6, 4.9, s * 5.45, 0, -2.45, stone);
  const soffit = arch(10.4, 12.2, 5.2, "pointed", 12); for (let i = 1; i < soffit.length - 2; i++) { const [a, b] = [soffit[i], soffit[i + 1]]; m.add(quad([a[0], a[1], -4.9], [b[0], b[1], -4.9], [a[0], a[1], -2.4], [b[0], b[1], -2.4]), inner).add(quad([b[0], b[1], -4.9], [a[0], a[1], -4.9], [b[0], b[1], -2.4], [a[0], a[1], -2.4]), inner); }
  m.panel([[-6.6, 12.2], ...soffit.slice(1, -1), [6.6, 12.2], [6.6, 19], [-6.6, 19]], [], 0.3, 0, 0, -4.95, inner);
  for (const [k, w, d] of [[1.03, 0.26, 0.16], [1.11, 0.34, 0.28], [1.2, 0.16, 0.12]]) m.ribbon(arch(10.4 * k, 12.2, 5.2 * k, "pointed", 16), w, d, 0, 0, 0, trim);
  for (const s of [-1, 1]) {
    m.ribbon([[s * 7.0, 0], [s * 7.0, 19.6]], 0.2, 0.12, 0, 0, 0, trim);
    m.panel(arch(1.15, 3.1, 0.75, "pointed", 7), [], 0.08, s * 8.95, 10.2, 0, sand).ribbon(arch(1.35, 3.1, 0.9, "pointed", 7), 0.14, 0.12, s * 8.95, 10.2, 0, trim);
    for (let y = 10.6; y < 13; y += 0.6) m.ball(0.2, s * 8.95 - 0.22, y, 0.08, sand, 1, 6).ball(0.2, s * 8.95 + 0.22, y + 0.3, 0.08, sand, 1, 6);
    frame(2.6, 7.6, s * 8.95, 8.4); frame(2.6, 7, s * 8.95, 0.7); frame(2.2, 1.1, s * 8.95, 17.8); carved(1.1, 0.55, s * 8.95, 18.05, 0.02);
    rosette(m, 0.45, s * 4.85, 18.2, 0.06, sand, 8);
  }
  rosette(m, 0.36, 0, 18.75, 0.1, trim, 8); m.ribbon([[-6.9, 19.6], [6.9, 19.6]], 0.16, 0.12, 0, 0, 0, trim);
  // Back of the arch: three doors, three balconied windows and a canopied balcony over.
  m.box(10.6, 18.6, 0.3, 0, 0, -5.15, stone);
  for (const x of [-3.35, 0, 3.35]) {
    const w = x ? 1.75 : 2.15, h = x ? 2.9 : 3.3;
    m.panel(arch(w, h, w * 0.6, "pointed", 7), [], 0.06, x, 0, -4.86, dark).ribbon(arch(w * 1.16, h, w * 0.7, "pointed", 7), 0.18, 0.14, x, 0, -4.86, trim); if (!x) m.box(0.6, 0.6, 0.12, 0, 4.0, -4.8, trim);
    m.box(x ? 1.1 : 1.6, 2.7, 0.06, x, 7.7, -4.86, dark).ribbon(arch(x ? 1.7 : 2.1, 4.3, 1.05, "pointed", 7), 0.16, 0.12, x, 7, -4.86, trim); if (!x) m.panel(arch(1.6, 0.5, 0.75, "pointed", 6), [], 0.06, 0, 10.9, -4.86, dark);
    m.box(x ? 1.7 : 2.3, 1.05, 0.75, x, 6.9, -4.5, sand).box(x ? 1.8 : 2.4, 0.12, 0.85, x, 7.9, -4.5, trim).corbels(x ? 1.5 : 2, 0.5, 0.75, 0.7, x, 6.15, -4.86, trim);
  }
  m.at(0, 14.2, -4.85, 0, () => { m.cyl(0.3, 1.25, 0.9, 0, -0.9, 0, sand, 8).cyl(1.32, 1.32, 0.95, 0, 0, 0, sand, 8).cyl(1.05, 1.05, 1.5, 0, 0.95, 0, dark, 8); m.ring(8, () => m.box(0.1, 1.5, 0.1, 0.42, 0.95, 1.05, sand)); oct([[1.1, 0], [1.6, -0.15], [1.6, -0.05], [1.0, 0.25], [0.6, 0.7], [0.02, 1]], sand, 2.45); }); m.box(9.4, 1, 0.14, 0, 14, -4.84, sand);
  // Parapet with the name tablet, the gilded scales and the flag.
  for (const s of [-1, 1]) teeth(9.4, 1.3, 1.05, s * 6.2, TOP + 0.15, -0.2); m.box(2.9, 1.75, 0.5, 0, TOP + 0.15, -0.2, stone).box(2.3, 0.9, 0.06, 0, TOP + 0.6, 0.06, white).box(3.1, 0.18, 0.7, 0, TOP + 1.85, -0.2, trim);
  m.rod([0, TOP + 2, -0.2], [0, TOP + 5.4, -0.2], 0.05, white).rod([-1.1, TOP + 3.3, -0.2], [1.1, TOP + 3.3, -0.2], 0.06, gold).box(0.9, 0.12, 0.3, 0, TOP + 2.02, -0.2, gold); for (const s of [-1, 1]) { m.cyl(0.12, 0.34, 0.22, s, TOP + 2.45, -0.2, gold, 10); for (const u of [-0.3, 0.3]) m.rod([s, TOP + 3.3, -0.2], [s + u, TOP + 2.66, -0.2], 0.025, gold); }
  [mat(0xe08b34, "smooth", 0, 0.8), white, mat(0x2f7a45, "smooth", 0, 0.8)].forEach((c, i) => m.box(1.5, 0.33, 0.04, -0.8, TOP + 5 - i * 0.33, -0.2, c));
  m.steps(28, 17, FLOOR / 17, 0.36, 0, -FLOOR, 0.9, step); m.box(28, FLOOR, 0.9, 0, -FLOOR, 0.45, step);
});
// Side walls: windows over the range roof, one bay in front of it.
for (const s of [-1, 1]) m.at(s * X0, 0, 0, s * PI / 2, () => {
  const u = (z) => -s * z; teeth(ZS - ZN - 3, 1.3, 1.05, u(0.5), TOP + 0.15, -0.2);
  for (const z of [-17.2, -13.3]) m.panel(arch(1.2, 1.9, 0.6, "pointed", 6), [], 0.05, u(z), 15.05, 0, dark).ribbon(arch(1.6, 2.1, 0.8, "pointed", 6), 0.16, 0.12, u(z), 14.9, 0, trim).box(1.7, 0.16, 0.22, u(z), 14.86, 0.08, trim);
  for (const z of [-9.2, -3.4, -0.4, 2.9, 8.6, 12.2]) m.box(1.1, 1.6, 0.05, u(z), 15.1, 0, dark).box(1.6, 0.14, 0.5, u(z), 16.85, 0.2, trim).box(1.5, 0.14, 0.2, u(z), 14.96, 0.08, trim);
  m.panel(arch(1.7, 2.4, 1.1, "pointed", 7), [], 0.05, u(-15.7), 6.9, 0, dark).ribbon(arch(2, 2.4, 1.3, "pointed", 7), 0.18, 0.12, u(-15.7), 6.9, 0, trim); jharokha(u(-15.7), 0.95, 1.9, 3);
  m.panel(arch(1.7, 2.4, 1.1, "pointed", 7), [], 0.05, u(16.2), 6.9, 0, dark).ribbon(arch(2, 2.4, 1.3, "pointed", 7), 0.18, 0.12, u(16.2), 6.9, 0, trim); jharokha(u(16.2), 0.95, 1.9, 3);
});
// South, to the court road: no published photograph, so a plain version of the river front.
m.at(0, 0, ZS, 0, () => {
  for (const x of [-8.4, -4.2, 0, 4.2, 8.4]) { const w = 2.3; for (const y of [0, 6.7]) m.panel(arch(w, 2.9, 1.5, "pointed", 7), [], 0.05, x, y, 0, dark).ribbon(arch(w * 1.12, 2.9, 1.7, "pointed", 7), 0.18, 0.12, x, y, 0, trim); m.box(1.2, 1.8, 0.05, x, 15.1, 0, dark).ribbon(arch(1.6, 2.1, 0.8, "pointed", 6), 0.16, 0.12, x, 14.9, 0, trim); }
  teeth(2 * X0 - 2, 1.3, 1.05, 0, TOP + 0.15, -0.2); m.steps(8.4, 14, FLOOR / 14, 0.36, 0, -FLOOR, 0, step);
  // The aerial picture shows a flat-roofed porch here, 9 m wide and 8 m deep. Its arches are typical, not photographed.
  m.box(9.8, 0.45, 8.2, 0, 4.9, 4.1, trim).box(9.3, 0.1, 7.7, 0, 5.35, 4, roof);
  for (const s of [-1, 1]) { m.box(0.3, 0.9, 8.1, s * 4.7, 5.35, 4.05, stone); m.at(s * 4.5, -FLOOR, 4, s * PI / 2, () => m.panel([[-4, 0], [4, 0], [4, 7.8], [-4, 7.8]], [arch(2.7, 4, 1.7, "pointed", 7).map(([x, y]) => [x - 1.8, y + 0.02]), arch(2.7, 4, 1.7, "pointed", 7).map(([x, y]) => [x + 1.8, y + 0.02])], 0.5, 0, 0, -0.25, stone)); }
  m.box(9.7, 0.9, 0.3, 0, 5.35, 7.95, stone).panel([[-4.75, -FLOOR], [4.75, -FLOOR], [4.75, 4.9], [-4.75, 4.9]], [arch(5.6, 3.6, 2.4, "pointed", 9).map(([x, y]) => [x, y - FLOOR + 0.02])], 0.5, 0, 0, 7.6, stone).ribbon(arch(6, 3.6, 2.6, "pointed", 9).map(([x, y]) => [x, y - FLOOR]), 0.2, 0.1, 0, 0, 8.1, trim);
});
// Verandah roofs of rusty sheet along the back of both ranges, and the tiled strip between the lesser domes.
for (const s of [-1, 1]) { m.box(20.6, 0.16, 5.5, s * 24.6, 4.6, Z1 + 2.7, rust); for (let i = 0; i <= 6; i++) m.box(0.22, 4.6 + FLOOR, 0.22, s * (14.7 + i * 3.3), -FLOOR, Z1 + 5.1, trim); }
m.box(8.6, 0.2, 5, 0, TOP + 0.3, 15.6, sand);
// Corner towers of the front and the pair part-way back.
const corner = () => { m.cyl(1.62 * k8, 1.36 * k8, 6.6 + FLOOR, 0, -FLOOR, 0, stone, 8).cyl(1.26 * k8, 1.18 * k8, 7.3, 0, 6.6, 0, stone, 8).cyl(1.12 * k8, 1.06 * k8, 7.8, 0, 13.9, 0, stone, 8); for (const [y, r] of [[-0.2, 1.75], [6.6, 1.52], [13.9, 1.32], [TOP + 0.2, 1.36]]) oct([[r - 0.3, -0.22], [r, -0.06], [r, 0.1], [r - 0.3, 0.22]], trim, y); m.at(0, 21.6, 0, 0, () => turret(1.03, 0.95, 2.75, { tip: 1.15 })); };
for (const s of [-1, 1]) { m.at(s * X0, 0, ZN - 0.2, 0, corner); m.at(s * X0, 0, -6.3, 0, corner); }
// Minarets round the great dome.
for (const s of [-1, 1]) for (const z of [-18.2, -7.4]) m.at(s * 6.2, TOP, z + 0.1, 0, () => { m.cyl(1.1 * k8, 0.95 * k8, 5.3, 0, 0, 0, stone, 8); oct([[0.95, -0.34], [1.45, -0.12], [1.48, 0], [0.95, 0.12]], trim, 5.35); for (const y of [0.2, 2.6]) oct([[1, 0], [1.16, 0.06], [1.16, 0.2], [1, 0.26]], trim, y); m.at(0, 5.3, 0, 0, () => turret(0.96, 1.0, 2.35, { tip: 1.15 })); });
// The great dome on its octagonal drum.
m.at(0, 0, -12.9, 0, () => {
  const A = 4.9, F = 2 * A * tan(PI / 8);
  oct([[A, TOP], [A, 28.1]], stone); oct([[A, 27.35], [A + 0.25, 27.5], [A + 0.8, 27.95], [A + 0.82, 28.12], [A + 0.05, 28.75], [A + 0.05, 29.2], [A + 0.2, 29.3], [A + 0.2, 29.5], [A, 29.6], [A, 30.4], [A + 0.18, 30.5], [A + 0.18, 30.75], [A - 0.4, 30.85]], trim);
  m.ring(8, () => {
    const a = arch(2.05, 2.5, 1.35, "pointed", 9);
    m.panel(a, [], 0.05, 0, 22.8, A, dark).ribbon(arch(2.3, 2.5, 1.5, "pointed", 9), 0.22, 0.18, 0, 22.8, A, trim).jali(0.72, 2.8, -0.62, 22.8, A + 0.1, sand, 0.24, 0.05, 0.05).jali(0.72, 2.8, 0.62, 22.8, A + 0.1, sand, 0.24, 0.05, 0.05).box(0.16, 3.4, 0.1, 0, 22.8, A + 0.1, white).box(1.9, 0.14, 0.1, 0, 25.0, A + 0.1, white);
    for (const s of [-1, 1]) m.box(0.34, 0.34, 0.06, s * 1.45, 26.4, A, sand); m.corbels(F, 0.62, 0.55, 0.6, 0, 27.45, A, trim, 0.2);
    m.row(5, 0.72, (x) => m.box(0.4, 0.4, 0.06, x, 29.8, A, trim));
  });
  m.ring(8, () => { m.box(0.42, 6, 0.42, 0, TOP + 0.9, A * k8 - 0.05, trim).cyl(0.26, 0.24, 1.6, 0, 28.8, A * k8 + 0.02, stone, 8).cyl(0.34, 0.34, 0.16, 0, 30.4, A * k8 + 0.02, trim, 8).ball(0.27, 0, 30.85, A * k8 + 0.02, trim, 1.2, 8).cyl(0.1, 0.01, 0.9, 0, 31.1, A * k8 + 0.02, trim, 6); }, PI / 8);
  bulb(4.87, 31.75, 4.95, 22);
});
// Red balustrade on the terrace before the drum, and the lesser domes at the back.
for (const [l, x, z, t] of [[10.2, 0, -18.6, 0], [8.4, 6.6, -12.8, PI / 2], [8.4, -6.6, -12.8, PI / 2]]) m.at(x, TOP + 0.2, z, t, () => m.jali(l, 1.1, 0, 0, 0, sand, 0.36, 0.09, 0.12));
for (const s of [-1, 1]) m.at(s * 9.0, 0, 16.2, 0, () => { m.box(8.4, 0.6, 8.4, 0, TOP + 0.2, 0, stone); cluster(3.0, 3.18, TOP + 0.6, 6.4, 0.88, 1.1, 2.6, 3.4); });
// Terracotta pots down both sides of the great steps and beside their middle path.
for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const t = i / 8, y = -FLOOR * t * 0.92; pot(m, s * (8 + 5.2 * t), y, -21.2 - 5 * t, 0.36, i % 2 ? leafLight : mat(0x8f9a3a, "grass", 0.2), i + 1); if (i % 2) pot(m, s * 0.95, y, -21.2 - 5 * t, 0.26, leafLight, i + 20); }
await m.finish({ edge: 4, reach: 7, rays: 28});
