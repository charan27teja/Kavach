// Himayat Sagar, dam on the Esi, finished in 1927: the arched gate section with its seventeen flood gates.
// Origin: the lake, 30 m upstream of the road on the wall, so y = 0 is the water on the map (536.1 m).
// Mapped: the line, turn and length of the gate section (the bridge in OpenStreetMap, 167 m: 9.8 m from gate to gate).
// Published: 17 gates, full level 537.5 m (y = 1.4). From photos: plain wall of granite courses with round arches from the river bed to
// two thirds of its height, blue hoist girders and railing above the piers, the lower walkway toward the lake with rails and capped posts.
// Worked out from the proportions of a photo, so about a tenth uncertain: 4.7 m wide arches, 13 m from bed to parapet.
// Estimated: road level, depth of the piers, side walls, boulders and pools below the wall, everything under water.
import * as T from "three";
import { Model, PI, abs, arch, cos, mat, mix, seeded, sin } from "./kit.mjs";
const stone = mat(0xe3d3bf, "ashlar", 0.25), pier = mat(0xdccab3, "ashlar", 0.35), dressed = mat(0xe9dcc8, "stucco", 0.3), voussoir = [mat(0xf4eadb, "stucco", 0.2), mat(0xe7d9c6, "stucco", 0.25)],
  vault = mat(0xb39878, "ashlar", 0.6), road = mat(0xbac3cd, "asphalt", 0.1), line = mat(0xeceee9, "smooth", 0, 0.7), blue = mat(0x86bde0, "smooth", 0.1, 0.5, 0.05), deep = mat(0x5f9fcb, "smooth", 0.1, 0.5, 0.1), sky = mat(0xb9d9ea, "smooth", 0.1, 0.5, 0.05),
  iron = mat(0x4a4f55, "smooth", 0.2, 0.5, 0.5), concrete = mat(0xd3d2ca, "concrete", 0.3), pale = mat(0xdde4e6, "plaster", 0.2), water = mat(0x7fc4ec, "smooth", 0, 0.12), white = mat(0xf2f1ea, "smooth", 0, 0.6), shut = mat(0x56809c, "smooth", 0.35, 0.6, 0.2), rock = [mat(0xc9b7a2, "rock", 0.4), mat(0xbcab98, "rock", 0.5)];
const m = new Model("himayatsagar"), LAKE = 30, ROAD = 4, N = 17, P = 9.8, W = 4.7, S = (N * P) / 2, HALF = S + 11, SOLE = -8.4, TOP = ROAD + 1.05, CROWN = TOP - 5.9, SPRING = CROWN - W / 2, FACE = 4, Z0 = -2.2, Z1 = 3.2;

const tris = (list, m0) => { const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(list.flat(), 3)); g.computeVertexNormals(); m.add(g, m0); };
const quad = (a, b, c, d, m0) => tris([a, b, c, a, c, d], m0); // seen from the side where a, b, c, d run anticlockwise
/** Box or pipe along x cut into short lengths, so the tessellation stays even. */
const CUT = 2.9, run = (l, h, d, x, y, z, m0) => m.add(new T.BoxGeometry(l, h, d, Math.ceil(l / CUT), Math.ceil(h / CUT), Math.ceil(d / CUT)).translate(x, y + h / 2, z), m0);
const pipe = (x0, x1, y, z, r, m0) => m.add(new T.CylinderGeometry(r, r, abs(x1 - x0), 4, Math.ceil(abs(x1 - x0) / CUT), true).rotateZ(PI / 2).translate((x0 + x1) / 2, y, z), m0);
const plate = (pts, z, m0, thick) => { const s = new T.Shape(pts.map((p) => new T.Vector2(...p))), g = thick ? new T.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, 0, z - thick) : new T.ShapeGeometry(s).translate(0, 0, z); m.add(g, m0); };
const coping = (x0, x1, y, z, w, h, m0, step = 1.55) => { const n = Math.max(1, Math.round((x1 - x0) / step)), l = (x1 - x0) / n; for (let i = 0; i < n; i++) m.box(l - 0.05, h * (1 + 0.12 * seeded(i * 1.7 + z)), w, x0 + (i + 0.5) * l, y, z, m0); };
const railing = (x0, x1, y, z, h, m0, step = 2.45, bars = 2, posts = m0) => { const n = Math.max(1, Math.round(abs(x1 - x0) / step)); for (let i = 0; i <= n; i++) m.box(0.08, h, 0.08, mix(x0, x1, i / n), y, z, posts); for (let k = 1; k <= bars; k++) pipe(x0, x1, y + (h * k) / bars - 0.04, z, 0.04, m0); };
const lamp = (x, z, h = 7.6) => { m.cyl(0.12, 0.07, h, x, ROAD, z, pale, 8).box(0.32, 0.5, 0.32, x, ROAD, z, pale); for (const s of [-1, 1]) { m.rod([x, ROAD + h - 0.25, z], [x + s * 1.1, ROAD + h + 0.1, z], 0.04, pale, 5); m.box(0.6, 0.1, 0.24, x + s * 1.3, ROAD + h + 0.06, z, white); } };

m.at(0, 0, LAKE, 0, () => {
  // x runs north along the wall, z downstream; the mapped road lies on z = 0.
  const gates = Array.from({ length: N }, (_, i) => (i - (N - 1) / 2) * P), open = arch(W, SPRING - SOLE, W / 2, "round", 9).map(([x, y]) => [x, y + SOLE]);
  // ---- Downstream face: one plate for each bay, then the plain ends.
  const MID = CROWN + 1.3;
  for (const u of gates) plate([[-P / 2, MID], [-P / 2, SOLE], ...open, [P / 2, SOLE], [P / 2, MID]].map(([x, y]) => [x + u, y]), FACE, stone);
  run(2 * S, ROAD - 0.05 - MID, 0.5, 0, MID, FACE - 0.25, stone);
  for (const s of [-1, 1]) run(HALF - S, ROAD - 0.05 - SOLE, FACE + 3, s * (S + HALF) / 2, SOLE, (FACE - 3) / 2, stone);
  for (const [k, u] of gates.entries()) {
    for (let i = 0; i + 1 < open.length; i++) { const [a, b] = [open[i], open[i + 1]], A = [a[0] + u, a[1]], B = [b[0] + u, b[1]]; for (const [z, e] of [[FACE, 1], [1, -2], [-2, -4.9]]) quad([...A, z], [...B, z], [...B, e], [...A, e], vault); }
    const n = 17, r0 = W / 2, r1 = W / 2 + 0.85;
    for (let i = 0; i < n; i++) { const a = PI * (i + 0.07) / n, b = PI * (i + 0.93) / n, q = (r, t) => [u - r * cos(t), SPRING + r * sin(t)]; plate([q(r0, a), q(r1, a), q(r1, b), q(r0, b)].reverse(), FACE + 0.14, voussoir[(i + k) % 2], 0.3); }
    for (const s of [-1, 1]) m.box(0.55, 0.32, 0.16, u + s * (W / 2 + 0.28), SPRING - 0.34, FACE + 0.02, dressed);
    // Gate leaf: skin plate with girders, seen through the arch from below and over the walkway from the lake.
    m.box(W + 0.3, 10.2, 0.12, u, SOLE, -5, shut); for (let j = 0; j < 7; j++) m.box(W, 0.16, 0.42, u, SOLE + 0.7 + j * 1.4, -4.74, deep); for (const o of [-1.5, 0, 1.5]) m.box(0.14, 10, 0.3, u + o, SOLE, -4.8, deep); m.box(W + 0.3, 0.3, 0.5, u, 1.8, -5, blue);
  }
  // Road between its parapets.
  run(2 * HALF, 0.5, Z1 - Z0, 0, ROAD - 0.5, (Z0 + Z1) / 2, road); for (const z of [Z0 + 0.3, Z1 - 0.3]) run(2 * HALF, 0.02, 0.12, 0, ROAD, z, line);
  for (const [z, w] of [[Z1 + 0.4, 0.8], [Z0 - 0.3, 0.6]]) { run(2 * HALF, 1.05, w, 0, ROAD - 0.1, z, stone); coping(-HALF, HALF, ROAD + 0.95, z, w + 0.14, 0.16, dressed); }
  run(2 * HALF, 0.16, 0.2, 0, ROAD - 0.4, FACE + 0.02, dressed);
  railing(-HALF + 1, HALF - 1, ROAD + 1.1, Z1 + 0.4, 0.55, pale, 3, 1);
  for (let i = 0; i < 6; i++) lamp(-82.5 + i * 33, Z1 - 0.3);

  // ---- Lake side: a stone pier between the gates, stepped at the top, with the hoist girders across.
  const DECK = ROAD + 1.75, WALK = 1.7;
  run(2 * HALF, ROAD + 9, 0.3, 0, -9, -2.75, stone);
  for (let i = 0; i <= N; i++) {
    const x = -S + i * P, end = i === 0 || i === N, w = end ? 3.6 : P - W, c = end ? x + (i ? 0.75 : -0.75) : x;
    m.box(w, DECK + 7.6, 4, c, -9, -4.9, pier); m.box(w + 0.3, 0.3, 4.3, c, DECK - 1.4, -4.95, dressed).box(w + 0.55, 0.28, 4.6, c, DECK - 1.1, -5, dressed).box(w + 0.8, 0.3, 4.9, c, DECK - 0.82, -5.05, dressed).box(w + 0.35, 0.5, 4.4, c, DECK - 0.52, -4.95, pier);
    // Cutwater under the walkway, with a rounded nose.
    m.slab([[-1.5, 3], [1.5, 3], ...Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * PI; return [1.5 * cos(a), -1.6 * sin(a)]; })].map(([a, b]) => [a + c, b - 9.7]), [], -9, 9 + WALK - 0.35, pier);
    m.slab([[-1.7, 3], [1.7, 3], ...Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * PI; return [1.7 * cos(a), -1.8 * sin(a)]; })].map(([a, b]) => [a + c, b - 9.7]), [], WALK - 0.4, 0.35, dressed);
  }
  for (const [k, u] of gates.entries()) {
    // Hoist girders, platform, winch box and the ropes down to the gate.
    for (const z of [-6.6, -3.5]) { m.box(W + 1.6, 0.62, 0.1, u, DECK - 0.66, z, deep).box(W + 1.6, 0.08, 0.42, u, DECK - 0.08, z, deep).box(W + 1.6, 0.08, 0.42, u, DECK - 0.7, z, deep); }
    for (const o of [-2, 0, 2]) m.box(0.14, 0.4, 3, u + o, DECK - 0.55, -5.05, deep);
    m.box(1.7, 1.05, 1.1, u, DECK + 0.08, -5.05, sky).box(1.85, 0.1, 1.25, u, DECK + 1.13, -5.05, blue);
    for (const s of [-1, 1]) { m.box(0.5, 0.75, 0.7, u + s * 2.1, DECK + 0.08, -5.05, blue); m.add(new T.CylinderGeometry(0.34, 0.34, 0.14, 16).rotateZ(PI / 2).translate(u + s * 1.72, DECK + 0.55, -5.05), iron); m.rod([u + s * 2.1, DECK, -5], [u + s * 2.1, 2, -5], 0.035, iron, 4); }
    pipe(u - 2, u + 2, DECK + 0.55, -5.05, 0.06, iron);
    if (k) { m.box(1.4, 0.9, 0.9, u - P / 2, DECK + 0.08, -5.4, k % 4 ? pale : sky); }
  }
  run(2 * S + 3, 0.09, 3.5, 0, DECK, -5.05, blue);
  for (const z of [-6.75, -3.35]) railing(-S - 1.4, S + 1.4, DECK + 0.08, z, 1.1, deep, 2.45, 2);

  // ---- Lower walkway over the cutwaters: deck, trolley rails, capped posts and railing.
  run(2 * S + 4, 0.16, 2.6, 0, WALK - 0.16, -8.95, concrete); for (const u of gates) m.box(W + 0.4, 0.05, 2.5, u, WALK, -8.95, blue);
  for (const z of [-9.5, -8.2]) run(2 * S + 2, 0.12, 0.1, 0, WALK + 0.04, z, iron);
  railing(-S - 1.8, S + 1.8, WALK, -7.55, 1.05, blue, 2.45, 2, iron); railing(-S - 1.8, S + 1.8, WALK, -10.2, 1.05, blue, 2.45, 2, iron);
  for (let i = 0; i <= N; i++) { const x = -S + i * P; for (const o of i === 0 || i === N ? [0] : [-0.62, 0.62]) m.box(0.95, 1.35, 0.85, x + o, WALK, -10.25, pale).box(1.15, 0.12, 1.05, x + o, WALK + 1.35, -10.25, concrete).box(0.9, 0.1, 0.8, x + o, WALK + 1.47, -10.25, pale); }
  // Steps from the road down to it at both ends.
  for (const s of [-1, 1]) { run(8, 9 + WALK, 7.6, s * (S + 6.2), -9, -6.7, pier); for (let i = 0; i < 9; i++) m.box(0.42, 0.26 * (i + 1), 1.8, s * (S + 5.6 + i * 0.42), WALK, -4.1, dressed); m.box(0.4, 1.1, 7.6, s * (S + 10), WALK, -6.7, dressed); m.at(s * (S + 6.2), 0, 0, 0, () => railing(-3.6, 3.6, WALK, -10.3, 1.05, blue, 2.4, 2, iron)); }

  // ---- Side walls and the bed below the gates.
  for (const s of [-1, 1]) m.at(s * (S + 1.6), 0, FACE, s * 0.42, () => { for (const [a, b, y] of [[-0.6, 7, 1.2], [7, 13, -1.4], [13, 19, -4], [19, 24, -6.2]]) { m.box(1.3, y + 11, b - a, 0, -11, (a + b) / 2, pier); m.at(0, 0, 0, -PI / 2, () => coping(a, b, y, 0, 1.55, 0.2, dressed)); } });
  run(2 * S + 2, 1.2, 5, 0, SOLE - 1, FACE + 0.5, concrete);
  const shore = Array.from({ length: 45 }, (_, i) => { const t = i / 44; return [mix(-S - 2, S + 2, t), FACE + 10 + 9 * sin(t * PI) + 3.4 * sin(t * 21) * sin(t * PI) + 2 * seeded(i)]; });
  m.slab([[-S - 2, FACE], [S + 2, FACE], ...shore.reverse()], [], SOLE + 0.55, 0.06, water);
  for (let i = 0; i < 46; i++) {
    const a = seeded(i * 3.7), x = mix(-S + 3, S - 3, a), z = FACE + 5 + 26 * seeded(i * 8.3) ** 0.7, r = mix(0.5, 1.9, seeded(i * 5.9) ** 2.2), g = new T.IcosahedronGeometry(r, 2), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const [u, v, w] = [p.getX(k), p.getY(k), p.getZ(k)], q = 1 + 0.16 * sin(u * 2.3 / r + i) + 0.13 * sin(v * 3.1 / r + i * 2) + 0.12 * cos(w * 2.7 / r + i * 3); p.setXYZ(k, u * q * 1.25, v * q * 0.72, w * q); }
    g.deleteAttribute("uv"); g.computeVertexNormals(); m.add(g.rotateY(i).translate(x, SOLE + 0.45 + r * 0.2, z), rock[i % 2]);
  }
});
await m.finish({ edge: 3, reach: 7, ground: null });
