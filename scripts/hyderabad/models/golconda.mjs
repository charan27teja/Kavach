// Golconda Fort: mapped ramparts fitted to the terrain, the Bala Hisar pavilion on its mapped outline, the summit mosque,
// Balahissar Darwaza with its curtain wall, and the ruined palace ranges. Positions and levels come from golconda.py.
import * as T from "three";
import { Model, PI, abs, arch, cos, dark, hypot, mat, max, min, mix, seeded, sin } from "./kit.mjs";
import { rosette } from "./deccan.mjs";
import { frame, parch, prism as faceted, rect, shift, wall } from "./parts/oldcity.mjs";
import site from "./golconda.json";
const rubble = mat(0xa0886d, "rubble", 0.4), ashlar = mat(0xac937a, "masonry", 0.45), dressed = mat(0xb8a389, "ashlar", 0.45), buff = mat(0xc0a47c, "masonry", 0.5), lime = mat(0xd9ceb6, "stucco", 0.8), white = mat(0xeceae2, "stucco", 0.35), rock = mat(0xa8886a, "rock", 0.4), floor = mat(0x9d8a72, "paving", 0.6), shade = mat(0x3a2f26, "smooth", 0, 0.95), slate = mat(0x6e665c, "stucco", 0.8);
const m = new Model("golconda");
const ground = (x, z) => { const n = site.field.length - 1, u = min(n - 0.001, max(0, x / site.step + n / 2)), v = min(n - 0.001, max(0, z / site.step + n / 2)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, f = site.field; return mix(mix(f[j][i], f[j][i + 1], a), mix(f[j + 1][i], f[j + 1][i + 1], a), b); };
const mesh = (pos, material) => m.add(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)), material);
const quads = (P, list, material) => mesh(list.flatMap(([i, j, k, n]) => [...P[i], ...P[j], ...P[k], ...P[k], ...P[j], ...P[n]]), material);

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
  const outer = kind === "outer", material = kind === "tier" ? (k % 2 ? rubble : ashlar) : k % 3 ? rubble : ashlar;
  rampart(line, outer ? 3.2 : kind === "tier" ? 2.6 : 2.2, material, kind === "tier" ? 0 : outer ? 3 : 2, outer);
  // Rounded bastions along the long outer and inner walls.
  let run = 34;
  if (outer || kind === "inner") for (let i = 1; i < line.length - 1; i++) {
    run += hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    if (run > (outer ? 78 : 90)) { run = 0; bastion(line[i][0], line[i][1], line[i][2], line[i][3] + 2.2, outer ? 6 + 2 * seeded(k + i * 1.7) : 4.6, seeded(i) > 0.5 ? ashlar : rubble, outer); }
  }
});
// A gateway stands only where a mapped street or path goes through a wall.
for (const [x, z, y, turn, w, street, kind] of site.gates) m.at(x, y, z, turn, () => {
  const t = kind === "tier" || kind === "crest" ? 3.4 : 5, side = street ? 3.4 : 2, spring = street ? 5.2 : 2.5, rise = min(4.2, w * 0.42), h = max(street ? 11.4 : 7, spring + rise + 1.6), W = w + 2 * side;
  if (w > 15) { for (const s of [-1, 1]) m.at(s * (w / 2 + side / 2), 0, 0, 0, () => { m.box(side, h + 5, t, 0, -5, 0, ashlar).box(side + 0.5, 0.4, t + 0.5, 0, h - 0.8, 0, dressed); for (const q of [-1, 1]) teeth([-side / 2, q * (t / 2 - 0.35)], [side / 2, q * (t / 2 - 0.35)], h, h, 2, 1.5, 1.4, 0.6, ashlar); }); return; }
  wall(m, -W / 2, W / 2, h + 5, [parch(w, spring + 5, rise, true)], [], t, 0, -5, -t / 2, ashlar);
  for (const s of [0, PI]) m.at(0, 0, 0, s, () => { m.ribbon(parch(w + 0.5, spring, rise + 0.3, true), 0.35, 0.18, 0, 0, t / 2, dressed).box(W + 0.3, 0.35, 0.3, 0, h - 0.7, t / 2, dressed); if (street) for (const q of [-1, 1]) rosette(m, 0.5, q * w * 0.34, spring + rise * 0.95, t / 2 + 0.04, dressed, 8); teeth([-W / 2, t / 2 - 0.4], [W / 2, t / 2 - 0.4], h, h, Math.round(W / 1.9), 1.7, 1.5, 0.6, ashlar); });
});

// Roofless ranges on their mapped outlines: arched walls with broken tops around a paved floor.
site.ranges.forEach(({ ring, low, high, area }, k) => {
  const base = mix(low, high, 0.6), grand = area > 900, H = grand ? 8.6 : area > 300 ? 6.4 : 4.4;
  m.slab(ring, [], low - 4, base - low + 4.15, floor);
  m.walls(ring, (l, i) => {
    const n = max(1, Math.round(l / (grand ? 4.6 : 4))), b = l / n;
    m.row(n, b, (u, j) => {
      const s = k * 13 + i * 5 + j, h = H * (0.82 + 0.18 * seeded(s)), e = H * (0.82 + 0.18 * seeded(s + 1)), holes = [];
      if (b > 2.4 && (grand || j % 2 === 0)) { holes.push(shift(parch(min(2.6, b * 0.56), 2.0, 1.3), u, 0.35)); if (grand) holes.push(shift(parch(min(1.9, b * 0.42), 1.3, 0.85), u, 4.75)); }
      m.panel([[u - b / 2, low - base - 2], [u + b / 2, low - base - 2], [u + b / 2, e], [u + b * 0.12, max(h, e)], [u - b / 2, h]], holes, 0.9, 0, base, -0.9, (k + i) % 3 ? rubble : grand ? buff : ashlar);
    });
  });
});

// Bala Hisar pavilion, 37.1 × 28.3 m and turned 21° as mapped: a hall on the south side over a full ground storey, with
// the open terrace to its north. The west and south faces follow the pattern of the photographed east and north faces.
const S = site.sites, tower = (h, material) => { faceted(m, [[0.42, 0], [0.42, 0.25], [0.3, 0.35], [0.3, h * 0.42], [0.5, h * 0.47], [0.5, h * 0.52], [0.34, h * 0.54], [0.32, h * 0.72], [0.46, h * 0.75]], 8, material); m.turn([[0.36, h * 0.75], [0.44, h * 0.82], [0.36, h * 0.9], [0.1, h * 0.96], [0.04, h], [0.01, h * 1.12]], material, { seg: 12 }); };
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
{ const t = S["Sri Jagadamba"]; m.slab(t.ring, [], t.low - 4, t.high - t.low + 7.2, white).slab(t.ring.map(([x, z]) => [x + (x - 15) * 0.05, z + (z + 13) * 0.05]), [], t.high + 3.2, 0.25, slate); }

// Balahissar Darwaza: a tall plastered gate tower on the mapped outline, open right through, behind its curved curtain wall.
{ const g = S["Balahissar Darwaza"], c = S["Curtain Wall"];
  m.at(357.5, g.low, -100.5, 1.076, () => {
    const top = 13.6, foot = 4;
    for (const s of [-1, 1]) m.box(7.6, 9 + foot, 24, s * 6.05, -foot, -13.2, ashlar);
    m.box(4.6, 3.6, 24, 0, 5.4, -13.2, ashlar).box(20, 0.35, 24.4, 0, 8.7, -13.2, dressed);
    for (const [x, z, l, t] of [[0, -24.9, 19.6, 0], [9.5, -13, 24, PI / 2], [-9.5, -13, 24, PI / 2]]) m.at(x, 9, z, t, () => teeth([-l / 2, 0], [l / 2, 0], 0, 0, Math.round(l / 1.8), 1.6, 1.5, 0.6, ashlar));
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
const boulder = (x, z, r, s) => { const g = new T.IcosahedronGeometry(1, r > 3 ? 4 : 2), p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + 0.16 * sin(v.x * 2.7 + s * 9) * cos(v.y * 2.3 + s * 5) + 0.09 * sin(v.z * 5.1 + s * 3) + 0.035 * sin(v.x * 11 + v.y * 9 + s); p.setXYZ(i, v.x * n * r, v.y * n * r * (0.72 + 0.28 * seeded(s)), v.z * n * r * (0.8 + 0.4 * seeded(s + 1))); } const q = new T.BufferGeometry().setAttribute("position", p); q.computeVertexNormals(); m.at(x, ground(x, z) + r * 0.25, z, seeded(s + 2) * 6.28, () => m.add(q, rock)); };
for (let i = 0, n = 0; n < 120 && i < 1600; i++) {
  const a = i * 2.39996, d = 20 + 170 * Math.sqrt(seeded(i * 3.3)), x = cos(a) * d, z = 10 + sin(a) * d, r = 1.4 + 4.8 * seeded(i * 7.7) ** 2, y = ground(x, z);
  const slope = hypot(ground(x + 6, z) - ground(x - 6, z), ground(x, z + 6) - ground(x, z - 6)) / 12;
  if (slope < 0.24 || y > -4 || y < -52 || abs(x) > 230 || !clearOf(x, z, site.paths, r + 2.5) || !clearOf(x, z, lines, r + 1.6) || !clearOf(x, z, rings, r + 1.5, true) || rings.some((q) => inside(x, z, q))) continue;
  boulder(x, z, r, i); n++;
}
void dark; void arch;
await m.finish({ edge: 13, reach: 9, rays: 24, ground: null });
