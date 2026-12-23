// Telangana State Museum, Public Gardens, about 1930. A white two-storey block with a twin-kiosked front on each long side,
// curved ranges that enclose the court to the west, and a domed gate on the same axis. Plan from the mapped outlines:
// main block 41.7 m long, ranges 5 m deep, gate 20 m wide. Heights are scaled from photographs: string course 5.7 m,
// eaves 9.6 m, tower eaves 10.3 m, finials 18 m. The short ends of the block, the outer walls of the ranges and the
// upper floor of the north range were not seen and follow the parts that were. Front faces +Z, which is west on the map.
import { Model, PI, arch, cos, dark, dome, mat, sin } from "./kit.mjs";
import { finial } from "./deccan.mjs";
import * as T from "three";
const wall = mat(0xe9e6dd, "plaster", 0.34), trim = mat(0xf1eee6, "plaster", 0.22), worn = mat(0xbab6ab, "plaster", 0.8), dom = mat(0xd3cfc4, "plaster", 0.65), stone = mat(0x77746d, "ashlar", 0.5), tread = mat(0xa39f97, "granite", 0.4), roof = mat(0xaaa599, "concrete", 0.6),
  glass = mat(0x4b5558, "smooth", 0, 0.22, 0.25), bar = mat(0xc9c8c0, "smooth", 0.1, 0.6), wood = mat(0x4a3024, "smooth", 0.1, 0.6), rust = mat(0x6d3d30, "smooth", 0.2, 0.7), basalt = mat(0x3a3833, "granite", 0.5), bronze = mat(0x4d5148, "smooth", 0.2, 0.5, 0.4);
const m = new Model("museum"), P = 1.0, M = 5.7, side = (fn) => [-1, 1].forEach(fn);

/** Eave slab on small brackets, optionally with the leaf parapet above. Wall face at z = 0. */
function eave(l, y, out = 0.75, leaf = 0) {
  m.add(new T.BoxGeometry(l + out * 1.4, 0.11, out + 0.12).rotateX(0.16).translate(0, y, out / 2), worn); m.box(l + 0.1, 0.16, 0.16, 0, y - 0.62, 0.05, trim);
  m.corbels(l, 0.62, 0.5, out * 0.7, 0, y - 0.56, 0, trim, 0.13); if (leaf) { m.box(l + 0.1, 0.22, 0.3, 0, y + 0.08, -0.05, trim); m.merlons(l, 0.58, leaf, 0, y + 0.28, -0.05, worn, 0.2); }
}
/** Cusped or pointed window with fanlight, mullions and a small balustrade in the foot. */
function window(x, y, w, h, kind = "cusped", rails = 0.55) {
  const spring = h - w * 0.52, rise = w * 0.52, a = (k, d = 0) => arch(w * k, spring, rise + d, kind, 8).map(([u, v]) => [u + x, v + y]);
  m.panel(a(1), [], 0.05, 0, 0, 0.0, glass); m.ribbon(a(1.13, 0.1), 0.15, 0.15, 0, 0, 0, trim); m.ribbon(a(1.36, 0.24), 0.06, 0.07, 0, 0, 0, trim);
  m.box(w, 0.07, 0.07, x, y + spring, 0.05, bar); for (const u of [-0.25, 0, 0.25]) m.box(0.05, spring - rails, 0.06, x + u * w, y + rails, 0.05, bar); for (const t of [0.25, 0.5, 0.75]) m.rod([x, y + spring, 0.07], [x + w * 0.46 * cos(PI * t), y + spring + rise * 0.86 * sin(PI * t), 0.07], 0.025, bar, 4);
  if (rails) { m.box(w, rails, 0.03, x, y, 0.045, rust); m.box(w + 0.16, 0.1, 0.24, x, y + rails, 0.08, trim).box(w + 0.16, 0.08, 0.24, x, y, 0.08, trim); m.row(Math.round(w / 0.2), 0.2, (u) => m.box(0.08, rails, 0.08, x + u, y, 0.13, trim)); }
}
/** Oriel: a small cusped opening behind a balustrade, on corbels, under its own hood. */
function oriel(x, y, label = true) {
  m.at(x, y, 0, 0, () => {
    m.corbels(1.25, 0.6, 0.55, 0.62, 0, -0.62, 0, trim, 0.2); m.box(1.5, 0.12, 0.75, 0, -0.08, 0.36, trim); m.at(0, 0, 0.62, 0, () => { m.box(1.4, 0.07, 0.12, 0, 0.42, 0, trim); m.row(7, 0.19, (u) => m.box(0.08, 0.42, 0.08, u, 0.02, 0, trim)); });
    m.panel([[-0.62, 0], [0.62, 0], [0.62, 2.0], [-0.62, 2.0]], [arch(0.72, 1.05, 0.5, "cusped", 8).map(([a, b]) => [a, b + 0.3])], 0.12, 0, 0, 0.36, wall); m.box(1.1, 1.9, 0.02, 0, 0.05, 0.05, dark); side((s) => { m.box(0.1, 2.0, 0.36, s * 0.57, 0, 0.18, wall).cyl(0.06, 0.05, 1.6, s * 0.62, 0.35, 0.58, trim, 8); });
    m.add(new T.BoxGeometry(1.75, 0.1, 0.95).rotateX(0.16).translate(0, 2.05, 0.42), worn); m.box(1.45, 0.32, 0.5, 0, 2.1, 0.25, trim); if (label) { m.ribbon(arch(2.3, 2.15, 1.15, "cusped", 8), 0.13, 0.1, 0, 0, 0, trim); }
  });
}
/** Pilaster strips framing a bay of width w. */
const frame = (x, w, y, h) => side((s) => m.box(0.2, h, 0.07, x + (s * w) / 2, y, 0.03, trim));
/** Eight-sided kiosk, radius r at the columns. */
function kiosk(r, h, base = 0.9) {
  m.cyl(r * 1.22, r * 1.14, base, 0, 0, 0, trim, 8).cyl(r * 1.3, r * 1.3, 0.12, 0, base - 0.1, 0, worn, 8);
  const b = 2 * r * Math.tan(PI / 8); m.ring(8, () => { m.panel([[-b / 2, h * 0.58], ...arch(b * 0.74, h * 0.56, h * 0.2, "cusped", 8).slice(1, -1), [b / 2, h * 0.58], [b / 2, h], [-b / 2, h]], [], 0.18, 0, base, r - 0.16, wall); m.box(b * 0.8, 0.07, 0.1, 0, base + 0.45, r - 0.1, trim); });
  m.ring(8, () => m.cyl(r * 0.1, r * 0.085, h * 0.6, 0, base, r * 1.02, trim, 8), PI / 8); m.turn([[r * 1.03, 0], [r * 1.5, -0.12], [r * 1.52, 0], [r * 1.05, 0.3], [r * 1.02, 0.62], [r * 1.1, 0.66], [r * 1.1, 0.78], [r * 0.98, 0.8]], worn, { seg: 8, y: base + h, crisp: true });
  m.turn(dome(r * 0.98, r * 0.98, 1.05, 14), dom, { seg: 32, y: base + h + 0.78 }); const n = 16; m.ring(n, () => m.panel([[-0.14 * r, 0], [0.14 * r, 0], [0.12 * r, 0.16 * r], [0, 0.3 * r], [-0.12 * r, 0.16 * r]], [], 0.08, 0, base + h + 0.78, r * 0.98, trim)); finial(m, 0, base + h + 0.74 + r * 0.98, 0, r * 1.05, worn);
}
const mini = (x, y, z, k = 1) => m.at(x, y, z, 0, () => kiosk(0.5 * k, 1.0 * k, 0.45 * k));

// Main block, centred on its own axis. Wings lie between z = -6.9 and 4.6, the tower fronts reach 8.3 and -10.8.
const X = 1.85, H = 20.85, B0 = -6.9, B1 = 4.6, mid = (B0 + B1) / 2, deep = B1 - B0, EW = 9.6, ET = 10.3, S = 2.51, tw = 4.27, cw = 6.0;
m.at(X, 0, 0, 0, () => {
  m.box(2 * H + 0.2, P + 1.5, deep + 0.2, 0, -1.5, mid, stone).box(2 * H, EW - P, deep, 0, P, mid, wall).box(2 * H - 0.4, 0.14, deep - 0.4, 0, EW, mid, roof);
  for (const [face, turn, out, grand] of [[B1, 0, 3.7, false], [B0, PI, 3.9, true]]) m.at(0, 0, face, turn, () => {
    side((s) => {
      // Wing: four windows on each floor.
      m.at(s * (cw / 2 + tw + 2 * S + 0.02), 0, 0, 0, () => { m.row(4, S, (x) => { window(x, P + 0.05, 1.5, 3.0); window(x, M + 0.22, 1.4, 2.55); frame(x, S - 0.24, P, M - P - 0.6); frame(x, S - 0.24, M + 0.2, EW - M - 0.85); }); eave(4 * S, M, 0.7); eave(4 * S, EW, 0.8, 0.8); });
      // End pavilion under its own dome.
      const pw = H - cw / 2 - tw - 4 * S; m.at(s * (H - pw / 2), 0, 0, 0, () => {
        m.box(pw + 0.2, P + 1.5, 0.75, 0, -1.5, 0.3, stone).box(pw, ET - P - 0.3, 0.6, 0, P, 0.3, wall); m.at(0, 0, 0.6, 0, () => { oriel(0, P + 1.0); oriel(0, M + 0.95, false); frame(0, pw - 0.25, P, M - P - 0.6); frame(0, pw - 0.25, M + 0.2, ET - M - 1.1); eave(pw, M, 0.7); eave(pw, ET - 0.25, 0.8); });
        m.box(pw + 0.2, 0.5, pw + 0.2, 0, ET - 0.35, 0.6 - pw / 2, trim); m.at(0, ET + 0.1, 0.6 - pw / 2, 0, () => { const r = pw * 0.46; m.cyl(r * 1.06, r * 1.0, 0.75, 0, 0, 0, trim, 8); m.turn(dome(r, r * 0.95, 1.05, 16), dom, { seg: 36, y: 0.75 }); m.ring(18, () => m.panel([[-0.2, 0], [0.2, 0], [0.16, 0.25], [0, 0.45], [-0.16, 0.25]], [], 0.09, 0, 0.75, r, trim)); finial(m, 0, 0.7 + r * 0.95, 0, 1.5, worn); });
      });
      // Tower of the front, with oriels on its outer faces and an open kiosk on top.
      const tx = s * (cw / 2 + tw / 2); m.box(tw + 0.2, P + 1.5, out + 0.1, tx, -1.5, out / 2, stone).box(tw, ET - P, out + 1.2, tx, P, out / 2 - 0.6, wall).box(tw + 0.1, 0.4, tw + 0.1, tx, ET - 0.05, out - tw / 2, trim);
      m.at(tx, 0, out, 0, () => { oriel(0, P + 1.05); oriel(0, M + 1.0, false); frame(0, tw - 0.3, P, M - P - 0.6); frame(0, tw - 0.3, M + 0.2, ET - M - 0.9); eave(tw, M, 0.75); eave(tw, ET, 0.9); });
      m.at(s * (cw / 2 + tw), 0, out / 2, (s * PI) / 2, () => { oriel(0, P + 1.05); oriel(0, M + 1.0, false); eave(out, M, 0.75); eave(out, ET, 0.9); }); m.at(s * (cw / 2), 0, out - 0.4, (-s * PI) / 2, () => eave(0.8, ET, 0.7));
      m.at(tx, ET + 0.3, out - tw / 2, 0, () => kiosk(1.55, 2.6)); mini(s * (cw / 2 - 0.55), ET + 0.2, out - 1.7);
    });
    // Centre bay, set back a little between the towers.
    const f = out - 0.8, w = grand ? 4.1 : 2.9, sp = grand ? 5.0 : 2.7, ri = grand ? 2.0 : 1.5, back = -1.6, z0 = f - 0.55;
    m.box(cw + 0.2, P + 1.5, out + 1.4, 0, -1.5, (out - 1.6) / 2 + 0.15, stone);
    m.panel([[-cw / 2, P], ...arch(w, sp, ri, "cusped", 12).map(([a, b]) => [a, b + P]), [cw / 2, P], [cw / 2, ET], [-cw / 2, ET]], [], 0.55, 0, 0, z0, wall); m.ribbon(arch(w * 1.1, sp, ri * 1.08, "cusped", 12).map(([a, b]) => [a, b + P]), 0.16, 0.14, 0, 0, f, trim); m.ribbon(arch(w * 1.24, sp, ri * 1.2, "cusped", 12).map(([a, b]) => [a, b + P]), 0.08, 0.07, 0, 0, f, trim);
    m.box(cw, ET - P, 0.12, 0, P, back, wall).box(cw, 0.06, f - back, 0, P, (f + back) / 2, tread).box(cw, 0.2, z0 - back, 0, grand ? P + sp + ri + 0.5 : M - 0.3, (z0 + back) / 2, wall).box(cw, 0.14, f - back + 1, 0, ET, (f + back) / 2 - 0.5, roof);
    m.at(0, P, back + 0.06, 0, () => { m.panel(arch(2.1, 2.5, 1.05, "round", 8), [], 0.05, 0, 0, 0, wood); m.ribbon(arch(2.3, 2.5, 1.15, "round", 8), 0.16, 0.1, 0, 0, 0, trim); m.panel(arch(1.3, 2.3, 0.05, "flat", 3), [], 0.03, 0, 0, 0.05, dark); if (grand) { m.box(cw, 0.2, 1.5, 0, 4.0, 0.75, trim); m.at(0, 0, 1.45, 0, () => m.jali(cw, 0.85, 0, 4.2, 0, trim, 0.3, 0.06)); } });
    m.at(0, 0, f, 0, () => {
      if (grand) { m.box(1.5, 0.75, 0.07, 0, ET - 1.75, 0.03, trim).box(1.25, 0.52, 0.09, 0, ET - 1.63, 0.03, wall); frame(0, cw - 0.4, P, ET - P - 0.9); }
      else { window(0, M + 0.2, 1.75, 2.75); for (const s of [-1, 1]) window(s * 2.05, M + 0.2, 0.95, 2.35); eave(cw, M, 0.7); frame(0, cw - 0.4, P, M - P - 0.6); }
      eave(cw, ET - 0.1, 0.8, 0.85);
    });
    const n = grand ? 7 : 6; m.at(0, 0, f, 0, () => { for (let i = 0; i < n; i++) { const d = 0.8 + (n - i) * 0.34, k = (P * (i + 1)) / n; m.box(cw - 0.1 + (grand ? (n - i) * 0.32 : 0), 0.17, d, 0, k - 0.17, d / 2, tread); } if (!grand) { m.box(1.3, 0.05, 3.6, 0, 0.5, 1.9, mat(0xb06a4e, "smooth", 0.2)); } });
  });
  // Short ends.
  side((s) => m.at(s * H, 0, mid, (s * PI) / 2, () => { m.row(3, 2.9, (x) => { window(x, P + 0.05, 1.5, 3.0); window(x, M + 0.22, 1.4, 2.55); }); eave(deep, M, 0.7); eave(deep, EW, 0.8, 0.8); }));
});
// North annexe of the mapped outline and the curved garden wall beside the cannon yard.
m.box(5.4, 5.3, 10.8, -21.7, 0, -1.5, wall).box(5.6, 0.14, 11, -21.7, 5.3, -1.5, roof); m.walls([[-24.4, -6.9], [-19.1, -6.9], [-19.1, 3.9], [-24.4, 3.9]], (l) => l > 6 && (eave(l, 5.3, 0.6, 0.6), m.row(3, 3.2, (x) => window(x, 1, 1.4, 2.9, "pointed"))));
/** One- or two-storey curved range. inner and outer are matching point lists, the court side is inner. */
function range(inner, outer, h, two, open) {
  const ring = [...inner, ...[...outer].reverse()]; m.slab(ring, [], -1, h + 1, wall); m.slab(ring, [], h, 0.12, roof);
  const face = (a, b, court) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => {
    const n = Math.max(1, Math.round(l / 2.9)); m.box(l, 0.35, 0.12, 0, 0, 0.02, stone); eave(l, h, 0.6, 0.65); if (two) eave(l, h / 2 + 0.25, 0.55);
    m.row(n, l / n, (x) => { if (court) { if (open) { m.panel(arch(1.9, 1.9, 1.0, "pointed", 7).map(([u, v]) => [u + x, v + 0.3]), [], 0.04, 0, 0, 0, dark); m.ribbon(arch(2.1, 1.9, 1.12, "pointed", 7).map(([u, v]) => [u + x, v + 0.3]), 0.16, 0.13, 0, 0, 0, trim); } if (two) window(x, h / 2 + 0.45, 1.5, 1.9, "pointed", 0.35); } else m.ribbon(arch(1.9, 1.7, 0.9, "pointed", 7).map(([u, v]) => [u + x, v + 0.6]), 0.12, 0.08, 0, 0, 0, trim); m.box(0.24, h - 0.7, 0.08, x - l / n / 2, 0, 0.03, trim); });
  }); };
  return face;
}
const smooth = (p, k = 3) => new T.CatmullRomCurve3(p.map(([x, z]) => new T.Vector3(x, 0, z))).getPoints((p.length - 1) * k).map((v) => [v.x, v.z]);
{ // South range, mapped with both edges.
  const i = smooth([[14.7, 37.9], [23.6, 33.2], [32.4, 26.1], [37.9, 18.4], [43.0, 0.2], [43.6, -12.5]], 2), o = smooth([[16.1, 42.8], [26.2, 38.3], [36.4, 29.7], [42.6, 21.6], [48.5, 1.8], [48.9, -12.6]], 2), f = range(i, o, 7.4, true, true);
  for (let k = 1; k < i.length; k++) { f(i[k], i[k - 1], true); f(o[k - 1], o[k], false); } f(o.at(-1), i.at(-1), false);
  // North range: the strip beside the gate and the mapped wing, joined by the same curve.
  const a = smooth([[-5.6, 40.2], [-15.5, 36.6], [-25.4, 32.3], [-33.4, 22.5], [-36.2, 9.2], [-36.1, -13.7]], 2), b = smooth([[-5.9, 45.4], [-17, 42.2], [-27.6, 37.8], [-38.2, 25.5], [-42.6, 9.0], [-43.0, -13.8]], 2), g = range([...a], [...b], 7.4, true, true);
  for (let k = 1; k < a.length; k++) { g(a[k - 1], a[k], true); g(b[k], b[k - 1], false); } g(a.at(-1), b.at(-1), false);
  for (const [x, z] of [[40.5, 20], [46, -9.5], [29.7, 32], [-35.6, 24], [-39.6, -10.5], [-21.5, 37.4]]) mini(x, 7.5, z, 1.5);
  // Garden wall with blind arches, from the south pavilion towards the road.
  const w = smooth([[22.7, -5.6], [28.5, -6.6], [33.4, -9.6], [36.6, -14.2]], 2); for (let k = 1; k < w.length; k++) { const [p, q] = [w[k - 1], w[k]], l = Math.hypot(q[0] - p[0], q[1] - p[1]); m.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, PI - Math.atan2(q[1] - p[1], q[0] - p[0]), () => { m.box(l + 0.08, 5.1, 0.45, 0, -0.6, 0, wall).box(l + 0.1, 0.9, 0.55, 0, 0, 0, stone).box(l + 0.1, 0.14, 0.7, 0, 4.5, 0, worn); m.merlons(l, 0.58, 0.75, 0, 4.6, 0, worn, 0.2); m.ribbon(arch(l * 0.66, 2.0, 0.9, "cusped", 8).map(([u, v]) => [u, v + 1.0]), 0.12, 0.08, 0, 0, 0.22, trim); }); }
}
// Gate: pointed arch between two domed towers, with low links and eight-sided turrets.
m.at(4.5, 0, 41.2, 0, () => {
  const gh = 8.6, gt = 4.4, gw = 5.4, d = 7.4; side((s) => {
    const x = s * (gw / 2 + gt / 2); m.box(gt, gh + 1, d, x, -1, 0, wall).box(gt + 0.15, 0.4, d + 0.15, x, gh, 0, trim); for (const t of [0, PI]) m.at(x, 0, (t ? -1 : 1) * (d / 2), t, () => { eave(gt, gh, 0.95); m.box(gt, 0.14, 0.14, 0, 4.3, 0.03, trim); frame(0, gt - 0.3, 0.3, gh - 1.2);
      for (const [y, h] of [[0.9, 2.7], [5.0, 2.6]]) { m.panel(arch(1.7, h - 1.0, 1.0, "pointed", 8).map(([a, b]) => [a, b + y]), [], 0.04, 0, 0, 0, dark); m.ribbon(arch(1.95, h - 1.0, 1.15, "pointed", 8).map(([a, b]) => [a, b + y]), 0.18, 0.14, 0, 0, 0, trim); m.at(0, 0, 0.06, 0, () => m.jali(1.5, h - 0.75, 0, y + 0.05, 0, trim, 0.27, 0.07)); } m.box(2.1, 0.1, 0.35, 0, 4.9, 0.15, trim); m.row(8, 0.24, (u) => m.box(0.08, 0.5, 0.08, u, 4.35, 0.25, trim)); });
    m.at(s * (gw / 2 + gt), 0, 0, (s * PI) / 2, () => eave(d, gh, 0.95)); m.at(x, gh + 0.4, 0, 0, () => { m.cyl(2.05, 1.95, 0.7, 0, 0, 0, trim, 8); m.turn(dome(1.95, 1.9, 1.06, 18), dom, { seg: 40, y: 0.7 }); m.ring(20, () => m.panel([[-0.24, 0], [0.24, 0], [0.18, 0.3], [0, 0.52], [-0.18, 0.3]], [], 0.1, 0, 0.7, 1.95, trim)); finial(m, 0, 2.55, 0, 2.3, worn); });
    // Link and turret.
    const lx = s * (gw / 2 + gt + 1.5); m.box(3.2, 6.0, 4.6, lx, -1, 0.6, wall); for (const t of [0, PI]) m.at(lx, 0, t ? -1.7 : 2.9, t, () => { eave(3, 5.0, 0.6, 0.75); m.ribbon(arch(1.7, 1.9, 0.9, "pointed", 7).map(([a, b]) => [a, b + 0.5]), 0.12, 0.08, 0, 0, 0, trim); }); m.at(s * (gw / 2 + gt + 3.6), 0, 1.6, 0, () => { m.cyl(1.35, 1.3, 6.1, 0, -1, 0, wall, 8).cyl(1.75, 1.75, 0.14, 0, 5.0, 0, worn, 8); m.at(0, 5.1, 0, 0, () => kiosk(0.95, 1.5, 0.5)); });
  });
  for (const t of [0, PI]) m.at(0, 0, (t ? -1 : 1) * (d / 2 - 0.5), t, () => { m.panel([[-gw / 2, 0], ...arch(4.6, 2.9, 2.5, "pointed", 14), [gw / 2, 0], [gw / 2, gh - 0.9], [-gw / 2, gh - 0.9]], [], 0.45, 0, 0, -0.45, wall); m.ribbon(arch(4.95, 2.9, 2.75, "pointed", 14), 0.3, 0.13, 0, 0, 0, trim); eave(gw, gh - 0.9, 0.7, 0.8); side((s) => m.cyl(0.34, 0.34, 0.08, s * 2.1, 5.9, 0.04, trim, 16)); });
  m.box(gw, 0.2, d - 1.2, 0, gh - 1.4, 0, wall).box(gw, 0.05, d + 3, 0, 0, 0, tread); side((s) => { m.box(2.2, 3.2, 0.08, s * 2.2, 0, -1.4, bar, s * 1.2); });
});
// Court: paved axis, the open stone pavilion on its plinth, and the cannon row before the south-east wing.
m.box(4.6, 0.12, 27, 3.2, -0.02, 24.5, tread);
m.at(19.5, 0, 24, 0.12, () => { m.box(6.4, 0.9, 6.4, 0, -0.1, 0, tread).box(4.4, 0.3, 4.4, 0, 0.8, 0, basalt); for (const x of [-1.55, 1.55]) for (const z of [-1.55, 1.55]) { m.box(0.75, 0.9, 0.75, x, 1.1, z, basalt).turn([[0.3, 0], [0.42, 0.12], [0.22, 0.3], [0.42, 0.5], [0.24, 0.66], [0.46, 0.85], [0.3, 1.0], [0.3, 1.2], [0.62, 1.42], [0.62, 1.55]], basalt, { seg: 16, x, y: 2.0, z }); } m.box(5.0, 0.6, 0.8, 0, 3.55, -1.6, basalt).box(5.0, 0.6, 0.8, 0, 3.55, 1.6, basalt).box(0.8, 0.6, 5.0, -1.6, 3.55, 0, basalt).box(0.8, 0.6, 5.0, 1.6, 3.55, 0, basalt).box(5.6, 0.28, 5.6, 0, 4.15, 0, basalt).box(3.2, 0.35, 3.2, 0, 4.4, 0, basalt); });
for (let i = 0; i < 7; i++) m.at(13.2 + i * 1.75, 0, -9.0, PI + 0.1 * (i - 3), () => { m.box(0.8, 0.75, 1.0, 0, 0, 0, trim); m.rod([0, 0.95, -0.9], [0, 1.15, 1.2], 0.19, bronze, 10, 0.13); });
await m.finish({ edge: 4, reach: 7, rays: 28 });
