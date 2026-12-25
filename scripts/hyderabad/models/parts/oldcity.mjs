// Pieces shared by the Old City landmarks: measured arch profile, lotus petals, pierced screens and turned bands.
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Matrix4 } from "three";
import { PI, cos, hypot, max, min, sin, sqrt } from "../kit.mjs";

const box4 = (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Half of the Charminar great arch, measured on a square-on photograph as [share of half width, share of rise]. */
const SHAPE = [[1, 0], [0.99, 0.15], [0.96, 0.328], [0.9, 0.455], [0.805, 0.563], [0.69, 0.665], [0.555, 0.754], [0.41, 0.83], [0.27, 0.892], [0.13, 0.95], [0, 1]];
export function parch(w, spring, rise, fine = false) {
  const l = SHAPE.filter((_, i) => fine || i % 2 === 0).map(([a, b]) => [(-a * w) / 2, spring + b * rise]);
  return [[-w / 2, 0], ...l, ...l.slice(0, -1).reverse().map(([x, y]) => [-x, y]), [w / 2, 0]];
}
/** Half-round or segmental head. */
export function round(w, spring, rise = w / 2, n = 8) {
  const p = [[-w / 2, 0]];
  for (let i = 0; i <= n; i++) p.push([(-w / 2) * cos((i * PI) / n), spring + rise * sin((i * PI) / n)]);
  return [...p, [w / 2, 0]];
}
/** Scalloped head with n lobes. */
export function cusp(w, spring, rise, lobes = 7) {
  const p = [[-w / 2, 0]];
  for (let k = 0; k < lobes; k++) for (let i = 0; i < 4; i++) {
    const a = ((k + i / 4) * PI) / lobes, b = 1 + 0.12 * sin((i / 4) * PI) - 0.1;
    p.push([(-w / 2) * cos(a) * (i ? b : 0.9 + 0.1 * (k === 0)), spring + rise * sin(a) * b]);
  }
  return [...p, [w / 2, spring], [w / 2, 0]];
}
export const shift = (pts, x, y) => pts.map(([a, b]) => [a + x, b + y]);
/** Wall with openings that reach the ground (`doors`) and holes higher up. */
export function wall(m, x0, x1, H, doors, holes, depth, x, y, z, material) {
  return m.panel([[x0, 0], ...doors.flat(), [x1, 0], [x1, H], [x0, H]], holes, depth, x, y, z, material);
}
/** Vault lining: the space between an arch and the same arch grown by t. */
export function barrel(m, w, spring, rise, t, depth, x, y, z, material) {
  const a = parch(w, spring, rise, true), b = parch(w + 2 * t, spring, rise + t, true);
  return m.panel([...a, ...b.reverse()], [], depth, x, y, z, material);
}
/** Rectangular raised frame on a face. */
export function frame(m, w, h, x, y, z, t, d, material) {
  m.box(w, t, d, x, y, z, material).box(w, t, d, x, y + h - t, z, material);
  for (const s of [-1, 1]) m.box(t, h - 2 * t, d, x + (s * (w - t)) / 2, y + t, z, material);
  return m;
}
/** Twisted cord along a polyline on a face. */
export function rope(m, pts, r, step, x, y, z, material) {
  let left = step / 2;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], l = hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (; left < l; left += step) {
      const g = new BoxGeometry(step * 0.78, r * 2.1, r * 1.5);
      g.applyMatrix4(new Matrix4().makeRotationZ(t + 0.6)).translate(x + a[0] + ((b[0] - a[0]) * left) / l, y + a[1] + ((b[1] - a[1]) * left) / l, z);
      m.add(g, material);
    }
    left -= l;
  }
}
/** Hanging fringe of pointed scallops. */
export function fringe(m, length, step, h, depth, x, y, z, material) {
  const n = max(1, Math.round(length / step)), s = length / n, p = [[-length / 2, h], [length / 2, h]];
  for (let i = n - 1; i >= 0; i--) { const u = -length / 2 + i * s; for (const [a, b] of [[1, 0.42], [0.88, 0.2], [0.68, 0.12], [0.5, 0], [0.32, 0.12], [0.12, 0.2]]) p.push([u + a * s, b * h]); }
  p.push([-length / 2, h * 0.42]);
  return m.panel(p, [], depth, x, y, z, material);
}
/** Band pierced by a row of four-pointed stars. */
export function stars(m, length, h, n, r, depth, x, y, z, material) {
  const holes = [];
  m.row(n, length / n, (u) => holes.push(Array.from({ length: 8 }, (_, i) => { const k = i % 2 ? 0.42 : 1, a = (i * PI) / 4; return [u + r * k * cos(a), h / 2 + r * k * sin(a)]; })));
  return m.panel(box4(length, h), holes, depth, x, y, z, material);
}
const inside = ([x, y], p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
/** Pierced stone screen filling an outline. */
export function lattice(m, outline, x, y, z, material, { cell = 0.3, bar = 0.07, depth = 0.08, kind = "diamond" } = {}) {
  const X = outline.map((p) => p[0]), Y = outline.map((p) => p[1]), x0 = min(...X), x1 = max(...X), y0 = min(...Y), y1 = max(...Y), holes = [];
  const hex = kind === "hex", c = (x1 - x0) / max(1, Math.round((x1 - x0) / cell)), d = hex ? c * 0.866 : c / 2;
  const r = hex ? c / sqrt(3) - bar * 0.577 : c / 2 - bar * 0.7, sides = hex ? 6 : 4;
  for (let j = 0; j * d <= y1 - y0; j++) for (let i = -1; i * c <= x1 - x0; i++) {
    const u = x0 + (i + (j % 2 ? 1 : 0.5)) * c, v = y0 + (j + 0.5) * d;
    const hole = Array.from({ length: sides }, (_, k) => { const a = (k / sides) * 2 * PI + PI / 2; return [u + r * cos(a), v + r * sin(a)]; });
    if (hole.every((p) => inside([p[0] + Math.sign(p[0] - u) * bar * 0.5, p[1] + Math.sign(p[1] - v) * bar * 0.5], outline))) holes.push(hole);
  }
  return m.panel(outline, holes, depth, x, y, z, material);
}
/** Turned profile with n flat sides, one of them facing +Z. Radii are measured to the flats. */
export function prism(m, profile, n, material, y = 0) {
  m.at(0, 0, 0, PI / n, () => m.turn(profile.map(([r, h]) => [r / cos(PI / n), h]), material, { seg: n, crisp: true, y }));
}
/** Flared collar of overlapping lotus petals carrying a balcony. */
export function lotus(m, r0, r1, h, n, y, material, { curl = 0.1, bulge = 0.05, rows = 5, seg = n * 2 } = {}) {
  const R = (t) => r0 + (r1 - r0) * (1 - cos((t * PI) / 2)), H = (t) => h * sin((t * PI) / 2);
  m.turn(Array.from({ length: 6 }, (_, i) => [R(i / 5), H(i / 5)]), material, { seg, y });
  const pos = [], idx = [], K = 4;
  for (let k = 0; k < n; k++) for (let j = 0; j <= rows; j++) {
    const t = (j / rows) * 0.97, w = (PI / n) * 0.96 * (t < 0.55 ? 1 : sqrt(max(0.004, 1 - ((t - 0.55) / 0.43) ** 2)));
    for (let i = 0; i <= K; i++) {
      const s = (2 * i) / K - 1, a = (k * 2 * PI) / n + s * w, r = R(t) + 0.02 + bulge * (1 - s * s) + curl * max(0, (t - 0.55) / 0.42) ** 2;
      pos.push(sin(a) * r, y + H(t), cos(a) * r);
      if (i < K && j < rows) { const b = (k * (rows + 1) + j) * (K + 1) + i; idx.push(b, b + 1, b + K + 1, b + K + 1, b + 1, b + K + 2); }
    }
  }
  const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  m.add(g, material);
}
/** Ring of small round studs. */
export function studs(m, r, n, y, s, material) { m.ring(n, () => m.box(s, s, s * 0.8, 0, y - s / 2, r, material)); }
/** One arcaded storey of a tower with n flat sides. */
export function storey(m, r, h, n, y, body, back, { w = 0.6, sill = 0.1, spring = 0.36, rise = 0.3, core = r * 0.72, depth = 0.24, bud = true, per = 1, head = parch } = {}) {
  const bay = 2 * r * Math.tan(PI / n), step = bay / per;
  m.ring(n, () => {
    const holes = [];
    m.row(per, step, (u) => holes.push(shift(head(step * w, h * spring, h * rise), u, h * sill)));
    m.panel(box4(bay, h), holes, depth, 0, y, r - depth, body);
    if (bud) m.row(per, step, (u) => m.box(0.1, 0.24, 0.07, u, y + h * (sill + spring + rise) + 0.04, r, body, 0).box(0.17, 0.12, 0.07, u, y + h * (sill + spring + rise) + 0.12, r, body));
  });
  m.cyl(core, core, h, 0, y, 0, back, 20, true);
  prism(m, [[core, h * sill * 0.9], [r - 0.05, h * sill * 0.9]], n, body, y);
  prism(m, [[r - 0.02, h], [core * 0.5, h + 0.02]], n, body, y);
}
/** Classical urn on a pedestal. */
export function urn(m, s, x, y, z, material) {
  m.box(s * 0.8, s * 1.1, s * 0.8, x, y, z, material);
  m.turn([[s * 0.3, 0], [s * 0.12, s * 0.15], [s * 0.14, s * 0.3], [s * 0.4, s * 0.5], [s * 0.44, s * 0.85], [s * 0.36, s * 0.95], [s * 0.55, s * 1.08], [s * 0.4, s * 1.1], [0.01, s]], material, { seg: 14, x, y: y + s * 1.1, z });
}
/** Open balustrade along X: plain square rails and slim balusters. */
export function balustrade(m, length, h, x, y, z, material, step = 0.36, post = 3.4) {
  m.box(length, h * 0.16, 0.3, x, y + h * 0.84, z, material).box(length, h * 0.16, 0.28, x, y, z, material);
  const n = max(1, Math.round(length / step)), k = max(1, Math.round(length / post));
  m.row(n, length / n, (u) => m.box(0.15, h * 0.68, 0.15, x + u, y + h * 0.16, z, material));
  for (let i = 0; i <= k; i++) m.box(0.4, h * 1.08, 0.4, x - length / 2 + (i * length) / k, y, z, material);
}
