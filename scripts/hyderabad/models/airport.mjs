// Rajiv Gandhi International Airport, passenger terminal after the enlargement of 2021-2023: three hall roofs side by side,
// the middle one with eyelid skylights, a tensile canopy over the forecourt and two piers that widen towards fins at their tips.
// Plan and all 46 boarding bridges from the mapped outlines (110,167 m2, 1,075 m long). Roof heights from the 4 m height map
// of 2023, checked for the east pier with a photograph taken 117 m from its corner (19 m near corner, 34 m tip). The look
// follows photographs of 2010, 2024 and 2025. The west pier was still a building site in 2023, so its tip copies the east one.
// Parked aircraft are examples. Drawn unturned: +X east, +Z south.
import { Model, PI, cos, mat, max, min, mix, sin, smoothstep, steel } from "./kit.mjs";
import { beam, letters } from "./hitec/parts.mjs";
import * as T from "three";
const roof = mat(0xb9bcbb, "smooth", 0.22, 0.42, 0.4), seam = mat(0x9b9f9f, "smooth", 0.2, 0.5, 0.4), edge = mat(0xcfd2d2, "smooth", 0.12, 0.38, 0.4), soffit = mat(0x8f9596, "smooth", 0.1, 0.6, 0.2), glass = mat(0x2f5560, "smooth", 0, 0.08, 0.5), under = mat(0x2b3a40, "smooth", 0, 0.2, 0.3), mull = mat(0x5b6c71, "smooth", 0, 0.45, 0.4),
  band = mat(0xb6bab9, "smooth", 0.15, 0.55, 0.2), conc = mat(0xa9a69d, "concrete", 0.35), skin = mat(0xe9dfc6, "smooth", 0.12, 0.8), pipe = mat(0xb4b8b8, "smooth", 0.08, 0.4, 0.4), moon = mat(0x6d958f, "smooth", 0, 0.12, 0.4), white = mat(0xeef0ef, "smooth", 0.05, 0.4), tunnel = mat(0x4f8a78, "smooth", 0, 0.18, 0.3), black = mat(0x24272a, "smooth", 0.1, 0.7), grey = mat(0x8c9294, "smooth", 0.15, 0.6, 0.1), tarmac = mat(0x4a4a4a, "asphalt", 0.3);
const m = new Model("airport"), F = 8, lerp = (pts) => (x) => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, b] = [pts[i - 1], pts[i]]; return mix(a[1], b[1], max(0, (x - a[0]) / (b[0] - a[0]))); } return pts.at(-1)[1]; };
const quad = (pos, a, b, c, d) => pos.push(a, b, c, a, c, d), solid = (pos, q) => { const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos.flat(), 3)); g.computeVertexNormals(); m.add(g, q); };
/** Roof sheet with an underside: grid of [x, y, z] rows, all running the same way. */
function sheet(rows, thick, top, below) { const up = [], dn = []; for (let i = 1; i < rows.length; i++) for (let j = 1; j < rows[i].length; j++) { const [a, b, c, d] = [rows[i - 1][j - 1], rows[i - 1][j], rows[i][j], rows[i][j - 1]], low = (p) => [p[0], p[1] - thick, p[2]]; const n = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]); n > 0 ? (quad(up, a, b, c, d), quad(dn, low(a), low(d), low(c), low(b))) : (quad(up, a, d, c, b), quad(dn, low(a), low(b), low(c), low(d))); } smooth(up, top); solid(dn, below); }
function smooth(pos, q) { const key = (p) => p.map((v) => Math.round(v * 50)).join(), N = new Map(), n = []; for (let i = 0; i < pos.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => new T.Vector3(...pos[i + k])), v = b.clone().sub(a).cross(c.clone().sub(a)); for (const k of [0, 1, 2]) { const s = key(pos[i + k]); N.set(s, (N.get(s) ?? new T.Vector3()).add(v)); } } for (const p of pos) { const v = N.get(key(p)).clone().normalize(); n.push(v.x, v.y, v.z); } const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos.flat(), 3)); g.setAttribute("normal", new T.Float32BufferAttribute(n, 3)); m.add(g, q); }
/** Glass wall along a ring from the slab to the roof, height given by top(x, z). */
function wall(line, top, base = F, closed = false) {
  const p = closed ? [...line, line[0]] : line;
  for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.round(L / 8)); for (let k = 0; k < n; k++) {
    const q = (t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)], [c, d] = [q(k / n), q((k + 1) / n)], hc = top(...c), hd = top(...d), l = L / n, turn = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    m.at((c[0] + d[0]) / 2, 0, (c[1] + d[1]) / 2, turn, () => { m.panel([[-l / 2, base], [l / 2, base], [l / 2, hd], [-l / 2, hc]], [], 0.1, 0, 0, -0.05, glass); for (const s of [-0.25, 0.25]) m.box(0.12, (hc + hd) / 2 - base - 0.2, 0.4, s * l, base, 0, mull); for (let y = base + 2.4; y < min(hc, hd) - 0.5; y += 2.4) m.box(l, 0.09, 0.3, 0, y, 0, mull); });
  } }
}
/** Open ground storey: dark recessed glass, columns, and the metal-clad slab edge. */
function base(ring) {
  const s = new T.Shape(ring.map(([x, z]) => new T.Vector2(x, -z))); void s; m.slab(ring, [], F - 1.9, 1.9, band); const c = ring.reduce((q, p) => [q[0] + p[0] / ring.length, q[1] + p[1] / ring.length], [0, 0]), inner = inset(ring, 3.2); m.slab(inner, [], -1, F, under); void c;
  m.walls(inset(ring, 0.9), (l) => { const n = max(1, Math.round(l / 9)); m.row(n, l / n, (x) => m.cyl(0.45, 0.45, F - 1.5, x, -0.2, 0, conc, 10)); }); m.walls(ring, (l) => m.box(l, 0.1, 0.12, 0, F - 1.1, 0.02, mull));
}
function inset(ring, d) { const area = ring.reduce((s, p, i) => s + p[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * p[1], 0), k = area > 0 ? 1 : -1; return ring.map((p, i) => { const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], n = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(-(v[1] - u[1]) / l) * k, ((v[0] - u[0]) / l) * k]; }, [e, f] = [n(a, p), n(p, b)], g = [e[0] + f[0], e[1] + f[1]], w = max(0.5, (g[0] * g[0] + g[1] * g[1]) / 2); return [p[0] + (g[0] * d) / w, p[1] + (g[1] * d) / w]; }); }

// Halls. Each roof is height(x, z) between two x limits, broken where the upper roof ends in a clerestory.
const NZ = -96, bow = (x) => max(0, 1 - ((x + 4) / 92) ** 2);
const C0 = lerp([[-100, 16.8], [-88, 15.6], [-80, 15], [-72, 16.4], [-64, 18.8], [-56, 20.4], [-46, 21.5], [-34, 22], [-22, 21.8]]), C1 = lerp([[-100, 18], [-88, 16.6], [-80, 17.2], [-72, 20.4], [-64, 24.6], [-56, 28.6], [-46, 31.6], [-34, 32.8], [-22, 32]]), D0 = lerp([[-22, 19.6], [0, 18.6], [24, 18.4], [40, 18], [50, 16.9], [60, 15.8], [68, 15.2]]), D1 = lerp([[-22, 26.2], [0, 23.8], [16, 23.2], [32, 21.4], [48, 19.4], [60, 17.4], [68, 16.7]]);
const W0 = lerp([[-100, 23], [-90, 21], [-82, 21], [-72, 24], [-64, 28.6], [-56, 31.6], [-46, 34], [-34, 35.4], [-22, 35.8], [-12, 35]]), W1 = lerp([[-12, 31.4], [0, 29], [10, 27.2], [20, 25], [32, 23], [42, 20.8], [50, 19], [60, 17.6]]), E0 = lerp([[-100, 19], [-88, 16.6], [-56, 17], [-36, 15.6], [8, 15.4], [20, 17.2], [32, 17.2], [42, 15.8], [58, 13.6]]);
const HALLS = [
  { x0: -174, x1: -100, cut: -12, s: 54, f: (x, z, up) => (up ? W0(z) : W1(z)) - 5 * (1 - smoothstep(-176, -146, x)) * smoothstep(-90, -50, z) * (1 - smoothstep(10, 50, z)) + 2.4 * smoothstep(-150, -104, x) * smoothstep(-2, 12, z) * (1 - smoothstep(34, 54, z)) },
  { x0: -99.4, x1: 87, cut: -22, s: 64, f: (x, z, up) => (up ? mix(C0(z), C1(z), bow(x)) : mix(D0(z), D1(z), bow(x))) },
  { x0: 87.6, x1: 151, cut: null, s: 54, f: (x, z) => E0(z) },
];
const roofAt = (h, x, z) => h.f(x, z, h.cut != null && z < h.cut);
for (const h of HALLS) {
  const n = max(6, Math.round((h.x1 - h.x0) / 8)), xs = Array.from({ length: n + 1 }, (_, i) => mix(h.x0, h.x1, i / n)), end = h.s + 3.6, steps = (a, b, k) => Array.from({ length: k + 1 }, (_, i) => mix(a, b, i / k)), parts = h.cut == null ? [[steps(-99, end, 26), true]] : [[steps(-99, h.cut + 2.2, 17), true], [steps(h.cut, end, 14), false]];
  h.zs = parts.flatMap(([z]) => z);
  for (const [zs, up] of parts) { sheet(xs.map((x) => zs.map((z) => [x, h.f(x, z, up), z])), 0.5, roof, soffit); for (let x = h.x0 + 1.8; x < h.x1; x += 3.6) for (let k = 0; k < 9; k++) { const [a, b] = [mix(zs[0], zs.at(-1), k / 9), mix(zs[0], zs.at(-1), (k + 1) / 9)]; m.rod([x, h.f(x, a, up) + 0.03, a], [x, h.f(x, b, up) + 0.03, b], 0.07, seam, 4); }
    for (const x of [h.x0, h.x1]) for (let i = 1; i < zs.length; i++) m.rod([x, h.f(x, zs[i - 1], up) - 0.25, zs[i - 1]], [x, h.f(x, zs[i], up) - 0.25, zs[i]], 0.42, edge, 8); for (const z of [zs[0], zs.at(-1)]) for (let i = 1; i < xs.length; i++) m.rod([xs[i - 1], h.f(xs[i - 1], z, up) - 0.25, z], [xs[i], h.f(xs[i], z, up) - 0.25, z], z === end ? 0.62 : 0.4, edge, 10); }
  if (h.cut != null) for (let i = 1; i < xs.length; i++) { const [a, b] = [xs[i - 1], xs[i]], l = b - a; m.panel([[-l / 2, h.f(a, h.cut, false) - 0.3], [l / 2, h.f(b, h.cut, false) - 0.3], [l / 2, h.f(b, h.cut, true) - 0.4], [-l / 2, h.f(a, h.cut, true) - 0.4]], [], 0.12, (a + b) / 2, 0, h.cut + 0.3, glass); m.box(0.14, max(0.3, h.f(b, h.cut, true) - h.f(b, h.cut, false)), 0.3, b, h.f(b, h.cut, false) - 0.3, h.cut + 0.5, mull); }
}
// Gable walls where a taller roof ends beside a lower one.
for (const [x, side, high, low] of [[-100.2, 1, HALLS[0], HALLS[1]], [86.8, 1, HALLS[1], HALLS[2]]]) m.at(x, 0, 0, side * PI / 2, () => { for (let z = -97; z < 53; z += 5) { const [a, b] = [z, z + 5], t = (v) => roofAt(high, x, v) - 0.4, q = (v) => min(t(v), roofAt(low, x + 1, v) - 0.6); if (t(a) - q(a) + t(b) - q(b) > 0.4) m.panel([[-b, q(b)], [-a, q(a)], [-a, t(a)], [-b, t(b)]], [], 0.3, 0, 0, 0, band); } });
{ const hallTop = (x, z) => roofAt(HALLS.find((h) => x <= h.x1 + 0.4) ?? HALLS[2], x, max(-95, min(z, 62))) - 0.45, ring = [[-170, 54], [-100, 54], [-100, 64], [87, 64], [87, 54], [147, 54], [147, NZ], [-170, NZ]], inn = inset(ring, 1.4); base(ring); wall(inn, hallTop, F, true); m.slab(inn, [], F, 0.3, conc); }
// Eyelid skylights and the name on the runway side.
const mid = HALLS[1];
for (let i = 0; i < 12; i++) { const x = -80 + i * 13.5, z = 26, tilt = Math.atan2(mid.f(x, 18, false) - mid.f(x, 34, false), 16), y = mid.f(x, z, false) - 0.4; m.add(new T.SphereGeometry(1, 22, 9, 0, PI * 2, 0, PI / 2).scale(2.5, 4.2, 8.8).rotateX(tilt).translate(x, y, z), moon); m.add(new T.TorusGeometry(1, 0.035, 5, 30, PI).scale(8.9, 4.35, 9).rotateY(PI / 2).rotateX(tilt).translate(x, y, z), edge); for (const k of [-0.6, -0.3, 0, 0.3, 0.6]) m.add(new T.TorusGeometry(1, 0.03, 4, 14, PI).scale(2.55 * Math.sqrt(1 - k * k), 4.25 * Math.sqrt(1 - k * k), 2.5).translate(0, 0, k * 8.8).rotateX(tilt).translate(x, y, z), mull); }
letters(m, "RAJIV GANDHI INTERNATIONAL AIRPORT", 1.5, -6, 13.6, 62.95, white, { step: 1.02, depth: 0.15, bold: 0.2 });

// Forecourt: membrane vaults on arched trusses, over the raised departures road and its pavement.
for (const [x0, x1, n, z0, crown] of [[-172, -100, 6, -174, (x) => 20 + 7 * smoothstep(-170, -108, x)], [-99, 82, 14, -174, (x) => 16.4 + 2.6 * smoothstep(-90, 50, x)], [82.8, 146, 5, -161, () => 20.4]]) {
  const w = (x1 - x0) / n, z1 = -97;
  for (let i = 0; i <= n; i++) { const x = x0 + i * w, foot = (v) => crown(v) - 3.2, y0 = foot(x);
    if (i < n) { const arc = (t) => mix(y0, foot(x + w), t) + 3.2 * sin(PI * t); sheet(Array.from({ length: 9 }, (_, k) => [z0, mix(z0, z1, 0.33), mix(z0, z1, 0.67), z1].map((z) => [x + (w * k) / 8, arc(k / 8), z])), 0.08, skin, skin); for (let r = 0; r <= 5; r++) { const z = mix(z0, z1, r / 5); m.tube(Array.from({ length: 5 }, (_, k) => [x + (w * k) / 4, arc(k / 4) - 0.25, z]), 0.16, pipe, 5, 10); m.rod([x, y0 - 0.3, z], [x + w, foot(x + w) - 0.3, z], 0.1, pipe, 5); for (const t of [0.25, 0.5, 0.75]) m.rod([x + w * t, arc(t) - 0.25, z], [x + w * (t < 0.5 ? 0.12 : t > 0.5 ? 0.88 : 0.5), mix(y0, foot(x + w), t) - 0.3, z], 0.07, pipe, 4); } }
    m.rod([x, y0 - 0.1, z0 - 1.5], [x, y0 - 0.1, z1], 0.24, pipe, 8); for (const z of [z0 + 4, -132, -112]) { m.rod([x, 0, z], [x, y0 - 0.2, z], 0.3, pipe, 10); for (const d of [-5, 5]) m.rod([x, y0 - 3.6, z], [x, y0 - 0.2, z + d], 0.11, pipe, 5); } } }
{ const D = 6.4, lane = lerp([[-172, 1.2], [-112, D], [92, D], [149, 0.8]]), zc = lerp([[-172, -150], [-140, -142], [80, -143], [149, -159]]), xs = Array.from({ length: 41 }, (_, i) => -172 + (321 * i) / 40);
  sheet(xs.map((x) => [zc(x) - 8.5, zc(x) + 8.5].map((z) => [x, lane(x), z])), 1.1, tarmac, conc); for (const o of [-8.6, 8.6]) for (let i = 1; i < xs.length; i++) { const [a, b] = [xs[i - 1], xs[i]]; beam(m, [a, lane(a) + 0.1, zc(a) + o], [b, lane(b) + 0.1, zc(b) + o], 0.3, 1.7, [0, 1, 0], conc); } for (let i = 1; i < 40; i++) { const [a, b] = [xs[i], xs[i] + 3.4]; beam(m, [a, lane(a) + 0.02, zc(a)], [b, lane(b) + 0.02, zc(b)], 0.16, 0.03, [0, 1, 0], white); }
  m.box(196, 1, 37.5, -9, D - 0.85, -115.5, conc); for (let x = -100; x <= 84; x += 18.4) for (const z of [-102, -128, -148]) m.cyl(0.6, 0.6, D - 0.9, x, 0, z, conc, 10); }
// International departures terminal of 2018 and the general aviation terminal, both plain clad boxes.
for (const [x, z, w, d, h] of [[-233.5, -57, 90, 118, 14.8], [-204.5, -123, 19, 12, 11], [191.5, -51.5, 69.5, 44.5, 11.2]]) { m.box(w, h, d, x, 0, z, band).box(w + 0.8, 0.7, d + 0.8, x, h - 0.2, z, edge).box(w - 3, 0.5, d - 3, x, h + 0.25, z, roof); m.box(w + 0.16, 2.6, d + 0.16, x, 1.2, z, under).box(w + 0.16, 3.2, d + 0.16, x, h - 5.4, z, glass); m.row(Math.floor(w / 6), 6, (u) => m.box(0.3, h - 0.6, d + 0.5, x + u, 0, z, mull)); m.row(Math.floor(d / 6), 6, (u) => m.box(w + 0.5, h - 0.6, 0.3, x, 0, z + u, mull)); for (const [u, v] of [[-0.25, -0.2], [0.2, 0.15], [0.1, -0.3]]) m.box(6, 1.8, 3.4, x + u * w, h + 0.7, z + v * d, grey); }

// Piers. North and south edges from the outline, crest at seven tenths of the width.
const TIP = [[416, 27.5], [440, 30], [464, 33.5], [488, 36], [520, 36], [545, 33.5]], LOW = [[416, 19], [464, 21], [545, 20.4]], NORTH = [[392, 17.5], [440, 21], [464, 24.5], [500, 28.6], [545, 28]];
function pier(s, north, southEdge, tip, crest, se, ne) {
  const N = lerp(north), S = lerp(southEdge), h = (u, z) => { const n = N(u), a = S(u), t = max(-0.05, min(1.05, (a - z) / (a - n))), c = crest(u); return t < 0.7 ? mix(se(u), c, sin((PI / 2) * max(0, t / 0.7)) ** 0.92) : c - (c - ne(u)) * ((t - 0.7) / 0.3) ** 1.6; };
  const us = [153]; for (let u = 165; u < tip - 6; u += 13) us.push(u); us.push(tip - 5, tip + 2.5); const zAt = (u, t) => { const a = S(u) + 3, b = N(u) - 3; return mix(a, b, t); }, ts = [0, 0.06, 0.13, 0.22, 0.32, 0.43, 0.55, 0.68, 0.8, 0.9, 1];
  sheet(us.map((u) => ts.map((t) => { const z = zAt(u, t); return [s * u, h(u, z), z]; })), 0.5, roof, soffit);
  for (let i = 1; i < us.length; i++) for (const t of [0, 1]) { const [a, b] = [us[i - 1], us[i]], [p, q] = [zAt(a, t), zAt(b, t)]; m.rod([s * a, h(a, p) - 0.25, p], [s * b, h(b, q) - 0.25, q], 0.6, edge, 10); }
  for (let u = 156; u < tip; u += 3.6) for (let k = 0; k < 8; k++) { const [a, b] = [zAt(u, k / 8), zAt(u, (k + 1) / 8)]; m.rod([s * u, h(u, a) + 0.04, a], [s * u, h(u, b) + 0.04, b], 0.07, seam, 4); }
  for (let k = 0; k < 10; k++) { const u = tip + 2.5, [a, b] = [zAt(u, k / 10), zAt(u, (k + 1) / 10)]; m.rod([s * u, h(u, a) - 0.25, a], [s * u, h(u, b) - 0.25, b], 0.5, edge, 8); }
  for (let u = 180; u < tip - 20; u += 46) m.box(4, 0.8, 2.6, s * u, h(u, zAt(u, 0.45)) + 0.1, zAt(u, 0.45), edge);
  // Fins over the tip.
  for (let k = 0; k < 6; k++) { const t = 0.5 + k * 0.085, z = zAt(tip, t), y = h(tip, z), out = 5.5 + 2.4 * sin((PI * (k + 1)) / 7); beam(m, [s * (tip - 9), y - 0.1, z], [s * (tip + out), y + 1.5, z], 1.1, 1.5, [0, 1, 0], white); }
  // Ring of the plan, walls and ground storey.
  const nn = north.filter(([u]) => u > 150 && u < tip - 1), ss = southEdge.filter(([u]) => u > 150 && u < tip - 1), ring = [[146, S(146)], ...ss, [tip, S(tip)], [tip, N(tip)], ...[...nn].reverse(), [146, N(146)]].map(([u, z]) => [s * u, z]); base(ring); const inn = inset(ring, 1.3), open = [...inn.slice(0, 1).map(() => [s * 146, S(146) - 1.3]), ...inn.slice(1, -1), [s * 146, N(146) + 1.3]]; wall(open, (x, z) => h(Math.abs(x), z) - 0.45); return { S, N, h };
}
const east = pier(1, [[147, 0.2], [317.5, -2.6], [340.3, -10], [494.3, -79], [505, -80.7], [521.7, -73.3], [530, -65], [538, -51]], [[147, 52.4], [293.5, 50.4], [344, 53.9], [428, 67.5], [439, 68.7], [451.5, 67], [465, 61.3], [538, 27.5]], 538, lerp([[147, 18.6], [300, 20], [344, 22.6], [380, 25], ...TIP]), lerp([[147, 14.8], [330, 15], [368, 16.2], ...LOW]), lerp([[147, 14.2], [330, 14.6], ...NORTH]));
const west = pier(-1, [[147, 3.7], [300.8, 5.9], [317, 4.2], [348.7, -6], [374.9, -12.9], [496.4, -61.4], [504.4, -63.1], [514, -62.5], [523, -57.9], [533, -44]], [[147, 55.6], [212, 55.6], [339, 57.8], [374.4, 67.5], [412, 79.5], [426, 82.4], [446, 81.8], [457, 79.5], [526, 49.3], [533, 43]], 533, lerp([[147, 22.8], [330, 22.8], [380, 25], ...TIP]), lerp([[147, 17.8], [330, 17.6], [380, 18], ...LOW]), lerp([[147, 17], [330, 16.4], ...NORTH]));

/** The mapped outline of the terminal, for keeping aircraft clear of it. */
const EDGE = [[-212, 56], [-339, 58], [-374, 67], [-412, 79], [-446, 82], [-457, 79], [-526, 49], [-535, 37], [-535, -38], [-523, -58], [-504, -63], [-496, -61], [-375, -13], [-301, 6], [147, 0], [317, -3], [340, -10], [494, -79], [505, -81], [527, -69], [536, -54], [540, 25], [465, 61], [439, 69], [344, 54], [294, 50], [98, 53], [98, 64], [-115, 65], [-115, 56]];
// Boarding bridges as mapped: stand, then the line from the building to the aircraft door.
const BRIDGES = [
  ["01", [287.8, -1.5], [279.8, -17.4], [268.4, -31.1]],
  ["02", [340.3, -9.5], [332.3, -44.8], [327.7, -43.7], [334.6, -12.9], [323.2, -31.1], [318.6, -32.3]],
  ["03", [404.2, -39.1], [399.6, -55.1], [379.1, -65.3], [376.8, -61.9], [395, -51.7], [398.5, -42.5], [393.9, -41.4], [371.1, -50.5]],
  ["04", [436.1, -52.8], [432.7, -71], [415.6, -84.7], [412.2, -80.2], [428.1, -68.8], [430.4, -57.4], [425.8, -56.2], [404.2, -69.9], [400.7, -68.8]],
  ["05", [466.9, -66.5], [452.1, -99.6], [447.5, -98.4], [460.1, -71], [445.2, -87], [439.5, -88.2]],
  ["06", [505.7, -80.2], [504.5, -92.7], [479.5, -91.6], [479.5, -96.1], [505.7, -96.1], [478.3, -105.3]],
  ["07", [531.9, -61.9], [547.9, -93.9], [525.1, -92.7], [525.1, -96.1], [545.6, -97.3], [521.7, -103]],
  ["08", [537.6, -35.7], [593.5, -35.7], [618.6, -46], [618.6, -53.9]],
  ["09", [539.9, 6.5], [595.8, 6.5], [620.9, -6], [620.9, -11.7]],
  ["10", [506.8, 43], [552.5, 93.2], [562.7, 129.7], [567.3, 128.6]],
  ["11", [472.6, 57.8], [487.4, 87.5], [509.1, 87.5], [513.7, 116], [520.5, 116]],
  ["12", [457.8, 64.7], [470.3, 87.5], [443, 86.4], [443, 90.9], [458.9, 92.1], [468, 117.2], [472.6, 117.2]],
  ["13", [427, 67], [420.1, 86.4], [398.5, 87.5], [398.5, 93.2], [416.7, 93.2], [430.4, 127.4], [437.2, 127.4]],
  ["14", [382.5, 60.1], [381.4, 89.8], [359.7, 88.6], [359.7, 92.1], [373.4, 93.2], [380.2, 118.3], [384.8, 119.4]],
  ["15", [336.9, 53.3], [338, 89.8], [319.8, 90.9], [319.8, 94.4], [330, 93.2], [343.7, 133.1], [350.6, 133.1]],
  ["16", [293.5, 51], [291.2, 87.5], [275.3, 88.6], [275.3, 92.1], [285.5, 92.1], [294.7, 125.2], [301.5, 126.3]],
  ["17", [250.2, 51], [245.6, 92.1], [230.8, 90.9], [229.6, 94.4], [239.9, 95.5], [251.3, 125.2], [255.9, 125.2]],
  ["18", [202.3, 52.1], [205.7, 121.7], [213.7, 122.9]],
  ["19", [160.1, 52.1], [161.2, 92.1], [171.5, 133.1], [178.3, 133.1]],
  ["20", [104.2, 53.3], [105.3, 90.9], [111, 122.9], [116.7, 125.2]],
  ["21", [55.1, 63.6], [54, 98.9], [64.2, 98.9], [63.1, 126.3]],
  ["22A/B", [-16.7, 64.7], [-15.6, 90.9], [2.6, 89.8], [4.9, 116], [10.6, 119.4]],
  ["22A/B", [-15.6, 90.9], [-11, 129.7], [-3.1, 130.9]],
  ["23A/B", [-105.7, 64.7], [-105.7, 93.2], [-82.9, 93.2], [-82.9, 116], [-76.1, 119.4]],
  ["23A/B", [-105.7, 93.2], [-94.3, 140], [-86.3, 141.1]],
  ["24A/B", [-192.4, 55.6], [-190.1, 92.1], [-171.9, 90.9], [-169.6, 120.6], [-163.9, 120.6]],
  ["24A/B", [-190.1, 92.1], [-189, 130.9], [-182.2, 130.9]],
  ["25A/B", [-276.8, 56.7], [-278, 97.8], [-257.4, 97.8], [-258.6, 119.4], [-247.2, 119.4]],
  ["25A/B", [-263.1, 97.8], [-263.1, 103.5], [-273.4, 104.6], [-272.3, 134.3], [-263.1, 134.3]],
  ["26A/B", [-360.1, 64.7], [-374.9, 100.1], [-341.8, 97.8], [-330.4, 128.6], [-323.6, 128.6]],
  ["26A/B", [-348.7, 98.9], [-348.7, 105.8], [-356.7, 105.8], [-331.6, 140], [-323.6, 140]],
  ["27A/B", [-445.7, 81.8], [-463.9, 100.1], [-428.5, 98.9], [-425.1, 120.6], [-419.4, 124]],
  ["27A/B", [-433.1, 98.9], [-433.1, 106.9], [-442.2, 106.9], [-441.1, 136.6], [-436.5, 136.6]],
  ["28A/B", [-518.7, 94.4], [-528.9, 108], [-531.2, 138.8], [-525.5, 141.1]],
  ["28A/B", [-494.7, 63.6], [-518.7, 94.4], [-509.5, 102.3], [-508.4, 120.6], [-501.5, 126.3]],
  ["29", [-546, 105.8], [-551.7, 100.1], [-572.3, 127.4], [-566.6, 133.1]],
  ["29", [-507.2, 57.8], [-546, 105.8], [-556.3, 121.7], [-552.9, 126.3]],
  ["30", [-525.5, 49.9], [-560.9, 95.5], [-589.4, 98.9], [-589.4, 106.9]],
  ["31A/B", [-568.8, -32.3], [-567.7, 2], [-557.4, 31.6]],
  ["31A/B", [-534.6, -3.7], [-563.1, -32.3], [-572.3, -32.3], [-573.4, -6], [-598.5, -7.2], [-598.5, 3.1]],
  ["32", [-546, -89.3], [-546, -93.9], [-572.3, -93.9], [-572.3, -89.3], [-565.4, -89.3], [-565.4, -84.7], [-576.8, -75.6], [-576.8, -72.2]],
  ["32", [-518.7, -59.6], [-536.9, -89.3], [-560.9, -90.4], [-562, -85.9], [-551.7, -85.9], [-563.1, -75.6]],
  ["33", [-495.8, -60.8], [-497, -92.7], [-503.8, -92.7], [-503.8, -74.5], [-506.1, -74.5], [-506.1, -93.9], [-510.7, -107.6], [-516.4, -111]],
  ["34", [-479.9, -55.1], [-465, -87], [-468.5, -88.2], [-477.6, -67.6], [-475.3, -89.3], [-479.9, -92.7]],
  ["35", [-433.1, -35.7], [-425.1, -72.2], [-429.7, -73.3], [-434.2, -50.5], [-436.5, -75.6], [-443.4, -79]],
  ["36", [-398.9, -22], [-386.3, -50.5], [-389.8, -51.7], [-400, -32.3], [-396.6, -53.9]],
];
/** Narrow-body jet, 37.6 m long and 35.8 m wide, nose at the origin and tail towards +Z. */
function plane() {
  const L = 37.6, r = 2.0, pos = [], sec = [[0, 0.05, -0.5], [0.8, 0.8, -0.3], [2.2, 1.4, -0.1], [4.5, 1.92, 0], [7, r, 0], [25, r, 0], [30, 1.6, 0.35], [34, 1.0, 0.8], [37.6, 0.25, 1.25]], K = 14, at = ([z, q, y], k) => [q * sin((2 * PI * k) / K), 3.75 + y + q * 1.03 * cos((2 * PI * k) / K), z];
  for (let i = 1; i < sec.length; i++) for (let k = 0; k < K; k++) { const [a, b, c, d] = [at(sec[i - 1], k), at(sec[i], k), at(sec[i], k + 1), at(sec[i - 1], k + 1)]; quad(pos, a, b, c, d); } smooth(pos, white);
  const wing = (pts, y0, y1, th) => { for (const s of [-1, 1]) { const g = new T.Shape(pts.map(([a, b]) => new T.Vector2(a, -b))), e = new T.ExtrudeGeometry(g, { depth: th, bevelEnabled: false }).rotateX(-PI / 2), p = e.attributes.position; for (let i = 0; i < p.count; i++) { p.setY(i, p.getY(i) + mix(y0, y1, p.getX(i) / 17.9)); if (s < 0) p.setX(i, -p.getX(i)); } if (s < 0) for (let i = 0; i < p.count; i += 3) { const v = [p.getX(i), p.getY(i), p.getZ(i)]; p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)); p.setXYZ(i + 1, ...v); } e.computeVertexNormals(); m.add(e, white); } };
  wing([[1.6, 11.5], [17.9, 20.6], [17.9, 22.2], [6.5, 19.2], [1.6, 19.2]], 2.6, 4.2, 0.35); wing([[0.6, 31.5], [6.2, 35.2], [6.2, 36.6], [0.6, 35.6]], 4.6, 5.0, 0.2); m.panel([[-29.5, 5.6], [-34.2, 11.8], [-36.6, 11.8], [-36, 5.2]].map(([a, b]) => [a, b]), [], 0.3, 0, 0, 0, white);
  m.chunks.pop(); m.at(0, 0, 0, PI / 2, () => m.panel([[-29.5, 5.6], [-36, 5.2], [-36.6, 11.8], [-34.2, 11.8]], [], 0.3, 0, 0, -0.15, grey)); for (const s of [-1, 1]) { m.add(new T.CylinderGeometry(1.05, 0.8, 4.4, 14).rotateX(PI / 2).translate(s * 5.75, 1.75, 13), grey); m.add(new T.CylinderGeometry(0.85, 0.85, 0.1, 14).rotateX(PI / 2).translate(s * 5.75, 1.75, 10.76), black); m.box(0.3, 1.2, 2.6, s * 5.75, 2.4, 14, white); m.rod([s * 3.8, 0.5, 18], [s * 3.4, 3, 18], 0.15, steel, 6).ball(0.58, s * 3.8, 0.58, 18, black, 1, 8); } m.rod([0, 0.4, 5], [0, 2.2, 5], 0.12, steel, 6).ball(0.4, 0, 0.4, 5, black, 1, 8); m.box(2.5, 0.55, 0.5, 0, 4.1, 1.95, black); for (const s of [-1, 1]) m.row(36, 0.55, (z) => m.box(0.05, 0.32, 0.24, s * 1.985, 4.15, 16 + z, black));
}
const far = (p, a, b) => { const [u, v] = [b[0] - a[0], b[1] - a[1]], t = max(0, min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v || 1))); return Math.hypot(p[0] - a[0] - u * t, p[1] - a[1] - v * t); };
const LINES = BRIDGES.map(([, ...p]) => p), jets = [], cab = 4.6; // cab: middle of the opening at the aircraft door
LINES.forEach((p, id) => {
  const L = (i) => Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]), n = p.length - 1, headed = L(n - 1) < 10, tele = headed ? n - 2 : n - 1, joined = (i) => i >= 0 && LINES.some((q, k) => k !== id && far(q[0], p[i], p[i + 1]) < 2.5), slope = tele > 0 && !joined(tele - 1), y = p.map((_, i) => (i > tele ? cab : i === tele && slope ? 6.6 : F + 1.7)), P = (i, dy = 0) => [p[i][0], y[i] + dy, p[i][1]];
  for (let i = 0; i < tele; i++) { beam(m, P(i), P(i + 1), 3, 3, [0, 1, 0], band); beam(m, P(i, 0.25), P(i + 1, 0.25), 3.14, 1.1, [0, 1, 0], glass); beam(m, P(i, 1.6), P(i + 1, 1.6), 3.5, 0.24, [0, 1, 0], edge); const k = Math.floor(L(i) / 15); for (let j = 1; j <= k; j++) { const t = j / (k + 1); m.box(1.1, mix(y[i], y[i + 1], t) - 1.5, 1.1, mix(p[i][0], p[i + 1][0], t), 0, mix(p[i][1], p[i + 1][1], t), conc); } }
  for (let i = 1; i <= tele; i++) m.cyl(i === tele ? 2.5 : 1.95, i === tele ? 2.5 : 1.95, i === tele ? 3.7 : 3.3, p[i][0], y[i] - 1.7, p[i][1], i === tele ? white : band, 16).cyl(0.55, 0.55, y[i] - 1.7, p[i][0], 0, p[i][1], conc, 10);
  const A = P(tele, -0.1), B = P(tele + 1, 0), at = (t) => A.map((v, i) => mix(v, B[i], t)), leg = at(0.82); beam(m, A, at(0.58), 3.1, 3.05, [0, 1, 0], tunnel); beam(m, at(0.42), B, 2.7, 2.65, [0, 1, 0], tunnel); for (const [t0, t1, w, h] of [[0, 0.58, 3.25, 3.1], [0.42, 1, 2.85, 2.7]]) { const r = Math.round(((t1 - t0) * L(tele)) / 2.6); for (let k = 0; k <= r; k++) { const t = mix(t0, t1, k / r); beam(m, at(t - 0.004), at(t + 0.004), w, h, [0, 1, 0], white); } for (const s of [-1, 1]) beam(m, at(t0).map((v, i) => v + (i === 1 ? (s * h) / 2 : 0)), at(t1).map((v, i) => v + (i === 1 ? (s * h) / 2 : 0)), w, 0.2, [0, 1, 0], white); }
  const [ux, uz] = [(B[0] - A[0]) / L(tele), (B[2] - A[2]) / L(tele)]; for (const s of [-1.2, 1.2]) { const [x, z] = [leg[0] - uz * s, leg[2] + ux * s]; m.rod([x, 0.5, z], [x, leg[1], z], 0.2, steel, 6).ball(0.55, x, 0.55, z, black, 1, 8); }
  if (!headed) { m.cyl(2, 2, 3.2, p[n][0], y[n] - 1.6, p[n][1], white, 14); return; }
  const l = L(n - 1), d = [(p[n][0] - p[n - 1][0]) / l, (p[n][1] - p[n - 1][1]) / l]; m.cyl(2.1, 2.1, 3.4, p[n - 1][0], cab - 1.7, p[n - 1][1], white, 16); beam(m, P(n - 1), [p[n][0] - d[0] * 0.4, cab, p[n][1] - d[1] * 0.4], 3.5, 3.2, [0, 1, 0], white); beam(m, [p[n][0] - d[0] * 0.5, cab, p[n][1] - d[1] * 0.5], [p[n][0] - d[0] * 0.1, cab, p[n][1] - d[1] * 0.1], 3.8, 3.5, [0, 1, 0], black);
  // The bridge meets the left side of the aircraft, five metres behind its nose.
  const nose = [d[1], -d[0]], tip = [p[n][0] + d[0] * 2 + nose[0] * 5, p[n][1] + d[1] * 2 + nose[1] * 5], spot = (a, o) => [tip[0] - nose[0] * a + d[0] * o, tip[1] - nose[1] * a + d[1] * o], body = [[spot(0, 0), spot(37.6, 0), 2.4], [spot(14, 0), spot(22, 17.9), 3], [spot(14, 0), spot(22, -17.9), 3], [spot(35, -6), spot(35, 6), 2]];
  const gap = (a, b) => { let v = 1e9; for (let k = 0; k <= 20; k++) v = min(v, far([mix(a[0][0], a[1][0], k / 20), mix(a[0][1], a[1][1], k / 20)], b[0], b[1])); return v - a[2] - (b[2] ?? 0); };
  if (Number(BRIDGES[id][0].slice(0, 2)) % 3 === 1 || LINES.some((q, k) => q.some((_, i) => i && !(k === id && i >= n - 1) && body.some((b) => gap(b, [q[i - 1], q[i], 2]) < 0.8))) || EDGE.some((_, i) => body.some((b) => gap(b, [EDGE[i], EDGE[(i + 1) % EDGE.length], 0]) < 3)) || jets.some((j) => j.some((a) => body.some((b) => gap(b, a) < 4)))) return;
  jets.push(body); m.at(tip[0], 0, tip[1], Math.atan2(-nose[0], -nose[1]), plane);
});
console.log("aircraft", jets.length);
await m.finish({ edge: 9, reach: 12, rays: 24 });
