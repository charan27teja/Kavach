// Hyderabad International Convention Centre, 2006, with the Novotel that closes its entrance court. Sandstone office wing
// with recessed balconies and the sign tower, glass lobby behind a bent steel and glass canopy, and the pillar-free hall under
// one curved metal roof. Plans from the mapped outlines (16,239 and 2,276 m2). Heights from the 4 m height map: wing 15-17 m,
// service block 19 m, hall roof 24-30 m, hotel 27 m. The entrance follows photographs of 2023. The north, east and
// south walls were not seen and are kept to plain stone panels and metal. The entrance faces -X, south is +Z before turning.
import { Model, PI, cos, dark, mat, max, min, sin, steel } from "./kit.mjs";
import { beam, curtain, letters } from "./hitec/parts.mjs";
import * as T from "three";
const sand = mat(0xc79c68, "plaster", 0.12, 0.8), sand2 = mat(0xb78a57, "plaster", 0.15, 0.8), joint = mat(0x97714a, "smooth", 0.1, 0.9), metal = mat(0xaab2b5, "smooth", 0.12, 0.42, 0.45), seam = mat(0xc4cacb, "smooth", 0.15, 0.45, 0.4), rib = mat(0x9da5a7, "smooth", 0.15, 0.5, 0.4),
  green = mat(0x5f8478, "smooth", 0, 0.1, 0.45), pane = mat(0x8fb3ab, "smooth", 0, 0.1, 0.3), black = mat(0x2c3135, "smooth", 0.1, 0.45, 0.5), clad = mat(0x8b8c86, "smooth", 0.15, 0.55, 0.2), cream = mat(0xcdbb93, "stucco", 0.22), buff = mat(0xb9a479, "stucco", 0.25), white = mat(0xe8eaea, "smooth", 0.05, 0.5), navy = mat(0x24407d, "smooth", 0, 0.5), window = mat(0x47595c, "smooth", 0, 0.16, 0.35), gravel = mat(0xa7a396, "concrete", 0.6), paving = mat(0xa28f7c, "paving", 0.3), leaf = mat(0x4c6b35, "grass", 0.3);
const m = new Model("hicc"), side = (fn) => [-1, 1].forEach(fn), box = (x0, x1, z0, z1, y, h, q) => m.box(x1 - x0, h, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, q);
/** Stone cladding joints on a face along X. */
const slabs = (l, h, y = 0, step = 1.2, course = 0.8) => { for (let v = course; v < h - 0.1; v += course) m.box(l, 0.025, 0.03, 0, y + v, 0.0, joint); m.row(Math.floor(l / step), step, (x, i) => m.box(0.025, h, 0.03, x, y, 0.0, joint)); };
/** Block with a stone parapet, a gravel roof and joints on the chosen sides (w, e, n, s). */
function block(x0, x1, z0, z1, h, faces = "wens", q = sand) {
  box(x0, x1, z0, z1, -1.5, h + 1.5 - 0.9, q); for (const [a, b, c, d] of [[x0, x1, z0, z0 + 0.35], [x0, x1, z1 - 0.35, z1], [x0, x0 + 0.35, z0, z1], [x1 - 0.35, x1, z0, z1]]) box(a, b, c, d, h - 0.95, 0.95, q); box(x0, x1, z0, z1, h - 0.92, 0.06, gravel);
  const X = (x0 + x1) / 2, Z = (z0 + z1) / 2; for (const [k, x, z, t, l] of [["w", x0, Z, -PI / 2, z1 - z0], ["e", x1, Z, PI / 2, z1 - z0], ["n", X, z0, PI, x1 - x0], ["s", X, z1, 0, x1 - x0]]) if (faces.includes(k)) m.at(x, 0, z, t, () => { slabs(l, h, 0, l > 40 ? 2.4 : 1.2, l > 40 ? 1.6 : 0.8); m.box(l + 0.1, 0.1, 0.5, 0, h, -0.17, metal); });
}

// Office wing. Seen from the court: sign tower, then three rising bays of balconies between stone fins.
block(-72.9, -50, -15.5, -4.9, 17.6, "wsn"); box(-68.5, -50, -60.4, -15.5, -1.5, 16.6, sand2); box(-68.5, -50, -60.4, -15.5, 15.1, 0.06, gravel);
for (let k = 0; k < 3; k++) {
  const z1 = -15.5 - k * 14.97, z0 = z1 - 14.97, h = 15.9 - k * 0.45; block(-72.4, -62, z0, z0 + 5.4, h, "wns");
  m.at(-68.45, 0, (z0 + 5.4 + z1) / 2, -PI / 2, () => { const l = z1 - z0 - 5.4; curtain(m, l, h - 0.6, { glass: green, frame: steel, floors: 4, bay: 1.5, bar: 0.07 }); for (let f = 1; f < 5; f++) { const y = f * 3.75; if (y > h) break; m.box(l, 0.22, 3.6, 0, y - 0.35, 1.8, clad); m.add(new T.BoxGeometry(l, 1.15, 0.1).rotateX(0.16).translate(0, y + 0.1, 3.68), metal); m.row(5, l / 5, (x) => m.box(0.03, 1.1, 0.12, x + l / 10, y - 0.42, 3.7, clad)); } });
}
m.at(-72.95, 0, -10.2, -PI / 2, () => { m.box(8.6, 2.7, 0.22, 0, 12.3, 0.1, white).box(8.7, 0.08, 0.3, 0, 12.25, 0.1, steel); letters(m, "HYDERABAD INTERNATIONAL", 0.5, 0, 14.05, 0.22, navy, { step: 0.78, depth: 0.05 }); letters(m, "CONVENTION CENTRE", 0.5, 0, 13.2, 0.22, navy, { step: 0.78, depth: 0.05 });
  m.at(0, 16.1, 0.12, 0, () => { m.panel([[0, -0.95], [1.05, 0], [0, 0.95], [-1.05, 0]], [], 0.12, 0, 0, 0, white); m.panel([[-0.15, 0.7], [-0.15, -0.7], [-0.92, 0]], [], 0.06, 0, 0, 0.12, navy); }); });

// Service block along the north side, with dock doors and a slit of glass.
block(-50, 67.1, -60.4, -27, 19.2, "nse"); m.at(8.5, 0, -60.45, PI, () => { m.row(12, 9.2, (x, i) => { m.box(0.9, 18.4, 0.45, x - 4.6, 0, 0.1, sand2); if (i % 3 !== 1) m.box(4.4, 4.6, 0.14, x, 0, 0.02, clad).row(6, 0.7, (u) => m.box(4.4, 0.04, 0.18, x, 0.6 + u + 1.75, 0.03, steel)); else m.box(6.6, 5, 0.12, x, 0, 0.02, green).row(4, 1.65, (u) => m.box(0.08, 5, 0.2, x + u, 0, 0.03, steel)); m.box(6.4, 1.5, 0.12, x, 13.6, 0.02, window); }); m.box(112, 0.2, 2.2, 0, 5.3, 1.1, metal); });
m.row(7, 13, (x, i) => { m.box(5.2, 2.1, 3.4, x + 8, 18.3, -48 + (i % 2) * 7, metal).box(4.6, 0.5, 2.8, x + 8, 20.4, -48 + (i % 2) * 7, clad); });

// Hall: stone base, metal upper wall and one shallow curved roof.
const [HX0, HX1, HZ0, HZ1] = [-48, 48, -27, 57.4], H = (x, z) => 30.6 - (x < 4 ? 0.0014 : 0.0024) * (x - 4) ** 2 - 0.0019 * max(0, z) ** 2;
box(HX0, HX1, HZ0, HZ1, -1.5, 13.5, sand); {
  const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), xs = (t) => HX0 + (HX1 - HX0) * t, zs = (t) => HZ0 + (HZ1 - HZ0) * t;
  for (const [t, x, z, f, l] of [[0, 0, HZ1, (u) => [xs(u), H(xs(u), HZ1)], HX1 - HX0], [PI, 0, HZ0, (u) => [-xs(1 - u), H(xs(1 - u), HZ0)], HX1 - HX0], [PI / 2, HX1, (HZ0 + HZ1) / 2, (u) => [zs(u) * -1 + (HZ0 + HZ1) / 2, H(HX1, zs(u))], HZ1 - HZ0], [-PI / 2, HX0, (HZ0 + HZ1) / 2, (u) => [zs(u) - (HZ0 + HZ1) / 2, H(HX0, zs(u))], HZ1 - HZ0]])
    m.at(x, 0, z, t, () => { const top = line(16, f).sort((a, b) => a[0] - b[0]); m.panel([[top[0][0], 12], [top.at(-1)[0], 12], ...top.reverse()], [], 0.3, 0, 0, -0.35, metal); slabs(l, 12, 0, 2.4, 1.6); m.row(Math.round(l / 2.4), 2.4, (u) => m.box(0.07, 9.5, 0.08, u, 12, 0, rib)); m.box(l + 0.2, 0.35, 0.5, 0, 11.9, 0.05, clad); });
  const nx = 24, nz = 20, pos = [], o = 1.6, X = (i) => HX0 - o + ((HX1 - HX0 + 2 * o) * i) / nx, Z = (j) => HZ0 - o + ((HZ1 - HZ0 + 2 * o) * j) / nz, v = (i, j, d = 0) => [X(i), H(X(i), Z(j)) + 0.15 - d, Z(j)];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const [a, b, c, d] = [v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j)]; pos.push(a, b, c, a, c, d); const [e, f, g, h] = [v(i, j, 0.45), v(i, j + 1, 0.45), v(i + 1, j + 1, 0.45), v(i + 1, j, 0.45)]; if (!i || !j || i === nx - 1 || j === nz - 1) pos.push(e, g, f, e, h, g); }
  const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos.flat(), 3)); g.computeVertexNormals(); m.add(g, seam);
  const edge = (p, q, n, out) => { for (let k = 0; k < n; k++) { const a = [p[0] + ((q[0] - p[0]) * k) / n, 0, p[1] + ((q[1] - p[1]) * k) / n], b = [p[0] + ((q[0] - p[0]) * (k + 1)) / n, 0, p[1] + ((q[1] - p[1]) * (k + 1)) / n]; a[1] = H(a[0], a[2]) - 0.05; b[1] = H(b[0], b[2]) - 0.05; beam(m, a, b, 0.6, 0.25, out, metal); } };
  const [a, b, c, d] = [HX0 - o, HX1 + o, HZ0 - o, HZ1 + o]; edge([a, c], [b, c], 16, [0, 0, -1]); edge([a, d], [b, d], 16, [0, 0, 1]); edge([a, c], [a, d], 14, [-1, 0, 0]); edge([b, c], [b, d], 14, [1, 0, 0]);
  for (let i = 0; i <= 40; i++) { const x = a + ((b - a) * i) / 40; for (let j = 0; j < 10; j++) { const z0 = c + ((d - c) * j) / 10, z1 = c + ((d - c) * (j + 1)) / 10; m.rod([x, H(x, z0) + 0.17, z0], [x, H(x, z1) + 0.17, z1], 0.07, rib, 4); } }
}
// East foyer range and its long window.
block(48, 68, -27, 56, 22.4, "es"); m.at(68.05, 0, 14, PI / 2, () => { m.row(8, 9.6, (x) => { m.at(x, 0, 0.05, 0, () => curtain(m, 6.4, 8.4, { glass: green, frame: steel, floors: 3, bay: 1.6, y: 0.3 })); m.box(1.1, 21.4, 0.6, x + 4.8, 0, 0.1, sand2); m.box(6.4, 1.6, 0.12, x, 16.5, 0.02, window); }); m.box(80, 0.25, 3, 0, 9, 1.5, metal); });
m.at(8, 0, 57.5, 0, () => { m.row(8, 10.5, (x, i) => { m.box(5, 5, 0.14, x, 0, 0.02, i % 2 ? green : clad).row(4, 1.25, (u) => m.box(0.07, 5, 0.2, x + u, 0, 0.03, steel)); }); m.box(86, 0.22, 2.4, 0, 5.4, 1.2, metal); });

// South-west stone block with roof vents and the link to the hotel.
block(-56.1, -37, 28, 87.4, 17.4, "wsen"); for (let i = 0; i < 4; i++) m.tube([[-52, 16.6, 31 + i * 2.3], [-52, 19.2, 31 + i * 2.3], [-52.5, 19.9, 31 + i * 2.3], [-53.4, 19.8, 31 + i * 2.3]], 0.45, steel, 10, 10);
m.at(-56.15, 0, 45, -PI / 2, () => { m.box(8.2, 5.6, 1.6, 9.5, 8.6, 0.8, green).box(8.5, 0.5, 1.9, 9.5, 14.2, 0.9, metal).box(8.5, 0.8, 1.9, 9.5, 7.9, 0.9, metal); m.row(6, 1.6, (u) => m.box(0.07, 5.6, 0.1, 9.5 + u, 8.6, 1.62, steel)); m.row(4, 3.4, (u) => m.box(1.5, 1.7, 0.1, u - 10, 1.1, 0.03, window).box(1.9, 2.1, 0.06, u - 10, 0.9, 0.02, sand2)); });
m.slab([[-56, 48], [-79.5, 48], [-73.8, 63], [-56, 63]], [], 0, 9.6, sand2).slab([[-56, 47.6], [-79.8, 47.6], [-73.6, 63.4], [-56, 63.4]], [], 9.6, 0.4, metal); m.at(-67.5, 0, 47.9, PI, () => curtain(m, 21, 9.2, { glass: green, frame: steel, floors: 2, bay: 1.75 }));

// Glass lobby between the wing and the stone block.
box(-55.6, -48, -4.9, 28, 0, 15.8, dark); m.at(-55.8, 0, 11.5, -PI / 2, () => { curtain(m, 33, 16.4, { glass: green, frame: steel, floors: 9, bay: 1.65, bar: 0.07 }); m.box(33.2, 0.35, 0.6, 0, 16.4, 0, metal); m.row(18, 1.83, (x) => m.box(0.18, 0.3, 0.9, x, 16.7, 0.1, clad)); m.row(5, 5.2, (x) => m.box(3.2, 3, 0.14, x, 0, 0.12, pane).box(3.3, 0.14, 0.22, x, 3, 0.12, steel).box(0.08, 3, 0.2, x, 0, 0.14, steel)); });
box(-55.8, -47.5, -4.9, 28, 16.5, 0.2, metal); m.slab([[-56, -4.9], [-50, -4.9], [-50, -1.6], [-56, -1.6]], [], 0, 13, sand2);
// Canopy: sagging along the court, tipped up at its outer edge.
{ const zA = -2, zB = 25, y = (x, z) => 5.6 + 0.0165 * (z - 14.5) ** 2 + (-56.5 - x) * 0.13, xo = -70.5, xi = -57, n = 14, z = (k) => zA + ((zB - zA) * k) / n;
  for (let r = 0; r <= 7; r++) { const x = xi + ((xo - xi) * r) / 7; m.tube(Array.from({ length: 8 }, (_, k) => { const w = zA + ((zB - zA) * k) / 7; return [x, y(x, w), w]; }), r === 7 || !r ? 0.15 : 0.1, black, 6, 24); }
  for (let k = 0; k < n; k++) for (const [r0, r1] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]]) { const x0 = xi + ((xo - xi) * r0) / 7, x1 = xi + ((xo - xi) * r1) / 7, a = z(k) + 0.06, b = z(k + 1) - 0.06, q = [[x0, a], [x0, b], [x1, b], [x1, a]].map(([u, w]) => new T.Vector3(u, y(u, w) + 0.14, w)), g = new T.BufferGeometry().setFromPoints([q[0], q[2], q[1], q[0], q[3], q[2], q[0], q[1], q[2], q[0], q[2], q[3]]); g.computeVertexNormals(); m.add(g, pane); }
  for (let k = 0; k <= 4; k++) { const w = 1 + k * 5.8; beam(m, [xi, y(xi, w) - 0.2, w], [xo, y(xo, w) - 0.2, w], 0.18, 0.42, [0, 1, 0], black); m.box(0.8, 4.2, 0.8, -61, 0, w, clad).box(1.1, 0.5, 1.1, -61, 0, w, sand2); m.rod([-61, 4.1, w], [-61, y(-61, w) - 0.3, w], 0.2, clad, 10); for (const d of [-2.4, 2.4]) m.rod([-61, 2.6, w], [-66.4, y(-66.4, w + d) - 0.15, w + d], 0.13, steel, 8); }
  for (const w of [-1, 12, 25]) m.cyl(0.13, 0.08, 7.5, -73.5, 0, w, white, 8); for (let k = 0; k < 16; k++) m.cyl(0.16, 0.16, 0.95, -72.6 + 0.06 * (k - 8) ** 2 * 0.3, 0, -3 + k * 1.95, metal, 10);
  box(-73, -56, -4, 28, -0.4, 0.5, paving); side((s) => m.box(4, 0.9, 1.4, -59.5, 0.1, 11.5 + s * 15.2, leaf)); }

// Novotel: bent slab of eight floors, bays set in shallow frames, darker recessed top floor.
const hotel = [[-160, 88.4], [-120.6, 45.3], [-80.7, 44.2], [-62.3, 93.9], [-76.3, 98.8], [-91.1, 64.6], [-113.7, 65.3], [-146.4, 98.2]], mid = hotel.reduce((s, p) => [s[0] + p[0] / 8, s[1] + p[1] / 8], [0, 0]);
m.slab(hotel, [], -1.5, 26.7, cream).slab(hotel, [], 25.2, 0.3, buff); m.walls(hotel, (l) => { m.box(l, 1.3, 0.3, 0, 25.1, -0.1, cream).box(l + 0.2, 0.25, 0.5, 0, 24.7, 0.1, buff).box(l + 0.2, 0.3, 0.4, 0, 21.2, 0.08, buff).box(l, 0.5, 0.3, 0, 4.2, 0.08, buff);
  if (l < 16) { for (let f = 0; f < 7; f++) m.box(1.8, 1.6, 0.06, 0, 5.5 + f * 2.75, 0.01, window); return; } const n = Math.round(l / 3.9), s = l / n; m.row(n, s, (x) => { m.box(0.42, 16.5, 0.28, x - s / 2, 4.7, 0.08, cream); m.box(s - 1.1, 3.4, 0.08, x, 0.5, 0.01, green); for (let f = 0; f < 7; f++) { const y = 5.2 + f * 2.75; m.box(s - 1.0, 1.75, 0.06, x, y, 0.01, window).box(0.08, 1.75, 0.12, x, y, 0.02, cream).box(s - 0.8, 0.14, 0.24, x, y - 0.16, 0.06, buff); } }); });
m.at(-100, 26.0, 55, 0, () => { m.box(16, 2.6, 7, 0, 0, 0, buff).box(5, 1.8, 4, 11.5, 0, 0, metal); m.row(6, 2.1, (x) => m.cyl(0.55, 0.55, 1.4, x, 2.6, 0, metal, 12)); }); void mid; void min;
await m.finish({ edge: 5, reach: 8, rays: 28 });
