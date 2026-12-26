// Golconda Fort: mapped ramparts fitted to the terrain, the Bala Hisar pavilion on its mapped outline, the summit mosque,
// Balahissar Darwaza with its curtain wall, and the palaces on the flat ground. Positions and levels come from golconda.py.
// What still has its roof, what is a ruin and what is only foundations was read from photographs taken from the pavilion
// with fitted cameras (Commons, Golconda Fort 016 and 017 by Bernard Gagnon, and later ones), roof heights to about 1 m.
import * as T from "three";
import { Model, PI, abs, arch, cos, dark, hypot, mat, max, min, mix, seeded, sin } from "./kit.mjs";
import { rosette } from "./deccan.mjs";
import { frame, parch, prism as faceted, rect, shift, wall } from "./parts/oldcity.mjs";
import site from "./golconda.json";
const rubble = mat(0x9d8871, "masonry", 0.5), ashlar = mat(0xac937a, "masonry", 0.45), coursed = mat(0x8f7d69, "masonry", 0.65), dressed = mat(0xb8a389, "ashlar", 0.45), buff = mat(0xc0a47c, "masonry", 0.5), lime = mat(0xd9ceb6, "stucco", 0.8), white = mat(0xeceae2, "stucco", 0.35), rock = mat(0x9b8370, "rock", 0.55), floor = mat(0x9d8a72, "paving", 0.6), shade = mat(0x3a2f26, "smooth", 0, 0.95), slate = mat(0x6e665c, "stucco", 0.8);
const m = new Model("golconda");
const ground = (x, z) => { const n = site.field.length - 1, u = min(n - 0.001, max(0, x / site.step + n / 2)), v = min(n - 0.001, max(0, z / site.step + n / 2)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, f = site.field; return mix(mix(f[j][i], f[j][i + 1], a), mix(f[j + 1][i], f[j + 1][i + 1], a), b); };
const mesh = (pos, material) => m.add(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)), material);
const quads = (P, list, material) => mesh(list.flatMap(([i, j, k, n]) => [...P[i], ...P[j], ...P[k], ...P[k], ...P[j], ...P[n]]), material);

const S = site.sites, tower = (h, material) => { faceted(m, [[0.42, 0], [0.42, 0.25], [0.3, 0.35], [0.3, h * 0.42], [0.5, h * 0.47], [0.5, h * 0.52], [0.34, h * 0.54], [0.32, h * 0.72], [0.46, h * 0.75]], 8, material); m.turn([[0.36, h * 0.75], [0.44, h * 0.82], [0.36, h * 0.9], [0.1, h * 0.96], [0.04, h], [0.01, h * 1.12]], material, { seg: 12 }); };

/** Round-shouldered battlements, `n` between two points. */
const teeth = (a, b, ya, yb, n, w, h, t, material, coarse = false) => {
  const l = hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, S = coarse ? [[-w / 2, -0.3], [-w / 2, h * 0.6], [0, h], [w / 2, h * 0.6], [w / 2, -0.3]] : [[-w / 2, -0.3], [-w / 2, h * 0.55], [-w * 0.3, h * 0.88], [0, h], [w * 0.3, h * 0.88], [w / 2, h * 0.55], [w / 2, -0.3]], pos = [], e = S.length - 1;
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n, x = mix(a[0], b[0], f), y = mix(ya, yb, f), z = mix(a[1], b[1], f), P = (k, s) => [x + ux * S[k][0] - uz * s * t, y + S[k][1], z + uz * S[k][0] + ux * s * t];
    for (let k = 1; k < e; k++) pos.push(...P(0, 0.5), ...P(k + 1, 0.5), ...P(k, 0.5), ...P(0, -0.5), ...P(k, -0.5), ...P(k + 1, -0.5));
    for (let k = 0; k < e; k++) pos.push(...P(k, 0.5), ...P(k + 1, 0.5), ...P(k, -0.5), ...P(k, -0.5), ...P(k + 1, 0.5), ...P(k + 1, -0.5));
  }
  mesh(pos, material);
};
/** Continuous wall along fitted points [x, z, foot, top], mitred at every corner, with a battered face. */
const rampart = (line, t, material, battlements, coarse) => {
  const N = line.map((p, i) => { const a = line[max(0, i - 1)], b = line[min(line.length - 1, i + 1)], one = (q, r) => { const l = hypot(r[0] - q[0], r[1] - q[1]) || 1; return [-(r[1] - q[1]) / l, (r[0] - q[0]) / l]; }, u = i ? one(a, p) : one(p, b), v = i < line.length - 1 ? one(p, b) : u, x = u[0] + v[0], z = u[1] + v[1], l = hypot(x, z) || 1, k = min(1.5, 1 / max(0.5, (x * u[0] + z * u[1]) / l)); return [(x / l) * k, (z / l) * k]; });
  const at = (i, s, y, k = 1) => [line[i][0] + (N[i][0] * s * t * k) / 2, y, line[i][1] + (N[i][1] * s * t * k) / 2];
  for (let i = 0; i < line.length - 1; i++) {
    const j = i + 1, [a, b] = [line[i], line[j]], y0 = a[2] - 5, y1 = b[2] - 5, P = [at(i, 1, y0, 1.35), at(j, 1, y1, 1.35), at(i, 1, a[3]), at(j, 1, b[3]), at(i, -1, y0, 1.35), at(j, -1, y1, 1.35), at(i, -1, a[3]), at(j, -1, b[3])];
    quads(P, [[0, 1, 2, 3], [5, 4, 7, 6], [2, 3, 6, 7]], material);
    if (!i) quads(P, [[4, 0, 6, 2]], material);
    if (j === line.length - 1) quads(P, [[1, 5, 3, 7]], material);
    const l = hypot(b[0] - a[0], b[1] - a[1]);
    if (battlements && l > 1.2) teeth(a, b, a[3], b[3], max(1, Math.round(l / battlements)), battlements * 0.88, battlements * 0.78, 0.75, material, coarse);
  }
};
const bastion = (x, z, low, top, r, material, coarse) => {
  m.at(x, low, z, 0, () => {
    const h = top - low;
    m.cyl(r * 1.16, r, h + 6, 0, -6, 0, material, 20).turn([[r, h - 1.2], [r + 0.3, h - 1], [r + 0.3, h - 0.6], [r, h - 0.4]], dressed, { seg: 20 });
    const n = Math.round((2 * PI * r) / 2.4); for (let i = 0; i < n; i++) { const p = (i * 2 * PI) / n, q = ((i + 1) * 2 * PI) / n; teeth([sin(p) * (r - 0.3), cos(p) * (r - 0.3)], [sin(q) * (r - 0.3), cos(q) * (r - 0.3)], h, h, 1, 2, 1.8, 0.7, material, coarse); }
  });
};
site.walls.forEach(({ kind, line }, k) => {
  const outer = kind === "outer", material = k % 2 ? rubble : coursed;
  rampart(line, outer ? 3.2 : kind === "tier" ? 2.6 : 2.2, material, kind === "tier" ? 0 : outer ? 3 : 2, outer);
  // Rounded bastions along the long outer and inner walls.
  let run = 34;
  if (outer || kind === "inner") for (let i = 1; i < line.length - 1; i++) {
    run += hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    if (run > (outer ? 78 : 90) && hypot(line[i][0] - 335, line[i][1] + 54) > 16) { run = 0; bastion(line[i][0], line[i][1], line[i][2], line[i][3] + 2.2, outer ? 6 + 2 * seeded(k + i * 1.7) : 4.6, seeded(i) > 0.5 ? coursed : rubble, outer); }
  }
});
// A gateway stands only where a mapped street or path goes through a wall.
for (const [x, z, y, turn, w, street, kind] of site.gates) m.at(x, y, z, turn, () => {
  const t = kind === "tier" || kind === "crest" ? 3.4 : 5, side = street ? 3.4 : 2, spring = street ? 5.2 : 2.5, rise = min(4.2, w * 0.42), h = max(street ? 11.4 : 7, spring + rise + 1.6), W = w + 2 * side;
  if (w > 15) { for (const s of [-1, 1]) m.at(s * (w / 2 + side / 2), 0, 0, 0, () => { m.box(side, h + 5, t, 0, -5, 0, ashlar).box(side + 0.5, 0.4, t + 0.5, 0, h - 0.8, 0, dressed); for (const q of [-1, 1]) teeth([-side / 2, q * (t / 2 - 0.35)], [side / 2, q * (t / 2 - 0.35)], h, h, 2, 1.5, 1.4, 0.6, ashlar); }); return; }
  wall(m, -W / 2, W / 2, h + 5, [parch(w, spring + 5, rise, true)], [], t, 0, -5, -t / 2, ashlar);
  for (const s of [0, PI]) m.at(0, 0, 0, s, () => { m.ribbon(parch(w + 0.5, spring, rise + 0.3, true), 0.35, 0.18, 0, 0, t / 2, dressed).box(W + 0.3, 0.35, 0.3, 0, h - 0.7, t / 2, dressed); if (street) for (const q of [-1, 1]) rosette(m, 0.5, q * w * 0.34, spring + rise * 0.95, t / 2 + 0.04, dressed, 8); teeth([-W / 2, t / 2 - 0.4], [W / 2, t / 2 - 0.4], h, h, Math.round(W / 1.9), 1.7, 1.5, 0.6, ashlar); });
});

// The palaces and halls on their mapped outlines. roof: a hall with a flat roof [height, bays of arches a storey high, storeys].
// ruin: arched walls with broken tops. low: foundations and stumps of walls, as they were dug out.
const cement = mat(0x8d877c, "concrete", 0.95), tar = mat(0x55524d, "concrete", 0.8), pale = mat(0xb9b1a2, "concrete", 0.85), plaster = mat(0xd8cbb0, "stucco", 0.85), tin = mat(0xc9ccca, "smooth", 0, 0.45, 0.3), sheet = mat(0x3f5a4c, "smooth", 0, 0.1, 0.1);
const LOOKS = [
  [306, -60, "own"], [214, -9, "own"], [236, 65, "roof", 6.2, cement], [292, 70, "roof", 9, tar], [352, 77, "roof", 12.6, pale], [250, -111, "roof", 6.6, cement], [303, -116, "roof", 4.6, cement], [293, -130, "roof", 4.8, cement],
  [272, -54, "own"], [356, -123, "roof", 5, tar], [160, 152, "own"], [237, 182, "part", 7.6], [258, 76, "part", 5], [108, -44, "roof", 6, cement], [205, -111, "roof", 6.4, cement], [209, -64, "ruin", 8.4], [205, -37, "ruin", 8.4], [204, -11, "roof", 5.6, cement],
  [370, -15, "hut"], [369, 2, "hut"], [347, 25, "shed"], [386, 39, "low"], [267, -1, "low"], [265, -251, "low"], [240, -259, "low"], [205, 249, "low"], [226, 248, "low"], [210, 96, "low"], [317, -172, "hut"], [229, -30, "pavilion"], [226, -72, "pavilion"], [126, -246, "roof", 4, cement],
];
const look = (r) => { const x = r.reduce((s, p) => s + p[0], 0) / r.length, z = r.reduce((s, p) => s + p[1], 0) / r.length; return LOOKS.find((l) => hypot(l[0] - x, l[1] - z) < 5) ?? [x, z, "ruin"]; };
/** Dark pointed openings with a dressed frame in a face, n of them on a bay b. */
const openings = (n, b, w, spring, rise, y, z = 0, frameOf = dressed) => m.row(n, b, (u) => m.panel(parch(w, spring, rise, true), [], 0.06, u, y, z, shade).ribbon(parch(w + 0.4, spring, rise + 0.2, true), 0.26, 0.12, u, y, z, frameOf));
const broken = (ring, base, low, H, k, grand, only = () => true) => m.walls(ring, (l, i) => {
  if (!only(i)) return; const n = max(1, Math.round(l / (grand ? 4.6 : 4))), b = l / n;
  m.row(n, b, (u, j) => {
    const s = k * 13 + i * 5 + j, h = H * (0.72 + 0.28 * seeded(s)), e = H * (0.72 + 0.28 * seeded(s + 1)), holes = [];
    if (b > 2.4 && (grand || j % 2 === 0)) { holes.push(shift(parch(min(2.6, b * 0.56), 2.0, 1.3), u, 0.35)); if (grand && H > 7.5) holes.push(shift(parch(min(1.9, b * 0.42), 1.3, 0.85), u, 4.75)); }
    m.panel([[u - b / 2, low - base - 2], [u + b / 2, low - base - 2], [u + b / 2, e], [u + b * 0.12, max(h, e)], [u - b / 2, h]], holes, 0.9, 0, base, -0.9, (k + i) % 3 ? rubble : grand ? buff : ashlar);
  });
});
const within = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
/** Stumps of walls on a grid along the longest side of an outline, one to three metres high. */
const stumps = (ring, base, k, step = 5.4, tall = 2.4) => {
  let best = [0, 0]; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = hypot(q[0] - p[0], q[1] - p[1]); if (l > best[0]) best = [l, Math.atan2(q[1] - p[1], q[0] - p[0])]; });
  const t = best[1], c = cos(t), q = sin(t), cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cz = ring.reduce((s, p) => s + p[1], 0) / ring.length, P = (u, v) => [cx + u * c - v * q, cz + u * q + v * c];
  for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) for (const way of [0, 1]) {
    const a = P(i * step, j * step), b = way ? P(i * step, (j + 1) * step) : P((i + 1) * step, j * step), r = seeded(k * 31 + i * 7.3 + j * 3.1 + way * 5); if (r < 0.34 || !within(...a, ring) || !within(...b, ring)) continue;
    const h = 0.8 + tall * seeded(r * 97) ** 1.6; m.at((a[0] + b[0]) / 2, base, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => { if (h > 2.3) wall(m, -step / 2 - 0.35, step / 2 + 0.35, h + 1, [parch(1.5, 2.2, 0.7)], [], 0.7, 0, -1, -0.35, rubble); else m.box(step + 0.7, h + 1, 0.7, 0, -1, 0, r > 0.7 ? ashlar : rubble); });
  }
};
site.ranges.forEach(({ ring, low, high, area }, k) => {
  const [, , kind, height, top] = look(ring), base = mix(low, high, 0.6), grand = area > 900;
  if (kind === "own") return;
  if (kind === "roof") {
    m.slab(ring, [], low - 4, base + height - low + 4, k % 3 ? rubble : coursed).slab(ring, [], base + height, 0.12, top);
    m.walls(ring, (l) => { const n = Math.floor(l / 4.6), w = min(2.6, height * 0.4); if (n > 0 && l > 6) m.at(0, base, 0, 0, () => { openings(n, l / n, w, height * 0.3, height * 0.24, 0.2); m.box(l, 0.3, 0.3, 0, height - 0.5, 0.05, dressed).box(l, 0.35, 0.5, 0, height + 0.05, -0.25, k % 3 ? rubble : ashlar); if (height > 8.5) m.row(n, l / n, (u) => m.panel(parch(1.1, 0.9, 0.5, true), [], 0.05, u, height * 0.7, 0, shade)); }); });
    return;
  }
  if (kind === "pavilion") { // Two plastered storeys of open arches, much of the wall behind them gone.
    m.slab(ring, [], low - 3, base - low + 3.1, floor); m.walls(ring, (l) => { if (l < 4) return; const n = max(1, Math.round(l / 3)), b = l / n, a = []; m.row(n, b, (u) => a.push(shift(parch(b * 0.62, 1.7, 1, true), u, 0.3), shift(parch(b * 0.62, 1.4, 0.9, true), u, 4))); m.panel(rect(-l / 2, -1, l / 2, 7.2), a, 0.8, 0, base, -0.8, plaster).box(l, 0.22, 0.3, 0, base + 3.4, 0, lime).box(l, 0.3, 0.4, 0, base + 7, -0.1, lime); }); return;
  }
  if (kind === "hut") { m.slab(ring, [], low - 2, high - low + 5, plaster).slab(ring, [], high + 3, 0.2, pale); m.walls(ring, (l) => { if (l > 4) m.box(1, 2.1, 0.08, 0, high, 0, shade); }); return; }
  if (kind === "shed") { m.slab(ring.map(([x, z]) => [x + (x - 347) * 0.1, z + (z - 25) * 0.1]), [], high + 3, 0.14, tin); for (const [x, z] of ring) m.cyl(0.1, 0.1, high + 3 - low, x, low, z, slate, 6); return; }
  if (kind === "low") { m.slab(ring, [], low - 3, base - low + 3.1, floor); stumps(ring, base, k, 5.2, 1.6); return; }
  m.slab(ring, [], low - 4, base - low + 4.15, floor);
  broken(ring, base, low, height ?? (grand ? 8.6 : area > 300 ? 6.4 : 4.4), k, grand);
  if (kind === "part" || grand) stumps(ring, base, k, grand ? 7 : 5.4, 3.4);
});
// Halls of which only one part has kept its roof: the south wing beyond the court, and the strip behind the great terrace.
const hall = (ring, base, height, top = cement) => { m.slab(ring, [], base - 3, height + 3, rubble).slab(ring, [], base + height, 0.12, top); m.walls(ring, (l) => { const n = Math.floor(l / 4.8); if (n > 0) m.at(0, base, 0, 0, () => openings(n, l / n, 2.4, height * 0.32, height * 0.25, 0.2)); }); };
hall([[217, 184.6], [244.5, 190], [240.6, 210.6], [207, 203.6], [210.6, 185]], -73.2, 7.6); hall([[251.6, 52.6], [267.4, 55], [265.4, 68], [249.6, 65.6]], -67.6, 5.2);
// Lone stubs of an upper storey on the terraces.
for (const [x, z, w, d, h, y] of [[222, 80, 6, 5, 4.6, -60.6], [274, 84, 9, 7, 5, -61], [262, 92, 5, 9, 4, -62.4], [232, 96, 6, 6, 5, -62]]) m.at(x, y, z, 0.14, () => { m.box(w, h, d, 0, 0, 0, rubble); m.at(0, 0, d / 2, 0, () => openings(1, w, 1.8, 1.6, 1, 0.2)); m.at(-w / 2, 0, 0, -PI / 2, () => openings(1, d, 1.8, 1.6, 1, 0.2)); });

// The walled ruins between the stairs and the great terrace, and the high walls round them.
stumps([[151, 66], [201, 71], [196, 111], [150, 105]], -67.4, 77, 6.2, 3.2);
for (const [line, t] of [[[[157, 110], [178, 115], [203, 121.6]], 2.2], [[[203, 121.6], [199.6, 146], [196.4, 170], [193, 197]], 2.6], [[[123, 64], [123, 82], [127, 97], [128.6, 112], [128, 136], [123.6, 166], [120, 187]], 2.4]]) {
  const pts = line.flatMap((p, i) => { const q = line[i + 1]; if (!q) return [p]; const n = max(1, Math.round(hypot(q[0] - p[0], q[1] - p[1]) / 7)); return Array.from({ length: n }, (_, j) => [mix(p[0], q[0], j / n), mix(p[1], q[1], j / n)]); });
  rampart(pts.map(([x, z], i) => [x, z, min(ground(x, z), ground(x + 4, z), ground(x - 4, z)), ground(x, z) + (t > 2.5 ? 10.5 : 8) + 1.2 * seeded(i * 3.7)]), t, t > 2.3 ? rubble : coursed, 0);
}
// Arcade with niches at the north end of the ruins, seen from the stairs.
m.at(195, -67.2, 69.4, -PI / 2 + 0.09, () => { wall(m, -8, 8, 6, [], [parch(3, 2.3, 1.4, true).map(([a, b]) => [a, b + 0.6]), ...[-5.4, 5.4].flatMap((x) => [0.8, 3.4].map((y) => shift(parch(1.4, 1, 0.6, true), x, y)))], 0.9, 0, 0, -0.9, buff); m.box(15.8, 5.8, 0.06, 0, 0, -0.96, shade).box(16, 6, 1.2, 0, 0, -1.6, rubble).box(16.4, 0.4, 2.4, 0, 6, -1, cement); });

// Aslah Khana, the armoury. Its north front has three storeys of nine arches, stone below and plaster above. In the south a
// plastered tower stands out at the east end beside a low terrace, and lower halls with high arches close the west end.
{ const y = -72.2, H = 13.8, turn = -0.09;
  m.at(312.2, y, -65, turn, () => {
    const L = 43.6, D = 20; m.box(L, H + 5, D, 0, -5, 0, rubble).box(L - 0.6, 0.15, D - 0.6, 0, H, 0, tar).box(L, 0.5, 0.6, 0, H, D / 2 - 0.3, rubble);
    m.at(0, 0, -D / 2, PI, () => {
      const wide = [3.6, 4.6, 3.9, 4.6, 3.5, 4.3, 3.6, 4, 4.2], sum = wide.reduce((a, b) => a + b, 0), k = (L - 5) / sum; m.box(L, H - 4.9, 0.14, 0, 4.9, 0, plaster); let u = -L / 2 + 1.8;
      wide.forEach((w, n) => { const b = w * k, x = u + b / 2 + (n > 6 ? 1.6 : 0); u += b; for (const [f, h] of [[0.7, 1.9], [5.5, 1.8], [9.9, 1.8]]) { const blind = f < 1 || (f > 9 && n > 6), a = parch(b * 0.62, h, 1.2, true); if (f > 9 && n > 6) continue; m.panel(a, [], 0.06, x, f, 0.14, blind ? slate : dark).ribbon(parch(b * 0.7, h, 1.4, true), 0.2, 0.12, x, f, 0.12, f < 1 ? dressed : lime); } m.box(0.26, H - 5.4, 0.12, x + b / 2, 5, 0.12, lime); });
      for (const f of [4.9, 9.3, H - 0.3]) m.box(L, 0.24, 0.36, 0, f, 0.1, f > 5 ? lime : dressed); for (const x of [-L / 2 + 0.9, L / 2 - 10.6]) for (const f of [1, 3, 5.6, 7.4, 10, 11.8]) m.panel(parch(0.9, 0.9, 0.5, true), [], 0.05, x, f, 0.14, f < 4.5 ? slate : shade);
    });
    m.at(-6, 0, D / 2, 0, () => { m.row(7, 3.6, (u, n) => m.panel(parch(n % 2 ? 1.3 : 1.9, n % 2 ? 1.4 : 2.8, 0.9, true), [], 0.06, u, n % 2 ? 8.6 : 6.6, 0, shade)); m.row(9, 2.9, (u, n) => m.box(2.2, 0.5 + 1.1 * seeded(n * 5.1), 0.7, u, H, -0.4, rubble)); });
    for (const t of [PI / 2, -PI / 2]) m.at(0, 0, 0, t, () => openings(3, 5.6, 2.2, 2, 1.2, 5.8, L / 2));
  });
  m.at(327.4, y, -51.2, turn, () => {
    const W = 19.4, D = 13, h = 14.6; m.box(W, h + 5, D, 0, -5, 0, plaster).box(W - 0.6, 0.15, D - 0.6, 0, h, 0, pale);
    m.at(0, 0, D / 2, 0, () => { openings(1, 5, 3.4, 4.6, 2, 0.1, 0, lime); for (const x of [-7.4, -4.6, 4.6, 7.4]) for (const f of [0.8, 4.2, 7.8, 11]) m.panel(parch(1.5, 1.4, 0.8, true), [], 0.06, x, f, 0, f > 11 ? shade : slate).ribbon(parch(1.8, 1.4, 1, true), 0.16, 0.1, x, f, 0, lime); for (const f of [3.6, 7.2, 10.5, h - 0.4]) m.box(W, 0.2, 0.3, 0, f, 0.05, lime); });
    m.at(-W / 2, 0, 0, -PI / 2, () => { openings(1, 5, 2.8, 2.6, 1.6, 5.9, 0, lime); m.panel(rect(-2.4, 10.6, 2.4, 13), [], 0.05, 0, 0, 0, lime); });
  });
  m.at(304.4, y, -50.4, turn, () => { m.box(26.8, 10, 9.4, 0, -4.4, 0, rubble).box(26.4, 0.12, 9, 0, 5.6, 0, tar); m.at(0, 0, 4.7, 0, () => m.row(6, 4.3, (u, n) => m.box(0.8, n % 2 ? 1.5 : 1.1, 0.06, u, 1.6 + (n % 3) * 0.5, 0, shade))); });
  m.at(284.2, y + 0.6, -57, turn, () => { m.box(13, 11.4, 20, 0, -4, 0, rubble).box(12.6, 0.12, 19.6, 0, 7.4, 0, tar); m.at(0, 0, 10, 0, () => openings(2, 6, 3.6, 3.4, 2, 0.1)); for (const q of [PI / 2, -PI / 2]) m.at(0, 0, 0, q, () => openings(3, 6.2, 3.6, 3.2, 2, 0.1, 6.5)); m.at(0, 0, -10, PI, () => openings(2, 6, 3.6, 3.4, 2, 0.1, 0, lime)); });
  m.at(270.4, y + 2, -53.6, turn, () => m.box(14, 8.4, 11, 0, -4, 0, ashlar).box(13.6, 0.12, 10.6, 0, 4.4, 0, pale));
}
// The square tank under the armoury, sunk behind a low kerb.
{ const y = -72.6; for (const [x, z, l, t] of [[312.5, -43.6, 24, 0], [312.5, -26.8, 24, 0], [300.7, -35.2, 16, PI / 2], [324.3, -35.2, 16, PI / 2]]) m.box(l, 3, 0.8, x, y - 2.5, z, ashlar, t); m.box(23, 0.1, 16, 312.5, y + 0.05, -35.2, sheet); for (const [x, z, l, t] of [[312.5, -26.4, 24, 0], [324.8, -35.2, 16, PI / 2]]) { for (const h of [0.6, 1.2]) m.box(l, 0.05, 0.05, x, y + 0.4 + h, z, sheet, t); for (let i = 0; i <= 8; i++) { const o = (i / 8 - 0.5) * l; m.box(0.06, 1.3, 0.06, x + (t ? 0 : o), y + 0.4, z + (t ? o : 0), sheet); } } }
// Taramati Mosque: three wide arches on a podium with a row of blind arches, under a pierced parapet between two short turrets.
m.at(214.4, -67.2, -4, PI / 2 - 0.105, () => {
  const W = 16.6, D = 11; m.box(W, 6, D + 3, 0, -4, -0.6, plaster).box(W, 7.6, D, 0, 2, -1.8, plaster).box(W - 0.6, 0.15, D - 0.4, 0, 9.6, -1.8, cement);
  m.at(0, 0, 5.4, 0, () => { m.row(9, W / 9, (u) => m.panel(parch(1.2, 0.9, 0.5, true), [], 0.05, u, 0.15, 0, shade)); m.box(W, 0.16, 0.3, 0, 1.9, 0, lime); });
  m.at(0, 2, 3.7, 0, () => { m.row(3, 5.2, (u, i) => { m.panel(parch(i === 1 ? 3.8 : 3.2, i === 1 ? 3 : 2.7, 2, true), [], 0.06, u, 0, 0, dark).ribbon(parch(i === 1 ? 4.3 : 3.7, i === 1 ? 3 : 2.7, 2.3, true), 0.26, 0.14, u, 0, 0, lime); frame(m, 4.9, 6.3, u, 0, 0, 0.14, 0.1, lime); }); m.corbels(W, 0.8, 0.5, 0.7, 0, 6.6, 0, lime).box(W + 0.6, 0.2, 1.1, 0, 7.1, 0.3, lime).rail(W, 1.5, 0, 7.4, -0.1, lime, 0.6, 3.4); });
  m.row(4, 5.2, (u) => m.turn([[0.3, 0], [0.42, 0.3], [0.2, 0.6], [0.36, 0.9], [0.1, 1.4], [0.01, 1.8]], lime, { seg: 8, x: u, y: 10.7, z: 3.4 })); for (const s of [-1, 1]) m.at(s * (W / 2 - 0.5), 9.6, 3.2, 0, () => tower(4.4, lime));
});
// The arched passage beside it.
m.at(217.6, -67.2, -14.6, PI / 2 - 0.105, () => { wall(m, -2.6, 2.6, 8, [parch(2.4, 3.6, 1.6, true)], [], 1.4, 0, 0, -1.4, plaster); m.box(5, 7, 0.1, 0, 0, -1.6, dark).box(5.2, 8.4, 6, 0, -2, -4.8, rubble); });
// Zenana Mosque: a court with niches on its walls and a flat-roofed hall along its west side.
m.at(160, -71.6, 152, 0.215, () => { m.box(20.4, 4.2, 20, 0, -4, 0, floor); for (const [x, z, l, t] of [[0, -9.6, 20, PI], [0, 9.6, 20, 0], [9.8, 0, 19, PI / 2]]) m.at(x, 0, z, t, () => { m.box(l, 5, 0.9, 0, 0, 0, buff); for (const q of [0, PI]) m.at(0, 0, 0, q, () => openings(5, 3.7, 2, 1.8, 1.1, 0.6, 0.45, lime)); }); m.box(6, 5.4, 20, -7, 0, 0, buff).box(6.4, 0.3, 20.4, -7, 5.4, 0, tar); m.at(-3.9, 0, 0, PI / 2, () => openings(3, 6, 3.6, 2.2, 1.5, 0.2, 0, lime)); });

// Bala Hisar pavilion, 37.1 × 28.3 m and turned 21° as mapped: a hall on the south side over a full ground storey, with
// the open terrace to its north. The west and south faces follow the pattern of the photographed east and north faces.
m.at(-33.8, S["Durbar Hall"].high + 0.2, 41, -0.372, () => {
  const L = 37.1, Z0 = -14.2, Z1 = 14.1, ZH = 4.1, G = 5.8, U = 5.2, drop = S["Durbar Hall"].high - S["Durbar Hall"].low + 5;
  m.box(L + 1, drop, Z1 - Z0 + 1, 0, -drop, (Z0 + Z1) / 2, rubble).box(L, G, Z1 - Z0, 0, 0, (Z0 + Z1) / 2, buff);
  const opening = (x, y, w, s, r, z) => { m.panel(parch(w, s, r, true), [], 0.06, x, y, z, shade).ribbon(parch(w + 0.4, s, r + 0.2, true), 0.28, 0.12, x, y, z, dressed); };
  m.at(L / 2, 0, 0, PI / 2, () => { opening(-9.1, 0.3, 2.9, 1.9, 1.3, 0); opening(-0.6, 0.6, 2.9, 1.9, 1.3, 0); opening(8, 0.3, 2.9, 2.2, 1.4, 0); m.box(0.9, 1.1, 0.06, 12.4, 1, 0, shade); });
  m.at(0, 0, Z0, PI, () => m.row(5, 7, (x) => opening(x, 0.3, 2.6, 1.9, 1.2, 0))); m.at(0, 0, Z1, 0, () => m.row(5, 7, (x) => opening(x, 0.3, 2.6, 1.9, 1.2, 0)));
  m.box(L, 0.12, ZH - Z0, 0, G, (ZH + Z0) / 2, floor);
  // Terrace parapet: a low white wall with square posts.
  for (const [x, z, l, t] of [[0, Z0 + 0.25, L, 0], [L / 2 - 0.25, (Z0 + ZH) / 2, ZH - Z0, PI / 2], [-L / 2 + 0.25, (Z0 + ZH) / 2, ZH - Z0, PI / 2]]) m.at(x, G, z, t, () => { m.box(l, 0.55, 0.5, 0, 0, 0, white); m.row(Math.round(l / 2.1), l / Math.round(l / 2.1), (u) => m.box(1.25, 1.55, 0.5, u, 0, 0, white)); });
  // Upper hall, two bays deep with five arches to each side.
  const D = Z1 - ZH, C = (Z1 + ZH) / 2, bay = L / 5;
  m.box(L, 0.15, D, 0, G, C, floor);
  for (const [t, z] of [[PI, ZH], [0, Z1]]) m.at(0, G, z, t, () => { const doors = []; m.row(5, bay, (x) => doors.push(shift(parch(4.4, 2.3, 1.75, true), x, 0))); wall(m, -L / 2, L / 2, U, doors, [], 0.9, 0, 0, -0.9, white); m.row(5, bay, (x) => { m.ribbon(parch(4.8, 2.3, 1.95, true), 0.12, 0.06, x, 0, 0, white); if (!t) m.box(4.4, 0.14, 0.2, x, 0.95, -0.5, white).row(11, 0.4, (u) => m.box(0.13, 0.95, 0.13, x + u, 0, -0.5, white)); }); });
  m.row(4, bay, (x) => m.box(1.5, U, 1.5, x, G, C, white));
  m.box(0.9, U, D - 0.2, -L / 2 + 0.45, G, C, buff);
  m.at(L / 2, G, C, PI / 2, () => { m.panel(rect(-D / 2, 0, D / 2, U), [parch(2.3, 2.3, 1.2, true).map(([a, b]) => [a, b + 0.8])], 0.9, 0, 0, -0.9, buff); m.panel(parch(2.3, 2.3, 1.2, true), [rect(-0.55, 0.75, 0.55, 2.1)], 0.2, 0, 0.8, -0.7, lime).box(2.6, 0.18, 0.9, 0, 0.55, 0.4, dressed); m.row(6, 0.42, (u) => m.box(0.1, 0.7, 0.1, u, 0.73, 0.75, dressed)).box(2.5, 0.12, 0.16, 0, 1.4, 0.75, dressed).ribbon(parch(2.9, 2.3, 1.5, true), 0.18, 0.1, 0, 0.8, 0, dressed); });
  // Dark sloping eave, white parapet and slim corner turrets.
  m.cornice(L, D, [[0, G + U - 0.5], [1.25, G + U - 0.35], [1.3, G + U - 0.2], [0, G + U + 0.15]], slate, 0, 0, C); m.box(L, 0.3, D, 0, G + U - 0.1, C, lime);
  for (const [x, z, l, t] of [[0, ZH, L, PI], [0, Z1, L, 0], [L / 2, C, D, PI / 2], [-L / 2, C, D, -PI / 2]]) m.at(x, G + U + 0.15, z, t, () => { m.box(l, 1.35, 0.4, 0, 0, -0.2, white).box(l + 0.2, 0.14, 0.55, 0, 1.3, -0.2, white); m.row(Math.round(l / 2.6), l / Math.round(l / 2.6), (u) => frame(m, 0.8, 0.6, u, 0.4, 0, 0.09, 0.05, lime)); });
  for (const x of [-1, 1]) for (const z of [ZH, Z1]) m.at(x * (L / 2 - 0.35), G + U + 1.5, z + (z > 9 ? -0.35 : 0.35), 0, () => tower(3.4, white));
});

// Ibrahim mosque on its mapped outline: a battlemented front range, a court, and the prayer hall between two slim minarets.
m.at(66.5, S.mosque.high + 0.4, -51.6, 0.045, () => {
  const L = 24, W = 21.8, drop = S.mosque.high - S.mosque.low + 6;
  m.box(W + 0.8, drop, L + 0.8, 0, -drop, 0, rubble).box(W, 0.15, L, 0, 0, 0, floor);
  m.at(W / 2, 0, 0, PI / 2, () => {
    const H = 6.6, windows = [];
    for (const s of [-1, 1]) for (const x of [6.1, 9.3]) windows.push(rect(s * x - 0.8, 0.5, s * x + 0.8, 3), rect(s * x - 0.55, 4.1, s * x + 0.55, 5));
    for (const s of [-1, 1]) windows.push(rect(s * 2.9 - 0.45, 2.1, s * 2.9 + 0.45, 3.3));
    wall(m, -L / 2, L / 2, H, [parch(2.3, 2.3, 1.4, true)], windows, 0.9, 0, 0, -0.9, ashlar); m.box(L - 1, H - 0.4, 0.2, 0, 0, -4.2, shade).box(L, 0.4, 4.5, 0, H - 0.4, -2.25, slate);
    frame(m, 4.6, 5.6, 0, 0.3, 0, 0.16, 0.08, dressed); m.ribbon(parch(2.8, 2.3, 1.7, true), 0.2, 0.12, 0, 0, 0, dressed).corbels(L, 0.9, 0.5, 0.6, 0, H - 0.75, 0, dressed).box(L, 0.18, 0.9, 0, H - 0.2, 0.3, dressed);
    teeth([-L / 2, -0.3], [L / 2, -0.3], H, H, 25, 0.86, 1.05, 0.5, ashlar);
  });
  for (const s of [-1, 1]) m.box(W, 5.2, 0.9, 0, 0, (s * (L - 0.9)) / 2, rubble);
  m.at(-W / 2 + 7, 0, 0, PI / 2, () => {
    const H = 5.6, doors = [-7.4, 0, 7.4].map((x) => shift(parch(4.6, 2.3, 1.7, true), x, 0));
    wall(m, -L / 2, L / 2, H, doors, [], 0.8, 0, 0, -0.8, lime); m.box(L, H, 0.8, 0, 0, -6.6, ashlar).box(L, 0.35, 6.6, 0, H - 0.35, -3.6, slate).box(L, 0.2, 1.4, 0, H - 0.3, 0.4, dressed);
    m.panel(rect(-3.4, 0, 3.4, 1.35), Array.from({ length: 11 }, (_, i) => shift(parch(0.36, 0.5, 0.25), (i - 5) * 0.58, 0.25)), 0.25, 0, H, -0.4, white); teeth([-L / 2, -0.3], [L / 2, -0.3], H, H, 27, 0.8, 0.9, 0.4, lime);
    for (const s of [-1, 1]) m.at(s * 3.8, H, -0.3, 0, () => m.at(0, 0, 0, 0, () => tower(5.6, white), 1.15));
  });
});
// The Mahakali shrine among the boulders: low whitewashed walls under a flat roof.
{ const t = S["Sri Jagadamba"], y = t.high + 0.4, saffron = mat(0xd98a3a, "smooth", 0, 0.6), blue = mat(0x3f7fa8, "smooth", 0, 0.5), roofing = mat(0x7d8488, "smooth", 0, 0.5, 0.3);
  m.slab(t.ring, [], t.low - 4, y - t.low + 4, floor); m.walls(t.ring, (l, i) => { if (i % 2) m.box(l, 2.4, 0.5, 0, y, -0.25, lime); else for (const q of [-1, 1]) m.box(l * 0.32, 2.4, 0.5, q * l * 0.34, y, -0.25, lime); });
  // A cream shrine with a small painted tower, and the arched tin roof over its steps between two painted pillars.
  m.box(8, 4, 7, 9.6, y, -11, lime).box(8.6, 0.3, 7.6, 9.6, y + 4, -11, slate); for (let i = 0; i < 4; i++) m.box(3.8 - i * 0.8, 0.9, 3.4 - i * 0.7, 9.6, y + 4.3 + i * 0.9, -11, i % 2 ? saffron : lime); m.turn([[0.7, 0], [0.9, 0.4], [0.5, 0.9], [0.12, 1.2], [0.01, 1.7]], saffron, { seg: 10, x: 9.6, y: y + 7.9, z: -11 });
  m.at(19.4, y, -10.4, PI / 2, () => { for (const q of [-1, 1]) m.box(0.9, 3.4, 0.9, q * 3.2, 0, 4, blue).box(0.9, 3.4, 0.9, q * 3.2, 0, -3.4, lime); m.panel([...Array.from({ length: 13 }, (_, i) => [-4 * cos((i * PI) / 12), 3.4 + 2 * sin((i * PI) / 12)]), ...Array.from({ length: 13 }, (_, i) => [3.88 * cos((i * PI) / 12), 3.4 + 1.88 * sin((i * PI) / 12)])], [], 9, 0, 0, -4.2, roofing); }); }

// Balahissar Darwaza: a tall plastered gate tower on the mapped outline, open right through, behind its curved curtain wall.
{ const g = S["Balahissar Darwaza"], c = S["Curtain Wall"];
  m.at(357.5, g.low, -100.5, 1.076, () => {
    const top = 13.6, foot = 4;
    // The hall behind it is plastered, with one great arch on three sides and a flat dark roof.
    for (const s of [-1, 1]) m.box(7.6, 9 + foot, 24, s * 6.05, -foot, -13.2, plaster);
    m.box(4.6, 3.6, 24, 0, 5.4, -13.2, plaster).box(20, 0.35, 24.4, 0, 8.7, -13.2, dressed).box(19.4, 0.12, 23.8, 0, 9.05, -13.2, tar);
    for (const [x, z, t] of [[9.85, -17, PI / 2], [-9.85, -17, -PI / 2], [9.85, -7.4, PI / 2], [-9.85, -7.4, -PI / 2]]) m.at(x, 0, z, t, () => openings(1, 8, 5, 4, 2.6, 0, 0, lime)); m.at(0, 0, -25.2, PI, () => m.ribbon(parch(5.4, 3.6, 2.6, true), 0.3, 0.16, 0, 0, 0, lime));
    // Front tower, narrower toward the top.
    m.at(0, 0, 0, 0, () => {
      wall(m, -5.3, 5.3, top + foot, [parch(3.1, 3.3 + foot, 1.7, true)], [shift(parch(0.7, 0.8, 0.45), 0, 7.2 + foot)], 3.4, 0, -foot, -2.4, lime);
      m.ribbon(parch(3.7, 3.4, 2.1, true), 0.35, 0.25, 0, 0, 1, dressed).ribbon(parch(4.7, 3.4, 2.7, true), 0.16, 0.12, 0, 0, 1, dressed); frame(m, 5.6, 7.1, 0, -0.1, 1, 0.16, 0.1, dressed); for (const s of [-1, 1]) rosette(m, 0.42, s * 1.7, 5.7, 1.06, dressed, 8);
      m.box(11, 0.3, 3.9, 0, top - 2.6, -0.7, dressed); for (const x of [-3.6, 0, 3.6]) m.box(1.3, 1.5, 0.8, x, top - 1.2, 1.35, lime).corbels(1.3, 0.42, 0.7, 0.75, x, top - 1.9, 1, dressed, 0.2);
      teeth([-5.3, 0.6], [5.3, 0.6], top, top, 7, 1.5, 1.9, 0.6, lime); for (const s of [-1, 1]) teeth([s * 4.95, -2.2], [s * 4.95, 0.4], top, top, 2, 1.3, 1.7, 0.6, lime);
    });
  });
  const h = c.high + 9.4; m.slab(c.ring, [], c.low - 5, h - c.low + 5, ashlar);
  m.walls(c.ring, (l) => { if (l > 2.4) { m.box(l, 0.3, 0.3, 0, h - 1.4, 0.05, dressed).corbels(l, 1.1, 0.8, 0.55, 0, h - 0.8, 0, dressed, 0.24); teeth([-l / 2, 0.2], [l / 2, 0.2], h, h, max(1, Math.round(l / 1.7)), 1.5, 1.7, 0.6, ashlar); } });
}

// Granite boulders shoulder through the masonry on the steep upper slopes, clear of paths and buildings.
const segment = ([px, pz], a, b) => { const u = b[0] - a[0], v = b[1] - a[1], t = min(1, max(0, ((px - a[0]) * u + (pz - a[1]) * v) / (u * u + v * v || 1))); return hypot(px - a[0] - t * u, pz - a[1] - t * v); };
const clearOf = (x, z, lines, r, closed) => lines.every((p) => p.every((a, i) => (!i && !closed) || segment([x, z], p.at(i - 1), a) > r));
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const rings = [...site.ranges, ...Object.values(S)].map((r) => r.ring), lines = site.walls.map((w) => w.line);
/** A weathered block of granite, sunk into the slope. The normals come from the shape itself, so it reads as smooth rock. */
const boulder = (x, z, r, s, sit = 0) => {
  const swell = (v) => { const n = v.clone().normalize(), k = 1 + 0.16 * sin(n.x * 2.7 + s * 9) * cos(n.y * 2.3 + s * 5) + 0.09 * sin(n.z * 5.1 + s * 3) + 0.03 * sin(n.x * 11 + n.y * 9 + s) + 0.02 * sin(n.z * 17 + n.x * 13 + s * 2); return n.multiply(new T.Vector3(k * r, k * r * (0.72 + 0.28 * seeded(s)), k * r * (0.8 + 0.4 * seeded(s + 1)))); };
  const g = new T.IcosahedronGeometry(1, r > 3 ? 7 : 3), p = g.attributes.position, N = new Float32Array(p.count * 3), v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); a.set(abs(v.y) > 0.9 ? 1 : 0, abs(v.y) > 0.9 ? 0 : 1, 0).cross(v).normalize(); b.crossVectors(v, a); const o = swell(v), q = swell(v.clone().addScaledVector(a, 0.03)).sub(o), w = swell(v.clone().addScaledVector(b, 0.03)).sub(o); q.cross(w).normalize(); N.set([q.x, q.y, q.z], 3 * i); p.setXYZ(i, o.x, o.y, o.z); }
  const low = min(ground(x, z), ground(x + r * 0.7, z), ground(x - r * 0.7, z), ground(x, z + r * 0.7), ground(x, z - r * 0.7));
  m.at(x, mix(low, ground(x, z), 0.5) + r * sit, z, seeded(s + 2) * 6.28, () => m.add(new T.BufferGeometry().setAttribute("position", p).setAttribute("normal", new T.BufferAttribute(N, 3)), rock));
};
// The great granite domes: under the pavilion, beside the stairs and on the brow, placed from the same photographs.
for (const [x, z, r] of [[95, 62, 8.4], [86, 67, 6.6], [84, 58, 5.6], [106, 60, 6.4], [25, 47, 6.4], [-6, 67, 7.6], [-18, 74, 8.6], [-32, 73, 7.8], [-46, 66, 7], [-60, 54, 6.4], [2, 57, 5.6], [10, 41, 6.6], [24, 36, 6], [38, 34, 5.6], [-12, 84, 6.4], [-30, 86, 7], [-50, 80, 6.4], [122, 46, 6], [58, 30, 5]]) if (clearOf(x, z, lines, r * 0.7) && !rings.some((q) => inside(x, z, q)) && clearOf(x, z, rings, r * 0.75, true)) { const far = clearOf(x, z, site.paths, r * 0.95 + 1) ? 1 : 0.6; boulder(x, z, r * far, x * 7 + z, 0.05); }
for (let i = 0, n = 0; n < 170 && i < 2400; i++) {
  const a = i * 2.39996, d = 20 + 170 * Math.sqrt(seeded(i * 3.3)), x = cos(a) * d, z = 10 + sin(a) * d, r = 1.4 + 4.8 * seeded(i * 7.7) ** 2, y = ground(x, z);
  const slope = hypot(ground(x + 6, z) - ground(x - 6, z), ground(x, z + 6) - ground(x, z - 6)) / 12;
  if (slope < 0.24 || y > -4 || y < -52 || abs(x) > 230 || !clearOf(x, z, site.paths, r + 2.5) || !clearOf(x, z, lines, r + 1.6) || !clearOf(x, z, rings, r + 1.5, true) || rings.some((q) => inside(x, z, q))) continue;
  boulder(x, z, r, i); n++;
}
void dark; void arch;
await m.finish({ edge: 13, reach: 9, rays: 24, ground: null });
