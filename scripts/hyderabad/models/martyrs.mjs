// Telangana Martyrs Memorial (Amara Jyothi), 2023: a mirror-steel lamp 54 m long, 25 m at the high east end and 16 m at
// the low west end, where an open terrace carries the 26 m gold flame. The way in is on the north side. Position, heights
// and the outline of the podium from two night aerials of August 2023 with fitted cameras (tmp/lm/l/ba_mar.py), 2 to 3 m.
// Garden, pavilions, gate and fences are in martyrs-site.mjs.
import { BufferGeometry, Float32BufferAttribute } from "three";
import { Model, PI, arch, cos, mat, max, mix, sin, smoothstep } from "./kit.mjs";
const chrome = mat(0xd3dbe2, "smooth", 0, 0.07, 1), flame = mat(0xd8a742, "smooth", 0, 0.4, 0.7), white = mat(0xe6e4de, "plaster", 0.15), granite = mat(0xb9b8b6, "paving", 0.2), stone = mat(0x86644b, "ashlar", 0.15), dim = mat(0x20262b, "smooth", 0, 0.12, 0.3),
  black = mat(0x33363a, "smooth", 0, 0.25, 0.2), mosaic = mat(0x6d9cc4, "smooth", 0, 0.35), water = mat(0x4f97a8, "smooth", 0, 0.05, 0.3), green = mat(0x7fb39c, "smooth", 0, 0.1, 0.3), roof = mat(0xeef0f0, "smooth", 0, 0.5);
const m = new Model("martyrs"), D = 4.5; // Podium height.

/* ---- The lamp: one continuous skin, closed over the hump and open around the flame ---- */
const CX = 0, CZ = 0, A = 26, B = 18.2, FX = -15.9, FZ = 0.6, DECK = 15.7;
const lampAt = (u, v) => {
  const a = u * 2 * PI, east = smoothstep(-14, 20, A * cos(a)); // 1 at the hump, 0 at the flame.
  let r, h;
  if (v < 0.42) { const q = (1 - v / 0.42) * 0.6; r = cos(q); h = 0.4 * (1 - sin(q) / sin(0.6)); } // Lower body, drawn in to the podium.
  else { const q = ((v - 0.42) / 0.58) * (PI / 2), k = mix(0.3, 0.72, east); r = max(0, cos(q)) ** k; h = 0.4 + 0.6 * sin(q) ** mix(0.9, 1, east); }
  const x = A * cos(a) * r, z = B * sin(a) * r, crest = 16.3 + 8.9 * smoothstep(-13, 13.5, x) - 3.2 * smoothstep(15, 30, x);
  let y = D + (crest - D) * h;
  // The deck lies inside a thin raised lip at the west end.
  const open = smoothstep(-1, -2.6, x + 0.3 * z) * smoothstep(0.955, 0.93, r);
  if (v > 0.42) y = mix(y, DECK, open);
  return [CX + x, y, CZ + z];
};
const skin = (at, nu, nv, mt, wrap = (v) => v) => {
  const p = [], n = [], ix = [], e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = wrap(j / nv), q = at(u, v), du = at(u + e, v), dl = at(u - e, v), ev = Math.min(e, max(1e-7, (1 - v) * 0.3)), v1 = v + ev, v0 = max(0, v - ev), dv = at(u, v1), dw = at(u, v0), a = du.map((c, k) => c - dl[k]), b = dv.map((c, k) => c - dw[k]);
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...c) || 1;
    p.push(...q); n.push(...(j === nv || l < 1e-9 ? [0, 1, 0] : c.map((w) => -w / l)));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(p, 3)).setAttribute("normal", new Float32BufferAttribute(n, 3)); g.setIndex(ix);
  return m.add(g, mt);
};
/** The lamp lies a little askew on its podium, the hump end further north. */
const lamp = (fn) => m.at(7.8, 0, 0, 0.14, fn);
lamp(() => {
// Rings close up towards the top: there the skin falls from the hump to the deck within a few metres.
skin(lampAt, 144, 110, chrome, (v) => 1 - (1 - v) ** 3.6);
// Granite deck around the flame.
const deck = []; for (let i = 0; i <= 80; i++) { const a = (i / 80) * 2 * PI, x = A * 0.925 * cos(a), z = B * 0.925 * sin(a); if (x + 0.3 * z < -2.4) deck.push([x, z]); } m.slab(deck, [], DECK - 0.05, 0.12, granite);
// Glazed front of the hall under the hump, looking out on the flame.
for (let i = 0; i < 11; i++) { const z = -12.5 + i * 2.5, x = -2.7 - 0.3 * z, h = 0.94 * (16.3 + 8.9 * smoothstep(-13, 13.5, x) - DECK) * (1 - (z / 18) ** 4); m.at(x, DECK, z, -0.291, () => { m.box(0.14, h, 2.62, 0, 0, 0, dim); m.box(0.24, h, 0.12, -0.04, 0, 1.25, roof); m.box(0.24, 0.12, 2.6, -0.04, h * 0.5, 0, roof); }); }
/* ---- Flame ---- */
const PEAR = [[0, 0.7], [0.05, 0.8], [0.12, 0.92], [0.2, 0.985], [0.27, 1], [0.34, 0.975], [0.42, 0.89], [0.5, 0.77], [0.58, 0.645], [0.66, 0.53], [0.74, 0.425], [0.82, 0.32], [0.89, 0.215], [0.95, 0.11], [0.985, 0.04], [1, 0]];
const pear = (t) => { let i = 0; while (i < PEAR.length - 2 && t > PEAR[i + 1][0]) i++; const [a, b] = [PEAR[i], PEAR[i + 1]], P = PEAR[max(0, i - 1)], N = PEAR[Math.min(PEAR.length - 1, i + 2)], s = (t - a[0]) / (b[0] - a[0]), w = b[0] - a[0], ma = ((b[1] - P[1]) / (b[0] - P[0] || 1)) * w, mb = ((N[1] - a[1]) / (N[0] - a[0] || 1)) * w; return (2 * s ** 3 - 3 * s * s + 1) * a[1] + (s ** 3 - 2 * s * s + s) * ma + (3 * s * s - 2 * s ** 3) * b[1] + (s ** 3 - s * s) * mb; };
const F0 = DECK + 1.1, FH = 42.4 - F0;
skin((u, v) => { const r = 5.7 * max(0, pear(v)), a = u * 2 * PI, sway = 1.05 * sin(max(0, v - 0.35) * 4.3) ** 1 * smoothstep(0.35, 0.7, v) - 0.75 * smoothstep(0.8, 1, v); return [FX + sway + r * cos(a), F0 + FH * v, FZ + r * sin(a)]; }, 72, 60, flame);
m.turn([[4.6, 0], [4.6, 0.75], [4.2, 0.95], [4.0, 1.2]], white, { seg: 48, x: FX, y: DECK, z: FZ }).ring(1, () => {});
m.at(FX, DECK, FZ, 0, () => m.ring(12, () => m.box(0.5, 0.75, 2.2, 0, 0, 5.4, white)));

});

/* ---- Podium: white walls, square to the garden and curved along the Secretariat road ---- */
const podium = [[37, 24], [36.6, -19.6], [25.6, -19.6], [25.6, -21.8], [-6, -21.8], [-6, -19.6], [-31, -19.6], [-33.6, -5], [-31, 4], [-25.4, 11], [-17, 18], [-8, 22], [4, 24]];
m.slab(podium, [], 0, D, white).slab(podium.map(([x, z]) => [2 + (x - 2) * 0.985, 2 + (z - 2) * 0.975]), [], D, 0.06, granite);
m.walls(podium, (l) => { m.box(l, 1.0, 0.3, 0, D, -0.16, white).box(l, 0.28, 0.5, 0, D - 0.4, 0.05, white); const n = Math.round(l / 5); if (n > 1) m.row(n + 1, l / n, (x) => m.box(0.45, D, 0.18, x, 0, 0.09, white)); });

/* ---- Entrance: flat stone front with three glazed bays under a pitched rooflight ---- */
m.at(9, D, -19.4, PI, () => {
  m.box(21, 6.2, 8, 0, 0, -4.4, stone);
  for (const x of [-6.2, 0, 6.2]) m.box(3.5, 5.0, 0.1, x, 0, -0.4, dim).box(3.7, 0.2, 0.3, x, 5.0, -0.36, black).box(0.1, 5, 0.16, x, 0, -0.36, black).box(3.5, 0.1, 0.16, x, 2.6, -0.36, black);
  for (const x of [-3.1, 3.1]) m.box(0.7, 6.0, 0.5, x, 0, -0.2, roof); for (const x of [-9.7, 9.7]) m.box(1.5, 6.2, 0.4, x, 0, -0.35, stone);
  m.panel([[-5, 0], [5, 0], [0, 1.5]], [], 6, 0, 6.2, -7, green).box(21.4, 0.3, 8.3, 0, 6.15, -4.3, stone);
});
/* ---- Cascade of blue mosaic pools and the wide stair beside it, down to the garden ---- */
m.at(5, 0, 2.9, 0, () => {
m.box(11, D + 0.4, 1.0, 10.5, 0, -25.6, black); m.box(6.5, 1.2, 0.8, 9, D, -25.4, black);
for (let i = 0; i < 4; i++) { const y = 3.2 - i * 0.85, z = -27.8 - i * 3.6; m.box(12.5 + i * 1.6, y, 3.7, 11.2 + i * 0.6, 0, z, mosaic).box(11.7 + i * 1.6, 0.06, 2.9, 11.2 + i * 0.6, y + 0.02, z, water); for (const s of [-1, 1]) m.box(12.5 + i * 1.6, 0.22, 0.35, 11.2 + i * 0.6, y, z + s * 1.7, mosaic); }
for (let i = 0; i < 26; i++) m.box(13, D - (i * D) / 26, 0.46 + (i % 9 === 8 ? 1.3 : 0), -3.2, 0, -25 - i * 0.44 - Math.floor(i / 9) * 1.3 - (i % 9 === 8 ? 0.65 : 0), granite);
for (const x of [-10.2, 3.8]) for (let k = 0; k < 8; k++) m.box(0.7, D + 0.8 - k * 0.56, 1.95, x, 0, -25.6 - k * 1.9, granite);
});
await m.finish({ edge: 5, reach: 9, rays: 32 });
