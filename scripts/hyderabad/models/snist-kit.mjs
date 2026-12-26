// Shared by the Sreenidhi Institute (SNIST) campus models. Plan coordinates are metres east and south of 78.6666, 17.4555,
// measured from the OpenStreetMap outlines. Each model stands at one of these places, turned with the campus grid.
import { Model, mat } from "./kit.mjs";
export const TURN = -0.1415;
export const PLACE = { library: [22, -118], vaughn: [110, 20], north: [-141, -166], sheds: [140, -212], canteen: [-5.4, 143], admin: [-8, 27], west: [-56.7, -54.5], east: [58.4, -34.8], core: [-1.8, 19.1], site: [-49, -128], hall: [-63.5, 7.1], huts: [70, -128], parking: [-78, 158], strip: [-160, -190.5] };
/** From the campus grid (metres east and south along the blocks) to metres east and south on the map, and back. */
export const plan = (u, v) => [u * Math.cos(TURN) + v * Math.sin(TURN), v * Math.cos(TURN) - u * Math.sin(TURN) - 2];
export const grid = (x, z) => [x * Math.cos(TURN) - (z + 2) * Math.sin(TURN), x * Math.sin(TURN) + (z + 2) * Math.cos(TURN)];
/** Plan points turned into the frame of the model standing at `name`. */
export const local = (name, pts, turn = TURN) => pts.map(([x, z]) => { const [a, b] = PLACE[name], c = Math.cos(turn), s = Math.sin(turn), u = x - a, v = z - b; return [u * c - v * s, u * s + v * c]; });
export { Model, mat };
import * as T from "three";
import { seeded, steel } from "./kit.mjs";
import { beam } from "./hitec/parts.mjs";
export { beam, curtain, fillet, inset, letters } from "./hitec/parts.mjs";
export { steel };
export const white = mat(0xf0eee6, "plaster", 0.16), cream = mat(0xe9dda2, "plaster", 0.16), pane = mat(0x39424c, "smooth", 0, 0.16, 0.4), shade = mat(0x23262a, "smooth", 0, 0.8), roof = mat(0xc6c0b3, "concrete", 0.6),
  panelBlue = mat(0x2f5f9e, "smooth", 0, 0.2, 0.35), seam = mat(0xb9cbe0, "smooth", 0, 0.4, 0.3), black = mat(0x1c1d1f, "smooth", 0, 0.55), leaf = mat(0x5b7a3b, "grass", 0.2), leafDark = mat(0x4a6833, "grass", 0.25), leafMid = mat(0x527136, "grass", 0.2), leafLight = mat(0x7a9447, "grass", 0.2), bark = mat(0x6a5743, "dirt", 0.3),
  grass = mat(0x6a7840, "grass", 0.35), soil = mat(0xb08a62, "dirt", 0.35), slabs = mat(0xc4bdae, "paving", 0.25), kerbYellow = mat(0xe3b53a, "smooth", 0.05, 0.6), kerbBlack = mat(0x26272a, "smooth", 0.05, 0.6), asphalt = mat(0x8e8a84, "concrete", 0.4);
/** Rows of solar panels facing south, lying a little above a roof at height y. */
export function solar(m, x0, z0, x1, z1, y, deep = 1.95) {
  const n = Math.max(1, Math.floor((z1 - z0) / (deep + 0.12))), step = (z1 - z0) / n, across = Math.max(1, Math.round((x1 - x0) / 1.05)), out = [0, 0.985, 0.174];
  for (let i = 0; i < n; i++) {
    const z = z0 + (i + 0.5) * step, up = y + 0.55;
    beam(m, [x0, up, z], [x1, up, z], deep, 0.06, out, panelBlue);
    for (let k = 0; k <= across; k++) { const x = x0 + ((x1 - x0) * k) / across; m.at(x, up + 0.035, z, 0, () => beam(m, [0, 0.17, -deep / 2], [0, -0.17, deep / 2], 0.05, 0.03, [0, 1, 0], seam)); }
    for (const s of [-0.5, 0, 0.5]) beam(m, [x0, up + 0.04 - s * 0.34, z + s * deep], [x1, up + 0.04 - s * 0.34, z + s * deep], 0.05, 0.03, out, seam);
    for (const x of [x0 + 0.3, (x0 + x1) / 2, x1 - 0.3]) m.box(0.08, 0.55, 0.08, x, y, z, steel);
  }
}
/** Rounded clump of leaves with an uneven outline. */
export function clump(m, r, x, y, z, material, seed = 1, flat = 0.8, detail = 1) {
  const g = new T.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = [p.getX(i), p.getY(i), p.getZ(i)], k = 0.78 + 0.4 * seeded(seed + Math.round(a[0] * 40 / r) * 3 + Math.round(a[1] * 40 / r) * 7 + Math.round(a[2] * 40 / r) * 13); p.setXYZ(i, a[0] * k, a[1] * k * flat, a[2] * k); }
  // Round shading hides the coarse facets.
  g.setAttribute("normal", new T.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => new T.Vector3().fromBufferAttribute(p, i).normalize().toArray()).flat(), 3)); return m.add(g.translate(x, y, z), material);
}
/** Leaf sprays scattered over a ball of foliage. Each is one bent card seen from both sides and lit from outside. */
function sprays(m, r, x, y, z, flat, count, size, tones, seed) {
  const buckets = tones.map(() => ({ p: [], n: [] })), v = (k) => seeded(seed * 3.1 + k);
  for (let i = 0; i < count; i++) {
    const h = 1 - (1.72 * (i + 0.5)) / count, a = i * 2.39996 + v(i) * 0.7, q = Math.sqrt(Math.max(0, 1 - h * h)), out = new T.Vector3(q * Math.cos(a), h, q * Math.sin(a)), d = r * (0.86 + 0.26 * v(i + 500));
    const c = new T.Vector3(x + out.x * d, y + out.y * d * flat, z + out.z * d), along = new T.Vector3(v(i + 900) - 0.5, v(i + 1300) - 0.62, v(i + 1700) - 0.5).normalize(), side = new T.Vector3().crossVectors(out, along).normalize(), dir = new T.Vector3().crossVectors(side, out).addScaledVector(out, 0.5 * v(i + 2100) - 0.1).normalize(), w = size * (0.7 + 0.6 * v(i + 2500)), l = w * 1.75;
    const at = (s, t, up) => c.clone().addScaledVector(side, s * w * 0.5).addScaledVector(dir, t * l * 0.5).addScaledVector(out, up * w).toArray(), P = [at(0, -1, 0), at(1, -0.1, 0.14), at(0, 1, -0.12), at(-1, -0.1, 0.14)], k = buckets[Math.floor(v(i + 2900) * tones.length)], n = [out.x, out.y * 0.8 + 0.3, out.z];
    for (const j of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { k.p.push(...P[j]); k.n.push(...n); }
  }
  buckets.forEach((k, i) => k.p.length && m.add(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(k.p, 3)).setAttribute("normal", new T.Float32BufferAttribute(k.n, 3)), tones[i]));
}
/** Broad campus tree: h is the full height, r the spread. */
export function tree(m, x, z, h, r, seed = 1, y = 0) {
  const s = (k) => seeded(seed * 9.7 + k), light = s(1) > 0.6, tones = light ? [leaf, leafMid, leaf] : [leafMid, leafDark, leafMid];
  m.cyl(0.22 + h * 0.012, 0.13, h * 0.55, x, y - 0.4, z, bark, 6);
  const crown = [[0, h - r * 0.62, 0, r * 0.76, 0.78]]; for (let i = 0; i < 5; i++) { const a = i * 1.257 + s(2) * 6, d = r * (0.42 + 0.16 * s(3 + i)); crown.push([Math.cos(a) * d, h - r * (0.95 + 0.25 * s(15 + i)), Math.sin(a) * d, r * (0.5 + 0.12 * s(9 + i)), 0.72]); }
  crown.forEach(([a, b, c, q, f], i) => { clump(m, q * 0.86, x + a, y + b, z + c, leafDark, seed + i, f); if (i < 3) m.rod([x, y + h * 0.3, z], [x + a * 0.8, y + b, z + c * 0.8], 0.09, bark, 5); sprays(m, q, x + a, y + b, z + c, f, Math.round((i ? 58 : 105) * Math.min(1.35, Math.max(0.6, r / 4.4))), Math.max(0.42, r * 0.145), tones, seed * 7 + i); });
}
/** Clipped round bush and clipped hedge along a line of points. */
export const bush = (m, x, z, r, material = leafDark, seed = 1, y = 0, tall = 0.95) => clump(m, r, x, y + r * 0.7 * Math.max(1, tall), z, material, seed, tall, r > 0.9 ? 2 : 1);
/** Low rosette of arching fronds, as the young palms and agaves on the lawns. */
export function rosette(m, x, z, r, h, material, n = 14, y = 0) {
  for (let i = 0; i < n; i++) { const a = (i * 6.283) / n + (i % 2) * 0.2, k = i % 2 ? 1 : 0.72, c = Math.cos(a), s = Math.sin(a), p = [[0.1, 0.3], [0.45, 0.95], [0.8, 0.95], [1, i % 2 ? 0.45 : 0.8]].map(([d, u]) => [x + c * r * k * d, y + h * u, z + s * r * k * d]); for (let j = 0; j < 3; j++) beam(m, p[j], p[j + 1], r * [0.13, 0.17, 0.1][j], 0.03, [0, 1, 0], material); }
}
export function hedge(m, pts, w, h, material, y = 0) {
  for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 0.05) m.box(l + w * 0.6, h, w, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, material, -Math.atan2(b[1] - a[1], b[0] - a[0])); }
}
/** Painted kerb in alternating blocks along a line of points. */
export function kerb(m, pts, a = kerbYellow, b = kerbBlack, step = 1, w = 0.18, h = 0.2, y = 0) {
  let k = 0;
  for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = [pts[i], pts[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / step)), t = -Math.atan2(q[1] - p[1], q[0] - p[0]); for (let j = 0; j < n; j++) { const f = (j + 0.5) / n; m.box(l / n, h, w, p[0] + (q[0] - p[0]) * f, y, p[1] + (q[1] - p[1]) * f, k++ % 2 ? a : b, t); } }
}
/** Strip of ground of width w along a line of points. */
export function strip(m, pts, w, h, material, y = 0) {
  const side = (k) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (k * (b[1] - a[1]) * w) / 2 / l, p[1] + (k * (b[0] - a[0]) * w) / 2 / l]; });
  m.slab([...side(1), ...side(-1).reverse()], [], y, h, material);
}
export const ark = (cx, cz, r, a, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [cx + r * Math.cos(t), cz + r * Math.sin(t)]; });
export const water = (m, x, y, z, r = 0.95, h = 1.7) => m.cyl(r, r, h * 0.8, x, y, z, black, 14).cyl(r, r * 0.35, h * 0.2, x, y + h * 0.8, z, black, 14);
/** Corner points of a plan rectangle. */
export const quad = (a, b, c, d) => [[a, d], [c, d], [c, b], [a, b]];
/** Flat-roofed volume with a parapet: `ring` is the plan, h the top of the parapet. */
export function mass(m, ring, h, wall, { up = 0.85, thick = 0.28, top = roof, foot = -1.2, cope = wall } = {}) {
  m.slab(ring, [], foot, h - up - foot - 0.1, wall).slab(ring, [], h - up - 0.1, 0.1, top);
  m.walls(ring, (l) => m.box(l + 0.02, up + 0.16, thick, 0, h - up - 0.14, 0.012 - thick / 2, wall).box(l + 0.1, 0.1, thick + 0.12, 0, h, -thick / 2, cope));
}
/** Window with frame, bars and sill on the face z = 0, sill at y. */
export function win(m, x, y, w, h, { frame = white, glass = pane, bars = 1, cross = 0, sill = 0.25, hood = 0, z = 0 } = {}) {
  m.box(w + 0.16, h + 0.16, 0.08, x, y - 0.08, z + 0.02, frame).box(w, h, 0.06, x, y, z + 0.05, glass);
  for (let i = 1; i <= bars; i++) m.box(0.05, h, 0.05, x - w / 2 + (i * w) / (bars + 1), y, z + 0.08, frame);
  if (cross) m.box(w, 0.05, 0.05, x, y + h * cross, z + 0.08, frame);
  if (sill) m.box(w + 0.3, 0.08, sill, x, y - 0.12, z + sill / 2, frame);
  if (hood) m.box(w + 0.4, 0.09, hood, x, y + h + 0.1, z + hood / 2, frame);
}
const O = [[1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0]];
const STROKES = { V: [[[0, 6], [2, 0], [4, 6]]], A: [[[0, 0], [2, 6], [4, 0]], [[0.8, 2.2], [3.2, 2.2]]], B: [[[0, 0], [0, 6], [3, 6], [3.8, 5], [3, 3.2], [0, 3.2]], [[3, 3.2], [4, 1.8], [3, 0], [0, 0]]], C: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]], D: [[[0, 0], [0, 6], [2.6, 6], [4, 4.6], [4, 1.4], [2.6, 0], [0, 0]]], E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3.1], [3.2, 3.1]]], F: [[[4, 6], [0, 6], [0, 0]], [[0, 3.1], [3.2, 3.1]]], G: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.8], [2.4, 2.8]]], H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]], I: [[[2, 0], [2, 6]]], L: [[[0, 6], [0, 0], [4, 0]]], M: [[[0, 0], [0, 6]], [[0, 6], [2, 2.6], [4, 6]], [[4, 6], [4, 0]]], N: [[[0, 0], [0, 6]], [[0, 6], [4, 0]], [[4, 0], [4, 6]]], O: [O], P: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 3.8], [3, 2.9], [0, 2.9]]], R: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 3.8], [3, 2.9], [0, 2.9]], [[2, 2.9], [4, 0]]], S: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3.2], [3, 2.8], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]], T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]], U: [[[0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 6]]], Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]] };
/** Line of raised capitals, h high, centred on x and standing on y. */
export function say(m, text, h, x, y, z, material, bold = 0.16) { const s = h / 6, w = 5.5 * s; [...text].forEach((c, i) => { for (const l of STROKES[c] ?? []) m.ribbon(l.map(([a, b]) => [a * s, b * s]), h * bold, 0.05, x + (i - (text.length - 1) / 2) * w - 2 * s, y, z, material); }); }
/** Pitched sheet roof over a rectangle: a to c along X, b to d along Z, ridge along the longer side. */
export function gable(m, a, b, c, d, eave, rise, sheet, end, out = 0.7) {
  const long = d - b > c - a, w = (long ? c - a : d - b) + 2 * out, l = (long ? d - b : c - a) + 1.2;
  m.at((a + c) / 2, eave, (b + d) / 2, long ? 0 : Math.PI / 2, () => {
    m.panel([[-w / 2, -out * 2 * rise / w], [0, rise], [w / 2, -out * 2 * rise / w], [w / 2, 0.12 - out * 2 * rise / w], [0, rise + 0.14], [-w / 2, 0.12 - out * 2 * rise / w]], [], l, 0, 0, -l / 2, sheet);
    m.panel([[-w / 2 + out, 0], [w / 2 - out, 0], [0, rise - out * 2 * rise / w]], [], l - 1.4, 0, 0, -l / 2 + 0.7, end);
    const n = Math.round(l / 1.4), t = Math.atan2(rise + (out * 2 * rise) / w, w / 2); for (const s of [-1, 1]) m.row(n, l / n, (z) => m.at((s * w) / 4, rise / 2 - (out * rise) / w + 0.15, z, 0, () => beam(m, [(-s * w) / 4, (Math.tan(t) * w) / 4, 0], [(s * w) / 4, (-Math.tan(t) * w) / 4, 0], 0.09, 0.05, [0, 1, 0], sheet)));
  });
}

const coach = { body: mat(0xe8b024, "smooth", 0.08, 0.4, 0.1), top: mat(0xe9c65a, "smooth", 0.15, 0.5), patch: mat(0xeeeadc, "smooth", 0.15, 0.5), stripe: mat(0x3a2f22, "smooth", 0, 0.5), navy: mat(0x26386e, "smooth", 0, 0.3), text: mat(0xf2f3f5, "smooth", 0, 0.4), glass: mat(0x2b333b, "smooth", 0, 0.12, 0.45), lamp: mat(0xf4f1e4, "smooth", 0, 0.3), red: mat(0xa8322a, "smooth", 0, 0.4) };
/** Yellow college bus, 10.4 m long, in the livery photographed on the campus. Its front points south at turn 0. */
export function bus(m, x, y, z, turn = 0) {
  const { body, top, patch, stripe, navy, text, glass, lamp, red } = coach;
  m.at(x, y, z, turn, () => {
    m.box(2.45, 2.45, 10.4, 0, 0.5, 0, body).box(2.3, 0.16, 10, 0, 2.95, 0, top).box(1.5, 0.1, 2.6, 0, 3.11, 1.6, patch).box(1.2, 0.1, 1.2, 0, 3.11, -2.6, patch).box(2.3, 0.2, 10.2, 0, 0.34, 0, black);
    for (const s of [-1, 1]) { m.box(0.05, 0.85, 8.9, s * 1.225, 1.72, -0.25, glass); m.row(8, 1.2, (k) => m.box(0.07, 0.9, 0.09, s * 1.23, 1.7, k - 0.3, body)); for (const k of [-3.1, 3]) m.add(new T.CylinderGeometry(0.5, 0.5, 0.3, 14).rotateZ(Math.PI / 2).translate(s * 1.1, 0.5, k), black); m.box(0.3, 0.42, 0.08, s * 1.42, 1.9, 5.25, black); m.box(0.03, 0.05, 10.2, s * 1.23, 1.56, 0, red); m.at(s * 1.235, 0, 0, (s * Math.PI) / 2, () => { say(m, "SREENIDHI INSTITUTE", 0.2, 0, 1.24, 0, stripe, 0.22); say(m, "OF SCIENCE AND TECHNOLOGY", 0.14, 0, 1.03, 0, stripe, 0.22); }); }
    m.box(2.2, 1.05, 0.06, 0, 1.55, 5.2, glass).box(2.2, 0.42, 0.07, 0, 2.6, 5.2, navy).box(1.6, 0.12, 0.05, 0, 1.12, 5.21, shade).box(1.6, 0.05, 0.05, 0, 0.98, 5.21, steel); m.box(2.2, 0.75, 0.06, 0, 1.75, -5.2, glass).box(2.5, 0.22, 0.2, 0, 0.42, 5.2, steel).box(2.5, 0.22, 0.2, 0, 0.42, -5.2, steel); for (const s of [-0.9, 0.9]) m.box(0.34, 0.24, 0.06, s, 0.85, 5.2, lamp).box(0.24, 0.3, 0.06, s, 0.9, -5.2, red);
    say(m, "SNIST", 0.28, 0, 2.67, 5.24, text, 0.2);
  });
}
