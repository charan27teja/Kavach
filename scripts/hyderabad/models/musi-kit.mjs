// Shared by the grounds of the places along the Musi: High Court, Osmania hospital, Salar Jung Museum, State Central Library,
// Moazzam Jahi Market, British Residency and the bus station. Boundary walls that follow the ground, gates, lamps, fountains and
// the plain neighbouring houses that everybody knows from the pictures.
import * as T from "three";
import { Model, PI, arch, mat, seeded, steel } from "./kit.mjs";
import { plant, storeys } from "./civic.mjs";
import GROUND from "./musi-ground.json";
export * from "./kit.mjs";
export { bush, hedge, rosette as fronds, kerb, win, leaf, leafDark, leafMid, leafLight, say } from "./snist-kit.mjs";

export const plaster = (c, age = 0.35) => mat(c, "plaster", age), roofing = mat(0xb4ad9f, "concrete", 0.6), cope = mat(0xb9b2a6, "concrete", 0.4), iron = mat(0x2b2d31, "smooth", 0, 0.5, 0.3), tile = mat(0x8f5a4a, "stucco", 0.45), sheet = mat(0xa3adb5, "smooth", 0.25, 0.45, 0.3), blueSheet = mat(0x5e84a8, "smooth", 0.3, 0.5, 0.2),
  water = mat(0x4d7480, "smooth", 0, 0.12, 0.2), pale = mat(0xe8e4da, "plaster", 0.25), terracotta = mat(0xa85a3c, "stucco", 0.25), globe = mat(0xf4efe0, "smooth", 0, 0.3);

/** The frame of a place: metres east and south of its point, turned with the building. `up(u, v)` is the ground above the point. */
export function place(id, turn = 0) {
  const g = GROUND[id], c = Math.cos(turn), s = Math.sin(turn);
  const high = (x, z) => { const u = Math.max(0, Math.min(g.grid[0].length - 1.001, (x - g.x0) / g.step)), v = Math.max(0, Math.min(g.grid.length - 1.001, (z - g.z0) / g.step)), i = Math.floor(u), j = Math.floor(v), f = u - i, k = v - j; return (g.grid[j][i] * (1 - f) + g.grid[j][i + 1] * f) * (1 - k) + (g.grid[j + 1][i] * (1 - f) + g.grid[j + 1][i + 1] * f) * k; };
  const base = high(0, 0), C = ([u, v]) => [u * c + v * s, v * c - u * s], G = ([x, z]) => [x * c - z * s, z * c + x * s];
  return { C, G, up: (u, v) => { const [x, z] = C([u, v]); return high(x, z) - base; } };
}
/** Points along a line at most `step` apart. */
export const fine = (pts, step) => pts.slice(1).reduce((out, q) => { const p = out.at(-1), n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); for (let i = 1; i <= n; i++) out.push([p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]); return out; }, [pts[0]]);

/**
 * A boundary along a line that follows the ground in short bays. wall: height and thickness of the solid part. rail: height of the
 * iron railing on it. post: spacing, size and height of the pillars. `skip` leaves out bays, for gates.
 */
export function boundary(m, up, pts, { wall = 1, thick = 0.4, stone, cap = cope, rail = 0, gap = 0.16, bars = iron, post = 0, size = 0.6, tall = 0, crown, foot = 0.8 } = {}) {
  const line = fine(pts, post || 3);
  line.forEach((p, i) => {
    if (post) { const y = up(...p), h = tall || wall + rail + 0.25; m.box(size, h + foot, size, p[0], y - foot, p[1], stone, 0).box(size + 0.16, 0.14, size + 0.16, p[0], y + h, p[1], cap); crown?.(p[0], y + h + 0.14, p[1]); }
    if (i + 1 === line.length) return;
    const q = line[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), y = Math.max(up(...p), up(...q)), low = Math.min(up(...p), up(...q)) - foot;
    m.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, -Math.atan2(q[1] - p[1], q[0] - p[0]), () => {
      if (wall) m.box(l + 0.02, y + wall - low, thick, 0, low, 0, stone).box(l + 0.02, 0.12, thick + 0.14, 0, y + wall, 0, cap);
      if (!rail) return;
      const b = y + wall + (wall ? 0.12 : 0.06); m.box(l, 0.05, 0.05, 0, b + 0.08, 0, bars).box(l, 0.05, 0.05, 0, b + rail - 0.14, 0, bars);
      const n = Math.max(2, Math.round(l / gap)); for (let k = 0; k < n; k++) m.box(0.028, rail, 0.028, -l / 2 + ((k + 0.5) * l) / n, b, 0, bars);
    });
  });
}
/** Street lamp with one to three hanging globes. */
export function lamp(m, x, y, z, h = 4.2, arms = 2, turn = 0, metal = iron) {
  m.at(x, y, z, turn, () => { m.cyl(0.2, 0.13, 0.7, 0, 0, 0, metal, 8).cyl(0.07, 0.05, h - 0.7, 0, 0.7, 0, metal, 6); for (let i = 0; i < arms; i++) { const s = arms === 1 ? 1 : i * 2 - 1; m.rod([0, h - 0.25, 0], [s * 0.55, h, 0], 0.03, metal).ball(0.17, s * 0.55, h + 0.06, 0, globe, 1.1, 8); } });
}
/** Hipped roof over a rectangle centred on the origin. */
export function hip(m, w, d, eave, rise, material, { out = 0.6, ridge, thick = 0.14 } = {}) {
  const a = w / 2 + out, b = d / 2 + out, long = w >= d, r = ridge ?? Math.abs(w - d) / 2, [p, q] = long ? [[-r, 0], [r, 0]] : [[0, -r], [0, r]], y0 = eave, y1 = eave + rise, pos = [];
  const face = (...v) => { for (let i = 1; i + 1 < v.length; i++) pos.push(...v[0], ...v[i], ...v[i + 1]); };
  const A = [-a, y0, b], B = [a, y0, b], C = [a, y0, -b], D = [-a, y0, -b], P = [p[0], y1, p[1]], Q = [q[0], y1, q[1]];
  if (long) { face(A, B, Q, P); face(B, C, Q); face(C, D, P, Q); face(D, A, P); } else { face(A, B, Q); face(B, C, P, Q); face(C, D, P); face(D, A, Q, P); }
  const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); m.add(g, material);
  m.box(2 * a, thick, 2 * b, 0, y0 - thick, 0, material);
  for (const [s, e] of [[A, P], [B, Q], [C, long ? Q : P], [D, P], [P, Q]]) if (Math.hypot(s[0] - e[0], s[2] - e[2]) > 0.2) m.rod([s[0], s[1] + 0.04, s[2]], [e[0], e[1] + 0.04, e[2]], 0.09, material, 5);
}
/** A plain framed house on a plan ring: rows of windows, roof slab, parapet and a few tanks. */
export function house(m, ring, floors, { storey = 3.3, wall, trim = wall, y = 0, holes = [], parapet = 0.9, seed = 1, bay = 3.2, wide = 1.5, tall = 1.45, shade = 0.5, tanks = true, top = roofing, foot = 1.5, skip, each } = {}) {
  const h = floors * storey + 0.3;
  m.at(0, y, 0, 0, () => {
    m.slab(ring, holes, -foot, h + foot, wall).slab(ring, holes, h, 0.05, top);
    const lip = (l) => m.box(l + 0.1, parapet + 0.25, 0.24, 0, h - 0.2, -0.06, trim).box(l + 0.2, 0.09, 0.34, 0, h + parapet + 0.03, -0.06, trim);
    m.walls(ring, lip); for (const r of holes) m.walls(r, lip, true);
    storeys(m, ring, holes, { floors, height: storey, first: 0.35, bay, wide, tall, up: 1, wall: trim, seed, shade, skip, each });
    if (tanks) { const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs), d = Math.max(...zs) - Math.min(...zs), cx = Math.min(...xs) + w * (0.3 + 0.4 * seeded(seed)), cz = Math.min(...zs) + d * (0.3 + 0.4 * seeded(seed + 5)); if (w > 7 && d > 7 && tanks !== "none") plant(m, [[cx, cz, 3.2, 4, 2.5]], h, wall); }
  });
}
export const rect = (x, z, w, d, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (a * w * c + b * d * s) / 2, z + (-a * w * s + b * d * c) / 2]); };
/** Round basin with tiers and a jet stem. */
export function fountain(m, x, y, z, r, { rim, inside = water, tiers = 2, tone = rim, tall = 2.4, h = 0.6 } = {}) {
  m.at(x, y, z, 0, () => {
    m.turn([[r - 0.32, h * 0.55], [r - 0.32, h], [r + 0.06, h], [r + 0.06, h - 0.1], [r - 0.04, h - 0.14], [r, 0], [r + 0.12, -0.05]].reverse().map(([a, b]) => [a, b]), rim, { seg: 40, crisp: true });
    m.cyl(r - 0.3, r - 0.3, 0.05, 0, h * 0.5, 0, inside, 36);
    for (let i = 0; i < tiers; i++) { const q = r * (0.44 - 0.15 * i), b = h * 0.4 + (i * tall) / tiers; m.turn([[0.2, 0], [0.16, (tall / tiers) * 0.55], [q * 0.6, (tall / tiers) * 0.72], [q, (tall / tiers) * 0.86], [q * 0.98, tall / tiers], [q * 0.5, (tall / tiers) * 0.9], [0.12, (tall / tiers) * 0.9]], tone, { seg: 20, y: b }); }
    m.cyl(0.1, 0.04, 0.7, 0, h * 0.4 + tall, 0, tone, 8);
  });
}
/** Potted plant, as along the steps and forecourts. */
export function pot(m, x, y, z, r, leafy, seed = 1) { m.cyl(r * 0.55, r * 0.8, r * 1.3, x, y, z, terracotta, 8); m.at(x, y + r * 1.2, z, seed, () => m.ring(5, () => m.rod([0, 0, 0.05], [0, r * (1.5 + 0.5 * seeded(seed)), r * 1.25], r * 0.16, leafy, 4, 0.02))); }
export { Model, PI, arch, steel };
