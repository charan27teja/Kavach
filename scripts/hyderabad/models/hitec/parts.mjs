// Small helpers shared by the HITEC City models: square beams, block lettering and curtain walls.
import * as T from "three";

/** Square-cut beam from a to b. `out` is the direction its deeper side faces. */
export function beam(m, a, b, w, d, out, material) {
  const p = new T.Vector3(...a), q = new T.Vector3(...b), u = q.clone().sub(p), l = u.length();
  u.normalize();
  const n = new T.Vector3(...out).addScaledVector(u, -new T.Vector3(...out).dot(u)).normalize(), s = new T.Vector3().crossVectors(n, u);
  const g = new T.BoxGeometry(w, l, d).applyMatrix4(new T.Matrix4().makeBasis(s, u, n).setPosition(p.lerp(q, 0.5)));
  return m.add(g, material);
}

// Strokes on a grid 4 wide and 6 high. Only the letters in use.
const O = [[1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0]];
const GLYPHS = {
  A: [[[0, 0], [2, 6], [4, 0]], [[0.8, 2.2], [3.2, 2.2]]], B: [[[0, 0], [0, 6], [3, 6], [3.8, 5.2], [3.8, 4], [3, 3.2], [0, 3.2]], [[3, 3.2], [4, 2.3], [4, 0.9], [3, 0], [0, 0]]],
  C: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]], D: [[[0, 0], [0, 6], [2.6, 6], [4, 4.6], [4, 1.4], [2.6, 0], [0, 0]]],
  E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3.2, 3]]], G: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.8], [2.4, 2.8]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]], J: [[[3.4, 6], [3.4, 1], [2.5, 0], [1.1, 0], [0.2, 1]]], I: [[[2, 0], [2, 6]]], K: [[[0, 0], [0, 6]], [[4, 6], [0, 2.4]], [[1.3, 3.6], [4, 0]]], L: [[[0, 6], [0, 0], [3.8, 0]]],
  M: [[[0, 0], [0, 6]], [[0, 5.9], [2, 2.4]], [[2, 2.4], [4, 5.9]], [[4, 6], [4, 0]]], N: [[[0, 0], [0, 6]], [[0, 5.9], [4, 0.1]], [[4, 0], [4, 6]]], O: [O], P: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 3.8], [3, 2.8], [0, 2.8]]],
  R: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 3.9], [3, 3], [0, 3]], [[2.2, 3], [4, 0]]], S: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3.2], [3, 2.8], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]],
  T: [[[2, 0], [2, 6]], [[0, 6], [4, 6]]], U: [[[0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 6]]], V: [[[0, 6], [2, 0], [4, 6]]], W: [[[0, 6], [1, 0]], [[1, 0], [2, 4]], [[2, 4], [3, 0]], [[3, 0], [4, 6]]], Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]],
  "-": [[[0.6, 3], [3.4, 3]]],
};
/** Raised capitals on a face looking along +Z, centred on x with their feet at y. `down` stacks them vertically. */
export function letters(m, text, h, x, y, z, material, { bold = 0.17, depth = 0.12, down = false, step = 1 } = {}) {
  const s = h / 6, wide = 5.6 * s * step;
  [...text].forEach((c, i) => {
    const ox = down ? x - 2 * s : x + (i - (text.length - 1) / 2) * wide - 2 * s, oy = down ? y - i * h * 1.32 * step : y;
    for (const line of GLYPHS[c] ?? []) m.ribbon(line.map(([a, b]) => [a * s, b * s]), h * bold, depth, ox, oy, z, material);
  });
}

/** Glazed wall along X looking along +Z: a glass sheet, floor bands and mullions. */
export function curtain(m, w, h, { glass, frame, floors = 1, bay = 1.6, band = 0, bandMat = frame, bar = 0.08, y = 0, z = 0, transom = 0 }) {
  m.box(w, h, 0.06, 0, y, z, glass);
  const n = Math.max(1, Math.round(w / bay)), f = h / floors;
  m.row(n + 1, w / n, (x) => m.box(bar, h, 0.16, x, y, z + 0.06, frame));
  for (let i = 0; i <= floors; i++) m.box(w, band || bar, band ? 0.3 : 0.14, 0, Math.min(y + h - (band || bar), Math.max(y, y + i * f - (band || bar) / 2)), z + 0.07, bandMat);
  if (transom) for (let i = 0; i < floors; i++) m.box(w, bar * 0.8, 0.12, 0, y + (i + transom) * f, z + 0.06, frame);
}

/** Round the marked corners of a closed outline: [a, b, radius] becomes a short arc. */
export function fillet(ring, n = 5) {
  return ring.flatMap(([x, y, r], i) => {
    if (!r) return [[x, y]];
    const [p, q] = [ring.at(i - 1), ring[(i + 1) % ring.length]], cut = ([u, v]) => { const l = Math.hypot(u - x, v - y), t = Math.min(r, l * 0.49) / l; return [x + (u - x) * t, y + (v - y) * t]; }, [a, b] = [cut(p), cut(q)];
    return Array.from({ length: n + 1 }, (_, k) => { const t = k / n, s = 1 - t; return [s * s * a[0] + 2 * s * t * x + t * t * b[0], s * s * a[1] + 2 * s * t * y + t * t * b[1]]; });
  });
}

/** Move every side of a closed outline inwards by d. */
export function inset(ring, d) {
  const n = ring.length, area = ring.reduce((s, p, i) => s + p[0] * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * p[1], 0), way = area > 0 ? d : -d;
  const unit = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
  return ring.map((p, i) => {
    const u = unit(ring.at(i - 1), p), v = unit(p, ring[(i + 1) % n]), k = way / Math.max(0.35, 1 + u[0] * v[0] + u[1] * v[1]);
    return [p[0] - (u[1] + v[1]) * k, p[1] + (u[0] + v[0]) * k];
  });
}
/** Joints of a panelled face drawn in X-Y: a square grid, only where `solid(x, y)` holds. */
export function joints(m, [x0, x1, y0, y1], pitch, z, material, solid, w = 0.05) {
  const run = (lines, a, b, at, put) => {
    for (const c of lines) for (let t = a, from = null; t <= b + 0.01; t += 0.5) {
      const on = t < b && solid(...at(t + 0.25, c));
      if (on && from === null) from = t;
      if (!on && from !== null) { put(from, Math.min(t, b), c); from = null; }
    }
  };
  const list = (a, b) => Array.from({ length: Math.floor((b - a) / pitch - 0.01) }, (_, i) => a + (i + 1) * pitch);
  run(list(y0, y1), x0, x1, (t, c) => [t, c], (a, b, c) => m.box(b - a, w, 0.03, (a + b) / 2, c, z, material));
  run(list(x0, x1), y0, y1, (t, c) => [c, t], (a, b, c) => m.box(w, b - a, 0.03, c, a, z, material));
}
