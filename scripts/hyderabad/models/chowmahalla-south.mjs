// Chowmahalla's southern court, 163 m south of the Khilwat hall, and the garden behind it. Places come from satellite
// pictures corrected for the lean of the roofs, heights from photographs against the measured widths.
// North of the pool a single-storey palace on a low plinth, south of it the taller palace on an arched terrace with
// two storeys towards the garden, on both sides colonnades with a glazed palace in the middle, and four leaf-crowned gates.
import { Model, PI, cos, dark, mat, sin } from "./kit.mjs";
import { column } from "./deccan.mjs";
import { rect, round, urn } from "./parts/oldcity.mjs";
import { balusters, blind, colonnade, flat, inner, iron, lampPost, leafGate, plinth, slab, turret, water, weathered, white, window, yellow } from "./parts/chowmahalla.mjs";
const m = new Model("chowmahalla-south"), pink = mat(0xb08d84, "concrete", 0.7), lead = mat(0x9ba3a6, "smooth", 0, 0.5, 0.3), silver = mat(0xb9bdbb, "smooth", 0, 0.45, 0.4);

/** End block of a front: a door under a curved pediment between two pilasters. */
const end = (x, w, y0, H, z, head = 2, deep = 2.4) => { m.box(w, H, deep, x, y0, z - deep / 2, yellow); window(m, x, y0 + 0.15, z, 1.5, 3, head); for (const k of [-1, 1]) m.box(0.62, H - 0.5, 0.16, x + k * (w / 2 - 0.32), y0, z, white); };

// ---- North of the pool: five glazed bays between two ends with roof pavilions, lower wings, and a long back range.
m.at(-0.7, 0, -63.4, 0, () => {
  const W = 33.6, D = 19, y0 = 0.8, H = 7.4, z = D / 2, T = y0 + H;
  m.box(W + 0.8, y0, D + 0.8, 0, 0, 0, plinth).box(W, H, D - 3.2, 0, y0, -1.6, yellow).box(W - 0.4, 0.25, D - 0.4, 0, T - 0.05, 0, flat);
  for (const s of [-1, 1]) { end(s * 13.4, 6.8, y0, H, z); turret(m, s * 13.2, 7, T + 0.1, 7, 3); }
  colonnade(m, -10, 10, 5, y0, 6.2, z, 3); balusters(m, W, T, z, 0, 1.3, 4, 2);
  for (const t of [PI / 2, -PI / 2]) m.at(0, 0, 0, t, () => { m.row(4, 4.6, (x) => window(m, x, y0 + 0.4, W / 2, 1.4, 2.8, 1)); balusters(m, D, T, W / 2, 0, 0.95, 4); });
  m.at(0, 0, 0, PI, () => { m.row(8, 4.1, (x) => window(m, x, 5.3, z, 1.3, 1.5, 0)); balusters(m, W, T, z, 0, 0.95, 4); });
  m.steps(3, 4, y0 / 4, 0.34, -13.4, 0, z + 0.3, plinth).steps(3, 4, y0 / 4, 0.34, 13.4, 0, z + 0.3, plinth);
  // Back range towards the lawn of the Khilwat, 5 m high, with a wing down either side to the gates.
  m.box(55.6, 4.8, 4.4, 0, 0, -z - 2.1, yellow).box(55.8, 0.2, 4.6, 0, 4.8, -z - 2.1, flat); m.at(0, 0, -z - 2.1, PI, () => { m.row(13, 4.2, (x, i) => window(m, x, 0.5, 2.2, 1.3, 2.6, i % 2 ? 1 : 0)); balusters(m, 55.6, 4.8, 2.2, 0, 0.85, 3.6); });
  for (const s of [-1, 1]) { m.box(5.4, 4.8, 12.5, s * 19.7, 0, -4.4, yellow).box(5.6, 0.2, 12.7, s * 19.7, 4.8, -4.4, flat).box(6.2, 4.8, 9, s * 24.7, 0, -8.2, yellow).box(6.4, 0.2, 9.2, s * 24.7, 4.8, -8.2, flat); m.at(s * 19.7, 0, 1.9, 0, () => { window(m, 0, 0.2, 0, 1.4, 2.7, 1); balusters(m, 5.4, 4.8, 0, 0, 0.85, 4); }); }
});

// ---- South of the pool: six tall columns on an arched terrace with a stair at either end.
m.at(-0.5, 0, 60.6, 0, () => {
  const W = 33.6, D = 23, y0 = 2.5, H = 10.5, T = y0 + H, z = D / 2, low = 6.2;
  m.box(W, T - 0.1, D - 3.2, 0, 0, 1.6, yellow).box(W, y0, D, 0, 0, 0, yellow).box(W - 0.4, 0.25, D - 0.4, 0, T - 0.05, 0, flat);
  m.at(0, 0, 0, PI, () => {
    for (const s of [-1, 1]) { end(s * 13.4, 6.8, y0, H, z, 1); window(m, s * 13.4, y0 + 5.9, z, 1.6, 2.6, 1, blind); turret(m, s * 13.4, 8.6, T + 0.1, 6.4, 3.1); }
    colonnade(m, -10, 10, 5, y0, 9.1, z, 3); balusters(m, W, T, z, 0, 1.5, 4, 2);
    // Terrace on a row of low arches, an iron rail between urns, and the stairs that come down along its face.
    m.box(25, y0, 7.6, 0, 0, z + 3.7, white).box(24.6, 0.05, 7.2, 0, y0, z + 3.7, slab);
    m.row(9, 2.7, (x) => m.panel(round(1.9, 0.35, 0.75), [], 0.05, x, 0.75, z + 7.5, dark));
    m.row(6, 4.1, (x) => { m.box(3.6, 0.1, 0.1, x, y0 + 0.95, z + 7.2, iron).box(3.6, 0.08, 0.08, x, y0 + 0.1, z + 7.2, iron); for (let i = 0; i < 9; i++) m.rod([x - 1.7 + i * 0.4, y0 + 0.12, z + 7.2], [x - 1.7 + ((i + 1) % 9) * 0.4, y0 + 0.95, z + 7.2], 0.025, iron, 4).rod([x - 1.3 + i * 0.38, y0 + 0.12, z + 7.2], [x - 1.7 + i * 0.38, y0 + 0.95, z + 7.2], 0.025, iron, 4); });
    for (let i = 0; i <= 6; i++) { m.box(0.5, 1.15, 0.5, -12.3 + i * 4.1, y0, z + 7.2, white); urn(m, 0.62, -12.3 + i * 4.1, y0 + 0.5, z + 7.2, white); }
    for (const s of [-1, 1]) m.at(s * 12.5, 0, z + 5.4, (s * PI) / 2, () => { m.steps(3.4, 14, y0 / 14, 0.42, 0, 0, 0, slab); for (const k of [-1.9, 1.9]) m.at(k, 0, 0, -PI / 2, () => m.panel([[0, 0], [6.1, 0], [6.1, 0.5], [0, y0 + 0.9]], [], 0.34, 0, 0, -0.17, white)); });
  });
  // Lower storey towards the garden: a verandah of paired columns between solid ends, its roof a terrace round the upper floor.
  m.box(41, 0.6, 8.6, 0, 0, z + 2.4, plinth);
  for (const s of [-1, 1]) m.box(3.6, low, D + 5.6, s * 18.6, 0, 3.4, yellow).box(3.7, 0.2, D + 5.8, s * 18.6, low, 3.4, pink);
  m.box(33.6, 0.4, 6.4, 0, low - 0.2, z + 3, pink).box(33.6, low, 0.4, 0, 0, z + 0.3, yellow);
  m.at(0, 0, z + 6.2, 0, () => {
    for (const s of [-1, 1]) { m.box(6.4, low, 4, s * 17.2, 0, -2, yellow); window(m, s * 17.2, 0.9, 0, 1.5, 3, 2); for (const k of [-1, 1]) m.box(0.6, low - 0.4, 0.14, s * 17.2 + k * 2.9, 0, 0, white); }
    for (let i = 0; i <= 8; i++) for (const k of i % 8 ? [-0.32, 0.32] : [0]) column(m, 0.24, low - 1.35, -13.6 + i * 3.4 + k, 0.6, -0.45, white, 12); m.box(28.4, 0.75, 0.9, 0, low - 0.75, -0.45, white);
    m.row(8, 3.4, (x) => window(m, x, 0.7, -5.4, 1.3, 2.8, 0)); m.steps(9, 4, 0.15, 0.36, 0, 0, 0.1, slab); balusters(m, 40.8, low, 0, 0, 0.9, 3.4);
  });
  for (const t of [PI / 2, -PI / 2]) m.at(0, 0, 3.4, t, () => { m.row(5, 5, (x, i) => window(m, x, 0.9, 20.4, 1.3, 2.7, i % 2 ? 0 : 2, blind)); balusters(m, D + 5.6, low, 20.4, 0, 0.9, 3.4); });
  for (const t of [0, PI / 2, -PI / 2]) m.at(0, 0, 0, t, () => { const w = t ? D : W, e = t ? W / 2 : z, n = t ? 5 : 8; m.row(n, w / n, (x) => window(m, x, low + 1.7, e, 1.5, 2.2, 1, blind)); balusters(m, w, T, e, 0, 1.5, 4); for (const k of [-1, 1]) m.box(0.7, T - low, 0.16, k * (w / 2 - 0.35), low, e, white); });
});

// ---- Side ranges: Doric colonnades under a red baluster parapet, and the palaces that push forward at their middle.
for (const [t, front, back, a, b] of [[PI / 2, 46.3, 56.4, -58.2, 53.6], [-PI / 2, 43.3, 51, -51, 53.8]]) m.at(0, 0, 0, t, () => {
  // Seen from the court x runs along the range. v is the way south.
  const side = t > 0 ? -1 : 1, X = (v) => side * v, F = -front, B = -back;
  for (const [v0, v1] of [[a, -16.6], [13.6, b]]) { const l = v1 - v0, x = X((v0 + v1) / 2), n = Math.round(l / 2.9);
    m.box(l, 0.8, back - front + 0.4, x, 0, (F + B) / 2, plinth).box(l, 4.5, back - front - 3, x, 0.8, B + (back - front - 3) / 2, yellow).box(l, 0.25, back - front, x, 5.15, (F + B) / 2, flat);
    colonnade(m, x - l / 2 + 0.6, x + l / 2 - 0.6, n, 0.8, 3.7, F, 3, "wall"); balusters(m, l, 5.3, F, x, 0.85, 2.9, 2);
    for (const k of [-1, 1]) m.steps(3, 4, 0.2, 0.34, x + (k * l) / 4, 0, F + 0.2, plinth);
  }
  const f = front === 46.3 ? 41 : 39.4, x = X(-1.5), y0 = 1, H = 6.9, T = y0 + H, deep = back - f + 0.6;
  m.at(x, 0, -f, 0, () => {
    m.box(29.6, y0, deep + 0.4, 0, 0, -deep / 2, plinth).box(29.2, H, deep - 2.4, 0, y0, -deep / 2 - 1.2, yellow).box(29, 0.25, deep, 0, T - 0.05, -deep / 2 + 0.1, flat);
    for (const s of [-1, 1]) { end(s * 12.1, 5, y0, H, 0); turret(m, s * 12.4, -2.3, T + 0.1, 4, 2.6); m.steps(2.6, 5, y0 / 5, 0.34, s * 12.1, 0, 0.1, plinth); }
    m.box(19.4, y0, 3, 0, 0, 1, plinth).box(19.4, 0.3, 3.2, 0, T - 0.3, 1, flat); colonnade(m, -9.3, 9.3, 6, y0, 5.6, 2.5, 3); m.box(19.2, H, 0.3, 0, y0, -0.3, yellow);
    for (const s of [-1, 1]) balusters(m, 4.7, T, 0, s * 12.2, 0.95, 4.7, 1); balusters(m, 19.4, T, 2.4, 0, 0.95, 3.2, 1); for (const s of [-1, 1]) m.at(s * 9.7, 0, 1.2, (s * PI) / 2, () => balusters(m, 2.4, T, 0, 0, 0.95, 2.4));
    for (const s of [-1, 1]) m.at(0, 0, -deep / 2, (s * PI) / 2, () => { m.row(3, 4.6, (u) => window(m, u, y0 + 1.6, 14.6, 1.3, 2.4, 0)); balusters(m, deep, T, 14.6, 0, 0.95, 4); });
  });
});
// Plain blocks and short walls that close the court beside the southern gates. Only their roofs are on the pictures.
const plain = (x, z, l, d, h, n) => m.at(x, 0, z, 0, () => { m.box(l, h, d, 0, 0, 0, yellow).box(l + 0.1, 0.2, d + 0.1, 0, h, 0, flat); for (const t of [0, PI]) m.at(0, 0, (t ? -d : d) / 2, t, () => { if (n) m.row(n, l / n, (u) => window(m, u, 0.9, 0, 1.3, 2.4, 1)); balusters(m, l, h, 0, 0, 0.85, 3); }); });
plain(-43.2, 56.6, 4.4, 3.6, 4.9, 1); plain(-23.2, 56.6, 4.4, 3.6, 4.9, 1); plain(20.6, 56.6, 1.2, 3.6, 4.9, 0); plain(-51.2, 60.2, 11.4, 11, 5.4, 3); plain(46.2, 60.4, 17, 8.6, 5, 4);
for (const [x, l, z] of [[-42.6, 7.4, -62.4], [40.9, 6.8, -62.4]]) m.at(x, 0, z, 0, () => { m.box(l, 4.7, 4, 0, 0, -2, yellow).box(l, 0.2, 4.2, 0, 4.7, -2, flat); window(m, 0, 0.3, 0, 1.4, 2.6, 1); balusters(m, l, 4.7, 0, 0, 0.85, 3); });

for (const [x, z, t] of [[-31, -60.4, 0], [29.7, -60.4, 0], [-33.2, 53.9, PI], [29, 53.9, PI]]) m.at(x, 0, z, t, () => leafGate(m));

// ---- The pool: 18.7 × 44.8 m in a raised stone terrace with blind arches, small shell fountains down its middle and a
// stone bench at either end.
m.at(-1.4, 0, -2, 0, () => {
  const W = 27, L = 53.4, h = 1.25;
  m.slab(rect(-W / 2, -L / 2, W / 2, L / 2), [rect(-9.05, -22.3, 9.65, 22.5).reverse()], 0, h, slab).box(18.9, 0.1, 45, 0.3, h - 0.42, 0.1, water).cornice(18.7, 44.8, [[0, h - 0.4], [0, h + 0.12], [0.5, h + 0.12], [0.5, h - 0.05]], white, 0.3, 0, 0.1);
  for (const [t, l, e] of [[0, W, L / 2], [PI, W, L / 2], [PI / 2, L, W / 2], [-PI / 2, L, W / 2]]) m.at(0, 0, 0, t, () => { m.box(l, h - 0.02, 0.08, 0, 0, e, weathered).box(l, 0.16, 0.18, 0, h - 0.1, e, white); const n = Math.round(l / 3); m.row(n, l / n, (x) => m.panel(rect(-l / n / 2 + 0.2, 0.15, l / n / 2 - 0.2, h - 0.2), [], 0.06, x, 0, e + 0.06, white)); });
  for (const s of [-1, 1]) m.at(-0.6, 0, s * (L / 2 + 1.5), 0, () => { m.box(3.6, h, 3.2, 0, 0, 0, white).box(2.9, 0.22, 1.5, 0, h + 0.75, 0, white); for (const a of [-1.1, 0, 1.1]) for (const b of [-0.5, 0.5]) m.cyl(0.16, 0.12, 0.75, a, h, b, white, 8); });
  for (const [x, z, t] of [[W / 2, 24.4, PI / 2], [-W / 2, 24.4, -PI / 2], [W / 2, -24.4, PI / 2], [-W / 2, -24.4, -PI / 2]]) m.at(x, 0, z, t, () => m.steps(2.2, 6, h / 6, 0.34, 0, 0, 0, slab));
  m.row(7, 5.6, (z, i) => m.at(0.1, h - 0.4, z, 0, () => { if (i % 3) m.turn([[0.3, 0], [0.28, 0.12], [0.44, 0.2], [0.46, 0.3], [0.2, 0.42], [0.08, 0.55], [0.01, 0.58]], white, { seg: 14 }); else m.turn([[0.9, 0], [0.95, 0.12], [0.92, 0.3], [0.4, 0.36], [0.24, 0.5], [0.3, 0.72], [0.2, 0.95], [0.26, 1.15], [0.16, 1.32], [0.01, 1.4]], white, { seg: 18 }); }));
});

// ---- Garden behind the palaces: a round basin between two iron bandstands, and a gardener's hut.
const bandstand = (x, z, r, h, roof) => m.at(x, 0, z, PI / 8, () => {
  m.cyl(r * 0.9, r * 0.9, 1, 0, 0, 0, white, 8).cyl(r * 0.94, r * 0.94, 0.14, 0, 0.95, 0, slab, 8); const R = r * 0.84, w = 2 * R * Math.tan(PI / 8);
  m.ring(8, (i) => { m.at(0, 0, 0, PI / 8, () => m.cyl(0.1, 0.07, h, 0, 1.05, R / cos(PI / 8), silver, 8)); if (i % 4) { m.box(w, 0.06, 0.06, 0, 1.95, R, silver).box(w, 0.05, 0.05, 0, 1.2, R, silver).row(12, w / 12, (u) => m.box(0.03, 0.75, 0.03, u, 1.2, R, silver)); } m.box(w, 0.3, 0.08, 0, h + 0.7, R, silver).box(2 * r * Math.tan(PI / 8), 0.18, 0.05, 0, h + 0.82, r * 0.99, silver); for (const s of [-1, 1]) m.panel([[0, 0], [s * 0.85, 0.85], [0, 0.85]], [], 0.05, (-s * w) / 2, h + 0.1, R, silver); });
  m.turn([[r, h + 1], [r * 0.98, h + 1.12], [r * 0.18, h + 1.1 + r * 0.42], [r * 0.18, h + 1.4 + r * 0.42], [r * 0.24, h + 1.45 + r * 0.42], [0.01, h + 1.7 + r * 0.42]], roof, { seg: 8, crisp: true }); m.turn([[r * 0.97, h + 1.02], [0.02, h + 1.3]], pink, { seg: 8, crisp: true });
  m.ring(8, () => m.tube([[0, h + 1.5 + r * 0.42, r * 0.2], [0, h + 1.9 + r * 0.42, r * 0.24], [0, h + 2.2 + r * 0.42, r * 0.1], [0, h + 2.5 + r * 0.42, 0.02]], 0.03, silver, 4, 8));
});
bandstand(18.4, 113.6, 6.4, 3.7, lead); bandstand(-22.8, 113.4, 4.4, 3.1, pink);
m.at(-2, 0, 114, 0, () => { m.turn([[7.2, 0], [7.2, 0.55], [6.8, 0.6], [6.75, 0.3], [2.2, 0.3], [2.2, 0.75], [2, 0.8], [1.95, 0.45], [0.01, 0.45]], white, { seg: 40 }).cyl(6.76, 6.76, 0.06, 0, 0.32, 0, water, 40).cyl(1.95, 1.95, 0.05, 0, 0.5, 0, water, 24).turn([[0.5, 0.5], [0.25, 0.9], [0.3, 1.2], [1.1, 1.5], [1.15, 1.62], [0.25, 1.65], [0.2, 2.1], [0.55, 2.3], [0.1, 2.4], [0.01, 2.8]], white, { seg: 18 }); });
m.box(8.4, 2.8, 5.4, -36, 0, 124.8, inner).box(9, 0.2, 6, -36, 2.8, 124.8, lead).box(1.1, 2, 0.1, -36, 0, 122.05, dark);
// Lamps along the walks.
for (const [x, z] of [[-34, -46], [-34, -20], [-34, 10], [28, -46], [28, -20], [28, 12], [-20, 33], [16, 33], [24, 84], [24, 128]]) lampPost(m, x, z);
void sin; await m.finish({ edge: 3.8, reach: 7, rays: 28 });
