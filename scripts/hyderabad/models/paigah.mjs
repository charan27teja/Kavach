// Paigah Tombs, Santosh Nagar: the range of tomb courts, its tank and mosque, the two free-standing pavilions and the
// walled graveyard. Plan positions are read from an aerial view and shifted onto the mapped outlines. Counts and
// proportions come from photographs of each side. The entrance gallery on the street is a separate part.
import { Model, PI, arch, cos, dark, max, mat, sin } from "./kit.mjs";
import { finial } from "./deccan.mjs";

const lime = mat(0xe9e1cf, "stucco", 0.28), trim = mat(0xf1ebdd, "smooth", 0, 0.7), aged = mat(0xb5ad9c, "stucco", 0.65), bulb = mat(0xd2ccbe, "stucco", 0.5),
  lace = mat(0xd3c6aa, "stucco", 0.35), roof = mat(0xd8cfbd, "concrete", 0.45), marble = mat(0xefece6, "marble", 0.12), paving = mat(0x9fa3a3, "paving", 0.35), floor = mat(0xcdbfa9, "paving", 0.4),
  buff = mat(0xcdb48c, "stucco", 0.6), worn = mat(0x8f887b, "stucco", 0.8), wood = mat(0x3a2c22, "smooth", 0, 0.7), water = mat(0x3b5b33, "smooth", 0, 0.06, 0.2), soil = mat(0x9a8468, "dirt", 0.35), stone = mat(0x8b867c, "rubble", 0.5);
const m = new Model("paigah");

/** Row of small upright leaves along X, light enough for long parapets. */
const leaves = (L, step, h, y, z, c, t = 0.12) => { const n = max(1, Math.round(L / step)), w = (L / n) * 0.42; m.row(n, L / n, (x) => m.panel([[x - w, 0], [x + w, 0], [x + w, h * 0.5], [x, h], [x - w, h * 0.5]], [], t, 0, y, z - t / 2, c)); };
/** Thin spike of stacked beads. */
const spike = (x, y, z, h) => m.turn([[h * 0.05, 0], [h * 0.12, h * 0.1], [h * 0.05, h * 0.22], [h * 0.1, h * 0.36], [h * 0.03, h * 0.5], [0.008, h]], aged, { seg: 6, x, y, z });
/** Fluted lime column with a bulbous foot. */
const post = (x, y, z, h, r = 0.13, c = trim) => m.turn([[r * 1.7, 0], [r * 1.7, h * 0.05], [r * 1.1, h * 0.1], [r * 1.65, h * 0.17], [r * 1.05, h * 0.26], [r * 1.05, h * 0.3], [r * 0.85, h * 0.84], [r * 1.35, h * 0.9], [r * 1.5, h]], c, { seg: 7, x, y, z });
/** Pierced screen over a dark ground. */
const screen = (w, h, x, y, z, c = lace, cell = 0.21) => { m.box(w, h, 0.03, x, y, z - 0.03, dark); m.jali(w, h, x, y, z, c, cell, 0.065, 0.05); };
/** One carved ball on a pedestal, with four smaller ones on curling arms. */
const cluster = (x, y, z, s = 1, arms = 4, turn = PI / 4) => m.at(x, y, z, turn, () => {
  m.box(0.62, 0.34, 0.62, 0, 0, 0, aged, PI / 4).turn([[0.2, 0.34], [0.15, 0.6], [0.27, 0.78], [0.18, 0.92]], bulb, { seg: 8 });
  m.turn([[0.18, 0.9], [0.42, 1.06], [0.48, 1.3], [0.42, 1.52], [0.22, 1.68], [0.04, 1.76]], bulb, { seg: 14 });
  spike(0, 1.72, 0, 0.9);
  if (arms) m.ring(arms, () => { m.tube([[0, 0.36, 0.2], [0, 0.42, 0.42], [0, 0.62, 0.58], [0, 0.86, 0.6]], 0.06, bulb, 4, 4); m.turn([[0.05, 0.84], [0.19, 0.96], [0.2, 1.1], [0.1, 1.24], [0.015, 1.3]], bulb, { seg: 7, z: 0.6 }).cyl(0.03, 0.01, 0.42, 0, 1.28, 0.6, aged, 5); });
}, s);
/** Slender chimney-like pinnacle over a court wall. */
const pin = (x, y, z, h = 1.5) => m.turn([[0.14, 0], [0.14, 0.12], [0.08, 0.2], [0.075, h * 0.8], [0.13, h * 0.86], [0.12, h * 0.94], [0.02, h]], worn, { seg: 7, x, y, z });

const BIG = { W: 1.9, S: 1.5, R: 0.98 }, SMALL = { W: 1.3, S: 1.4, R: 0.78 };
/** Veranda front along X, facing +Z, standing on 0. Bays: P pier, L lace pier, R arch with rail, B arch on clustered columns, D arch on columns, T three arches. */
function front(L, bays, H, { wall = lime, deep = 0.42, z = 0, kind = "cusped" } = {}) {
  const base = { P: 0.75, L: 0.72, R: 2.5, B: 2.5, D: 1.72, T: 4.7, N: 2.1 }, sum = [...bays].reduce((s, b) => s + base[b], 0), k = L / sum, holes = [];
  let u = -L / 2;
  const open = (x, o) => { const w = o.W * Math.min(1.12, max(0.86, k)); holes.push(arch(w, o.S, o.R, kind, 8).map(([a, b]) => [a + x, max(0.012, b)])); m.ribbon(arch(w * 1.1, o.S, o.R * 1.08, "pointed", 4).map(([a, b]) => [a + x, b]), 0.08, 0.05, 0, 0, z, trim); return w; };
  for (const b of bays) {
    const w = base[b] * k, x = u + w / 2;
    if (b === "P") m.panel([[x - w * 0.36, 0.25], [x + w * 0.36, 0.25], [x + w * 0.36, 2.9], [x - w * 0.36, 2.9]], [[[x - w * 0.27, 0.34], [x + w * 0.27, 0.34], [x + w * 0.27, 2.81], [x - w * 0.27, 2.81]]], 0.03, 0, 0, z, trim);
    if (b === "L") { m.box(w * 0.8, 1.05, 0.05, x, 0.02, z + 0.025, trim); screen(w * 0.72, 1.85, x, 1.12, z + 0.05); }
    if (b === "R" || b === "B" || b === "N") { const q = open(x, BIG); if (b === "R") screen(q * 0.98, 0.55, x, 0.02, z - 0.16, trim, 0.19), m.box(0.12, 0.72, 0.12, x - q * 0.24, 0, z - 0.16, trim).box(0.12, 0.72, 0.12, x + q * 0.24, 0, z - 0.16, trim); if (b === "B") for (const s of [-1, 1]) for (const d of [-0.05, -0.36]) post(x + s * (q / 2 + 0.02), 0, z + d, 1.5, 0.13); }
    if (b === "D") { const q = open(x, SMALL); for (const s of [-1, 1]) post(x + s * (q / 2 + 0.04), 0, z - 0.08, 1.4, 0.12); }
    if (b === "T") for (const i of [-1, 0, 1]) { const q = open(x + (i * w) / 3, SMALL); if (i < 1) for (const d of [-0.05, -0.36]) post(x + ((i + 0.5) * w) / 3, 0, z + d, 1.4, 0.12); }
    u += w;
  }
  m.panel([[-L / 2, 0], [L / 2, 0], [L / 2, H], [-L / 2, H]], holes, deep, 0, 0, z - deep, wall);
  m.box(L, 0.1, 0.08, 0, H - 0.42, z + 0.03, trim).corbels(L, 0.55, 0.26, 0.3, 0, H - 0.3, z, trim, 0.12);
}
/** Four sides of a rectangle x0..x1, z0..z1, each side in its own frame with +Z outward. fn(length, side) with sides S, E, N, W. */
const round = (x0, x1, z0, z1, fn, y = 0) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0; m.at(cx, y, z1, 0, () => fn(w, "S")).at(x1, y, cz, PI / 2, () => fn(d, "E")).at(cx, y, z0, PI, () => fn(w, "N")).at(x0, y, cz, -PI / 2, () => fn(d, "W")); };
const ring = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const eave = (x0, x1, z0, z1, y, out = 0.9, c = aged) => m.cornice(x1 - x0, z1 - z0, [[0, -0.1], [out, -0.24], [out + 0.03, -0.15], [0.1, 0.16], [0, 0.17]], c, (x0 + x1) / 2, y, (z0 + z1) / 2);
/** Low parapet of small leaves. */
const lowParapet = (x0, x1, z0, z1, y) => round(x0, x1, z0, z1, (L) => { m.box(L, 0.3, 0.2, 0, 0, -0.1, lime).box(L + 0.1, 0.08, 0.3, 0, 0.3, -0.1, aged); leaves(L, 0.3, 0.32, 0.36, -0.1, aged); }, y);
/** Tall attic: lace balustrade, cornice and a second band of small arches under leaves. `sides` picks which sides carry clusters. */
function attic(L, step = 3.3, clusters = true) {
  m.box(L, 0.12, 0.26, 0, 0, -0.13, trim).box(L, 0.55, 0.04, 0, 0.12, -0.16, dark); m.jali(L - 0.1, 0.55, 0, 0.12, -0.08, aged, 0.28, 0.075, 0.08);
  const n = Math.round(L / step);
  for (let i = 0; i <= n; i++) m.box(0.42, 0.78, 0.36, -L / 2 + (i * L) / n, 0, -0.12, aged);
  m.box(L + 0.2, 0.12, 0.42, 0, 0.67, -0.14, aged); leaves(L, 0.29, 0.27, 0.79, -0.14, aged);
  if (clusters) for (let i = 0; i <= n; i++) cluster(-L / 2 + (i * L) / n, 0.78, -0.13, i % 2 ? 0.78 : 1);
}
/** Open court: carved walls with doors inside, and above the roof a wall of open arches with oval lights, leaves and pinnacles. */
function court(x0, x1, z0, z1, top, { rise = 2.2, pins = 4 } = {}) {
  m.slab(ring(x0, x1, z0, z1), [], 0.02, 0.1, marble);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, inner = (L) => {
    const n = max(2, Math.round(L / 2.1)), s = L / n;
    m.box(L, 0.16, 0.16, 0, 2.95, -0.06, trim).box(L, 0.1, 0.24, 0, 3.4, -0.1, trim).box(L, 0.2, 0.05, 0, 3.14, 0, lace);
    m.row(n, s, (x) => { m.box(s * 0.56, 1.95, 0.05, x, 0.1, 0, wood); m.jali(s * 0.52, 1.85, x, 0.14, 0.03, aged, 0.42, 0.06, 0.03); m.panel([[x - s * 0.36, 2.15], [x + s * 0.36, 2.15], [x + s * 0.36, 2.85], [x - s * 0.36, 2.85]], [[[x - s * 0.28, 2.24], [x + s * 0.28, 2.24], [x + s * 0.28, 2.76], [x - s * 0.28, 2.76]]], 0.05, 0, 0, 0, trim); });
    for (let i = 1; i < n; i++) m.box(0.3, 2.75, 0.07, -L / 2 + i * s, 0.1, 0.03, lace);
  };
  m.at(cx, 0, z0, 0, () => inner(x1 - x0)).at(cx, 0, z1, PI, () => inner(x1 - x0)).at(x0, 0, cz, PI / 2, () => inner(z1 - z0)).at(x1, 0, cz, -PI / 2, () => inner(z1 - z0));
  round(x0 - 0.3, x1 + 0.3, z0 - 0.3, z1 + 0.3, (L) => {
    const n = Math.round(L / 1.12), s = L / n, holes = [];
    m.row(n, s, (x) => { holes.push(arch(s * 0.66, 0.72, 0.3, "round", 4).map(([a, b]) => [a + x, b + 0.22])); holes.push(Array.from({ length: 10 }, (_, i) => [x + s * 0.3 * cos((i * PI) / 5), rise - 0.52 + 0.13 * sin((i * PI) / 5)])); });
    m.panel([[-L / 2, 0], [L / 2, 0], [L / 2, rise], [-L / 2, rise]], holes, 0.3, 0, 0, -0.3, lime);
    m.box(L + 0.24, 0.1, 0.5, 0, rise - 0.24, -0.15, aged).box(L + 0.1, 0.1, 0.4, 0, rise, -0.15, aged); leaves(L, 0.29, 0.26, rise + 0.1, -0.15, aged);
    for (let i = 0; i < pins; i++) pin(-L / 2 + 0.15 + ((L - 0.3) * i) / pins, rise + 0.08, -0.15);
  }, top);
}
/** Marble canopy over a grave: columns with cusped arches, a wide eave, then a ribbed barrel or a lace box. */
function canopy(x, z, w, d, kind, turn = 0) {
  m.at(x, 0.1, z, turn, () => {
    m.box(w + 0.5, 0.35, d + 0.5, 0, 0, 0, marble);
    round(-w / 2, w / 2, -d / 2, d / 2, (L) => {
      const n = max(1, Math.round(L / 1.6)), s = L / n, a = arch(s * 0.84, 0.05, 0.42, "cusped", 6);
      m.row(n, s, (u) => m.panel([[-s / 2, 0], ...a, [s / 2, 0], [s / 2, 0.75], [-s / 2, 0.75]], [], 0.12, u, 1.7, -0.12, marble));
      for (let i = 0; i < n; i++) post(-L / 2 + i * s, 0, -0.06, 1.72, 0.1, marble);
      m.box(L, 0.4, 0.06, 0, 0, -0.06, marble);
    }, 0.35);
    m.cornice(w, d, [[0, 2.72], [0.55, 2.6], [0.57, 2.68], [0, 2.9]], marble).box(w, 0.1, d, 0, 2.74, 0, marble);
    if (kind === "barrel") { const pts = arch(d * 0.94, 0.1, d * 0.3, "round", 4); m.at(0, 2.86, 0, PI / 2, () => { m.panel(pts, [], w, 0, 0, -w / 2, marble); const n = Math.round(w / 0.5); for (let i = 0; i <= n; i++) m.ribbon(pts, 0.1, 0.09, 0, 0.03, -w / 2 + (i * (w - 0.09)) / n, marble); }); for (const s of [-1, 1]) m.ball(0.2, (s * w) / 2, 3.15 + d * 0.3, 0, marble, 1.2, 10); }
    else { round(-w * 0.36, w * 0.36, -d * 0.36, d * 0.36, (L) => m.jali(L, 0.6, 0, 0, -0.05, marble, 0.22, 0.06, 0.06), 2.84); m.box(w * 0.7, 0.06, d * 0.7, 0, 2.84, 0, marble); }
    grave(0, 0.35, 0, 1.0, 2.1);
  });
}
const grave = (x, y, z, w = 0.9, l = 2, c = marble) => m.box(w * 1.3, 0.14, l * 1.15, x, y, z, c).box(w, 0.16, l, x, y + 0.14, z, c).box(w * 0.7, 0.16, l * 0.86, x, y + 0.3, z, c).box(w * 0.42, 0.14, l * 0.74, x, y + 0.46, z, c);
/** Four-posted kiosk with a ribbed bulb on the corner of a roof. */
const kiosk = (x, y, z, r = 0.62) => m.at(x, y, z, 0, () => {
  m.box(r * 2.5, 0.3, r * 2.5, 0, 0, 0, lime).ring(4, () => m.box(0.16, 1.15, 0.16, r * 0.8, 0.3, r * 0.8, trim));
  m.ring(4, () => m.panel([[-r * 0.8, 0], ...arch(r * 1.3, 0.05, 0.3, "cusped", 4), [r * 0.8, 0], [r * 0.8, 0.45], [-r * 0.8, 0.45]], [], 0.12, 0, 1.1, r * 0.74, trim));
  m.cornice(r * 1.7, r * 1.7, [[0, 1.55], [0.32, 1.45], [0.33, 1.53], [-r * 0.5, 1.82]], aged).turn([[r * 0.42, 1.75], [r * 0.36, 1.9], [r * 0.66, 2.1], [r * 0.72, 2.3], [r * 0.6, 2.52], [r * 0.3, 2.7], [0.05, 2.78]], bulb, { flutes: 10, depth: 0.1 });
  finial(m, 0, 2.7, 0, 0.9, aged);
});
/** Block of rooms behind a veranda, with courts left open. */
function core(x0, x1, z0, z1, H, courts, back = 2.1, wall = lime) {
  const holes = courts.map((c) => ring(...c));
  m.slab(ring(x0 + back, x1 - back, z0 + back, z1 - back), holes, 0, H - 0.1, wall);
  m.slab(ring(x0, x1, z0, z1), holes, H - 0.12, 0.3, roof).slab(ring(x0, x1, z0, z1), holes, -0.2, 0.24, floor);
  // Doors behind the arches.
  round(x0 + back, x1 - back, z0 + back, z1 - back, (L) => { const n = Math.round(L / 3.2); m.row(n, L / n, (x, i) => { m.box(i % 2 ? 1.0 : 1.25, 2.1, 0.06, x, 0.02, 0.02, wood); m.jali(i % 2 ? 0.94 : 1.2, 2.0, x, 0.05, 0.05, aged, 0.45, 0.06, 0.03); m.ribbon(arch(1.5, 1.9, 0.6, "pointed", 3).map(([a, b]) => [a + x, b]), 0.12, 0.05, 0, 0, 0, trim); }); });
}

const FLOOR = 0.65, H = 3.75;
m.at(-18, 0, -22, 0, () => {
  // Paved terrace with steps down to the garden, a lawn around the smaller pavilion, and the rubble wall behind.
  m.slab([[-31, 4.2], [73.6, 4.2], [73.6, 43], [35, 43], [35, 25.6], [-31, 25.6]], [ring(-14.4, -6, 9, 18.5)], -1.2, FLOOR + 1.2, paving);
  m.slab(ring(35.3, 73.3, 26.4, 42.8), [], FLOOR - 0.05, 0.09, soil);
  m.steps(5.5, 4, FLOOR / 4, 0.34, 4, 0, 25.6, paving).box(28, 0.55, 1.1, 21, 0, 26.2, soil).box(28, 0.62, 0.16, 21, 0, 26.75, aged);
  m.box(78, FLOOR + 2.3, 0.4, 26, 0, 3.95, stone).box(78, 0.12, 0.5, 26, FLOOR + 2.3, 3.95, aged);

  m.at(0, FLOOR, 0, 0, () => {
    // Western block: a plain verandah end with kiosks, then two walled tomb courts and a colonnaded one between.
    const A = [-0.9, 31.0, 7.6, 21.7], B = [31.2, 63.0, 7.95, 22.05], P = [38.4, 52, 29.1, 40.5];
    const Ac = [[2.7, 9.7, 11.1, 18.2], [11.6, 15.8, 11.1, 18.6], [17.9, 26.3, 11, 18.7]], Bc = [[34.6, 42.9, 11.1, 18.8], [49.4, 59.2, 11.1, 18.8]], Pc = [[41.2, 49.2, 31.6, 38.2]];
    core(...A, H, Ac); core(...B, H, Bc); core(...P, H, Pc, 1.7);
    m.at((A[0] + A[1]) / 2, 0, A[3], 0, () => front(A[1] - A[0], "PRPTPBLDLDLTLBL", H)).at((A[0] + A[1]) / 2, 0, A[2], PI, () => front(A[1] - A[0], "LBLTLDLDLBPTPRP", H)).at(A[0], 0, (A[2] + A[3]) / 2, -PI / 2, () => front(A[3] - A[2], "PNPTPRP", H));
    m.at((B[0] + B[1]) / 2, 0, B[3], 0, () => front(B[1] - B[0], "LBLTLBLTLBLTL", H)).at((B[0] + B[1]) / 2, 0, B[2], PI, () => front(B[1] - B[0], "LTLBLTLBLTLBL", H)).at(B[1], 0, (B[2] + B[3]) / 2, PI / 2, () => front(B[3] - B[2], "LBLTLBL", H));
    round(...P, (L) => front(L, "LBLTLBL", H));
    for (const q of [A, B, P]) eave(...q, H);
    for (const [x, z] of [[A[0], A[2]], [A[0], A[3]], [B[1], B[2]], [B[1], B[3]], [P[0], P[2]], [P[1], P[2]], [P[0], P[3]], [P[1], P[3]]]) post(x, 0, z, 3.4, 0.2);
    const Y = H + 0.17, X = 10.2;
    // Plain western roof.
    m.at(A[0], Y, (A[2] + A[3]) / 2, -PI / 2, () => edge(A[3] - A[2])).at((A[0] + X) / 2, Y, A[3], 0, () => edge(X - A[0])).at((A[0] + X) / 2, Y, A[2], PI, () => edge(X - A[0]));
    kiosk(A[0] + 0.7, Y, A[2] + 0.7); kiosk(A[0] + 0.7, Y, A[3] - 0.7);
    for (const z of [12.3, 17]) m.turn([[0.16, 0], [0.1, 0.5], [0.24, 0.75], [0.2, 0.95], [0.03, 1.15], [0.02, 1.5]], bulb, { seg: 9, x: A[0] + 0.1, y: Y + 0.6, z });
    // Attics with ball clusters round the richer courts.
    round(X, A[1], A[2], A[3], (L) => attic(L), Y); round(...B, (L, s) => (s === "W" ? 0 : attic(L)), Y); m.at(46.7, Y, 15, PI / 2, () => attic(13.6)); round(...P, (L) => attic(L, 3.4), Y);
    for (const c of [Ac[0], Ac[2], ...Bc]) court(...c, Y);
    court(...Ac[1], Y, { rise: 1.3, pins: 0 }); court(...Pc[0], Y, { rise: 1.7, pins: 3 });
    canopy(6.2, 14.6, 3.6, 3.6, "lace"); canopy(22.1, 14.8, 4.6, 3.4, "barrel"); canopy(38.7, 14.9, 4.4, 3.4, "barrel");
    for (let i = 0; i < 4; i++) grave(13.7, 0.12, 12.2 + i * 1.75, 2, 0.8);
    for (let i = 0; i < 5; i++) grave(51 + i * 1.65, 0.12, 14.9, 0.8, 2); for (const z of [12.9, 16.9]) m.row(4, 2.2, (x) => post(54.3 + x, 0.12, z, 2.6, 0.13, marble)).box(7.4, 0.35, 0.35, 54.3, 2.7, z, marble);
    for (let i = 0; i < 3; i++) grave(43.4 + i * 1.8, 0.12, 34.9, 0.85, 2);
    // Small open yard at the eastern end.
    m.at(68.2, 0, 14.6, 0, () => { m.box(9.4, 0.12, 8.4, 0, 0, 0, floor); for (const s of [-1, 1]) m.box(9.4, 1.0, 0.3, 0, 0, s * 4.2, aged); m.box(0.3, 1.0, 8.4, 4.7, 0, 0, aged).row(5, 1.6, (x) => grave(x, 0.12, 0, 0.8, 2, aged)); });
  });

  // Tank between the tombs and the mosque.
  m.box(8.4, 0.1, 9.5, -10.2, 0.02, 13.75, water).cornice(8.4, 9.5, [[-0.01, 0.05], [0, FLOOR + 0.28], [0.5, FLOOR + 0.28], [0.5, FLOOR - 0.05]], aged, -10.2, 0, 13.75);
  m.turn([[0.2, 0], [0.16, 0.5], [0.42, 0.62], [0.12, 0.7], [0.1, 1.2], [0.24, 1.34], [0.08, 1.42], [0.02, 1.9]], bulb, { seg: 12, x: -10.2, y: 0.1, z: 13.75 });

  // Mosque facing east across the tank: three arches, an arcaded parapet and two minarets.
  m.at(-19.6, FLOOR, 13.2, PI / 2, () => {
    const W = 13.4, E = 4.5;
    m.box(17, 0.2, 5, 0, -0.1, 2.3, paving);
    const holes = [-4, 0, 4].map((x) => arch(x ? 1.9 : 2.1, 1.35, 1.25, "pointed", 9).map(([a, b]) => [a + x, max(0.012, b)]));
    m.panel([[-W / 2, 0], [W / 2, 0], [W / 2, E], [-W / 2, E]], holes, 0.6, 0, 0, -0.6, lime);
    for (const x of [-4, 0, 4]) { m.panel([[x - 1.75, 0], [x - 1.45, 0], [x - 1.45, 3.35], [x + 1.45, 3.35], [x + 1.45, 0], [x + 1.75, 0], [x + 1.75, 3.65], [x - 1.75, 3.65]], [], 0.1, 0, 0, 0, trim); m.ribbon(arch(x ? 2.1 : 2.3, 1.35, 1.38, "pointed", 7).map(([a, b]) => [a + x, b]), 0.14, 0.08, 0, 0, 0, trim); }
    m.box(W, 0.1, 0.1, 0, 3.8, 0.04, trim).corbels(W, 0.62, 0.4, 0.55, 0, E - 0.4, 0, aged, 0.14).box(W, 0.14, 0.85, 0, E, 0.28, aged);
    m.box(W - 0.6, E, 0.3, 0, 0, -9.6, lime).box(0.4, E, 9.3, -W / 2 + 0.2, 0, -5, lime).box(0.4, E, 9.3, W / 2 - 0.2, 0, -5, lime).box(W, 0.3, 9.8, 0, E - 0.1, -4.9, roof).box(W - 1, 0.05, 9, 0, 0, -5, floor);
    m.box(W - 1, E - 0.3, 0.1, 0, 0, -4.2, lime); for (const x of [-4, 0, 4]) m.box(1.9, 2.3, 0.12, x, 0.05, -4.18, dark);
    const parapet = (L, n) => { m.panel([[-L / 2, 0], [L / 2, 0], [L / 2, 1.15], [-L / 2, 1.15]], Array.from({ length: n }, (_, i) => arch(0.34, 0.42, 0.2, "pointed", 4).map(([a, b]) => [a + ((i + 0.5) / n - 0.5) * L, b + 0.2])), 0.26, 0, E + 0.14, -0.2, aged); m.box(L, 0.1, 0.44, 0, E + 1.29, -0.07, aged).merlons(L, 0.36, 0.42, 0, E + 1.36, -0.07, aged, 0.14); };
    parapet(W - 1.4, 23); for (const s of [-1, 1]) m.at((s * W) / 2, 0, -5, (s * PI) / 2, () => parapet(9.4, 16)); m.at(0, 0, -9.8, PI, () => parapet(W, 24));
    for (const x of [-2.05, 2.05]) { m.box(0.5, 1.75, 0.5, x, E + 0.14, -0.05, lime).turn([[0.2, 0], [0.16, 0.45], [0.3, 0.7], [0.32, 0.95], [0.2, 1.2], [0.03, 1.32]], bulb, { seg: 12, x, y: E + 1.9, z: -0.05 }); finial(m, x, E + 3.1, -0.05, 0.7, aged); }
    for (const s of [-1, 1]) m.at((s * W) / 2, 0, -0.25, 0, () => {
      m.cyl(0.95, 0.95, 0.4, 0, 0, 0, trim, 8).cyl(0.82, 0.76, E - 0.4, 0, 0.4, 0, lime, 8).turn([[0.8, E - 0.6], [0.98, E - 0.35], [0.8, E - 0.1], [1.02, E + 0.1], [0.92, E + 0.2]], aged, { seg: 16 });
      m.cyl(0.88, 0.88, 1.15, 0, E + 0.2, 0, lime, 8).ring(8, () => m.panel(arch(0.34, 0.42, 0.2, "pointed", 4), [], 0.03, 0, E + 0.38, 0.82, dark), PI / 8).turn([[0.88, E + 1.3], [1.12, E + 1.45], [1.12, E + 1.56], [0.7, E + 1.6]], aged, { seg: 16 }).ring(12, () => m.merlons(0.5, 0.5, 0.4, 0, E + 1.55, 1.03, aged, 0.1));
      m.turn([[0.62, E + 1.6], [0.56, E + 2.1], [0.5, E + 2.3], [0.58, E + 2.45], [0.8, E + 2.62], [0.78, E + 2.72]], lime, { seg: 16 }).cyl(0.6, 0.56, 1.0, 0, E + 2.7, 0, lime, 8).ring(8, () => m.panel(arch(0.24, 0.42, 0.16, "pointed", 4), [], 0.03, 0, E + 2.85, 0.53, dark), PI / 8);
      m.turn([[0.6, E + 3.65], [0.82, E + 3.78], [0.8, E + 3.88], [0.46, E + 3.95], [0.42, E + 4.3], [0.55, E + 4.42], [0.42, E + 4.55]], aged, { seg: 16 }).ring(10, () => m.merlons(0.42, 0.42, 0.3, 0, E + 3.85, 0.74, aged, 0.08));
      m.turn([[0.42, E + 4.5], [0.66, E + 4.75], [0.74, E + 5.05], [0.66, E + 5.4], [0.4, E + 5.66], [0.1, E + 5.8]], bulb, { flutes: 12, depth: 0.09 }); finial(m, 0, E + 5.7, 0, 1.15, aged);
      // Low aisles beside the hall.
      m.box(2.6, 2.5, 6, s * 2.0, 0, -3.6, lime).box(3.1, 0.14, 6.6, s * 2.0, 2.5, -3.6, aged).box(1.6, 1.9, 0.05, s * 2.0, 0.05, -0.6, dark).box(2.6, 0.7, 0.2, s * 2.0, 2.64, -0.8, aged);
    });
  });

  // Western pavilion: an open square veranda under a railed attic.
  m.at(0, 0.25, 0, 0, () => {
    const Q = [-31, -17.6, 35.8, 47.4];
    m.box(14.2, 0.5, 12.4, -24.3, -0.3, 41.6, aged);
    m.slab(ring(...Q), [], H - 0.12, 0.3, roof).slab(ring(-27.6, -21, 39, 44.2), [], 0, H - 0.1, buff);
    round(...Q, (L) => front(L, "PNPTPNP", H, { wall: buff })); eave(...Q, H, 1.0); round(-27.6, -21, 39, 44.2, (L) => m.row(2, L / 2.2, (x) => m.panel(arch(1.3, 1.5, 0.7, "cusped", 5), [], 0.04, x, 0.05, 0, dark)));
    round(-29.3, -19.3, 37.8, 45.4, (L) => {
      const n = Math.round(L / 0.62); m.panel([[-L / 2, 0], [L / 2, 0], [L / 2, 1.05], [-L / 2, 1.05]], Array.from({ length: n }, (_, i) => arch(0.36, 0.45, 0.18, "round", 4).map(([a, b]) => [a + ((i + 0.5) / n - 0.5) * L, b + 0.18])), 0.22, 0, 0, -0.22, buff).box(L + 0.2, 0.1, 0.44, 0, 1.05, -0.11, aged);
      for (let i = 0; i < 4; i++) m.box(0.4, 1.3, 0.4, -L / 2 + 0.2 + (i * (L - 0.4)) / 4, 0, -0.12, buff).turn([[0.12, 0], [0.1, 0.12], [0.24, 0.3], [0.2, 0.48], [0.03, 0.6]], bulb, { seg: 9, x: -L / 2 + 0.2 + (i * (L - 0.4)) / 4, y: 1.3, z: -0.12 });
    }, H + 0.17);
    m.box(10, 0.1, 7.6, -24.3, H + 0.17, 41.6, roof);
  });

  // Walled graveyard: arcaded walks round an open yard of graves, and two smaller yards beyond.
  {
    const T = 3.2, wall = (L, n, outer) => {
      const s = L / n;
      m.arcade(n, s, T, 0.35, 0, 0, -0.35, buff, { w: s * 0.6, spring: 1.6, rise: 0.75 });
      if (outer) m.row(n, s, (x) => screen(s * 0.6, 2.3, x, 0.05, -0.22, buff, 0.3));
    }, crownOf = (L) => { m.box(L + 0.5, 0.12, 0.8, 0, T, 0.05, worn); m.arcade(Math.round(L / 0.75), L / Math.round(L / 0.75), 0.85, 0.2, 0, T + 0.12, -0.2, buff, { w: 0.42, spring: 0.36, rise: 0.2, foot: 0.12 }); m.box(L + 0.1, 0.1, 0.36, 0, T + 0.97, -0.1, worn); leaves(L, 0.36, 0.32, T + 1.05, -0.1, worn); const k = Math.round(L / 4.2); for (let i = 0; i <= k; i++) m.box(0.34, 0.45, 0.34, -L / 2 + (i * L) / k, T + 1, -0.1, worn).ball(0.25, -L / 2 + (i * L) / k, T + 1.65, -0.1, worn, 1.05, 9); };
    const [x0, x1, z0, z1] = [19.6, 41.4, 43.6, 55.6], a = 1.9;
    round(x0, x1, z0, z1, (L, s) => { wall(L, Math.round(L / 1.9), s !== "S"); crownOf(L); });
    m.at((x0 + x1) / 2, 0, z0 + a, 0, () => wall(x1 - x0 - 2 * a, 10)).at((x0 + x1) / 2, 0, z1 - a, PI, () => wall(x1 - x0 - 2 * a, 10)).at(x0 + a, 0, (z0 + z1) / 2, PI / 2, () => wall(z1 - z0 - 2 * a, 4)).at(x1 - a, 0, (z0 + z1) / 2, -PI / 2, () => wall(z1 - z0 - 2 * a, 4));
    m.slab(ring(x0, x1, z0, z1), [ring(x0 + a, x1 - a, z0 + a, z1 - a)], T - 0.05, 0.16, worn).slab(ring(x0, x1, z0, z1), [], -0.4, 0.46, floor);
    for (let i = 0; i < 9; i++) for (const z of [47.2, 49.7, 52.2]) if ((i * 7 + z * 3) % 5 > 0.7) grave(x0 + 3.2 + i * 1.95, 0.06, z, 0.8, 1.7, i % 3 ? aged : floor);
    for (const [p, q] of [[41.6, 46.9], [47.3, 52.6]]) { m.slab(ring(p, q, z0, z1), [], -0.4, 0.46, soil); round(p, q, z0, z1, (L) => m.box(L, 3, 0.3, 0, 0, -0.15, lime).box(L + 0.1, 0.12, 0.45, 0, 3, -0.15, aged)); for (const z of [47, 51.5]) grave((p + q) / 2, 0.06, z, 0.9, 1.9, marble); }
  }
});
function edge(L) { m.box(L, 0.3, 0.2, 0, 0, -0.1, lime).box(L + 0.1, 0.08, 0.3, 0, 0.3, -0.1, aged); leaves(L, 0.3, 0.32, 0.36, -0.1, aged); }
await m.finish({ edge: 3, reach: 4 });
