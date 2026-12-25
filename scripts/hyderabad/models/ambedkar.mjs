// 125 ft bronze-clad statue of Dr B. R. Ambedkar, 2023, on a circular base 50 ft high and 172 ft across, after Parliament.
// Counts and proportions from the 2023 aerial photographs. +Z is the front, which faces the lake road to the north.
import { Model, PI, abs, cos, dark, hypot, mat, max, min, mix, sd, sin, smoothstep } from "./kit.mjs";
const bronze = mat(0xa98b73, "smooth", 0, 0.48, 0.22), sand = mat(0xe6d0b5, "concrete", 0.12), trim = mat(0xeddcc4, "concrete", 0.08), rose = mat(0xb9786a, "ashlar", 0.2), pale = mat(0xe2d3c6, "marble", 0.12), paving = mat(0xcbc2b6, "paving", 0.2), grey = mat(0x5f5e5e, "paving", 0.15), tile = mat(0x3f79ab, "smooth", 0, 0.3), water = mat(0x8fc5c4, "smooth", 0, 0.08), hedge = mat(0x55663a, "grass", 0.3), screen = mat(0x8c7d6c, "concrete", 0.2);
const m = new Model("ambedkar"), { join, cut, limb, egg, box } = sd, R = 26.2, B = 15.2, OPEN = (37 * PI) / 180, FLOOR = 2.6, ROOF = 11;
/** Curved wall between two angles, measured from the front. */
const bow = (r0, r1, a, b, y, h, q, n = Math.max(2, Math.ceil(((b - a) * r1) / 1.6))) => { const at = (r, t) => [r * sin(t), r * cos(t)], ring = []; for (let i = 0; i <= n; i++) ring.push(at(r1, mix(a, b, i / n))); for (let i = n; i >= 0; i--) ring.push(at(r0, mix(a, b, i / n))); m.slab(ring, [], y, h, q); };
// Drive round the building, patterned plaza and three-step cascade on the axis.
m.cyl(33.5, 33.5, 1.2, 0, -1, 0, paving, 72); m.box(40, 1.2, 14, 0, -1.02, 38, paving); m.box(24, 3, 33, 0, -2.9, 61, paving);
for (let i = -4; i <= 4; i++) for (let k = 0; k < 3; k++) if ((i + k) % 2) m.box(3.1, 0.05, 3.1, i * 4.2, 0.18, 33.5 + k * 4.2, grey); for (const x of [-8.5, 8.5]) for (let k = 0; k < 8; k++) m.box(3, 0.05, 2.1, x, 0.09, 47 + k * 4, grey);
for (let i = 0; i < 3; i++) { const z = 50.5 + i * 10, y = 0.75 - i * 0.75; for (const x of [-3.7, 3.7]) m.box(0.5, 4, 10, x, y - 3.6, z, tile); m.box(7.4, 3.8, 0.4, 0, y - 3.75, z + 4.9, tile).box(7, 3, 9.8, 0, y - 3.25, z, water); for (const q of [-3, 0, 3]) m.cyl(0.28, 0.02, 1.1, 0, y - 0.25, z + q, trim, 8); }
// Stone plinth with a stepped front, open at the porch.
m.cyl(R + 0.7, R + 0.3, 1.9, 0, 0.15, 0, rose, 96).cyl(R, R, 0.6, 0, 2, 0, rose, 96);
m.at(0, 0, R - 0.6, 0, () => { for (let i = 0; i < 8; i++) m.box(27 - i * 0.9, 0.18 * (i + 1), 0.6, 0, 0.1, 11.6 - i * 0.6, i % 2 ? rose : mat(0xc58a7b, "ashlar", 0.2)); m.box(20.5, 1.46, 7, 0, 0.1, 3.7, rose); for (let i = 0; i < 6; i++) m.box(16, 1.46 + 0.18 * (i + 1), 0.6, 0, 0.1, 5 - i * 0.6, i % 2 ? rose : mat(0xc58a7b, "ashlar", 0.2)); m.box(3, 0.04, 6.4, 0, 1.56, 4, pale); for (const q of [-1, 1]) m.box(4.4, 2.5, 3.6, q * 10.8, 0.1, 2, pale).box(4, 0.6, 3.2, q * 10.8, 2.6, 2, hedge); });
// Porch: six columns, carved screens on the curved wall behind.
bow(18.6, 19.4, -OPEN - 0.12, OPEN + 0.12, FLOOR, ROOF - FLOOR - 0.4, sand); for (const q of [-1, 1]) m.at(0, 0, 0, q * (OPEN + 0.02), () => m.box(1.4, 8, 6.6, 0, FLOOR, 21.8, sand));
const lattice = (w, h, y, z) => { m.box(w, h, 0.12, 0, y, z, screen); const n = Math.round(w / 0.45), k = Math.round(h / 0.9); for (let i = 0; i <= n; i++) m.box(0.11, h, 0.12, -w / 2 + (i * w) / n, y, z + 0.1, trim); for (let j = 0; j <= k; j++) m.box(w, 0.16, 0.14, 0, y + (j * (h - 0.16)) / k, z + 0.1, trim); };
const column = (z) => m.box(1.7, 0.7, 1.7, 0, FLOOR, z, trim).cyl(0.66, 0.62, 5.7, 0, FLOOR + 0.7, z, sand, 16).turn([[0.62, 0], [0.78, 0.12], [0.78, 0.4], [0.62, 0.5], [0.62, 0.75], [0.85, 1.15], [1, 1.3]], trim, { seg: 16, y: 7.75, z }).box(2.1, 0.45, 2, 0, 9, z, trim);
for (let i = 0; i < 6; i++) m.at(0, 0, 0, ((i - 2.5) * 12.4 * PI) / 180, () => column(R - 1.6)); for (let i = 0; i < 5; i++) m.at(0, 0, 0, ((i - 2) * 12.4 * PI) / 180, () => { if (i === 2) m.box(2.6, 4.6, 0.3, 0, FLOOR, 19.5, dark).box(3.3, 0.4, 0.5, 0, 7.2, 19.5, trim); else lattice(2.4, 5.6, FLOOR + 0.5, 19.45); for (const x of [-2, 2]) m.box(0.7, 6.8, 0.4, x, FLOOR, 19.5, trim); });
// The rest of the ring: paired pilasters with a tall pierced screen in each bay.
const BAYS = 24, arc = (2 * PI - 2 * OPEN) / BAYS; bow(R - 3, R - 1.5, OPEN, 2 * PI - OPEN, FLOOR, 7, sand);
for (let i = 0; i < BAYS; i++) m.at(0, 0, 0, OPEN + (i + 0.5) * arc, () => { lattice(2.3, 5.4, FLOOR + 0.6, R - 1.5); for (const x of [-2.35, -1.55, 1.55, 2.35]) m.box(0.55, 5.9, 0.7, x, FLOOR + 0.4, R - 1.55, trim).box(0.72, 0.5, 0.9, x, 8.6, R - 1.5, trim); m.box(5.2, 0.5, 0.7, 0, FLOOR, R - 1.5, trim).box(5.2, 0.6, 0.8, 0, 9.05, R - 1.6, trim); });
// Entablature with square panels under a red coping, then the planted terrace and its inner wall, open at the front.
m.turn([[18, 9.4], [R - 0.9, 9.4], [R - 0.9, 9.9], [R - 0.5, 10], [R - 0.5, 10.4], [R - 0.1, 10.55], [R, 10.8], [R - 0.7, 10.95], [R - 0.7, 12.1], [R - 0.35, 12.2], [R - 0.35, 12.45]], sand, { seg: 96 }); m.turn([[R - 0.3, 12.45], [R - 0.3, 12.75], [R - 1.3, 12.75], [R - 1.3, 12.0]], rose, { seg: 96 }); m.ring(96, () => m.box(1.25, 0.8, 0.1, 0, 11.1, R - 0.7, trim));
m.turn([[R - 1.3, 12.1], [R - 2.3, 12.1], [R - 2.3, ROOF], [0.01, ROOF]], pale, { seg: 96 }); m.ring(60, () => m.box(2.2, 0.5, 0.7, 0, 12.1, R - 1.8, hedge));
bow(R - 5.4, R - 4.6, 0.62, 2 * PI - 0.62, ROOF, 1.5, rose, 64); bow(R - 5.9, R - 5.4, 0.62, 2 * PI - 0.62, ROOF, 0.9, hedge, 64); m.ring(14, () => m.box(1.7, 0.05, 1.7, 0, ROOF, 14.6, rose, PI / 4).box(0.8, 0.09, 0.8, 0, ROOF, 14.6, pale, PI / 4), PI / 14);
// Tapering drum under the feet, fluted stone below a plain band.
m.turn([[10.8, ROOF], [8.3, B - 1.1], [8.1, B - 1.1], [8.1, B], [0.01, B]], pale, { seg: 72, crisp: true }); m.ring(60, () => m.rod([0, ROOF, 10.84], [0, B - 1.1, 8.34], 0.09, trim, 4)); m.box(2.2, 2.2, 1.2, 0, ROOF, 9.8, dark);

/** Standing figure in an open suit: right arm raised forward and pointing, the Constitution held against the chest. */
const S = 1.07, figure = (x, y, z) => S * pose(x / S, y / S, z / S);
function pose(x, y, z) {
  let d = 1e9;
  for (const s of [-1, 1]) {
    // Shoes, then wide trousers with a crease, breaking over the ankle.
    d = min(d, join(egg(x, y, z, s * 2.75, 0.75, 1.35, 1.35, 0.85, 2.9), box(x, y, z, s * 2.75, 0.3, 1, 1.25, 0.3, 2.7, 0.25), 0.4));
    let leg = join(limb(x, y, z, [s * 2.4, 1.7, 0], [s * 2.2, 8.6, 0.2], 1.86, 1.9), limb(x, y, z, [s * 2.2, 8.6, 0.2], [s * 1.75, 17, 0], 1.9, 2.3), 0.9);
    leg -= 0.16 * Math.exp(-(((x - s * 2.3) / 0.24) ** 2)) * smoothstep(0.4, 1.2, z) + 0.13 * sin(y * 1.7 + s + x * 0.7) * smoothstep(6, 9.5, y) * smoothstep(14, 11, y) + 0.17 * sin(y * 3 + x * 1.3) * smoothstep(5, 2.2, y);
    d = join(d, leg, 0.15);
  }
  // Jacket: square shoulders, worn open so the shirt, tie, belt and trouser front show.
  const t = (y - 14) / 15.5, a = mix(4.35, 4.85, smoothstep(0.35, 0.95, t)) - 0.35 * Math.exp(-(((t - 0.5) / 0.2) ** 2)), b = mix(2.75, 2.8, smoothstep(0.3, 0.75, t));
  let coat = max((hypot(x / a, z / b) - 1) * b * 0.82, y - 28.6, 14.1 - y + 0.12 * sin(x) - 0.25 * smoothstep(1, 4, abs(x)));
  coat = join(coat, limb(x, y, z, [-3.7, 27.5, -0.1], [3.7, 27.5, -0.1], 1.5), 1.3);
  const front = z - b * Math.sqrt(max(0, 1 - (x / a) ** 2)), gap = y > 21.5 ? 1 + 0.07 * (y - 21.5) : 1 + 2.4 * ((21.5 - y) / 7.6) ** 2.4;
  coat = cut(coat, max(abs(x) - gap, 0.9 - z, y - 29), 0.1);
  // Lapels with a notch, side pockets with flaps.
  const lapel = 1.25 * smoothstep(21, 25, y) * (y > 26.3 ? 0.8 : 1);
  coat = join(coat, max(abs(abs(x) - gap - lapel / 2) - lapel / 2, abs(front - 0.1) - 0.15, 21 - y, y - 28.4), 0.08);
  for (const s of [-1, 1]) coat = join(coat, max(abs(x - s * 3.1) - 0.85, abs(y - 17.7 - s * 0.05 * x) - 0.32, abs(front - 0.05) - 0.16), 0.06);
  coat -= 0.08 * sin(y * 1.1 + x * 0.9) * smoothstep(0.2, 1, abs(x) / a) * smoothstep(27, 22, y);
  // Shirt and tie to the waist, belt and buckle, trouser front with pleats.
  let shirt = max((hypot(x / (a * 0.9), z / (b * 0.92)) - 1) * b * 0.8, y - 28.8, 13 - y); shirt -= 0.08 * sin(abs(x) * 5) * smoothstep(21, 19, y) * smoothstep(0.5, 1.5, z);
  shirt = join(shirt, max(abs(x) - mix(0.72, 0.4, smoothstep(23, 27.5, y)) * smoothstep(21.2, 22.4, y), abs(z - b * 0.93) - 0.2, 21.2 - y, y - 28.2), 0.08); shirt = join(shirt, box(x, y, z, 0, 27.9, 2.45, 0.42, 0.42, 0.42, 0.15), 0.1);
  shirt = join(shirt, max((hypot(x / (a * 0.93), z / (b * 0.96)) - 1) * b * 0.8, abs(y - 21.2) - 0.36), 0.04); shirt = join(shirt, box(x, y, z, 0, 21.2, 2.68, 0.55, 0.42, 0.16, 0.06), 0.03);
  for (const s of [-1, 1]) shirt = join(shirt, limb(x, y, z, [s * 0.35, 28.3, 2.35], [s * 1.25, 27.5, 2.5], 0.3, 0.24), 0.1);
  d = join(d, min(coat, shirt), 0.3);
  // Right arm (viewer's left): out and forward, forearm up, index finger raised.
  let arm = join(limb(x, y, z, [-4.3, 27.2, -0.1], [-7.8, 27.7, 4.4], 1.72, 1.45), limb(x, y, z, [-7.8, 27.7, 4.4], [-9.2, 31.2, 6.2], 1.45, 1.12), 0.45);
  arm -= 0.09 * sin(y * 2.2 - x * 1.6); d = join(d, arm, 0.9); d = join(d, limb(x, y, z, [-9.2, 31.3, 6.25], [-9.45, 32.1, 6.5], 0.86, 0.74), 0.06);
  d = join(d, egg(x, y, z, -9.65, 32.9, 6.7, 0.88, 1, 0.72), 0.2); d = join(d, limb(x, y, z, [-9.95, 33.4, 6.95], [-10.65, 35.2, 7.3], 0.34, 0.25), 0.1); d = join(d, limb(x, y, z, [-9.15, 32.9, 7.1], [-9.3, 33.9, 7.45], 0.3, 0.22), 0.1);
  for (let k = 0; k < 3; k++) d = join(d, egg(x, y, z, -9.95 + k * 0.42, 33.15 - k * 0.12, 7.25, 0.26, 0.48, 0.34), 0.07);
  // Left arm bent, the hand closed over the lower edge of a tall book.
  d = join(d, limb(x, y, z, [4.6, 27, -0.1], [6.3, 21.8, 0.5], 1.62, 1.45), 0.9); d = join(d, limb(x, y, z, [6.3, 21.8, 0.5], [3.7, 22.6, 3.7], 1.42, 1.02), 0.5); d = join(d, limb(x, y, z, [3.8, 22.6, 3.65], [2.9, 22.8, 4.15], 0.8, 0.72), 0.06);
  d = join(d, egg(x, y, z, 2.35, 22.9, 4.35, 0.95, 0.8, 0.5), 0.2); for (let k = 0; k < 4; k++) d = join(d, limb(x, y, z, [2.1, 23.45 - k * 0.4, 4.55], [1.15, 23.5 - k * 0.42, 4.45], 0.24, 0.2), 0.06);
  const bx = x - 2.95, by = y - 24.3, c = cos(0.05), s = sin(0.05), px = bx * c + by * s, py = by * c - bx * s, pz = z - 3.5 - 0.06 * bx; d = min(d, box(px, py, pz, 0, 0, 0, 1.85, 2.75, 0.42, 0.06)); d = max(d, -max(abs(abs(px) - 1.5) - 0.05, abs(py) - 2.4, 0.36 - pz));
  // Head: rounded jaw, broad brow, spectacles, thinning swept-back hair.
  d = join(d, limb(x, y, z, [0, 28.2, 0], [0, 30.4, 0.25], 1.5, 1.35), 0.5);
  let f = join(egg(x, y, z, 0, 32.8, 0.2, 1.88, 2.5, 2.15), egg(x, y, z, 0, 31.4, 0.75, 1.5, 1.25, 1.45), 0.7);
  f = join(f, limb(x, y, z, [0, 33.1, 2.2], [0, 32.2, 2.75], 0.2, 0.42), 0.25);
  for (const q of [-1, 1]) { f = cut(f, egg(x, y, z, q * 0.75, 33.05, 2.3, 0.52, 0.32, 0.34), 0.2); f = join(f, egg(x, y, z, q * 0.75, 32.98, 1.98, 0.42, 0.26, 0.26), 0.06); f = join(f, egg(x, y, z, q * 1.95, 32.6, 0.1, 0.28, 0.72, 0.42), 0.12); f = min(f, max(abs(hypot((x - q * 0.78) / 1.05, y - 33.02) - 0.62) - 0.065, abs(z - 2.5 + abs(x) * 0.16) - 0.09)); f = min(f, limb(x, y, z, [q * 1.42, 33.1, 2.25], [q * 2.02, 33.05, 0.3], 0.07)); f = join(f, egg(x, y, z, q * 0.95, 31.9, 1.75, 0.6, 0.5, 0.5), 0.3); }
  f = min(f, limb(x, y, z, [-0.18, 33.12, 2.5], [0.18, 33.12, 2.5], 0.065)); f = join(f, egg(x, y, z, 0, 31.42, 2.1, 0.62, 0.13, 0.22), 0.08); f = join(f, egg(x, y, z, 0, 31.12, 2.05, 0.52, 0.16, 0.22), 0.08);
  let hair = max(egg(x, y, z, 0, 33.0, -0.1, 2.05, 2.62, 2.2), 33.2 - y - 1.6 * smoothstep(0.7, -0.6, z) + 1.35 * smoothstep(0.4, 2, z)); hair -= 0.03 * sin(x * 9 + z * 5);
  return join(d, join(f, hair, 0.08), 0.2);
}
m.at(0, B, -0.6, 0, () => m.sculpt(figure, [-12.6, 0, -4.2], [9.2, 38.9, 9], 0.2, bronze));
await m.finish({ edge: 3, reach: 9, rays: 28 });
