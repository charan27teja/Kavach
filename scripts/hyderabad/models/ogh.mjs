// Osmania General Hospital, 1919 to 1925 (Vincent Esch): buff stucco ranges, a square central tower under a great
// dome, two lesser towers, and domed kiosks on every corner. Plan measured from Open Buildings 2.5D heights.
import { Model, PI, arch, cos, dark, dome, mat, sin } from "./kit.mjs";
import { rosette } from "./deccan.mjs";
import { bark, leafDark, leafMid, rosette as fronds, tree } from "./snist-kit.mjs";
const wall = mat(0xdcc6a6, "plaster", 0.46), trim = mat(0xebe2d2, "plaster", 0.42), inner = mat(0xdcbd9b, "plaster", 0.35), shell = mat(0xc9b59a, "stucco", 0.55), base = mat(0xd3bb9c, "stucco", 0.45), pane = mat(0x5d5a55, "smooth", 0, 0.35), roof = mat(0xcfc6b5, "concrete", 0.55), shade = mat(0xab9781, "concrete", 0.55), frame = mat(0x9c8f7d, "smooth", 0, 0.6);
const m = new Model("ogh"), H = 16.2, LOW = 13.4, side = (fn) => [-1, 1].forEach(fn);

/** Rounded battlements with a white inset, broken by small domed pinnacles where bays meet. */
function parapet(l, y, z = 0, h = 1.05) {
  m.box(l, 0.45, 0.36, 0, y, z - 0.18, wall);
  const n = Math.max(1, Math.round(l / 0.92)), w = (l / n) * 0.86;
  m.row(n, l / n, (x) => m.panel([[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.6], [w * 0.36, h * 0.88], [0, h], [-w * 0.36, h * 0.88], [-w / 2, h * 0.6]], [], 0.26, x, y + 0.45, z - 0.31, trim));
}
/** Sloping stone eave on small brackets. */
const eave = (l, y, out = 0.95, z = 0) => m.corbels(l, 1.5, 0.75, out * 0.72, 0, y - 0.8, z, trim, 0.2).box(l + out, 0.16, out + 0.2, 0, y - 0.02, z + out / 2 - 0.1, shade);
const pinnacle = (x, y, z, s = 1) => m.at(x, y, z, 0, () => {
  m.box(1, 1.9, 1, 0, 0, 0, wall); for (let k = 0; k < 4; k++) m.at(0, 0, 0, (k * PI) / 2, () => m.panel(arch(0.42, 0.8, 0.3, "pointed", 4), [], 0.05, 0, 0.55, 0.5, trim));
  m.turn([[0.72, 0], [1.05, -0.08], [1.05, 0.04], [0.5, 0.3], [0.46, 0.5]], shade, { seg: 4, y: 1.9, crisp: true });
  m.turn([[0.42, 0], [0.56, 0.22], [0.55, 0.42], [0.36, 0.68], [0.12, 0.84], [0.07, 1.0], [0.1, 1.08], [0.01, 1.35]], shell, { seg: 10, y: 2.35 });
}, s);

/** Fluted lotus collar and beaded spike that crown every dome. `neck` and `tip` are shares of the radius. */
function crest(r, y, neck, tip) {
  const n = r > 3 ? 12 : 8, h = r * tip;
  m.turn([[0.5, -0.2], [0.46, 0], [0.33, 0.14], [0.28, 0.3], [0.19, 0.62], [0.13, 0.92], [0.17, 0.95], [0.17, 0.99], [0.05, 1]].map(([a, b]) => [a * r, b * neck * r]), trim, { flutes: n, depth: 0.16, y });
  y += neck * r; m.cyl(r * 0.024, r * 0.008, h, 0, y, 0, shell, 6);
  for (const [k, q] of [[0.1, 0.085], [0.29, 0.068], [0.45, 0.053], [0.59, 0.04], [0.71, 0.03]]) m.ball(r * q, 0, y + h * k, 0, shell, 0.85, r > 3 ? 10 : 6);
}
/** Squat bulging dome above a ring of white petals. `rise` is its height as a share of the radius. */
function cupola(r, y, petals, { rise = 1.24, neck = 1, tip = 1 } = {}) {
  const h = r * (rise - 0.3), w = ((2 * PI * r) / petals) * 0.74, big = r > 3;
  m.turn([[r * 1.06, -r * 0.08], [r * 1.09, 0], [r * 0.97, r * 0.04], [r * 1.0, r * 0.08], [r * 0.93, r * 0.11], [r * 0.93, r * 0.3]], shell, { seg: big ? 40 : 24, y });
  m.ring(petals, () => m.panel([[-w / 2, 0], [w / 2, 0], [w / 2, r * 0.17], [0, r * 0.24], [-w / 2, r * 0.17]], [], r * 0.05, 0, y + r * 0.1, r * 0.94, trim));
  m.turn(dome(r, h, 1.03, 16).slice(0, 16), shell, { seg: big ? 48 : 28, y: y + r * 0.3 });
  crest(r, y + r * rise * 0.975, neck, tip);
}
/** Eight-sided drum: corner strips, one arched window a side, bracketed eave. */
function drum(r, h, y, { win = 0.42, lattice = true, plinth = 0.3 } = {}) {
  const a = r * cos(PI / 8), f = 2 * r * sin(PI / 8);
  m.cyl(r, r, h, 0, y, 0, wall, 8);
  m.ring(8, () => {
    const w = f * win, t = h * 0.6, s = h * plinth * 0.6;
    m.panel(arch(w * 1.35, t * 0.78, w * 0.7, "pointed", 6), [], 0.06, 0, y + s, a, trim).panel(arch(w, t * 0.76, w * 0.52, "pointed", 6), [], 0.05, 0, y + s + 0.05, a + 0.04, dark);
    if (lattice) m.jali(w, t * 0.8, 0, y + s + 0.05, a + 0.1, trim, w / 3, 0.05, 0.03); else m.box(0.07, t * 0.95, 0.05, 0, y + s, a + 0.1, trim).box(w, 0.07, 0.05, 0, y + s + t * 0.45, a + 0.1, trim);
  });
  m.ring(8, () => m.box(f * 0.17, h, f * 0.1, 0, y, r * 0.985, trim), PI / 8);
  m.turn([[r * 0.98, -0.5], [r * 1.22, -0.14], [r * 1.24, 0], [r * 1.0, 0.22]], shade, { seg: 8, y: y + h, crisp: true });
}
const kiosk = (x, y, z, r, h) => m.at(x, y, z, 0, () => { drum(r * 1.06, h, 0); m.cyl(r * 1.05, r * 1.05, 0.5, 0, h + 0.2, 0, wall, 8); m.at(0, h + 0.68, 0, 0, () => cupola(r, 0.1, 24, { tip: 0.7 })); });

/** One bay of the main fronts, `w` wide: basement windows below, two floors gathered under a tall arch above. */
function bay(w, kind, x, top) {
  const low = top < 15, g = low ? 4.4 : 5.2, crown = top - 1.45, holes = [];
  const n = kind === "wide" ? 3 : 1, open = kind === "wide" ? Math.min(w * 0.68, 6.3) : kind === "slim" ? Math.min(w * 0.44, 2.1) : 1.9, rise = kind === "wide" ? open * 0.34 : open * 0.55, step = open / n;
  const tall = kind === "solid" ? [[-open / 2, g + 0.6], [open / 2, g + 0.6], [open / 2, crown - 0.7], [-open / 2, crown - 0.7]] : arch(open, crown - g - 0.45 - rise, rise, "pointed", 8).map(([a, b]) => [a, b + g + 0.45]);
  for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * step, q = kind === "wide" ? step * 0.36 : 0.55; holes.push([[u - q, 1.75], [u + q, 1.75], [u + q, g - 0.75], [u - q, g - 0.75]]); }
  m.panel([[-w / 2, 0], [w / 2, 0], [w / 2, top], [-w / 2, top]], [tall, ...holes], 0.6, x, 0, -0.6, wall);
  m.box(w, 1.4, 0.18, x, 0, 0.0, base).box(w, 0.26, 0.24, x, g - 0.05, 0.02, trim).box(w, 0.14, 0.14, x, 1.4, 0.02, trim);
  m.box(open + 0.2, top - 1.2, 0.08, x, 1.2, -0.68, inner);
  if (kind !== "solid") m.ribbon(arch(open * 1.09, crown - g - 0.45 - rise, rise * 1.12, "pointed", 8).map(([a, b]) => [a, b + g + 0.45]), 0.24, 0.12, x, 0, 0, trim);
  else m.ribbon([[-open * 0.72, g + 0.4], [-open * 0.72, crown - 0.4], [open * 0.72, crown - 0.4], [open * 0.72, g + 0.4]], 0.16, 0.1, x, 0, 0, trim);
  const mid = g + (crown - g) * 0.36, sill = g + (crown - g) * 0.54;
  for (let i = 0; i < n; i++) {
    const u = x + (i - (n - 1) / 2) * step, q = kind === "wide" ? step * 0.66 : open * (kind === "slim" ? 0.7 : 0.52), head = kind === "solid" ? crown - 1 : crown - 0.35 - (n > 1 && i !== 1 ? rise * 0.62 : rise * 0.42);
    // Basement light, first floor light, white panel, second floor light.
    m.box(kind === "wide" ? step * 0.72 : 1.1, g - 2.5, 0.05, u, 1.75, -0.58, pane).box(0.07, g - 2.5, 0.05, u, 1.75, -0.54, frame);
    for (const [a, b] of low ? [[g + 1.5, head]] : [[g + 0.55, mid], [sill, head]]) m.box(q, b - a, 0.06, u, a, -0.6, pane).box(0.07, b - a, 0.05, u, a, -0.55, trim).box(q, 0.07, 0.05, u, a + (b - a) * 0.6, -0.55, trim).box(q * 1.16, 0.12, 0.16, u, a - 0.12, -0.52, trim);
    if (!low) m.box(q, (sill - mid) * 0.66, 0.07, u, mid + (sill - mid) * 0.14, -0.6, trim).box(q * 0.62, (sill - mid) * 0.4, 0.05, u, mid + (sill - mid) * 0.27, -0.54, wall);
    if (n > 1 && i) m.box(step * 0.2, crown - g - 0.6, 0.2, u - step / 2, g + 0.4, -0.6, wall);
  }
  if (kind === "wide" && !low) side((s) => m.panel(Array.from({ length: 10 }, (_, i) => [0.36 * cos((i * PI) / 5), 0.36 * sin((i * PI) / 5)]), [], 0.08, x + s * open * 0.45, crown - 0.45, 0, trim));
}
/** A straight front: bays, strips and pinnacles between them, eave and battlements. */
function front(x, z, turn, bays, { top = H, ends = true, tops = true } = {}) {
  const l = bays.reduce((s, b) => s + b[1], 0);
  m.at(x, 0, z, turn, () => {
    let u = -l / 2;
    bays.forEach(([kind, w], i) => {
      bay(w, kind, u + w / 2, top);
      if (i || ends) { for (const s of [-0.34, 0.34]) m.box(0.22, top - 1.5, 0.2, u + s, 1.3, 0.04, trim); m.box(1.05, top - 1.5, 0.12, u, 1.3, 0.02, wall); if (tops && i) pinnacle(u, top + 0.1, -0.35, 1.12); }
      u += w;
    });
    eave(l, top); parapet(l, top + 0.12);
  });
}
const W = (w) => ["wide", w], N = (w) => ["slim", w], S = (w) => ["solid", w];
const block = (x0, z0, x1, z1, top) => m.box(x1 - x0 - 1.3, top - 0.4, z1 - z0 - 1.3, (x0 + x1) / 2, 0, (z0 + z1) / 2, inner).box(x1 - x0 - 0.7, 0.4, z1 - z0 - 0.7, (x0 + x1) / 2, top - 0.35, (z0 + z1) / 2, roof);

// Front range, 190 m long.
const B = -9.5, F = 7.5, P = 51.5, E = 95;
block(-E, B, E, F, H); block(-13.6, F - 2, 13.6, 18, H);
side((s) => {
  const flip = (a) => (s < 0 ? a : [...a].reverse());
  front(s * 78.1, F, 0, flip([S(5.4), W(7.1), W(7.1), W(7.1), W(7.1)]));
  front(s * 27.7, F, 0, flip([N(4.5), W(7.9), W(7.9), W(7.9)]));
  front(s * E, -1, (s * PI) / 2, [S(4.2), W(8.6), S(4.2)]);
  // Pavilion with a shallow prow: two equal faces meet on the axis of the tower.
  const wing = [[s * P - 9.7, F - 1], [s * P - 9.7, 13.9], [s * P, 18.2], [s * P + 9.7, 13.9], [s * P + 9.7, F - 1]], fold = Math.atan2(4.3, 9.7), l = Math.hypot(4.3, 9.7);
  m.slab(wing.map(([x, z]) => [s * P + (x - s * P) * 0.93, 7 + (z - 7) * 0.93]), [], 0, H - 0.4, inner).slab(wing.map(([x, z]) => [s * P + (x - s * P) * 0.97, 7 + (z - 7) * 0.96]), [], H - 0.35, 0.4, roof);
  for (const k of [-1, 1]) { front(s * P + k * 4.85, 16.05, k * fold, [W(l)]); front(s * P + k * 9.7, 10.7, (k * PI) / 2, [N(6.4)]); pinnacle(s * P + k * 9.3, H + 0.1, 13.6, 1.15); }
  pinnacle(s * P, H + 0.1, 17.4, 1.15);
  front(s * 13.6, 12.75, (s * PI) / 2, [S(5.2), S(5.3)]);
  kiosk(s * 10.3, H + 0.1, 14.7, 1.62, 2.5);
  for (const [x, z] of [[13, 17.4], [7.6, 17.4], [13, 12]]) pinnacle(s * x, H + 0.1, z, 1.1);
  for (const z of [4.4, -6.4]) { kiosk(s * 91.8, H + 0.1, z, 1.85, 3); }
  for (const [x, z] of [[94.4, 6.9], [88.6, 6.9], [94.4, 1.6], [94.4, -3.6], [94.4, -8.9], [88.6, -8.9]]) pinnacle(s * x, H + 0.1, z, 1.1);
});
front(0, 18, 0, [S(5.6), N(3.9), W(8.2), N(3.9), S(5.6)]);
m.box(6.4, 2.7, 0.4, 0, H + 0.2, 17.75, wall).box(5.4, 1.7, 0.1, 0, H + 0.7, 17.96, trim).jali(5, 1.4, 0, H + 0.85, 18.08, wall, 0.42, 0.09, 0.05); side((s) => pinnacle(s * 3.6, H + 0.1, 17.7, 1.1));
m.box(3.2, 3.4, 0.2, 0, 0.4, 18.02, trim).box(2.2, 3, 0.14, 0, 0.4, 18.12, dark).steps(9, 3, 0.16, 0.4, 0, 0, 18.1, base);
// Rear of the front range and the ranges around the two courts, all a storey lower.
front(53.7, B, PI, [S(4.6), ...Array(10).fill(W(7.87))], { tops: false }); front(-75.2, B, PI, [...Array(5).fill(W(7)), S(4.6)], { tops: false }); front(-30.3, B, PI, Array(5).fill(W(7.3)), { tops: false });
const range = (x0, z0, x1, z1, faces) => { block(x0, z0, x1, z1, LOW); const n = (l) => Array(Math.max(1, Math.round(l / 6.5))).fill(0).map((_, i, a) => W(l / a.length)); for (const f of faces) f === "n" ? front((x0 + x1) / 2, z0, PI, n(x1 - x0), { top: LOW }) : f === "s" ? front((x0 + x1) / 2, z1, 0, n(x1 - x0), { top: LOW }) : f === "w" ? front(x0, (z0 + z1) / 2, -PI / 2, n(z1 - z0), { top: LOW }) : front(x1, (z0 + z1) / 2, PI / 2, n(z1 - z0), { top: LOW }); };
range(-12, -40, 12, B, ["n", "w", "e"]); range(-55.5, -36, -48.5, B, ["w", "e"]); range(-55.5, -52, -10.5, -36, ["n", "s", "w", "e"]); range(11, -53, 52.5, -35, ["n", "s", "e", "w"]); range(58.5, -51, 80.5, -35, ["n", "s", "w", "e"]);
m.box(7, 8.5, 9, 55.5, 0, -43, wall).box(7.2, 0.3, 9.4, 55.5, 8.5, -43, roof);
for (const [x, z] of [[-50.4, -49.4], [-53, -38.4], [61.2, -48.4], [61.2, -37.6]]) kiosk(x, LOW + 0.1, z, 1.55, 2.4);
m.box(9, 3.1, 7, -4, LOW, -30, wall).box(9.6, 0.25, 7.6, -4, LOW + 3.1, -30, roof).box(5, 2.8, 5, 7, LOW, -21, wall).box(5.5, 0.25, 5.5, 7, LOW + 2.8, -21, roof);

/** Upper storey of a tower block: 1–3–1 arched lights a side, eave, battlements and paired pinnacles. */
function upper(w, d, h, y, groups) {
  m.box(w, h, d, 0, y, 0, wall).box(w - 0.4, 0.3, d - 0.4, 0, y + h - 0.05, 0, roof);
  for (const [t, l, z] of [[0, w, d / 2], [PI, w, d / 2], [PI / 2, d, w / 2], [-PI / 2, d, w / 2]]) m.at(0, y, z * 0, t, () => m.at(0, 0, z, 0, () => {
    for (const [x, a, k] of groups(l)) { m.panel(arch(a * 1.32, k * 0.6, a * 0.62, "pointed", 7), [], 0.07, x, h - k - 1.2, 0, trim).panel(arch(a, k * 0.58, a * 0.5, "pointed", 7), [], 0.06, x, h - k - 1.1, 0.05, dark); m.jali(a * 0.96, k * 0.62, x, h - k - 1.1, 0.12, trim, 0.4, 0.06, 0.03); }
    for (const x of [-l / 2 + 0.35, l / 2 - 0.35, -l * 0.27, l * 0.27]) m.box(0.5, h - 0.5, 0.14, x, 0, 0.04, trim);
    eave(l, h, 0.85); parapet(l, h + 0.12, 0, 1);
  }));
  for (const a of [-1, 1]) for (const b of [-1, 1]) { pinnacle((a * w) / 2 - a * 0.5, y + h + 0.1, (b * d) / 2 - b * 0.5, 1.2); pinnacle(a * w * 0.27, y + h + 0.1, (b * d) / 2 - b * 0.4, 0.95); pinnacle((a * w) / 2 - a * 0.4, y + h + 0.1, b * d * 0.27, 0.95); }
}
side((s) => m.at(s * P, 0, 0, 0, () => {
  // Measured on the drone picture (tmp/ref/ogh/aer2.jpg, fitted camera): 9.7 m square and 6.4 m high, dome tip near 37 m.
  upper(9.7, 9.7, 6.4, H, (l) => [[0, 2.1, 3.9], [-l * 0.36, 0.95, 3], [l * 0.36, 0.95, 3]]);
  drum(3.0, 5.0, H + 6.6, { win: 0.4 }); m.cyl(3.0, 3.0, 0.7, 0, H + 11.8, 0, wall, 8);
  m.at(0, H + 12.5, 0, 0, () => cupola(2.6, 0.1, 32, { rise: 1.34, neck: 0.95, tip: 0.8 }));
}));
m.at(0, 0, -0.5, 0, () => {
  upper(27, 19, 5.5, H, (l) => (l > 20 ? [[0, 1.6, 3.3], [-2.5, 1.35, 2.9], [2.5, 1.35, 2.9], [-9.4, 1.4, 2.9], [9.4, 1.4, 2.9]] : [[0, 1.6, 3.3], [-2.4, 1.35, 2.9], [2.4, 1.35, 2.9], [-7, 1.4, 2.9], [7, 1.4, 2.9]]));
  for (const a of [-1, 1]) for (const b of [-1, 1]) kiosk(a * 10.6, H + 5.6, b * 6.7, 1.95, 4.1);
});
// Stair hall against the back of the middle block, half of it under blue sheet, and the lean-to beside it.
m.box(13, 6.6, 7.4, -7.2, LOW, -13.6, wall).box(13.4, 0.2, 7.8, -7.2, LOW + 6.6, -13.6, roof).box(6.6, 0.16, 6.4, -10.4, LOW + 6.85, -13.8, mat(0x7f9db4, "smooth", 0.3, 0.45, 0.2)); 
// Central tower: square shaft with a great arched light on each side, balcony, octagon and dome.
const T = H + 5.5, C = T + 7.4;
m.box(9.9, 7.4, 9.9, 0, T, 0, wall);
m.ring(4, () => m.at(0, T, 4.95, 0, () => {
  m.panel(arch(5.5, 3.6, 2.2, "pointed", 12), [], 0.08, 0, 0.9, 0, trim).panel(arch(5, 3.6, 1.95, "pointed", 12), [], 0.06, 0, 0.95, 0.05, dark);
  side((s) => { m.box(0.5, 5.2, 0.14, s * 0.85, 0.9, 0.06, wall); rosette(m, 0.42, s * 2.5, 6.1, 0.06, trim, 8); m.box(0.95, 7.1, 0.2, s * 4.45, 0, 0.03, trim).box(0.22, 6.8, 0.14, s * 3.5, 0, 0.03, trim); });
  m.box(4.9, 0.45, 0.14, 0, 3.3, 0.06, wall); for (const x of [-1.7, 0, 1.7]) m.box(0.08, 4.8, 0.08, x, 0.9, 0.08, trim); for (const y of [1.9, 2.6, 4.4, 5.1]) m.box(4.6 - (y > 4.5 ? 1.2 : 0), 0.07, 0.07, 0, y, 0.08, trim);
  m.at(0, 0, 0, 0, () => eave(9.9, 7.4, 1.25)); m.rail(9.4, 1.05, 0, 7.55, 0.35, trim, 0.3, 2.4);
}));
m.box(11, 0.2, 11, 0, C, 0, roof);
for (const a of [-1, 1]) for (const b of [-1, 1]) m.at(a * 4.7, C, b * 4.7, 0, () => { m.box(1.5, 3.4, 1.5, 0, 0, 0, wall); m.ring(4, () => side((s) => m.panel(arch(0.34, 1.2, 0.28, "pointed", 4), [], 0.04, s * 0.32, 1.7, 0.75, dark))); m.turn([[1.0, 0], [1.5, -0.1], [1.5, 0.04], [0.8, 0.34]], shade, { seg: 4, y: 3.4, crisp: true }); m.cyl(0.72, 0.72, 0.3, 0, 3.7, 0, wall, 12).turn(dome(0.78, 1.0, 1.08, 8), shell, { seg: 16, y: 4.0 }).cyl(0.05, 0.02, 0.8, 0, 4.95, 0, shell, 6); });
drum(4.65, 5.0, C + 0.1, { win: 0.32, lattice: false, plinth: 0.34 });
m.cyl(4.62, 4.62, 1.1, 0, C + 5.25, 0, wall, 8).turn([[4.6, 0], [4.85, 0.1], [4.85, 0.24], [4.5, 0.3]], shade, { seg: 8, y: C + 6.3, crisp: true }); m.ring(8, () => m.ball(0.34, 0, C + 6.9, 4.62, shell, 1.3, 8), PI / 8);
m.at(0, C + 6.55, 0, 0, () => cupola(4.45, 0.2, 44, { rise: 1.2, neck: 0.68, tip: 0.72 }));
// Trees of the closed western court, seen over the roofs on the drone picture.
for (const [x, z, h, q] of [[-41, -17, 15, 4.4], [-35, -26, 17, 4.6], [-44, -28, 14, 4], [-29, -29, 17.5, 4.2], [-19, -20, 14, 3.8], [-30, -16, 13, 3.6]]) tree(m, x, z, h, q, x * -1);
for (const [x, z, h] of [[-24, -24.5, 19], [-20, -30.5, 18]]) { m.rod([x, 0, z], [x + 0.4, h - 1, z], 0.2, bark, 6, 0.13); fronds(m, x + 0.4, z, 3.2, 1.6, leafMid, 18, h - 1.6); fronds(m, x + 0.4, z, 2.4, 2.4, leafDark, 10, h - 1.4); }
await m.finish({ edge: 8.5, reach: 7, rays: 24 });
