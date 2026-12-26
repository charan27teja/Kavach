// Park of the Ambedkar statue, 2023: the pool in three steps, gate pillars with stone bowls, gate houses, two service
// buildings, fences, rocks, planters and lamps. Metres east and south of 78.467483, 17.413288, read from two aerial
// photographs of April 2023 laid flat with fitted cameras (tmp/lm/l/ba_amb.py), good to about 1.5 m.
import { Model, PI, cos, mat, max, min, seeded, sin } from "./kit.mjs";
import relief from "./ambedkar-relief.json";
const m = new Model("ambedkar-site");
const pink = mat(0xd9b9a4, "ashlar", 0.15), pale = mat(0xe4d6c8, "concrete", 0.15), iron = mat(0x1c1d1f, "smooth", 0, 0.5, 0.3), glass = mat(0x3d4a52, "smooth", 0, 0.14, 0.35), tile = mat(0x3f79ab, "smooth", 0, 0.3), water = mat(0x8fc5c4, "smooth", 0, 0.08), foam = mat(0xeaf1f1, "smooth", 0, 0.5),
  rock = mat(0x9a7f6b, "rock", 0.6), rockDark = mat(0x7d6a5c, "rock", 0.7), roof = mat(0xc4beb2, "concrete", 0.5), white = mat(0xf0efea, "smooth", 0, 0.6), steel = mat(0x9aa1a6, "smooth", 0, 0.45, 0.4), lamp = mat(0xf4ead2, "smooth", 0, 0.4), leaf = mat(0x47682f, "grass", 0.2), stone = mat(0xb7a48f, "ashlar", 0.3);
const G = (x, z) => { const { x0, z0, step, wide, y } = relief, u = max(0, min(wide - 1.001, (x - x0) / step)), v = max(0, min(y.length / wide - 1.001, (z - z0) / step)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = (p, q) => y[q * wide + p]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
const run = (pts, step, fn) => { for (let k = 1; k < pts.length; k++) { const [a, b] = [pts[k - 1], pts[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.round(l / step)); for (let i = 0; i < n; i++) { const p = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], q = p(i / n), r = p((i + 1) / n), c = p((i + 0.5) / n); m.at(c[0], min(G(...q), G(...r)), c[1], -Math.atan2(b[1] - a[1], b[0] - a[0]), () => fn(l / n, i, n)); } } };
/** Stone kerb with black bars and a square post every few metres. */
const fence = (pts) => run(pts, 4.2, (l) => { m.box(l, 1.5, 0.35, 0, -0.8, 0, pale); m.box(0.5, 3.1, 0.5, -l / 2, -0.8, 0, pink).box(0.62, 0.14, 0.62, -l / 2, 2.3, 0, pale); for (const y of [0.95, 2]) m.box(l, 0.05, 0.05, 0, y, 0, iron); const n = Math.round(l / 0.24); m.row(n, l / n, (u) => m.box(0.04, 1.6, 0.04, u, 0.65, 0, iron)); });
fence([[-60.5, -96.6], [-19.4, -97]]); fence([[33.4, -95.6], [59, -95]]); fence([[-61, -96], [-62.2, -76]]); fence([[-70.5, -19.5], [-71.6, 34.6], [-46.5, 34.6]]); fence([[82.4, -38], [81.2, 18.6], [31, 18.2]]);
/** Low flat-roofed house of pink stone with a coping and square windows. */
const house = (x, z, w, d, h, turn = 0) => m.at(x, G(x, z), z, turn, () => { m.box(w, h + 0.9, d, 0, -0.9, 0, pink); m.box(w + 0.4, 0.5, d + 0.4, 0, h, 0, pale); m.box(w - 0.3, 0.06, d - 0.3, 0, h + 0.48, 0, roof); for (const [t, a, b] of [[0, w, d], [PI, w, d], [PI / 2, d, w], [-PI / 2, d, w]]) m.at(0, 0, 0, t, () => { const n = max(1, Math.floor(a / 3.2)); m.row(n, a / n, (u) => { m.box(1.7, 1.5, 0.1, u, 1, b / 2, pale).box(1.4, 1.2, 0.06, u, 1.15, b / 2 + 0.05, glass); }); }); });
house(-14.2, -96, 9.6, 9.6, 3.5); house(28.4, -94, 9.6, 9.6, 3.5); house(-66, -63.5, 11.6, 20.5, 3.9, 0.05); house(-69, -30.5, 13, 18.5, 3.9, 0.05);
/* ---- Gate: four pillars that carry stone bowls, steel leaves between them ---- */
const posts = [[-4.8, -96.9], [2.7, -96.3], [9.9, -95.7], [17, -95.1]];
for (const [x, z] of posts) m.at(x, G(x, z), z, -0.08, () => { m.box(1.9, 0.9, 1.9, 0, -0.4, 0, pink).box(1.6, 3.4, 1.6, 0, 0.5, 0, pink).box(1.9, 0.25, 1.9, 0, 3.9, 0, pale); m.turn([[0.35, 4.15], [0.3, 4.3], [0.95, 4.65], [1.05, 4.9], [1, 5], [0.05, 4.85]], pink, { seg: 20 }); });
const leaves = (l) => { for (const y of [0.3, 1.9]) m.box(l, 0.1, 0.08, 0, y, 0, iron); const n = Math.round(l / 0.2); m.row(n, l / n, (u, i) => m.box(0.06, 2 + 0.35 * Math.abs(sin(i * 0.9)), 0.06, u, 0.15, 0, iron)); };
for (let i = 0; i < 3; i++) { const [a, b] = [posts[i], posts[i + 1]]; if (i === 1) for (const [p, s] of [[a, 1], [b, -1]]) m.at(p[0] + s * 1.1, G(...p), p[1] + 1.8, PI / 2 + s * 0.2, () => leaves(3)); else m.at((a[0] + b[0]) / 2, G(...a), (a[1] + b[1]) / 2, -0.08, () => leaves(Math.hypot(b[0] - a[0], b[1] - a[1]) - 1.7)); }
run([[-9.2, -97], [-5.8, -97]], 4, leaves); run([[18, -95], [23.4, -94.6]], 6, leaves);
/* ---- Pool on the axis of the statue, falling in three steps to the gate ---- */
m.at(-3.5, 0, -1.5, 3.0146, () => {
  for (let i = 0; i < 3; i++) { const z = 48 + i * 11.2, g = -0.15 - i * 0.12, y = g + 0.95 - i * 0.3; for (const x of [-3.75, 3.75]) m.box(0.45, y - g + 0.8, 11.2, x, g - 0.8, z, tile).box(0.7, 0.12, 11.2, x, y, z, pale); m.box(7.4, y - g + 0.8, 0.45, 0, g - 0.8, z + 5.4, tile); m.box(7.1, 0.06, 10.8, 0, y - 0.22, z, water); for (const q of [-3.4, 0, 3.4]) m.cyl(0.24, 0.03, 1.1, 0, y - 0.2, z + q, foam, 8, true); }
  // Low walls with planting between the pool walks and the gardens.
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = 45.4 + i * 7.2; if (s > 0 && i === 2) continue; m.box(0.5, 1.2, 6.8, s * 11.9, -0.75, z, pale); }
});
/* ---- Gardens ---- */
/** Outcrop of weathered granite. */
const outcrop = (x, z, a, b, h, turn, seed) => m.at(x, G(x, z) - 0.4, z, turn, () => { for (let i = 0; i < 7; i++) { const u = seeded(seed + i) - 0.5, v = seeded(seed + i + 20) - 0.5, r = 0.32 + 0.3 * seeded(seed + i + 40); m.at(u * a * 1.1, 0, v * b * 1.1, seeded(seed + i + 60) * 3, () => m.cyl(r * a * 0.75, r * a * 0.5, h * (0.5 + 0.6 * seeded(seed + i + 80)), 0, 0, 0, i % 3 ? rock : rockDark, 7), [1, 1, (b / a) * 0.8]); } });
outcrop(19.6, -57, 7, 17, 2.4, 0.1, 3); outcrop(51.4, -58, 7, 14, 1.9, 0.15, 11); outcrop(45, -44, 6, 7, 1.2, 0.4, 21); outcrop(17, -76, 3, 5, 1, 0, 31); outcrop(44, -28, 5, 4, 0.9, 0, 41);
m.at(-11.2, G(-11, -58), -58, 0, () => { m.turn([[5.6, -0.4], [5.6, 0.9], [5.1, 0.95], [5.1, 0.6], [0.1, 0.8]], stone, { seg: 30 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 1 + 3 * seeded(i + 5); m.ball(0.7 + 0.4 * seeded(i), r * cos(a), 1.2, r * sin(a), leaf, 0.8, 9); } });
m.at(-8, G(-8, -66.5), -66.5, 0, () => { for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(0.12, 2.6, 0.12, a * 1.7, 0, b * 1.7, white); m.box(4, 0.3, 4, 0, 2.6, 0, white); });
m.at(28.4, G(28, -84), -83.6, 0, () => { for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(0.12, 2.6, 0.12, a * 1.7, 0, b * 1.7, white); m.box(4, 0.3, 4, 0, 2.6, 0, white); });
// Lanterns on arms beside the walks, and masts of floodlights.
for (const [x, z, t] of [[-9.8, -46, 0], [-8.6, -62, 0], [-7.4, -79, 0], [13.6, -44, PI], [14.6, -60, PI], [15.8, -77, PI], [36.5, -8, PI], [-42, -20, 0], [30, -31, PI], [-30, -33.4, 0], [-46, -38.8, 0], [62, -33, PI]]) m.at(x, G(x, z), z, t, () => { m.cyl(0.2, 0.16, 0.6, 0, -0.1, 0, iron, 8).cyl(0.07, 0.05, 4.9, 0, 0.4, 0, iron, 7); m.tube([[0, 5.1, 0], [0.2, 5.5, 0], [0.7, 5.6, 0], [1, 5.3, 0]], 0.04, iron, 5, 8); m.cyl(0.2, 0.08, 0.3, 1, 4.95, 0, iron, 7).cyl(0.13, 0.16, 0.16, 1, 4.8, 0, lamp, 7); });
for (const [x, z] of [[46, -26], [-28.6, -54], [60, 3], [-48, 27]]) m.at(x, G(x, z), z, 0, () => { m.cyl(0.18, 0.1, 13, 0, -0.2, 0, steel, 9); m.ring(6, () => { m.rod([0, 12.7, 0], [0, 12.9, 0.9], 0.05, steel, 5); m.box(0.5, 0.34, 0.22, 0, 12.75, 1, iron); }); });
await m.finish({ edge: 5, reach: 5, rays: 20 });
