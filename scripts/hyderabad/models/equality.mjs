// Statue of Equality, Muchintal, 2022. Published heights: Bhadra Vedi 54 ft, lotus seat 27 ft, seated figure 108 ft,
// staff 135 ft, 216 ft in all, with 54 petals, 36 elephants and 18 emblems. Mapped outlines give the stepped terraces,
// the ring of 108 shrines, the gateways and the tapering stair. The model faces +Z, which is north on the map.
import * as T from "three";
import { Model, PI, abs, arch, cos, dark, hypot, mat, max, min, mix, sd, sin, smoothstep, sqrt } from "./kit.mjs";

const m = new Model("equality"), VEDI = 16.46, LOTUS = 8.23, SEAT = VEDI + LOTUS;
const pink = mat(0xcfae9f, "ashlar", 0.12), rose = mat(0xc2998a, "ashlar", 0.2), pale = mat(0xdcc2b4, "smooth", 0, 0.75), floor = mat(0xc6a899, "paving", 0.3), recess = mat(0x6b5148, "smooth", 0, 0.9),
  gild = mat(0xcf9f3f, "smooth", 0, 0.34, 0.72), black = mat(0x3a3a3d, "smooth", 0, 0.42), granite = mat(0x96938f, "ashlar", 0.4), slate = mat(0xaaa7a2, "concrete", 0.45), shrine = mat(0x7f7d7c, "ashlar", 0.35),
  bed = mat(0x8d4a38, "grass", 0.2), white = mat(0xe9e6e0, "smooth", 0, 0.6), water = mat(0x50747c, "smooth", 0, 0.1, 0.2), blue = mat(0x5f86b4, "smooth", 0, 0.45);
const { join, cut, limb, egg } = sd;

// ---------------------------------------------------------------- plan helpers
const area = (r) => r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0);
/** Move every edge of a ring outward by d, with true mitres. */
const grow = (r, d) => { const n = r.length, a = area(r) > 0 ? -1 : 1; return r.map((p, i) => { const o = r[(i + n - 1) % n], q = r[(i + 1) % n], u = hypot(p[0] - o[0], p[1] - o[1]), v = hypot(q[0] - p[0], q[1] - p[1]), e = [-(p[1] - o[1]) / u, (p[0] - o[0]) / u], f = [-(q[1] - p[1]) / v, (q[0] - p[0]) / v], k = (a * d) / (1 + e[0] * f[0] + e[1] * f[1]); return [p[0] + k * (e[0] + f[0]), p[1] + k * (e[1] + f[1])]; }); };
/** Moulding [[outset, y], …] carried round a ring with mitred corners. */
const sweep = (ring, profile, stone) => {
  const R = profile.map(([o]) => grow(ring, o)), n = ring.length, pos = [];
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < n; i++) { const [p, q] = area(ring) > 0 ? [(i + 1) % n, i] : [i, (i + 1) % n], at = (k, c) => [R[k][c][0], profile[k][1], R[k][c][1]]; pos.push(...at(j, p), ...at(j, q), ...at(j + 1, p), ...at(j + 1, p), ...at(j, q), ...at(j + 1, q)); }
  const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); m.add(g, stone);
};
/** Whole ring of a plan that is symmetrical both ways, from its +X +Z quarter listed front to side. */
const whole = (q) => { const back = q.map(([x, z]) => [x, -z]).reverse(), right = [...q, ...back]; return [...right, ...right.map(([x, z]) => [-x, z]).reverse()]; };

// ---------------------------------------------------------------- small carved pieces
const cap = (w, h, stone) => m.turn([[w * 0.42, 0], [w * 0.52, h * 0.16], [w * 0.5, h * 0.34], [w * 0.3, h * 0.56], [w * 0.12, h * 0.66], [w * 0.17, h * 0.73], [w * 0.06, h * 0.8], [0.01, h]], stone, { flutes: 8, depth: 0.05 });
const pyramid = (w, y, h, out, stone) => { const a = w / 2 + out, b = w / 2; m.loft([[-1, -1], [1, -1], [1, 1], [-1, 1]], [[a, y], [a, y + h * 0.18], [b * 0.92, y + h]], stone); };
/** Shrine tower standing on a gallery roof. Three alternating Dravidian forms. */
const tower = (kind, stone = shrine) => {
  m.box(3.6, 0.45, 3.6, 0, 0, 0, stone).box(2.9, 1.2, 2.9, 0, 0.45, 0, stone); m.ring(4, () => m.box(0.9, 0.95, 0.12, 0, 0.55, 1.47, black));
  pyramid(2.9, 1.6, 0.42, 0.42, slate);
  if (kind === 0) { m.box(2.2, 0.62, 2.2, 0, 2.0, 0, stone); m.ring(4, () => { m.box(0.6, 0.5, 0.2, 0.78, 2.05, 1.12, slate).box(0.6, 0.5, 0.2, -0.78, 2.05, 1.12, slate); }); pyramid(2.2, 2.6, 0.32, 0.3, slate); m.box(1.5, 0.5, 1.5, 0, 2.9, 0, stone); m.at(0, 3.4, 0, 0, () => cap(2.5, 1.7, stone)); }
  else if (kind === 1) { m.cyl(1.05, 1.0, 0.7, 0, 2.0, 0, stone, 8); m.at(0, 2.7, 0, 0, () => cap(3.5, 2.4, stone)); }
  else { m.box(2.5, 0.6, 1.9, 0, 2.0, 0, stone); pyramid(2.2, 2.55, 0.25, 0.3, slate); const g = new T.CylinderGeometry(0.85, 0.85, 2.5, 14, 1).rotateZ(PI / 2).scale(1, 1.15, 1).translate(0, 3.35, 0); m.add(g, stone); m.row(3, 0.8, (x) => m.cyl(0.13, 0.02, 0.6, x, 4.25, 0, stone, 6)); }
};

// ---------------------------------------------------------------- ring of black-pillared galleries, 27 shrines in each of four wings
const ROOF = 6.3, CX = -0.3, CZ = 2.2, vimana = [];
for (const [sx, sz, h] of [[1, 1, 31.1], [-1, 1, 19.5], [1, -1, 6.8], [-1, -1, 6.8]]) {
  const plan = [[115.5, 6.6], [115.5, 55], [91, 55], [91, 91.5], [54.4, 91.5], [54.4, 117.3], [h, 117.3], [h, 101], [37.5, 101], [37.5, 76], [75.8, 76], [75.8, 39], [101, 39], [101, 6.6]].map(([x, z]) => [x * sx + CX, z * sz + CZ]);
  m.slab(plan, [], 0, 1.0, granite); sweep(plan, [[0.35, 0], [0.35, 0.35], [0.1, 0.4], [0.1, 1.0], [-0.1, 1.0]], granite);
  m.slab(grow(plan, -3.2), [], 1, 4.2, black).slab(plan, [], ROOF - 0.55, 0.6, slate);
  sweep(plan, [[-0.3, 4.75], [0, 4.75], [0, 5.05], [1.9, 4.5], [1.9, 4.68], [0.15, 6.0], [0.15, ROOF], [-0.2, ROOF + 0.05]], slate);
  m.walls(plan, (l) => {
    const n = max(1, Math.round((l - 1) / 3.7));
    m.row(n + 1, (l - 1.1) / n, (x) => m.box(0.8, 0.9, 0.8, x, 1.0, -0.55, black).cyl(0.36, 0.32, 2.2, x, 1.9, -0.55, black, 8).box(0.95, 0.7, 0.85, x, 4.05, -0.55, black));
    const k = max(1, Math.round(l / 2.4)); m.row(k, l / k, (x) => m.panel(arch(1.0, 0.28, 0.5, "round", 4), [], 0.16, x, ROOF, 0, slate).ball(0.17, x, ROOF + 0.88, 0.08, slate, 1.3, 5));
  });
  // Paved roof with the raised square slabs seen from above.
  const outer = plan.slice(0, 7), mid = grow(plan, -2.6).slice(0, 7); let run = 0; const legs = mid.slice(1).map((q, i) => hypot(q[0] - mid[i][0], q[1] - mid[i][1])), total = legs.reduce((a, b) => a + b), gap = total / 26.001; void outer;
  legs.forEach((l, i) => { for (; run <= l + 1e-6; run += gap) { const t = run / l, a = mid[i], b = mid[i + 1]; vimana.push([mix(a[0], b[0], t), mix(a[1], b[1], t), Math.atan2(b[1] - a[1], b[0] - a[0])]); } run -= l; });
}
vimana.forEach(([x, z, a], i) => m.at(x, ROOF, z, abs(sin(a)) > 0.5 ? PI / 2 : 0, () => tower(i % 3)));
// Gateways between the wings.
for (const [x, z, w, d, t] of [[-106.2, 4.2, 10.2, 14, PI / 2], [108.2, 0.6, 9.4, 14, PI / 2], [-1.4, -105.3, 10.4, 14, 0]]) m.at(x, 0, z, t, () => {
  m.box(w, 0.5, d, 0, 0, 0, granite); for (const s of [-1, 1]) m.row(4, 4, (k) => m.box(0.9, 5.6, 0.9, s * (w / 2 - 1), 0.5, k, shrine));
  m.box(w, 0.9, d, 0, 6.1, 0, slate); pyramid(w, 6.9, 0.9, 0.9, slate); m.box(w - 1.6, 1.0, d - 2, 0, 7.7, 0, shrine); m.row(3, 3.1, (k) => m.at(k, 8.6, d / 2 - 2.6, 0, () => tower(k ? 0 : 2))); m.row(3, 3.1, (k) => m.at(k, 8.6, -d / 2 + 2.6, 0, () => tower(k ? 0 : 2)));
});

// ---------------------------------------------------------------- Bhadra Vedi: two stepped terraces and the ring for the lotus
const low = whole([[12.3, 43.4], [12.3, 41.6], [24.4, 41.6], [24.4, 34.6], [34.6, 34.6], [34.6, 24.6], [41, 24.6], [41, 12.8], [45.4, 12.8]]), T1 = 6.3;
const high = whole([[10.8, 28.7], [14.7, 25], [19.4, 29.7], [29.6, 19.5], [24.9, 14.8], [28.6, 11.2]]), T2 = 15.5;
const terrace = (ring, y, top, bay, deep) => {
  const h = top - y; m.slab(ring, [], y, h, pink);
  sweep(ring, [[0.75, y], [0.75, y + 0.45], [0.5, y + 0.6], [0.55, y + 0.95], [0.2, y + 1.15], [0, y + 1.2]], rose);
  sweep(ring, [[0, top - 1.35], [0.25, top - 1.3], [0.3, top - 1.05], [1.25, top - 0.75], [1.25, top - 0.55], [0.5, top - 0.05], [0.35, top + 0.02], [-0.3, top + 0.04]], pale);
  m.slab(ring, [], top - 0.04, 0.06, floor);
  m.walls(ring, (l) => {
    if (l < 2.2) return; const n = max(1, Math.round(l / bay)), s = l / n;
    m.row(n + 1, (l - 0.5) / n, (x) => { m.box(0.52, h - 2.2, 0.3, x, y + 1.0, 0.1, pink).box(0.8, 0.35, 0.5, x, top - 1.65, 0.12, pale).box(0.7, 0.3, 0.42, x, y + h * 0.55, 0.12, pale); });
    m.row(n, s, (x, i) => {
      const open = deep && (i % 2 === (n > 2 ? 1 : 0) || n === 1), w = s * 0.5, k = h - 3.1;
      m.box(w, k, 0.12, x, y + 1.25, 0.02, open ? dark : recess).box(w + 0.5, 0.22, 0.35, x, y + 1.25 + k, 0.1, pale); for (const q of [-1, 1]) m.box(0.2, k, 0.3, x + q * (w / 2 + 0.1), y + 1.25, 0.08, pale);
      if (!open) m.panel(arch(w * 0.62, k * 0.42, k * 0.22, "round", 5), [], 0.16, x, y + 1.7, 0.02, rose);
    });
    m.at(0, top, -0.25, 0, () => m.rail(l - 0.3, 1.15, 0, 0, 0, pale, 0.62, 4.6));
  });
};
terrace(low, 0, T1, 3.3, true); terrace(high, T1, T2, 3.1, true);
// Light wells in the four corner bastions and on the lower roof beside them.
for (const s of [-1, 1]) for (const q of [-1, 1]) {
  m.at(s * 21.9, 0, q * 22.1, PI / 4, () => { m.box(6.2, 0.05, 6.2, 0, T2 + 0.03, 0, dark); m.ring(4, () => m.box(7.2, 1.15, 0.5, 0, T2, 3.35, pale)); });
  m.box(4.6, 0.05, 4.6, s * 36.6, T1 + 0.03, q * 18.4, dark); m.at(s * 36.6, 0, q * 18.4, 0, () => m.ring(4, () => m.box(5.4, 1.0, 0.4, 0, T1, 2.5, pale)));
}
// Ring round the lotus: white walk, low wall and shallow pool.
m.turn([[25.0, T2], [25.0, T2 + 0.5], [24.7, VEDI], [21.2, VEDI + 0.02], [21.2, VEDI + 0.45], [20.7, VEDI + 0.45], [20.7, VEDI - 0.35]], white, { seg: 96 }); m.turn([[20.8, VEDI - 0.3], [12, VEDI - 0.29]], water, { seg: 72 }); m.cyl(15, 15, 0.9, 0, T2, 0, gild, 64);
m.ring(60, () => m.box(0.14, 1.0, 0.14, 0, VEDI, 24.55, gild)); m.turn([[24.62, VEDI + 1.0], [24.48, VEDI + 1.08], [24.4, VEDI + 1.0], [24.62, VEDI + 1.0]], gild, { seg: 96 });
// Shrine block projecting to the south, level with the upper terrace.
m.at(0, 0, 0, PI, () => {
  const back = [[-12.2, 28], [-12.2, 49.6], [12.2, 49.6], [12.2, 28]]; terrace(back.map(([x, z]) => [x, z]), 0, T2, 3.5, false);
  m.box(15.5, 1.2, 8.6, 0, T2, 40.5, pink); pyramid(8.6, T2 + 1.2, 1.1, 0.9, pale); m.at(0, 0, 40.5, 0, () => { m.box(16.5, 0.35, 9.6, 0, T2 + 1.2, 0, pale).box(12.5, 0.9, 6, 0, T2 + 1.55, 0, pink).box(13.4, 0.3, 6.9, 0, T2 + 2.45, 0, pale).box(9.5, 0.7, 3.4, 0, T2 + 2.75, 0, pink).box(10.2, 0.25, 4.1, 0, T2 + 3.45, 0, pale); m.row(5, 1.9, (x) => m.cyl(0.24, 0.02, 0.9, x, T2 + 3.7, 0, pale, 8)); });
});

// ---------------------------------------------------------------- grand stair with ten roofed pavilions stepping up each side
const Z0 = 28.4, Z1 = 118, N = 108, wide = (z) => mix(6.9, 9.8, (z - Z0) / (Z1 - Z0)), level = (z) => T2 * (1 - (z - Z0) / (Z1 - Z0)), hole = (z) => (z > 70 && z < 94) || z > 107;
for (let i = 0; i < N; i++) {
  const a = Z0 + (i * (Z1 - Z0)) / N, b = Z0 + ((i + 1) * (Z1 - Z0)) / N, y = T2 * (1 - i / N), w = wide((a + b) / 2) - 1.4;
  if (hole((a + b) / 2)) for (const s of [-1, 1]) m.box(w - 2.3, y, b - a + 0.01, s * (w / 2 + 1.15), 0, (a + b) / 2, floor); else m.box(2 * w, y, b - a + 0.01, 0, 0, (a + b) / 2, floor);
}
for (const [a, b, y] of [[70, 94, 0.4], [107, 118, 0.2]]) { m.box(4.6, 0.1, b - a, 0, y, (a + b) / 2, recess); for (const s of [-1, 1]) for (let z = a; z < b - 0.1; z += 2) m.box(0.32, 1.1, 2.0, s * 2.4, level(z + 1) + 0.1, z + 1, pale); m.box(4.8, 1.2, 0.35, 0, level(a), a, pale); }
m.steps(26, 4, 0.16, 0.5, 0, 0, Z1, floor);
for (const s of [-1, 1]) for (let i = 0; i < 10; i++) {
  const step = (Z1 - Z0 - 1) / 10, z = Z0 + 1 + (i + 0.5) * step, y = level(z) + 0.7, x = s * (wide(z) - 0.1);
  m.at(x, 0, z, 0, () => {
    m.box(3.5, y - 0.1, step + 0.02, 0, 0, 0, pink).box(3.8, 0.5, step + 0.02, 0, max(0, y - 0.6), 0, rose); // Carriage of the stair, stepped with it.
    for (const q of [-1, 1]) for (const p of [-1, 1]) m.box(0.72, 3.0, 0.72, q * 1.1, y - 0.1, p * 2.3, pink).box(0.95, 0.4, 0.95, q * 1.1, y - 0.1, p * 2.3, rose).box(1.05, 0.4, 1.05, q * 1.1, y + 2.55, p * 2.3, pale);
    m.box(3.2, 0.7, 5.9, 0, y + 2.9, 0, pink);
    m.loft([[-1, -1], [1, -1], [1, 1], [-1, 1]], [[2.45, y + 3.5, 3.75], [2.45, y + 3.68, 3.75], [1.35, y + 4.35, 2.4], [1.35, y + 4.75, 2.4]], pale); m.box(2.3, 0.5, 2.9, 0, y + 4.7, 0, pink); m.at(0, y + 5.15, 0, 0, () => cap(3.6, 2.3, pale));
    for (const q of [-1, 1]) for (const p of [-1, 1]) m.at(q * 1.35, y + 4.3, p * 2.5, 0, () => cap(1.0, 1.0, rose));
    for (const p of [-1, 1]) m.panel(arch(1.7, 0.4, 0.95, "round", 5), [], 0.2, 0, y + 4.05, p > 0 ? 2.75 : -2.95, rose);
  });
}

// ---------------------------------------------------------------- lotus seat: 36 elephants, then three rows of 18 petals
/** Curved petal with thickness, from a path of [radius, y] and a half angle. */
const petal = (path, half, lip, stone) => {
  const V = 9, U = 8, P = (u, v, k) => { const t = v * (path.length - 1), i = min(path.length - 2, Math.floor(t)), f = t - i, r = mix(path[i][0], path[i + 1][0], f), y = mix(path[i][1], path[i + 1][1], f), w = v < 0.5 ? mix(0.86, 1, sin(v * PI)) : sqrt(max(0, 1 - ((v - 0.5) / 0.5) ** 2.6)), rim = 0.16 * smoothstep(0.72, 0.95, max(abs(u), v)), rib = 0.1 * Math.exp(-((u / 0.13) ** 2)), R = r - 0.9 * u * u * (0.4 + 0.6 * v) + rim + rib - k, a = u * half * w; return [sin(a) * R, y + lip * abs(u) ** 2 * v - k * 0.3, cos(a) * R]; }, pos = [];
  for (const k of [0, 0.22]) for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const q = [P((2 * i) / U - 1, j / V, k), P((2 * (i + 1)) / U - 1, j / V, k), P((2 * i) / U - 1, (j + 1) / V, k), P((2 * (i + 1)) / U - 1, (j + 1) / V, k)]; if (k) pos.push(...q[0], ...q[2], ...q[1], ...q[1], ...q[2], ...q[3]); else pos.push(...q[0], ...q[1], ...q[2], ...q[2], ...q[1], ...q[3]); }
  const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); m.add(g, stone);
};
m.at(0, VEDI, 0, 0, () => {
  m.turn([[11.4, -0.6], [11.4, 0.3], [10.9, 0.5], [10.9, 2.3], [12.6, 2.9], [13.4, 3.3], [13.5, 3.9], [12.6, 4.2], [12.5, 5.6], [13.3, 6.4], [14.4, 7.6], [14.5, LOTUS - 0.1], [14.2, LOTUS], [0.01, LOTUS]], gild, { seg: 72 });
  m.ring(36, () => { // Elephant fronts carrying the seat.
    m.ball(0.62, 0, 1.75, 12.55, gild, 1.12, 10).ball(0.36, 0.3, 2.3, 12.75, gild, 0.9, 8).ball(0.36, -0.3, 2.3, 12.75, gild, 0.9, 8).tube([[0, 1.7, 13.0], [0, 1.2, 13.35], [0, 0.55, 13.3], [0.1, 0.15, 13.45]], 0.2, gild, 7, 8);
    for (const s of [-1, 1]) { m.add(new T.SphereGeometry(0.5, 8, 6).scale(0.85, 1.25, 0.25).rotateY(s * 0.5).translate(s * 0.72, 1.6, 12.35), gild).cyl(0.27, 0.25, 1.5, s * 0.5, 0, 12.35, gild, 8).rod([s * 0.3, 1.35, 13.0], [s * 0.42, 1.0, 13.6], 0.07, gild, 5, 0.03); }
    m.box(1.5, 0.35, 1.6, 0, 2.55, 12.2, gild);
  });
  const h = PI / 18;
  m.ring(18, () => petal([[12.9, 4.15], [13.9, 4.05], [14.9, 3.6], [15.3, 2.95], [15.7, 2.65]], h * 0.99, -0.1, gild), h);
  m.ring(18, () => petal([[12.7, 4.1], [14.4, 4.3], [15.4, 5.2], [15.5, 6.2], [16.2, 6.75]], h * 1.0, 0.1, gild));
  m.ring(18, () => petal([[13.0, 6.3], [14.5, 6.5], [15.3, 7.2], [15.6, 7.9], [16.4, 8.45]], h * 1.0, 0.1, gild), h);
  m.turn([[13.4, 6.2], [14.6, 6.45], [14.9, 6.9], [14.6, 7.3]], gild, { seg: 72 }); m.ring(90, () => m.ball(0.17, 0, 4.12, 13.35, gild, 1, 5));
  m.ring(18, (i) => { m.cyl(0.26, 0.12, 0.5, 0, LOTUS - 0.1, 14.7, gild, 8); if (i % 2) m.add(new T.TorusGeometry(0.42, 0.11, 6, 14).translate(0, LOTUS + 0.85, 14.7), gild).ball(0.18, 0, LOTUS + 0.85, 14.7, gild, 1, 6); else m.ball(0.42, 0, LOTUS + 0.8, 14.7, gild, 1.25, 8).cyl(0.1, 0.02, 0.4, 0, LOTUS + 1.25, 14.7, gild, 6); });
  // Sattari, the stepped crown-like vessel at his left knee.
  m.turn([[2.5, 0], [2.5, 0.35], [2.2, 0.45], [2.25, 1.3], [2.0, 1.4], [2.0, 1.55], [1.75, 1.65], [1.75, 2.4], [1.5, 2.5], [1.5, 2.65], [1.25, 2.75], [1.2, 3.4], [0.95, 3.55], [0.75, 3.9], [0.35, 4.15], [0.55, 4.5], [0.5, 4.9], [0.01, 5.3]], gild, { flutes: 14, depth: 0.03, x: 6.6, y: LOTUS, z: 10.6 });
});

// ---------------------------------------------------------------- Ramanuja, 32.9 m seated, palms joined. +X is his left.
const BZ = (y) => mix(-4.9, -3.9, smoothstep(3, 19, y)); // Spine leans forward slightly.
const girth = [[-1, 8.2, 5.4], [3, 8.0, 5.2], [6, 6.3, 4.4], [8.5, 5.5, 3.9], [12, 5.9, 3.9], [15.5, 6.8, 4.1], [18, 7.6, 3.9], [20, 7.4, 3.1], [21.6, 5.0, 2.4], [23, 2.6, 2.0]];
const waist = (y) => { let i = 0; while (i < girth.length - 2 && y > girth[i + 1][0]) i++; const [p, q] = [girth[i], girth[i + 1]], t = smoothstep(0, 1, (y - p[0]) / (q[0] - p[0])) * 0.5 + max(0, min(1, (y - p[0]) / (q[0] - p[0]))) * 0.5; return [mix(p[1], q[1], t), mix(p[2], q[2], t)]; };
const chest = (x, y) => { const [a, b] = waist(y); return BZ(y) + b * sqrt(max(0.02, 1 - (x / a) ** 2)); };
function body(x, y, z) {
  const [a, b] = waist(y), c = BZ(y); let d = max((hypot(x / a, (z - c) / b) - 1) * b * 0.86, y - 23, -0.3 - y);
  const front = smoothstep(c, c + 2, z);
  d -= front * (0.35 * Math.exp(-(((abs(x) - 3.1) / 2.4) ** 2) - ((y - 16.6) / 2) ** 2) - 0.12 * Math.exp(-((x / 0.35) ** 2)) * smoothstep(9, 12, y) * smoothstep(20, 17, y)); // Chest and breastbone.
  d += 0.22 * Math.exp(-((x / 0.5) ** 2) - ((y - 9.6) / 0.6) ** 2) * front; // Navel.
  d = join(d, limb(x, y, z, [-7.3, 19.1, -4.1], [7.3, 19.1, -4.1], 2.15), 1.4); d = join(d, limb(x, y, z, [0, 19.5, -4], [0, 25.4, -3.4], 2.7, 2.05), 1.5);
  // Dhoti: pleated band at the waist, broad seat.
  const band = smoothstep(4.6, 5.4, y) * smoothstep(8.1, 7.6, y); d -= band * (0.34 + 0.1 * sin(Math.atan2(x, z - c) * 44));
  d = join(d, egg(x, y, z, 0, 2.6, -5.2, 9.0, 3.9, 5.7), 1.2);
  for (const s of [-1, 1]) {
    const knee = s > 0 ? 4.5 : 4.0, folds = 0.13 * sin(y * 2.2 + x * 0.7 * s + z * 0.55) * smoothstep(12.8, 9, abs(x));
    let leg = join(limb(x, y, z, [s * 4.6, 3.6, -3.6], [s * 9.8, knee, 4.2], 4.0, 3.15), limb(x, y, z, [s * 9.7, knee - 0.2, 4.4], [-s * 3.2, 2.1, s < 0 ? 8.9 : 7.3], 3.05, 1.75), 1.3) - folds;
    leg = join(leg, limb(x, y, z, [-s * 3.0, 1.7, s < 0 ? 8.7 : 7.3], [-s * 9.6, 1.35, 7.4], 1.5, 1.15), 0.6);
    d = join(d, leg, 0.55);
    // Foot resting under the other knee, toes outward.
    d = join(d, limb(x, y, z, [-s * 9.6, 1.35, 7.3], [-s * 12.3, 1.35, 6.9], 1.2, 1.15), 0.4); for (let k = 0; k < 5; k++) d = join(d, limb(x, y, z, [-s * 12.3, 0.75 + k * 0.36, 6.5 + k * 0.28], [-s * (13.75 - k * 0.16), 0.6 + k * 0.4, 6.5 + k * 0.28], 0.36, k > 3 ? 0.42 : 0.3), 0.12);
    // Arms, elbows out, wrists meeting in front of the chest.
    let arm = join(limb(x, y, z, [s * 7.7, 18.8, -4.0], [s * 9.0, 11.0, -1.0], 2.35, 1.95), limb(x, y, z, [s * 9.0, 10.9, -0.9], [s * 2.5, 13.2, 3.0], 1.95, 1.08), 0.9);
    const t = (9.0 - s * x) / 6.5; for (const [k, w] of [[0.86, 0.045], [0.95, 0.045]]) arm -= 0.42 * Math.exp(-(((t - k) / w) ** 2)) * smoothstep(-1.6, 0, z) * smoothstep(17, 15, y);
    d = join(d, arm, s * x > 5.6 && y > 15 ? 0.5 : 0.35);
  }
  // Embroidered border along the near shin.
  d -= 0.16 * Math.exp(-(((x + 1.4 + (y - 3) * 0.6) / 0.55) ** 2)) * smoothstep(5, 7, z) * smoothstep(5.6, 4.6, y);
  return d;
}
function hands(x, y, z) {
  let d = 1e9; for (const s of [-1, 1]) {
    d = min(d, limb(x, y, z, [s * 2.4, 13.2, 3.0], [s * 0.95, 14.2, 3.5], 1.05, 1.0)); d = join(d, egg(x, y, z, s * 0.72, 15.7, 3.7, 0.74, 2.2, 1.62), 0.5);
    for (let k = 0; k < 4; k++) { const f = 3.7 + (k - 1.5) * 0.84, l = [20.3, 21.3, 21.6, 20.9][k]; d = join(d, limb(x, y, z, [s * 0.6, 16.6, f], [s * 0.36, l, f * 0.7 + 1.35], 0.47, 0.33), 0.12); }
    d = join(d, limb(x, y, z, [s * 0.95, 14.9, 2.4], [s * 0.6, 18.4, 1.75], 0.6, 0.4), 0.3);
  } return d;
}
function head(x, y, z) {
  // y measured from the seat: chin 23.7, crown 32.9.
  z += 0.35; const ax = abs(x);
  let f = join(egg(x, y, z, 0, 29.3, -3.3, 3.12, 3.62, 3.55), egg(x, y, z, 0, 26.6, -2.35, 2.42, 2.95, 2.5), 1.5); f = join(f, egg(x, y, z, 0, 24.5, -0.75, 0.95, 0.75, 0.75), 0.7);
  for (const s of [-1, 1]) { f = join(f, egg(x, y, z, s * 1.35, 26.2, -0.7, 0.95, 0.95, 0.9), 0.7); f = cut(f, egg(x, y, z, s * 1.12, 27.95, 0.42, 0.92, 0.42, 0.55), 0.35); f = join(f, egg(x, y, z, s * 1.12, 27.88, -0.08, 0.74, 0.4, 0.42), 0.1); }
  f = min(f, 9); f = join(f, limb(x, y, z, [0, 28.5, 0.1], [0, 26.75, 0.78], 0.24, 0.42), 0.32); f = join(f, egg(x, y, z, 0.36, 26.6, 0.42, 0.3, 0.26, 0.36), 0.15); f = join(f, egg(x, y, z, -0.36, 26.6, 0.42, 0.3, 0.26, 0.36), 0.15);
  // Brows, lids, lips.
  const brow = 28.62 + 0.28 * cos(ax * 1.25); if (z > -2) { f -= 0.1 * Math.exp(-(((y - brow) / 0.13) ** 2)) * smoothstep(0.25, 0.5, ax) * smoothstep(2.4, 1.8, ax); f += 0.07 * Math.exp(-(((y - 27.74 + 0.05 * (ax - 1.1) ** 2) / 0.07) ** 2)) * smoothstep(0.35, 0.5, ax) * smoothstep(1.9, 1.7, ax); }
  f = join(f, egg(x, y, z, 0, 25.68, 0.02, 0.86, 0.17, 0.32), 0.1); f = join(f, egg(x, y, z, 0, 25.36, -0.02, 0.68, 0.2, 0.32), 0.1);
  // Forehead mark: a tall U with a centre stroke.
  if (z > -3) f -= 0.17 * (Math.exp(-(((ax - 0.78) / 0.14) ** 2)) * smoothstep(28.9, 29.1, y) + Math.exp(-((x / 0.13) ** 2)) * smoothstep(29.0, 29.3, y) + Math.exp(-(((y - 28.95) / 0.13) ** 2)) * smoothstep(0.85, 0.7, ax)) * smoothstep(32.3, 31.9, y);
  for (const s of [-1, 1]) { // Ears with long pierced lobes and hanging rings.
    f = join(f, egg(x, y, z, s * 3.2, 28.0, -3.0, 0.42, 1.45, 0.92), 0.2); f = cut(f, egg(x, y, z, s * 3.62, 28.1, -2.85, 0.2, 0.9, 0.5), 0.12); f = join(f, limb(x, y, z, [s * 3.2, 26.8, -2.85], [s * 3.15, 25.9, -2.7], 0.3, 0.24), 0.12);
    f = min(f, hypot(hypot(y - 25.2, (z + 2.7) * 1.05) - 0.72, x - s * 3.2) - 0.24);
  }
  f = join(f, egg(x, y, z, 0, 27.4, -6.9, 1.5, 1.2, 0.8), 0.6); f = join(f, egg(x, y, z, 0, 25.4, -7.0, 0.85, 1.35, 0.75), 0.35); // Tuft tied at the nape.
  return join(f, limb(x, y, z, [0, 22.6, -3.6], [0, 26, -3.0], 2.25, 1.95), 0.5);
}
m.at(0, SEAT - 0.05, 0, 0, () => {
  m.sculpt(body, [-14.4, -0.4, -11.4], [14.4, 23.6, 11.4], 0.27, gild); m.sculpt(hands, [-3.8, 11.8, 0.6], [3.8, 22.2, 6.2], 0.16, gild); m.sculpt(head, [-3.95, 22.6, -8.4], [3.95, 33.3, 1.6], 0.15, gild);
  // Bead garlands, sacred thread, and the marks on the upper arms.
  const string = (pts, r) => m.tube(pts.map(([x, y, k = 0.18]) => [x, y, chest(x, y) + k]), r, gild, 6, 60);
  const loop = (w, low, top) => { const p = []; for (let i = 0; i <= 14; i++) { const t = (i / 14) * 2 - 1; p.push([w * sin(t * PI * 0.5), mix(low, top, abs(t) ** 2.4), 0.2]); } return p; };
  string(loop(3.3, 8.2, 21.2), 0.23); string(loop(2.5, 12.0, 21.8), 0.2); string(loop(3.9, 15.5, 20.8), 0.16);
  string([[3.4, 21, 0.15], [2.2, 17, 0.12], [0.4, 12, 0.1], [-2.4, 8.6, 0.1]], 0.13);
  for (const s of [-1, 1]) m.tube([[s * 7.2, 18.6, -1.75], [s * 7.55, 15.4, -0.6], [s * 8.7, 15.1, -0.35], [s * 9.75, 15.3, -1.1], [s * 9.7, 18.4, -2.6]], 0.12, gild, 5, 40);
  // Tridanda, 41 m long: three rods bound together, with its flag.
  const A = [2.6, 1.6, 8.6], B = [-14.2, 38.6, -4.6], on = (t, dx = 0, dz = 0) => [mix(A[0], B[0], t) + dx, mix(A[1], B[1], t), mix(A[2], B[2], t) + dz];
  for (const [dx, dz] of [[0.3, 0], [-0.2, 0.28], [-0.2, -0.28]]) m.rod(on(0, dx, dz), on(1, dx * 0.7, dz * 0.7), 0.34, gild, 8, 0.26);
  for (let i = 1; i < 20; i++) m.rod(on(i / 20 - 0.004), on(i / 20 + 0.004), 0.68, gild, 10); m.rod(on(1), on(1.02), 0.3, gild, 8, 0.05);
  const flag = [], G = (u, v) => { const p = on(0.985 - v * 0.115); return [p[0] - u * 5.2 - v * 0.6 * u, p[1] - u * 1.7 + 0.25 * sin(u * 5), p[2] + 0.55 * sin(u * 6) * u]; };
  for (const e of [1, -1]) for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) { const q = [G(i / 12, j / 4), G((i + 1) / 12, j / 4), G(i / 12, (j + 1) / 4), G((i + 1) / 12, (j + 1) / 4)].map((p) => [p[0], p[1], p[2] + e * 0.06]); if (e < 0) flag.push(...q[0], ...q[1], ...q[2], ...q[2], ...q[1], ...q[3]); else flag.push(...q[0], ...q[2], ...q[1], ...q[1], ...q[2], ...q[3]); }
  const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(flag, 3)); g.computeVertexNormals(); m.add(g, gild);
});

// ---------------------------------------------------------------- grounds: four small shrines, flower beds, lotus fountain
for (const [x, z] of [[-60.9, 5.5], [60.2, -2.3], [-4.0, -59.6]]) m.at(x, 0, z, 0, () => { m.box(6.8, 0.6, 6.8, 0, 0, 0, rose); for (const s of [-1, 1]) for (const q of [-1, 1]) m.box(0.8, 3.4, 0.8, s * 2.3, 0.6, q * 2.3, pink); m.box(3.4, 3.4, 3.4, 0, 0.6, 0, pink).box(5.8, 0.6, 5.8, 0, 4.0, 0, pink); pyramid(5.8, 4.6, 1.0, 0.7, pale); m.box(3.6, 0.8, 3.6, 0, 5.6, 0, pink); pyramid(3.6, 6.4, 0.7, 0.4, pale); m.at(0, 7.1, 0, 0, () => cap(4, 2.4, pale)); });
for (const [x, z] of [[-48, -47], [48, -47], [-50, 47], [50, 47]]) { m.at(x, 0, z, 0, () => m.ring(18, () => m.add(new T.SphereGeometry(1.5, 10, 5, 0, PI * 2, 0, PI / 2).scale(0.72, 0.2, 1.5).translate(0, 0.05, 6.4), bed))); }
m.at(0.9, 0, 151, 0, () => { // Blue and white lotus fountain on the round plaza.
  m.cyl(13, 13, 0.5, 0, 0, 0, white, 8).cyl(12.4, 12.4, 0.06, 0, 0.46, 0, water, 8);
  for (const [r, y, n] of [[11.6, 0.4, 16], [8.6, 0.9, 16], [5.8, 1.4, 12], [3.6, 2.0, 12]]) m.ring(n, () => m.add(new T.SphereGeometry(1, 8, 5, 0, PI * 2, 0, PI / 2).scale((r * PI) / n * 0.95, 0.7, 1.7).translate(0, y, r - 1.6), n > 12 ? blue : white), (r % 2) * 0.2);
  m.turn([[2.4, 2], [2.4, 2.6], [1.5, 3.0], [1.4, 4.2], [2.3, 4.8], [2.3, 5.1], [1.3, 5.4], [1.2, 6.6], [2.0, 7.2], [2.0, 7.5], [1.1, 7.8], [1.0, 9.0], [1.7, 9.6], [1.7, 9.9], [0.9, 10.2], [0.85, 11.0], [1.5, 12.1], [0.01, 11.6]], blue, { flutes: 10, depth: 0.05 });
  for (const y of [4.85, 7.25, 9.65]) m.turn([[2.35 - (y - 4.85) * 0.12, y], [2.5 - (y - 4.85) * 0.12, y + 0.12], [2.3 - (y - 4.85) * 0.12, y + 0.24]], white, { seg: 24 });
});
await m.finish({ edge: 4, reach: 9, rays: 28 });
