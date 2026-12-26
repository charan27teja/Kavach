// Osman Sagar (Gandipet), masonry dam on the Musi, finished in 1920: the wall with its fifteen flood sluices, and the straight wall
// north of it with the valve tower. Origin: the lake, 26 m upstream of the sluice wall, so y = 0 is the water on the map (542.5 m).
// Mapped: the line, turn and length of both walls (road and shore in OpenStreetMap). Published: 15 gates, full level 545.6 m (y = 3.1).
// From photos: tall plain face with a moulding under the parapet, a steeper battered foot with low round arches, the stilling basin
// with its weir and side walls, blue gate boxes in a slot between two rail walls, the travelling crane, the valve tower with kiosk and stair.
// Worked out from the proportions of a photo, so about a tenth uncertain: 6.2 m from gate to gate, 2.7 m wide arches, 17 m of height.
// Estimated: where the fifteen gates sit along the wall, the place of the tower (from two roofs seen by satellite on the wall, some metres either way), the huts, everything under water.
import * as T from "three";
import { Model, PI, abs, arch, cos, mat, mix, seeded, sin } from "./kit.mjs";
const stone = mat(0xe2d5bd, "ashlar", 0.25), foot = mat(0xdaccb1, "ashlar", 0.35), dressed = mat(0xece2cd, "stucco", 0.3), voussoir = [mat(0xf3ebda, "stucco", 0.2), mat(0xe8dcc5, "stucco", 0.25)], stain = mat(0xcfc0a4, "ashlar", 0.5),
  vault = mat(0xa88b69, "ashlar", 0.7), road = mat(0xbac3cd, "asphalt", 0.1), line = mat(0xeceee9, "smooth", 0, 0.7), blue = mat(0x96c8e4, "smooth", 0.1, 0.5, 0.05), deep = mat(0x6fa9cc, "smooth", 0.1, 0.5, 0.1), sky = mat(0xbcdcec, "smooth", 0.1, 0.5, 0.1),
  iron = mat(0x4a4f55, "smooth", 0.2, 0.5, 0.5), concrete = mat(0xc9c6bc, "concrete", 0.4), cream = mat(0xe9d8c6, "plaster", 0.35), water = mat(0x7fc4ec, "smooth", 0, 0.12), white = mat(0xf2f1ea, "smooth", 0, 0.6), shut = mat(0x4f6f84, "smooth", 0.4, 0.6, 0.3);
const m = new Model("osmansagar"), LAKE = 26, ROAD = 4.7, N = 15, P = 6.2, W = 2.7, HALF = 79.2, BREAK = -6, SOLE = -12, CROWN = -6.35, SPRING = CROWN - W / 2, POOL = -10.9;

const tris = (list, m0) => { const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(list.flat(), 3)); g.computeVertexNormals(); m.add(g, m0); };
const quad = (a, b, c, d, m0) => tris([a, b, c, a, c, d], m0); // seen from the side where a, b, c, d run anticlockwise
/** A plate drawn in x and y whose front leans with the height: z = lean(y) + proud. */
const plate = (pts, lean, m0, { thick = 0, proud = 0, holes = [] } = {}) => {
  const s = new T.Shape(pts.map((p) => new T.Vector2(...p))); s.holes = holes.map((h) => new T.Path(h.map((p) => new T.Vector2(...p))));
  const raw = thick ? new T.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }) : new T.ShapeGeometry(s), g = raw.index ? raw.toNonIndexed() : raw, p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - thick + proud + lean(p.getY(i)));
  g.deleteAttribute("uv"); g.computeVertexNormals(); m.add(g, m0);
};
/** Box or pipe along x cut into short lengths, so the tessellation stays even. */
const CUT = 2.9, run = (l, h, d, x, y, z, m0) => m.add(new T.BoxGeometry(l, h, d, Math.ceil(l / CUT), Math.ceil(h / CUT), Math.ceil(d / CUT)).translate(x, y + h / 2, z), m0);
const pipe = (x0, x1, y, z, r, m0) => m.add(new T.CylinderGeometry(r, r, abs(x1 - x0), 4, Math.ceil(abs(x1 - x0) / CUT), true).rotateZ(PI / 2).translate((x0 + x1) / 2, y, z), m0);
/** Plain leaning face of a long wall. */
const wall = (x0, x1, y0, y1, lean, m0) => { const g = new T.PlaneGeometry(x1 - x0, y1 - y0, Math.ceil((x1 - x0) / 2.6), Math.ceil((y1 - y0) / 2.2)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, lean(p.getY(i))); g.computeVertexNormals(); m.add(g, m0); };
const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Coping stones with open joints along x. */
const coping = (x0, x1, y, z, w, h, m0, step = 1.55) => { const n = Math.round((x1 - x0) / step), l = (x1 - x0) / n; for (let i = 0; i < n; i++) m.box(l - 0.05, h * (1 + 0.12 * seeded(i * 1.7 + z)), w, x0 + (i + 0.5) * l, y, z, m0); };
/** Railing along x: posts and pipes. */
const railing = (x0, x1, y, z, h, m0, step = 3, bars = 2) => { const n = Math.max(1, Math.round(abs(x1 - x0) / step)); for (let i = 0; i <= n; i++) m.box(0.07, h, 0.07, mix(x0, x1, i / n), y, z, m0); for (let k = 1; k <= bars; k++) pipe(x0, x1, y + (h * k) / bars, z, 0.035, m0); };
const wheel = (x, y, z, r, w, m0, seg = 20) => m.add(new T.CylinderGeometry(r, r, w, seg).rotateX(PI / 2).translate(x, y, z), m0); // axis along z
const lamp = (x, z, h = 8.2) => { m.cyl(0.13, 0.08, h, x, ROAD, z, deep, 8).box(0.34, 0.5, 0.34, x, ROAD, z, deep); for (const s of [-1, 1]) { m.rod([x, ROAD + h - 0.25, z], [x + s * 1.1, ROAD + h + 0.1, z], 0.04, deep, 5); m.box(0.6, 0.1, 0.24, x + s * 1.3, ROAD + h + 0.06, z, white); } };

/** Road on the wall with its two parapets. z0 and z1 are the inner faces; `lake` leaves out the one upstream. */
function top(x0, x1, z0, z1, lake) {
  const L = x1 - x0, c = (x0 + x1) / 2;
  run(L, 0.5, z1 - z0, c, ROAD - 0.5, (z0 + z1) / 2, road);
  for (const z of [z0 + 0.3, z1 - 0.3]) run(L, 0.02, 0.12, c, ROAD, z, line);
  run(L, 1.02, 0.55, c, ROAD, z1 + 0.275, stone); coping(x0, x1, ROAD + 1.02, z1 + 0.275, 0.74, 0.16, dressed);
  if (lake) { run(L, 0.9, 0.55, c, ROAD, z0 - 0.275, stone); coping(x0, x1, ROAD + 0.9, z0 - 0.275, 0.74, 0.16, dressed); }
  // Moulding under the parapet.
  run(L, 0.2, 0.5, c, ROAD - 0.75, z1 + 0.62, dressed); run(L, 0.24, 0.8, c, ROAD - 0.55, z1 + 0.62, dressed); run(L, 0.1, 0.62, c, ROAD - 0.31, z1 + 0.62, dressed);
}

m.at(0, 0, LAKE, 0, () => {
  // ---- Sluice wall. x runs north along the wall, z downstream; the mapped road lies on z = 0.
  const Z1 = 3.3, up = (y) => mix(Z1 + 0.62, Z1 + 1.55, (ROAD - 0.6 - y) / (ROAD - 0.6 - BREAK)), low = (y) => mix(Z1 + 1.55, Z1 + 5.75, (BREAK - y) / (BREAK - SOLE)), lean = (y) => (y > BREAK ? up(y) : low(y));
  wall(-HALF, HALF, BREAK, ROAD - 0.55, up, stone);
  const gates = Array.from({ length: N }, (_, i) => (i - (N - 1) / 2) * P), open = arch(W, SPRING - SOLE, W / 2, "round", 7).map(([x, y]) => [x, y + SOLE]);
  const S = (N * P) / 2; for (const u of gates) plate([[-P / 2, BREAK], [-P / 2, SOLE], ...open, [P / 2, SOLE], [P / 2, BREAK]].map(([x, y]) => [x + u, y]), low, foot);
  wall(-HALF, -S, SOLE, BREAK, low, foot); wall(S, HALF, SOLE, BREAK, low, foot);
  for (const [k, u] of gates.entries()) {
    // Vault through the wall, shut by the gate far inside.
    for (let i = 0; i + 1 < open.length; i++) { const [a, b] = [open[i], open[i + 1]], A = [a[0] + u, a[1], low(a[1])], B = [b[0] + u, b[1], low(b[1])]; quad(A, B, [B[0], B[1], -1.6], [A[0], A[1], -1.6], vault); }
    m.box(W, CROWN - SOLE, 0.1, u, SOLE, -1.62, shut); for (let j = 0; j < 5; j++) m.box(W, 0.12, 0.22, u, SOLE + 0.9 + j * 1.05, -1.5, deep);
    // Ring of long wedge stones and the springers.
    const n = 13, r0 = W / 2, r1 = W / 2 + 0.62;
    for (let i = 0; i < n; i++) { const a = PI * (i + 0.07) / n, b = PI * (i + 0.93) / n, q = (r, t) => [u - r * cos(t), SPRING + r * sin(t)]; plate([q(r0, a), q(r1, a), q(r1, b), q(r0, b)].reverse(), lean, voussoir[(i + k) % 2], { thick: 0.3, proud: 0.14 }); }
  }
  // Dark runs of old seepage, one course at a time as in the photos.
  for (let k = 0; k < 13; k++) { const x = -71 + k * 11.6 + 5 * seeded(k * 3.3), deepest = mix(-1.5, -5.6, seeded(k * 9.1)); for (let y = ROAD - 1.2, i = 0; y > deepest; y -= 0.62, i++) { const w = (0.5 + 1.1 * seeded(k * 17 + i)) * mix(1, 0.45, (ROAD - y) / 11), o = 0.5 * (seeded(k * 5 + i * 3) - 0.5); if (seeded(k * 31 + i) > 0.16) plate(rect(x + o - w / 2, x + o + w / 2, y - 0.5, y), up, stain, { proud: 0.015 }); } }
  top(-HALF, HALF, -2.05, Z1, false);
  // Upstream: two rail walls with the gate slot between them.
  run(2 * HALF, ROAD + 9, 0.75, 0, -9, -5.22, stone); run(2 * HALF, 0.95, 0.75, 0, ROAD, -5.22, stone); coping(-HALF, HALF, ROAD + 0.95, -5.22, 0.9, 0.18, dressed);
  run(2 * HALF, 1.4, 0.7, 0, ROAD - 0.6, -2.4, stone); coping(-HALF, HALF, ROAD + 0.8, -2.4, 0.82, 0.16, dressed);
  run(2 * HALF, 0.4, 2.2, 0, ROAD - 0.6, -3.8, concrete);
  for (const [z, y] of [[-5.22, ROAD + 1.14], [-2.4, ROAD + 0.97]]) { run(2 * HALF - 4, 0.14, 0.09, 0, y, z, iron); run(2 * HALF - 4, 0.03, 0.2, 0, y, z, iron); }
  for (const [k, u] of gates.entries()) {
    const y = ROAD - 0.2, w = 2.5, d = 1.75, h = 1.3;
    m.box(w, h, d, u, y, -3.82, blue); for (const o of [-0.35, 0.35]) m.box(w, 0.16, 0.08, u, y + h, -3.82 + o, sky);
    // Riveted flanges, and the round caps on the end toward the walkway.
    for (const s of [-1, 1]) { for (const e of [-1, 1]) m.box(0.09, h, 0.14, u + s * (w / 2 + 0.02), y, -3.82 + e * (d / 2 - 0.05), deep); m.box(0.09, 0.12, d, u + s * (w / 2 + 0.02), y + h - 0.12, -3.82, deep); for (const [a, b] of [[-0.42, 0.9], [0.42, 0.9], [-0.42, 0.42], [0.42, 0.42]]) m.add(new T.CylinderGeometry(0.15, 0.15, 0.12, 12).rotateZ(PI / 2).translate(u + s * (w / 2 + 0.05), y + b, -3.82 + a), iron); }
    m.box(P - w - 0.5, 0.06, 1.9, u + P / 2, y + 0.02, -3.82, deep); if (k % 2) m.box(P - w - 0.9, 0.07, 0.5, u + P / 2, y + 0.06, -3.82, sky);
  }
  // Closed ends of the wall.
  for (const s of [-1, 1]) { const pts = [[-5.6, -9], [low(SOLE), SOLE], [low(BREAK), BREAK], [up(ROAD - 0.6), ROAD], [-5.6, ROAD]]; for (let i = 1; i + 1 < pts.length; i++) { const f = ([z, y]) => [s * HALF, y, z], t = [f(pts[0]), f(pts[i]), f(pts[i + 1])]; tris(s > 0 ? t.reverse() : t, stone); } }
  for (const x of [-66, -33, 0, 33, 66]) lamp(x, Z1 - 0.35);
  for (const x of [-60, 63]) { m.box(3.4, 2.9, 3.2, x, ROAD, -3.8, cream).box(4, 0.22, 3.8, x, ROAD + 2.9, -3.8, dressed).box(3.5, 0.3, 3.3, x, ROAD, -3.8, dressed); m.box(1, 2.1, 0.08, x - 0.7, ROAD + 0.1, -2.17, deep).box(0.9, 0.9, 0.08, x + 0.8, ROAD + 1.2, -2.17, sky); for (const s of [-1, 1]) m.box(0.08, 0.9, 1, x + s * 1.71, ROAD + 1.2, -3.8, sky); }

  // ---- Travelling gantry crane at the north end of the gates.
  m.at(51.5, ROAD + 1.12, -3.81, 0, () => {
    const g = 1.41, l = 1.7;
    for (const z of [-g, g]) { m.box(4.6, 0.34, 0.34, 0, 0.3, z, blue); for (const x of [-1.9, -1.3, 1.3, 1.9]) wheel(x, 0.24, z, 0.24, 0.16, iron, 14); for (const x of [-l, l]) m.box(0.34, 3, 0.26, x, 0.6, z, blue); m.box(4.2, 0.36, 0.26, 0, 3.5, z, blue); for (const s of [-1, 1]) m.rod([s * l, 2.2, z], [s * 0.6, 3.5, z], 0.09, blue, 4); }
    for (const x of [-l, l]) { m.box(0.26, 0.36, 2 * g, x, 3.5, 0, blue); for (const s of [-1, 1]) m.rod([x, 2.1, s * g], [x, 3.5, s * 0.4], 0.09, blue, 4); }
    m.box(5.6, 0.14, 4.6, 0, 3.86, 0, deep);
    for (const z of [-2.25, 2.25]) railing(-2.75, 2.75, 4, z, 1.1, sky, 1.4); for (const x of [-2.75, 2.75]) m.at(x, 0, 0, PI / 2, () => railing(-2.25, 2.25, 4, 0, 1.1, sky, 1.5));
    // Winch: side frames, drum, gear wheels.
    for (const z of [-0.95, 0.95]) { m.panel([[-1.9, 0], [0.9, 0], [0.5, 1.7], [-1.2, 1.7]], [], 0.12, 0, 4, z - 0.06, blue); wheel(-0.6, 5, z * 1.22, 0.85, 0.12, iron, 26); wheel(-0.6, 5, z * 1.27, 0.2, 0.2, deep, 12); wheel(0.35, 4.6, z * 1.22, 0.4, 0.12, iron, 18); }
    wheel(-0.6, 5, 0, 0.42, 1.8, deep, 18); m.box(1, 0.9, 1.2, 1.9, 4, 0, sky);
    // Lattice mast with the sheaves at its head.
    const post = (x, z, t) => [0.75 + x * mix(0.55, 0.42, t), 4 + 6.4 * t, z * mix(0.75, 0.6, t)];
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.rod(post(x, z, 0), post(x, z, 1), 0.075, sky, 4);
    for (let k = 0; k < 6; k++) { const a = k / 6, b = (k + 1) / 6; for (const z of [-1, 1]) { m.rod(post(-1, z, a), post(1, z, b), 0.04, sky, 4); m.rod(post(-1, z, b), post(1, z, b), 0.045, sky, 4); } for (const x of [-1, 1]) { m.rod(post(x, -1, k % 2 ? a : b), post(x, 1, k % 2 ? b : a), 0.04, sky, 4); m.rod(post(x, -1, b), post(x, 1, b), 0.045, sky, 4); } }
    m.box(1.5, 0.26, 1.7, 0.75, 10.35, 0, blue); for (const z of [-0.4, 0, 0.4]) wheel(0.75, 10.15, z, 0.34, 0.1, iron, 16);
    for (const z of [-0.4, 0.4]) { m.rod([0.98, 10.1, z], [0.98, 1.7, z], 0.022, iron, 3); m.rod([0.5, 10.1, z], [-0.5, 5.3, z], 0.022, iron, 3); }
    m.box(2.2, 0.3, 0.24, 0.98, 1.45, 0, sky);
  });

  // ---- Stilling basin: still pool, low curved weir, side walls.
  const E = 50, bow = Array.from({ length: 25 }, (_, i) => { const t = (i / 24) * 2 - 1; return [t * E, 29 - 6 * t * t]; });
  m.slab([[-E, 5.5], [E, 5.5], ...[...bow].reverse()], [], POOL - 0.1, 0.1, water);
  const off = (d) => bow.map(([x, z], i) => { const a = bow[Math.max(0, i - 1)], b = bow[Math.min(24, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x - (d * (b[1] - a[1])) / l, z + (d * (b[0] - a[0])) / l]; });
  m.slab([...off(-0.75), ...off(0.75).reverse()], [], POOL - 3, 4, foot); m.slab([...off(-0.88), ...off(0.88).reverse()], [], POOL + 1, 0.2, dressed);
  for (const s of [-1, 1]) for (const [z0, z1, y] of [[4, 24, -4.2], [24, 30, -6], [30, 35, -8]]) { m.box(1.5, y + 14, z1 - z0, s * (E + 0.6), -14, (z0 + z1) / 2, foot); m.at(s * (E + 0.6), 0, 0, -PI / 2, () => coping(z0, z1, y, 0, 1.7, 0.2, dressed)); }

  // ---- Straight wall across the old river bed, 370 m further north. Its shore is the mapped line z = 0.
  m.at(367.5, 0, 72.7, -0.4253, () => {
    const A = -161.5, B = 161.5, z0 = 2.4, z1 = 7.6, back = (y) => z1 + 0.6 + max0(ROAD - 0.6 - y) * 0.42, front = (y) => -z0 + 0.62 + max0(ROAD - y) * 0.05;
    top(A, B, z0, z1, true);
    wall(A, B, -17, ROAD - 0.55, back, stone);
    m.at(0, 0, 0, PI, () => { wall(A, B, -7, ROAD, front, stone); for (let k = 0; k < 26; k++) { const x = A + 8 + k * 12 + 5 * seeded(k * 2.9); for (let y = ROAD - 0.7, i = 0; y > mix(1, -1.5, seeded(k)); y -= 0.6, i++) if (seeded(k * 13 + i) > 0.25) plate(rect(x, x + 0.3 + 0.6 * seeded(k * 7 + i), y - 0.48, y), front, stain, { proud: 0.015 }); } });
    run(B - A, 0.16, 0.24, 0, ROAD - 0.16, z0 - 0.66, dressed);
    railing(A + 3, B - 3, ROAD, z0 + 0.28, 2, deep, 3, 3);
    for (let x = A + 12; x < B; x += 33) lamp(x, z1 - 0.35);
    // Valve tower: half round, with a ring of sluice valves, a kiosk and a spiral stair.
    m.at(121, 0, z0 - 0.6, PI, () => {
      const R = 5.4, half = (r, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * PI; return [cos(a) * r, sin(a) * r]; }), DECK = 3.5;
      m.slab([...half(R), [-R, -0.6], [R, -0.6]], [], -8, 8 + DECK, stone); m.slab([...half(R + 0.22), [-R - 0.2, -0.6], [R + 0.2, -0.6]], [], DECK - 0.5, 0.34, dressed);
      m.slab([...half(R + 1.3), [-R - 1.3, -0.4], [R + 1.3, -0.4]], [], DECK, 0.22, sky);
      for (let i = 0; i <= 12; i++) { const a = (i / 12) * PI, c = cos(a), s = sin(a); m.rod([c * R, DECK - 0.95, s * R], [c * (R + 1.15), DECK, s * (R + 1.15)], 0.09, blue, 4); }
      const rim = half(R + 1.15, 24);
      for (let i = 0; i < 24; i++) { const [a, b] = [rim[i], rim[i + 1]], y = DECK + 0.22, up1 = (p, h) => [p[0], y + h, p[1]]; m.rod(up1(a, 1), up1(b, 1), 0.075, sky, 5); m.rod(up1(a, 0.14), up1(b, 0.14), 0.06, sky, 4); m.rod(up1(a, 0.14), up1(b, 1), 0.035, sky, 4); m.rod(up1(b, 0.14), up1(a, 1), 0.035, sky, 4); if (i % 4 === 0 || i === 23) m.box(0.26, 1.2, 0.26, i === 23 ? b[0] : a[0], y, i === 23 ? b[1] : a[1], sky); }
      m.slab([...half(R - 0.5)], [half(R - 1.4).concat([[-R + 1.4, 0.3], [R - 1.4, 0.3]])], DECK + 0.22, 0.45, dressed);
      for (let i = 0; i < 7; i++) { const a = PI * (0.12 + (0.76 * i) / 6), c = cos(a) * 3.1, s = sin(a) * 3.1; m.cyl(0.24, 0.18, 0.95, c, DECK + 0.22, s, blue, 10).cyl(0.26, 0.26, 0.3, c, DECK + 1.1, s, blue, 10).cyl(0.06, 0.06, 0.55, c, DECK + 1.4, s, iron, 6); m.at(c, DECK + 1.25, s, -a, () => m.add(new T.TorusGeometry(0.34, 0.035, 5, 14).rotateY(PI / 2).translate(0.42, 0, 0), blue)); }
      m.at(3, DECK + 0.22, 3.2, 0.2, () => { m.cyl(1.7, 1.7, 2.3, 0, 0, 0, cream, 6).cyl(1.8, 1.8, 0.25, 0, 0, 0, dressed, 6); m.ring(6, () => m.box(0.95, 1.1, 0.1, 0, 0.8, 1.46, deep), PI / 6); m.cyl(2.35, 0.12, 1.05, 0, 2.3, 0, deep, 6).cyl(2.4, 2.4, 0.1, 0, 2.24, 0, sky, 6); });
      // The stair stands in the corner on the north side.
      m.at(-R - 1.15, 0, 1.3, 0, () => { const n = 34, y0 = -3; m.cyl(0.2, 0.2, DECK - y0 + 1.1, 0, y0, 0, sky, 10); for (let i = 0; i < n; i++) { const a = (i / n) * 5.2 * PI, y = mix(y0, DECK, i / n), next = ((i + 1) / n) * 5.2 * PI; m.at(0, y, 0, -a, () => m.box(1, 0.07, 0.42, 0.6, 0, 0, blue)); m.rod([cos(a) * 1.08, y + 0.95, sin(a) * 1.08], [cos(next) * 1.08, y + 1.15, sin(next) * 1.08], 0.04, sky, 4); m.rod([cos(a) * 1.08, y, sin(a) * 1.08], [cos(a) * 1.08, y + 0.95, sin(a) * 1.08], 0.022, sky, 3); } });
      // Water gauge on the wall.
      m.box(0.62, 7.6, 0.1, -R - 6, -4, 0.16, white); for (let i = 0; i < 15; i++) m.box(i % 5 ? 0.26 : 0.46, 0.05, 0.03, -R - 5.95, -3.6 + i * 0.5, 0.22, iron);
    });
  });
});
function max0(v) { return v > 0 ? v : 0; }
await m.finish({ edge: 3, reach: 7, ground: null });
