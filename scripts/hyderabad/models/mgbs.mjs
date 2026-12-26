// Mahatma Gandhi Bus Station, Imlibun, opened 1994. Ranges of saw-tooth bus bays around a planted court, each bay under a
// folded concrete canopy with a gabled rooflight. Plan from the mapped outline, heights from the 2023 height map, turned to the
// station's own axes. Front with the name (+Z) faces the forecourt in the north-west; the long bus range is at the back (-Z).
// Canopies, gate tower and name front follow photographs of 2008 to 2017. Courtyard blocks have no photograph and stay plain.
import { Model, PI, abs, mat, max, min, seeded } from "./kit.mjs";
import { beam, fillet, letters } from "./hitec/parts.mjs";
import { kerb, mass, win } from "./snist-kit.mjs";
import { RANGES, along, bays } from "./parts/busbays.mjs";
import { block, box4, openings, rooftop, steel, vents } from "./parts/civic.mjs";
import * as T from "three";
const cream = mat(0xeed7b0, "concrete", 0.3), pale = mat(0xf3e6cb, "plaster", 0.22), rib = mat(0xdfc49c, "concrete", 0.35), red = mat(0xc4583a, "plaster", 0.25), brown = mat(0xa65f43, "smooth", 0.2, 0.5), slate = mat(0x6e6c66, "concrete", 0.45), deck = mat(0xa99f8d, "concrete", 0.75), floor = mat(0xb1aca2, "smooth", 0.25, 0.45), collar = mat(0x5e7f99, "smooth", 0.1, 0.4, 0.3),
  tile = mat(0xa9acad, "smooth", 0.14, 0.4, 0.12), char = mat(0x565b62, "smooth", 0.12, 0.45, 0.2), dark = mat(0x23282c, "smooth", 0, 0.35, 0.3), skyblue = mat(0x2f7fa6, "smooth", 0, 0.2, 0.35), ink = mat(0xf5f4ef, "smooth", 0, 0.5), star = mat(0xb8382c, "smooth", 0.05, 0.5), yellow = mat(0xe0b020, "smooth", 0.2, 0.7), black = mat(0x26262a, "smooth", 0.1, 0.8), glassy = mat(0x2d3a42, "smooth", 0, 0.15, 0.4);
const signs = [0x1f5fa8, 0xb23a2e, 0xe2a526, 0x2f7d4a, 0xd9d4c6, 0x7a2f63].map((c) => mat(c, "smooth", 0.05, 0.5));
const m = new Model("mgbs"), side = (fn) => [-1, 1].forEach(fn);

/** Gabled rooflight over one bay: louvred front, two sloping slabs. */
function lantern(x, y, z, w = 4.9, h = 2.15, L = 4.6) {
  m.at(x, y, z, 0, () => {
    m.panel([[-w / 2, 0], [0, h], [w / 2, 0], [w / 2 - 0.42, 0], [0, h - 0.2], [-w / 2 + 0.42, 0]], [], L, 0, 0, -L, pale);
    const a = w / 2 - 0.4, b = h - 0.19; m.panel([[-a, 0], [a, 0], [0, b]], [], 0.08, 0, 0, -0.6, slate).panel([[-a, 0], [a, 0], [0, b]], [], 0.1, 0, 0, -L + 0.1, rib);
    for (let i = 1; i < 6; i++) { const t = (i * b) / 6, s = 2 * a * (1 - t / b); m.add(new T.BoxGeometry(s - 0.1, 0.05, 0.26).rotateX(0.5).translate(0, t, -0.42), slate); } m.box(0.09, b, 0.1, 0, 0, -0.5, rib);
  });
}
/** Range of saw-tooth bays along X, open toward +Z. D is the depth, H the top of the fascia, `up` the height of an upper floor. */
function range(l, D, H, { up = 0, hall = 8.5, seed = 1 } = {}) {
  const { n, b, t } = bays(l), x0 = -l / 2, edge = [];
  for (let i = 0; i <= n; i++) { edge.push([x0 + i * b, -t / 2]); if (i < n) edge.push([x0 + (i + 0.5) * b, t / 2]); }
  m.slab([...edge, [l / 2, -D], [-l / 2, -D]], [], H - 0.4, 0.28, deck);
  // Fascia: a leaning slab with a red upper edge along every tooth.
  for (let i = 1; i < edge.length; i++) {
    const [p, q] = [edge[i - 1], edge[i]], e = Math.hypot(q[0] - p[0], q[1] - p[1]);
    m.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, -Math.atan2(q[1] - p[1], q[0] - p[0]), () => { m.add(new T.BoxGeometry(e + 0.12, 1.1, 0.18).rotateX(0.2).translate(0, H - 0.62, 0.02), cream); m.box(e + 0.26, 0.24, 0.46, 0, H - 0.14, 0.02, red); });
  }
  const inset = edge.map(([x, z]) => [x, z - 1.15]); m.slab([...inset, [l / 2, -D + 0.1], [-l / 2, -D + 0.1]], [], -1, 1.32, floor); kerb(m, inset, yellow, black, 1.52, 0.18, 0.36, 0);
  const cz = -t / 2 - 3.1;
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * b, inx = x + (i === 0 ? 0.5 : i === n ? -0.5 : 0);
    m.box(0.78, H - 0.9, 0.78, inx, 0.3, cz, cream).box(0.86, 1.15, 0.86, inx, 0.3, cz, brown).box(1.12, 0.8, 1.12, inx, 3.05, cz, collar).box(0.3, 0.62, hall - 0.5, inx, H - 1.0, cz - hall / 2 + 2.9, rib);
    for (const s of [-1, 1]) if ((i > 0 || s > 0) && (i < n || s < 0)) beam(m, [inx, H - 1.05, cz], [x + (s * b) / 2, H - 0.72, t / 2 - 0.35], 0.24, 0.42, [0, 1, 0], rib);
  }
  m.box(l - 0.4, 0.5, 0.36, 0, H - 0.92, cz, rib);
  // The drone picture of the flood in September 2025 shows the gables over the waiting hall, 19 m behind the edge of the long range.
  if (!up) for (let i = 0; i < n; i++) lantern(x0 + (i + 0.5) * b, H - 0.14, -D + 7.4, 5.5, 3, 6.4);
  else for (let i = 1; i < n; i += 2) lantern(x0 + (i + 0.5) * b, up + 0.2, -D * 0.5, 6.2, 3, 7.5);
  // Shops and offices behind the waiting hall, with pierced ventilators above.
  {
    const z = -t / 2 - hall, d = D + z; m.box(l - 0.1, H - 0.5, d, 0, 0, z - d / 2, pale);
    for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * b, k = Math.floor(seeded(seed * 31 + i) * 6); m.box(b * 0.72, 2.2, 0.06, x, 0.34, z + 0.02, i % 5 === 2 ? pale : dark).box(b * 0.76, 0.62, 0.14, x, 2.62, z + 0.08, signs[k]).box(b * 0.4, 0.09, 0.03, x, 2.88, z + 0.16, ink); m.jali(b * 0.78, 0.72, x, H - 1.62, z + 0.03, cream, 0.36, 0.09, 0.08); }
  }
  if (up) {
    const z = -t / 2 - 5.6, d = D + z - 0.4; m.at(0, 0, z - d / 2, 0, () => {
      m.box(l - 0.6, up - H + 0.4, d, 0, H - 0.4, 0, pale).box(l - 0.2, 0.2, d + 0.4, 0, up, 0, cream).box(l - 1, 0.05, d - 0.6, 0, up + 0.18, 0, deck);
      box4(l - 0.3, d + 0.3, (w) => m.box(w, 0.55, 0.16, 0, up + 0.18, -0.08, cream)).forEach((f) => f(m)); for (let j = 0; j < l / 11; j++) { const x = -l / 2 + 6 + j * 11, s = seeded(seed * 5 + j); m.box(0.12, 0.05, d - 1, x + 5.5, up + 0.22, 0, slate); if (s > 0.35) m.box(1.4, 1.0, 0.8, x + s * 3, up + 0.23, (s - 0.5) * d * 0.5, ink).box(1.0, 0.7, 0.05, x + s * 3, up + 0.38, (s - 0.5) * d * 0.5 + 0.42, slate); else rooftop(m, up + 0.23, { tanks: [[x, -d * 0.2], [x + 2.2, -d * 0.2]], r: 0.75 }); }
      box4(l - 0.6, d, (w, i) => { if (i === 0) return; const k = max(1, Math.round(w / 4.3)); for (let j = 0; j < k; j++) openings(m, [(j - (k - 1) / 2) * (w / k)], H + 0.75, 2.2, up - H - 1.35, { hood: 0.35, bars: 3, frame: slate }); }).forEach((f) => f(m));
    });
  }
}

for (const [x0, z0, x1, z1, D, H, o] of RANGES) along(m, x0, z0, x1, z1, (l) => range(l, D, H, o));

// Gate tower where the back ranges step: rough-cast front with slim diamonds and the corporation's star.
m.at(54.4, 0, -64, PI, () => {
  const W = 11.6, H = 11.2, Z = 11.2; m.panel([[-W / 2, 0], [W / 2, 0], [W / 2, H - 1.2], [W / 2 - 2.4, H], [-W / 2 + 2.4, H], [-W / 2, H - 1.2]], [[[-2.3, 0.02], [2.3, 0.02], [2.3, 4.6], [0, 6.4], [-2.3, 4.6]], ...[-1, 1].flatMap((s) => [3.2, 7.4].map((y) => [[s * 4.1, y - 1], [s * 4.1 + 0.55, y], [s * 4.1, y + 1], [s * 4.1 - 0.55, y]]))], 0.5, 0, 0, Z - 0.5, pale);
  m.box(W - 0.2, H - 1.4, Z + 8, 0, 0, (Z - 9) / 2 - 0.3, pale).box(4.4, 6.2, 0.1, 0, 0, Z - 0.55, dark).box(W + 0.3, 0.2, Z + 8.4, 0, H - 1.4, (Z - 9) / 2 - 0.3, cream); side((s) => m.box(0.5, H - 1.3, 0.24, s * (W / 2 - 0.3), 0, Z + 0.02, cream).box(1.3, 2.1, 0.06, s * 4.1, 2.15, Z - 0.52, dark).box(1.3, 2.1, 0.06, s * 4.1, 6.35, Z - 0.52, dark));
  m.box(W - 1, 0.9, 0.12, 0, 7.6, Z + 0.02, brown); letters(m, "MAHATMA GANDHI BUS STATION", 0.4, 0, 7.84, Z + 0.09, ink, { bold: 0.13, depth: 0.04 });
  const pts = Array.from({ length: 17 }, (_, i) => { const a = (i * PI) / 8 + PI / 2, r = i % 2 ? 0.62 : 1.5; return [r * Math.cos(a) * 0.85, r * Math.sin(a) * 1.15]; }); m.ribbon(pts, 0.16, 0.14, 0, H + 1.7, Z - 0.3, star).cyl(0.05, 0.05, 1.4, 0, H - 0.1, Z - 0.24, steel, 8);
  m.box(6, 0.32, 3, 0, 0, Z + 1.2, floor);
});

// Name front: a dark frame with the name, a cream screen of diamonds with a toothed lower edge, and a tiled wing to the right.
const diamond = (x, y, a, b) => [[x, y - b], [x + a, y], [x, y + b], [x - a, y]];
m.at(-28.85, 0, 67.5, 0, () => {
  const W = 47.4, D = 25, H = block(m, W, D, { floors: 3, height: 3.75, plinth: 0.5, wall: pale, trim: tile, bay: 5.9, parapet: 0.9 }), xs = Array.from({ length: 8 }, (_, i) => (i - 3.5) * 5.9);
  side((s) => m.at((s * W) / 2, 0, 0, (s * PI) / 2, () => { for (let f = 0; f < 3; f++) openings(m, [-8, -2.7, 2.7, 8], 1.4 + f * 3.75, 2.2, 1.6, { frame: slate }); })); m.at(0, 0, -D / 2, PI, () => { for (let f = 0; f < 3; f++) openings(m, xs, 1.4 + f * 3.75, 2.4, 1.6, { frame: slate }); });
  rooftop(m, H, { room: [6, -5, 7, 5, 2.8], tanks: [[-14, -6], [-11.6, -6], [-14, -3.6]], r: 0.8 });
  // Three lattice masts.
  for (const [x, z, h] of [[14, -7, 11], [18.5, -2, 8], [20.5, -8, 9]]) { const f = (a, y) => [x + Math.cos(a) * 0.32 * (1 - y / h / 1.4), H + y, z + Math.sin(a) * 0.32 * (1 - y / h / 1.4)]; for (let k = 0; k < 3; k++) { const a = (k * 2 * PI) / 3; m.rod(f(a, 0), f(a, h), 0.03, steel, 5); for (let y = 0; y < h - 0.8; y += 0.8) m.rod(f(a, y), f(a + (2 * PI) / 3, y + 0.8), 0.015, steel, 4); } }
});
m.at(-39.8, 0, 80, 0, () => {
  const W = 25.4, Z = 15.2, H = 12.8, Y = 4.7, n = 4, w = W - 3; side((s) => m.box(1.5, H, Z, s * (W / 2 - 0.75), 0, Z / 2, char)); m.box(W, 2.1, Z, 0, H - 2.1, Z / 2, char).box(W - 0.9, 0.05, Z - 0.9, 0, H, Z / 2, deck).box(W - 3, 0.12, Z - 0.4, 0, 0.32, Z / 2, floor).box(W - 3, H - 2.6, 0.2, 0, 0.4, Z - 3.2, glassy);
  const low = Array.from({ length: 2 * n + 1 }, (_, i) => [-w / 2 + (i * w) / (2 * n), i % 2 ? Y + 1.9 : Y]); m.panel([...low, [w / 2, H - 2.1], [-w / 2, H - 2.1]], [-1, 0, 1].map((i) => diamond((i * w) / n, 8.45, 1.15, 1.55)), 0.35, 0, 0, Z - 0.55, pale);
  for (let i = 1; i < 6; i++) m.box(w, 0.08, 0.1, 0, 0.4 + i * 1.7, Z - 3.06, steel); m.row(9, w / 9, (x) => m.box(0.08, H - 2.6, 0.1, x + w / 18, 0.4, Z - 3.06, steel)); for (let i = 0; i <= n; i++) m.box(0.95, Y + 0.1, 0.95, -w / 2 + (i * w) / n + (i === 0 ? 0.5 : i === n ? -0.5 : 0), 0, Z - 1.1, cream);
  letters(m, "MAHATMA GANDHI BUS STATION", 0.94, -0.9, H - 1.55, Z + 0.02, ink, { bold: 0.13, depth: 0.12, step: 0.96 }); m.add(new T.CylinderGeometry(0.7, 0.7, 0.14, 24).rotateX(PI / 2).translate(W / 2 - 0.9, H - 1.05, Z + 0.08), ink).add(new T.CylinderGeometry(0.52, 0.52, 0.18, 24).rotateX(PI / 2).translate(W / 2 - 0.9, H - 1.05, Z + 0.09), star);
});
m.at(-16.1, 0, 80, 0, () => {
  const W = 21.8, Z = 17.6, H = 10.8, Y = 3.9; m.box(W, H - Y, Z, 0, Y, Z / 2, tile).box(W - 3, Y, Z - 3.4, 0, 0, Z / 2 - 1.4, dark).box(W + 0.2, 0.3, Z + 0.1, 0, H, Z / 2, char).box(W - 0.8, 0.05, Z - 0.9, 0, H + 0.3, Z / 2, deck).box(W, 0.3, Z, 0, 0, Z / 2, floor); for (const [x, z] of [[-6, 5], [-3, 5], [4, 7]]) m.box(1.5, 0.9, 0.7, x, H + 0.35, z, ink).box(1.1, 0.7, 0.05, x, H + 0.45, z + 0.36, slate);
  for (const [l, x, z, t] of [[W, 0, Z, 0], [Z, W / 2, Z / 2, PI / 2]]) m.at(x, 0, z, t, () => {
    const k = t ? 1 : 2, pw = l / k - 1.9; for (let i = 0; i <= Math.round(l / 1.35); i++) m.box(0.035, H - Y, 0.02, -l / 2 + (i * l) / Math.round(l / 1.35), Y, 0.005, char); for (let y = Y + 0.9; y < H; y += 0.9) m.box(l, 0.035, 0.02, 0, y, 0.005, char);
    m.row(k, l / k, (u) => { m.box(pw, 4.4, 0.12, u, Y + 1.2, 0.04, pale); for (const [dx, a, b, c] of t ? [[-4.6, 0.95, 2.05, dark], [0, 0.95, 2.05, dark], [4.6, 0.95, 2.05, dark]] : [[0, 1.75, 2.0, skyblue]]) { m.panel(diamond(u + dx, Y + 3.4, a, b), [], 0.06, 0, 0, 0.1, c); m.ribbon([...diamond(u + dx, Y + 3.4, a, b), diamond(u + dx, Y + 3.4, a, b)[0]], 0.09, 0.1, 0, 0, 0.1, tile); if (!t) side((s) => m.rod([u - 0.88, Y + 3.4 + s, 0.19], [u + 0.88, Y + 3.4 - s + (s > 0 ? 0 : 0), 0.19], 0.02, tile, 4)); } });
    const c = t ? 4 : 5; for (let i = 0; i < c; i++) m.box(0.75, Y, 0.75, -l / 2 + 0.5 + (i * (l - 1)) / (c - 1), 0, -0.45, cream);
  });
});

// Courtyard: offices and stores in two and one storeys, and the low hall beside the left range.
const low = (ring, h, rows, w = pale) => { mass(m, ring, h, w, { up: 0.7, top: deck, cope: cream }); m.walls(ring, (l) => { const n = Math.floor(l / 3.8); for (let f = 0; f < rows; f++) for (let i = 0; i < n; i++) win(m, (i - (n - 1) / 2) * (l / n), 1.1 + f * 3.6, 1.7, 1.4, { frame: slate, glass: glassy, bars: 2, cross: 0.6, sill: 0.2, hood: 0.4 }); }); };
low([[-76, 0], [-62.5, -2.5], [-75.5, -45], [-91, -45]], 8.6, 2); low([[-70, -24.5], [-33, -26.5], [-33, -43], [-55, -43], [-55, -33], [-73, -31.5]], 7.8, 2);
low([[-63.5, 34], [-42.5, 33], [-41.5, 24], [-51.5, 3.5], [-63, 3]], 6.6, 1); low([[-33, -23.6], [-19, -23.6], [-12.5, -17], [-12.5, 1.5], [-5, 1.5], [-5, -20.5], [-15, -31], [-33, -31]], 5, 1);
m.slab([[-92.4, 48], [-64, 48], [-64, 14], [-92.4, 14]], [], 4.4, 0.35, deck); m.walls([[-92.4, 48], [-64, 48], [-64, 14], [-92.4, 14]], (l) => m.box(l + 0.1, 0.8, 0.16, 0, 4.05, 0, cream)); for (let x = -90; x < -64; x += 6.2) for (let z = 16.5; z < 48; z += 7.2) m.box(0.55, 4.5, 0.55, x, 0, z, cream); m.slab([[-92.4, 48], [-64, 48], [-64, 14], [-92.4, 14]], [], -0.9, 1.1, floor);
// Overhead water tank, booking kiosks and the open shelter by the front.
m.cyl(4.4, 4.4, 3.6, -27.5, 8.4, -6.5, pale, 28).cyl(4.7, 4.7, 0.25, -27.5, 8.3, -6.5, cream, 28).cyl(4.6, 0.6, 1.1, -27.5, 12, -6.5, cream, 28); for (let k = 0; k < 6; k++) { const a = (k * PI) / 3; m.box(0.5, 9.2, 0.5, -27.5 + Math.cos(a) * 3.7, -0.8, -6.5 + Math.sin(a) * 3.7, rib); } for (const y of [2.8, 5.6]) m.ring(1, () => m.at(-27.5, y, -6.5, 0, () => m.turn([[3.5, 0], [3.95, 0], [3.95, 0.4], [3.5, 0.4], [3.5, 0]], rib, { seg: 6 })));
m.at(-15, 0, -7.5, 0, () => { const h = block(m, 11, 10, { floors: 2, height: 3.1, plinth: 0.4, wall: pale, trim: cream, bay: 3.6, parapet: 0.7 }); box4(11, 10, () => { for (let f = 0; f < 2; f++) openings(m, [-3.3, 0, 3.3], 1.3 + f * 3.1, 1.6, 1.3, { frame: slate }); }).forEach((f) => f(m)); rooftop(m, h, { tanks: [[-3, -2]] }); });
m.at(5.5, 0, 26, 0.02, () => { const h = block(m, 40, 11, { floors: 1, height: 3.4, plinth: 0.35, wall: pale, trim: cream, bay: 5, parapet: 0.7 }); box4(40, 11, (l) => vents(m, Array.from({ length: Math.round(l / 5) }, (_, i) => (i - (Math.round(l / 5) - 1) / 2) * 5), 2.2, 2, 0.6)).forEach((f) => f(m)); rooftop(m, h, { tanks: [[-15, 2]] }); });
m.at(45.5, 0, 64, 0, () => { const w = 33, d = 22, h = 4; m.box(w, 0.3, d, 0, h, 0, deck); box4(w, d, (l) => m.box(l + 0.3, 0.7, 0.2, 0, h - 0.25, 0.05, cream).box(l + 0.34, 0.14, 0.3, 0, h + 0.4, 0.05, red)).forEach((f) => f(m)); m.box(w - 1, 1.1, d - 1, 0, -0.9, 0, floor); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) m.box(0.5, h, 0.5, -w / 2 + 1.6 + (i * (w - 3.2)) / 5, 0, -d / 2 + 1.6 + (j * (d - 3.2)) / 3, cream); m.box(10, 2.8, 5, 6, 0.2, -5, pale).box(9, 1.3, 0.1, 6, 1.1, -2.46, dark); });
// Floodlight masts in the bus yards.
for (const [x, z] of [[-60, -104], [20, -104], [96, -92], [-134, -20], [150, -45], [-70, 96]]) { m.cyl(0.2, 0.1, 15, x, 0, z, steel, 10).cyl(0.4, 0.4, 0.5, x, 0, z, floor, 12); m.box(2.2, 0.1, 0.5, x, 15, z, steel); for (const s of [-0.8, 0, 0.8]) m.box(0.5, 0.42, 0.3, x + s, 15.05, z + 0.2, ink); }
await m.finish({ edge: 6, reach: 9, rays: 20 });
