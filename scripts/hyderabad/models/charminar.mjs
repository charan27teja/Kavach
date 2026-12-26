// Charminar, 1591. The minarets are the published 48.7 m and the great arches 11 m wide. Every other level is measured
// from a square-on photograph of the south face at that scale; the plan fits the mapped 28 m square. The garden round it,
// its fence, the cabin, the fountain and the temple are measured on three drone photographs of 2022 and 2026 whose cameras
// were fitted to the minarets, good to about half a metre.
import { Model, PI, cos, dark, gold, mat, sin } from "./kit.mjs";
import { clock, crown, finial, rosette } from "./deccan.mjs";
import { barrel, frame, fringe, lattice, lotus, parch, prism, rect, rope, shift, stars, storey, studs, wall } from "./parts/oldcity.mjs";

const lime = mat(0xe3d5c2, "stucco", 0.42), carved = mat(0xd8c8b2, "stucco", 0.55), aged = mat(0xbdae98, "stucco", 0.85), grey = mat(0x9c8d77, "stucco", 0.95),
  inner = mat(0xbfae90, "stucco", 0.5), deep = mat(0x8f7f66, "stucco", 0.4), plinth = mat(0xa99e8b, "ashlar", 0.5), paving = mat(0x8f8474, "paving", 0.5),
  grass = mat(0x55702f, "grass", 0.4), iron = mat(0x6f5a48, "smooth", 0, 0.6), kerb = mat(0x8d857a, "ashlar", 0.6), leaf = mat(0x3d5a26, "grass", 0.4), bloom = mat(0xdfe3d3, "grass", 0.3), blue = mat(0x2f8fc4, "smooth", 0.15, 0.5), gate = mat(0xd9a32a, "smooth", 0.2, 0.55), pink = mat(0xc22a72, "smooth", 0.1, 0.6), pool = mat(0x33413d, "smooth", 0, 0.12), black = mat(0x26282a, "smooth", 0, 0.5, 0.4), cloth = mat(0xd9d8d2, "smooth", 0.2, 0.7), roof = mat(0x9b907c, "concrete", 0.8), shed = mat(0x4a4744, "smooth", 0.2, 0.7), red = mat(0xa8323a, "smooth", 0.1, 0.7);
const m = new Model("charminar");
const F = 13.15, C = 12.5, V = 10.3; // wall face, minaret axis, half the wall seen between minarets
const S1 = 16.7, S2 = 22.2; // floors of the gallery and of the roof court

// Island: a square of 42 m with round corners. Paving, lawns along three sides, broad steps and the low iron fence.
const circle = (r, n = 48) => Array.from({ length: n }, (_, i) => [r * sin((i * 2 * PI) / n), r * cos((i * 2 * PI) / n)]);
const HALF = 21, BEND = 8.5;
/** The island's outline moved in by d, as points with the direction they face. */
const rim = (d) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].flatMap(([a, b], k) => Array.from({ length: 9 }, (_, i) => { const t = PI / 2 - (k * PI) / 2 - (i / 8) * (PI / 2), c = HALF - BEND; return [a * c + (BEND - d) * cos(t), b * c + (BEND - d) * sin(t)]; }));
m.slab(rim(0), [], 0, 0.12, paving);
// Lawns behind the fence, as strips along the rim: from, to as grid points on the rim they follow.
const strip = (keep) => { const o = rim(0.7), i = rim(3.2), on = o.map((p, k) => k).filter((k) => keep(...o[k])); return on.length > 1 && m.slab([...on.map((k) => o[k]), ...on.reverse().map((k) => i[k])], [], 0.1, 0.12, grass); };
strip((x, z) => x < 0 && z > 13); m.slab(rect(-14, 17.8, -2.2, 20.3), [], 0.1, 0.12, grass); m.slab(rect(17.8, -13.5, 20.3, -2.4), [], 0.1, 0.12, grass); m.slab(rect(-20.3, -3, -17.8, 12.5), [], 0.1, 0.12, grass);
m.box(31.6, 0.22, 31.6, 0, 0.1, 0, plinth).box(30.4, 0.2, 30.4, 0, 0.3, 0, plinth);
// Fence with stone posts on a kerb. It is open on three axes; in the south-east the yellow barriers of the temple take over.
const edge = rim(0.25), long = edge.map((p, i) => [p, edge[(i + 1) % edge.length]]);
for (const [a, b] of long) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue; const n = Math.max(1, Math.round(l / 1.6)), t = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const x = a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, z = a[1] + ((b[1] - a[1]) * (i + 0.5)) / n;
    if ((Math.abs(x) < 2.2 && z < 0) || (Math.abs(z) < 2.2 && Math.abs(x) > 15) || (x > 7.5 && z > 2)) continue;
    m.at(x, 0, z, t, () => {
      const w = l / n; m.box(w + 0.02, 0.3, 0.42, 0, 0, 0, kerb).box(w, 0.05, 0.05, 0, 1.2, 0, iron).box(w, 0.05, 0.05, 0, 0.5, 0, iron).box(0.09, 1.0, 0.09, -w / 2, 0.3, 0, iron);
      for (let k = 0; k < 6; k++) m.box(0.035, 0.95, 0.035, (k - 2.5) * (w / 6), 0.3, 0, iron);
    });
  }
}
// Bushes: the white oleander in the north-east corner and three round ones in the south.
for (const [x, z, r, k] of [[19, -15.6, 1.7, bloom], [18.6, -13.4, 1.2, leaf], [-7.4, 19, 0.9, leaf], [2.4, 18.8, 1.3, leaf], [4.3, 18.2, 0.9, leaf], [-15.5, 17.6, 0.7, leaf]]) for (let i = 0; i < 7; i++) m.ball(r * (0.5 + 0.12 * (i % 3)), x + r * 0.5 * cos(i * 2.4), 0.25 + r * (0.45 + 0.14 * (i % 4)), z + r * 0.5 * sin(i * 2.4), i % 3 === 1 ? leaf : k, 0.9, 8);
// Cabin beside the northern steps, and the ramps with steel rails in the east.
m.box(4.4, 2.5, 3.4, 7.2, 0.1, -17.6, lime).box(4.7, 0.16, 3.7, 7.2, 2.55, -17.6, carved).box(3.8, 0.05, 2.8, 7.2, 2.72, -17.6, blue); m.merlons(4.4, 0.55, 0.3, 7.2, 2.7, -19.3, carved, 0.12); m.box(1.1, 1.9, 0.06, 6.2, 0.1, -19.33, black);
m.at(16.6, 0.1, -7, PI / 2, () => { m.box(11, 0.28, 1.6, 0, 0, 0, plinth); for (const z of [-0.75, 0, 0.75]) { m.box(11, 0.05, 0.05, 0, 1.15, z, cloth); for (let i = 0; i < 8; i++) m.box(0.05, 1.15, 0.05, -5.4 + i * 1.54, 0, z, cloth); } });

/** Windows of one side: x of the stack, floor, height and whether a screen fills it. */
const STACK = [[1.5, 1.95, true], [5.25, 1.9, true], [8.9, 1.9, false], [12.55, 1.5, false]];
const small = (w, h, x, y) => shift(parch(w, h * 0.62, h * 0.38), x, y);
function side(facing) {
  // Great arch and the two window stacks beside it.
  const windows = [-8.2, 8.2].flatMap((x) => STACK.map(([y, h]) => small(1.28, h, x, y)));
  wall(m, -V - 1, V + 1, S1, [parch(11, 5.7, 6.5, true)], windows, 1.1, 0, 0, F - 1.1, lime);
  const edge = parch(11.9, 5.7, 7.0, true), order = parch(11.2, 5.7, 6.65, true);
  m.ribbon(edge, 0.16, 0.1, 0, 0, F, carved).ribbon(order, 0.1, 0.06, 0, 0, F, carved);
  rope(m, parch(11.55, 5.7, 6.84, true), 0.13, 0.27, 0, 0, F + 0.05, carved);
  // Stem and bud on the apex, two large rosettes and the framing lines around them.
  m.box(0.16, 0.6, 0.12, 0, 12.7, F, carved);
  m.panel([[-0.2, 0], [0.2, 0], [0.46, 0.35], [0.42, 0.75], [0, 1.15], [-0.42, 0.75], [-0.46, 0.35]], [], 0.2, 0, 13.15, F, carved).ball(0.3, 0, 13.7, F + 0.14, carved, 1.05, 10);
  for (const s of [-1, 1]) {
    rosette(m, 0.66, s * 4.15, 12.35, F + 0.05, carved, 12);
    m.box(0.12, 14.4, 0.09, s * 6.0, 0, F, carved).box(0.1, S1 - 2.4, 0.12, s * 6.55, 0, F, carved).box(0.1, S1 - 2.4, 0.08, s * 6.95, 0, F, carved).box(0.12, S1 - 2.4, 0.1, s * 9.6, 0, F, carved);
    m.at(s * 8.2, 0, F, 0, () => {
      for (const [y, h, screen] of STACK) {
        // Sill panel, pierced or open window and three pendants above it.
        frame(m, 1.86, h + 1.75, 0, y - 0.65, 0, 0.09, 0.07, carved);
        m.box(1.62, 0.1, 0.16, 0, y - 0.1, 0, carved);
        m.panel(rect(-0.68, 0, 0.68, 0.42), [[[0, 0.06], [0.22, 0.21], [0, 0.36], [-0.22, 0.21]], [[-0.45, 0.06], [-0.25, 0.21], [-0.45, 0.36], [-0.62, 0.21]], [[0.45, 0.06], [0.62, 0.21], [0.45, 0.36], [0.25, 0.21]]], 0.06, 0, y - 0.54, 0, carved);
        m.ribbon(parch(1.44, h * 0.62, h * 0.42), 0.09, 0.07, 0, y, 0, carved);
        for (const x of [-0.5, 0, 0.5]) m.panel([[-0.05, 0.12], [0, 0], [0.05, 0.12], [0.12, 0.3], [0.04, 0.42], [0.04, 0.62], [-0.04, 0.62], [-0.04, 0.42], [-0.12, 0.3]], [], 0.08, x, y + h + 0.24, 0, carved);
        m.box(1.3, h + 0.05, 0.04, 0, y, -1.12, screen ? deep : dark);
        if (screen) lattice(m, parch(1.28, h * 0.62, h * 0.38), 0, y, -0.32, carved, { cell: 0.27, bar: 0.075, depth: 0.09, kind: "hex" });
      }
    });
  }
  m.box(12.2, 0.12, 0.09, 0, 14.4, F, carved);
  // Hanging fringe, rosette band and the gallery floor.
  m.box(2 * V, 0.2, 0.22, 0, 14.75, F, carved);
  fringe(m, 2 * V, 0.62, 0.78, 0.26, 0, 14.72, F + 0.42, carved);
  m.corbels(2 * V, 0.62, 0.8, 0.46, 0, 14.75, F, carved, 0.2);
  m.box(2 * V + 0.4, 0.3, 0.98, 0, 15.5, F + 0.2, carved).box(2 * V + 0.4, 0.5, 0.8, 0, 15.8, F + 0.2, lime);
  m.row(33, 0.62, (x) => m.box(0.26, 0.26, 0.09, x, 15.92, F + 0.58, carved));
  rope(m, [[-V, 0], [V, 0]], 0.08, 0.2, 0, 15.86, F + 0.62, carved);
  m.box(2 * V + 0.4, 0.14, 1.15, 0, 16.3, F + 0.18, aged).box(2 * V + 0.4, 0.26, 0.95, 0, 16.44, F + 0.18, lime);

  // First gallery: seven arches on stepped piers, the clock in the middle bay.
  m.at(0, S1, F, 0, () => {
    const B = 2.65;
    wall(m, -V - 0.6, V + 0.6, 3.35, [-3, -2, -1, 0, 1, 2, 3].map((i) => shift(parch(1.62, 1.28, 1.4, true), i * B, 0)), [], 0.6, 0, 0, -0.6, lime);
    m.row(7, B, (x) => {
      m.ribbon(parch(1.84, 1.28, 1.55, true), 0.08, 0.06, x, 0, 0, carved);
      m.box(0.1, 0.3, 0.1, x, 2.9, 0, carved).box(0.2, 0.14, 0.12, x, 3.0, 0, carved);
      for (const s of [-1, 1]) rosette(m, 0.17, x + s * 0.68, 2.86, 0.02, carved, 6);
      frame(m, 2.28, 0.98, x, 2.32, 0, 0.07, 0.05, carved);
    });
    m.row(8, B, (x) => { for (const [y, w, d] of [[1.02, 1.12, 0.07], [1.12, 1.2, 0.12], [1.24, 1.3, 0.17], [1.38, 1.2, 0.1], [0, 1.1, 0.08]]) m.box(w, 0.1, d + 0.62, x, y, -0.3 + d / 2 - 0.02, carved); m.box(0.12, 1.75, 0.1, x, 1.5, 0, carved); });
    // Low iron rail, the passage and its inner wall of smaller arches.
    for (const y of [0.42, 0.82]) m.box(2 * V, 0.04, 0.04, 0, y, -0.35, iron);
    m.box(20, 3.35, 0.1, 0, 0, -3.45, deep);
    m.row(7, B, (x) => m.panel(parch(1.25, 1.0, 1.1), [], 0.04, x, 0, -3.36, dark));
    m.box(1.72, 2.75, 0.25, 0, 0.02, -0.45, inner);
    clock(m, 0.66, 0, 1.52, -0.14, { hour: 10.83 });
    // Twenty pendant brackets with a niche between each, then the pierced star band.
    m.box(2 * V, 0.14, 0.16, 0, 3.32, 0, carved);
    m.box(2 * V, 1.05, 0.5, 0, 3.34, -0.5, lime);
    m.corbels(19.2, 0.9, 0.95, 0.62, 0, 3.4, 0, carved, 0.24);
    m.row(21, 0.9, (x) => { m.cyl(0.02, 0.12, 0.26, x, 3.72, 0.5, carved, 6).cyl(0.14, 0.1, 0.12, x, 3.98, 0.5, carved, 6); });
    m.row(20, 0.9, (x) => m.panel(parch(0.36, 0.28, 0.24), [], 0.04, x, 3.56, 0, dark));
    m.box(2 * V, 0.16, 0.95, 0, 4.35, 0.2, carved);
    m.box(2 * V, 0.62, 0.3, 0, 4.5, 0.12, deep);
    stars(m, 2 * V, 0.62, 44, 0.17, 0.2, 0, 4.5, 0.32, lime);
    rope(m, [[-V, 0], [V, 0]], 0.07, 0.18, 0, 4.48, 0.54, carved);
    m.box(2 * V, 0.14, 1.15, 0, 5.12, 0.1, aged).box(2 * V, 0.24, 0.85, 0, 5.26, 0.05, lime);
  });
  if (facing === "east") east(); else if (facing === "west") west(); else flank();
}
/** Row of pierced windows with a leaf over each. */
function screens(n, step, w, x, y, z) {
  m.row(n, step, (u) => {
    m.box(w, 1.25, 0.04, x + u, y, z - 0.42, deep);
    lattice(m, parch(w, 0.72, 0.5), x + u, y, z - 0.16, carved, { cell: 0.28, bar: 0.07, depth: 0.08, kind: "hex" });
    m.ribbon(parch(w + 0.16, 0.72, 0.58), 0.07, 0.05, x + u, y, z, carved);
    m.panel([[-0.07, 0], [0.07, 0], [0.17, 0.2], [0, 0.46], [-0.17, 0.2]], [], 0.07, x + u, y + 1.28, z, carved);
  });
}
/** Upper storey on the north and south: thirteen screens under a parapet of pierced panels. */
function flank() {
  m.at(0, S2, F, 0, () => {
    const P = 1.34, hole = (x, w = 0.86) => shift(parch(w, 0.72, 0.5), x, 0.06), xs = Array.from({ length: 13 }, (_, i) => (i - 6) * P);
    m.panel(rect(-V, 0, V, 1.95), [...xs.map((x) => hole(x)), hole(-9.5, 0.86), hole(9.5, 0.86)], 0.42, 0, 0, -0.42, lime);
    screens(13, P, 0.86, 0, 0.06, 0);
    m.row(14, P, (x) => m.box(0.13, 1.85, 0.1, x, 0, 0, carved));
    m.corbels(2 * V, 0.45, 0.26, 0.3, 0, 1.78, 0, carved, 0.16).box(2 * V, 0.12, 0.62, 0, 2.02, 0.08, aged).box(2 * V, 0.66, 0.4, 0, 2.14, -0.2, lime);
    m.box(2 * V, 0.1, 0.5, 0, 2.72, -0.15, carved);
    m.panel(rect(-V, 0, V, 1.6), xs.concat(-7 * P, 7 * P).map((x) => rect(x - 0.44, 0.2, x + 0.44, 1.32)), 0.34, 0, 2.8, -0.34, lime);
    m.row(15, P, (x, i) => lattice(m, rect(-0.44, 0, 0.44, 1.12), x, 3.0, -0.2, carved, { cell: [0.3, 0.36, 0.26][i % 3], bar: 0.06, depth: 0.08, kind: i % 2 ? "hex" : "diamond" }));
    m.box(2 * V, 0.14, 0.5, 0, 4.28, -0.17, aged);
    // Verandah behind it, open to the roof court.
    m.at(0, 0, -3.1, PI, () => { wall(m, -9.4, 9.4, 2.75, [-3, -2, -1, 0, 1, 2, 3].map((i) => shift(parch(1.95, 1.05, 1.0), i * 2.62, 0)), [], 0.45, 0, 0, -0.45, lime); m.box(18.8, 0.14, 0.6, 0, 2.7, -0.15, carved); m.box(18.8, 0.55, 0.25, 0, 2.8, -0.2, lime); });
    m.box(18.8, 0.2, 3.1, 0, 2.6, -1.6, roof);
  });
}
/** East side: an open central frontispiece with four screens each side and the domed kiosk behind. */
function east() {
  m.at(0, S2, F, 0, () => {
    const P = 1.62, sides = [-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => s * (3.0 + i * P)));
    wall(m, -V, V, 1.95, [parch(1.7, 1.5, 0.45)], sides.map((x) => shift(parch(0.92, 0.72, 0.5), x, 0.06)), 0.42, 0, 0, -0.42, lime);
    for (const s of [-1, 1]) {
      screens(4, P, 0.92, s * (3.0 + 1.5 * P), 0.06, 0);
      const c = s * (V + 1.7) / 2, w = V - 1.7;
      m.corbels(w, 0.45, 0.26, 0.3, c, 1.78, 0, carved, 0.16).box(w, 0.12, 0.62, c, 2.02, 0.08, aged).box(w, 0.5, 0.4, c, 2.14, -0.2, lime);
      const xs = [0, 1, 2, 3].map((i) => s * (3.0 + i * P));
      m.panel(rect(Math.min(s * 1.7, s * V), 0, Math.max(s * 1.7, s * V), 1.5), xs.map((x) => rect(x - 0.52, 0.2, x + 0.52, 1.22)), 0.34, 0, 2.6, -0.34, lime);
      for (const x of xs) lattice(m, rect(-0.52, 0, 0.52, 1.02), x, 2.8, -0.2, carved, { cell: 0.34, bar: 0.06, depth: 0.08, kind: "hex" });
      m.box(w, 0.12, 0.5, c, 4.0, -0.17, aged);
    }
    wall(m, -1.65, 1.65, 3.2, [parch(1.7, 1.5, 1.05, true)], [], 0.7, 0, 0, -0.45, lime);
    m.ribbon(parch(1.95, 1.5, 1.2, true), 0.1, 0.07, 0, 0, 0.25, carved);
    m.corbels(3.3, 0.41, 0.3, 0.4, 0, 2.95, 0.25, carved, 0.18).box(3.6, 0.14, 1.15, 0, 3.22, 0.05, aged);
    frame(m, 3.3, 1.0, 0, 3.36, -0.2, 0.16, 0.3, lime); lattice(m, rect(-1.5, 0, 1.5, 0.7), 0, 3.5, -0.12, carved, { cell: 0.4, bar: 0.07, kind: "hex" });
    // Eight-sided kiosk with a lobed dome.
    m.at(0, 0, -2.9, 0, () => {
      storey(m, 1.85, 3.9, 8, 0, lime, deep, { w: 0.62, spring: 0.62, rise: 0.2, sill: 0.02, core: 1.15 });
      prism(m, [[1.85, 3.9], [2.25, 4.1], [2.25, 4.25], [1.85, 4.35], [1.7, 5.2], [1.8, 5.4], [1.95, 5.5], [1.8, 5.65]], 8, carved);
      crown(m, 2.2, 0.35, 32, 4.25, carved, 0.1);
      lotus(m, 1.7, 2.02, 0.55, 20, 5.5, carved, { curl: 0.08 });
      m.turn([[1.75, 5.95], [2.05, 6.4], [2.15, 6.95], [2.02, 7.5], [1.62, 8.1], [1.0, 8.6], [0.42, 8.9], [0.3, 9.1]], aged, { flutes: 20, depth: 0.12 });
      crown(m, 0.62, 0.3, 14, 8.75, aged, 0.08);
      m.turn([[0.3, 9.0], [0.26, 9.5], [0.42, 9.62], [0.5, 9.95], [0.34, 10.3], [0.1, 10.5]], aged, { seg: 16 });
      finial(m, 0, 10.4, 0, 1.3, gold);
    });
  });
}
/** West side: the back of the roof mosque, with the rounded prayer-niche slab in the middle. */
function west() {
  m.at(0, S2, F, 0, () => {
    const xs = [-1, 1].flatMap((s) => [0, 1, 2, 3, 4, 5, 6].map((i) => s * (2.35 + i * 1.18)));
    m.panel(rect(-V, 0, V, 4.0), xs.flatMap((x) => [shift(parch(0.72, 0.72, 0.42), x, 0.12), shift(parch(0.72, 0.8, 0.42), x, 2.16)]), 0.42, 0, 0, -0.42, lime);
    for (const x of xs) for (const y of [0.12, 2.16]) {
      m.box(0.74, 1.3, 0.04, x, y, -0.44, deep);
      lattice(m, parch(0.72, y > 1 ? 0.8 : 0.72, 0.42), x, y, -0.16, carved, { cell: 0.26, bar: 0.065, kind: "hex" });
      m.ribbon(parch(0.86, y > 1 ? 0.8 : 0.72, 0.5), 0.06, 0.05, x, y, 0, carved);
    }
    m.box(2 * V, 0.1, 0.16, 0, 1.72, 0.05, carved).box(2 * V, 0.1, 0.12, 0, 2.0, 0.03, carved);
    m.corbels(2 * V, 0.45, 0.32, 0.36, 0, 3.62, 0, carved, 0.16).box(2 * V, 0.14, 0.75, 0, 3.92, 0.08, aged);
    m.box(2 * V, 0.42, 0.36, 0, 4.06, -0.16, lime);
    stars(m, 2 * V, 0.42, 30, 0.13, 0.1, 0, 4.06, 0, carved);
    m.merlons(2 * V - 0.6, 0.62, 1.05, 0, 4.46, -0.16, carved, 0.16);
    // Slab behind the prayer niche: plain, round-headed and standing clear of the parapet.
    const slab = [[-1.65, 0]]; for (let i = 0; i <= 14; i++) slab.push([-1.65 * cos((i * PI) / 14), 6.2 + 1.6 * sin((i * PI) / 14)]); slab.push([1.65, 0]);
    m.panel(slab, [], 1.1, 0, 0, -0.6, lime); m.ribbon(slab, 0.2, 0.12, 0, 0, 0.5, carved);
    for (const x of [-5.9, 5.9, -1.95, 1.95]) m.at(x, 4.4, -0.15, 0, () => { m.box(0.5, 1.3, 0.5, 0, 0, 0, lime); lotus(m, 0.24, 0.36, 0.3, 8, 1.25, carved, { curl: 0.04, bulge: 0.02, rows: 3 }); m.cyl(0.24, 0.22, 0.5, 0, 1.5, 0, lime, 10); m.turn([[0.24, 2.0], [0.34, 2.2], [0.3, 2.45], [0.08, 2.7], [0.02, 3.1]], aged, { seg: 12 }); });
    // Prayer hall: five arches to the court under a small arcaded parapet with turrets.
    m.at(0, 0, -5.9, PI, () => {
      wall(m, -9.4, 9.4, 3.7, [-2, -1, 0, 1, 2].map((i) => shift(parch(2.65, 1.45, 1.55, true), i * 3.6, 0)), [], 0.5, 0, 0, -0.5, lime);
      m.row(5, 3.6, (x) => { m.ribbon(parch(2.95, 1.45, 1.75, true), 0.12, 0.08, x, 0, 0, carved); for (const s of [-1, 1]) rosette(m, 0.2, x + s * 1.15, 2.95, 0.03, carved, 6); });
      m.row(6, 3.6, (x) => { for (const y of [1.2, 1.38]) m.box(1.1, 0.12, 0.72, x, y, -0.2, carved); });
      m.corbels(18.8, 0.5, 0.3, 0.45, 0, 3.5, 0, carved, 0.18).box(18.8, 0.14, 0.9, 0, 3.78, 0.1, aged);
      m.arcade(18, 1.02, 0.95, 0.24, 0, 3.92, -0.3, lime, { w: 0.6, spring: 0.36, rise: 0.3, foot: 0.12 });
      m.merlons(18.4, 0.51, 0.36, 0, 4.87, -0.18, carved, 0.14);
      for (const x of [-9.2, -5.4, 5.4, 9.2]) m.at(x, 3.8, -0.15, 0, () => { m.box(0.62, 1.7, 0.62, 0, 0, 0, lime).box(0.8, 0.12, 0.8, 0, 1.66, 0, carved); prism(m, [[0.3, 1.78], [0.27, 2.5], [0.4, 2.62], [0.4, 2.72], [0.27, 2.8]], 8, lime); m.turn([[0.27, 2.8], [0.42, 3.05], [0.36, 3.35], [0.1, 3.62], [0.02, 4.1]], aged, { seg: 12 }); });
      m.box(18.8, 3.7, 0.15, 0, 0, -5.4, deep); m.row(5, 3.6, (x) => m.panel(parch(2.0, 1.4, 1.2), [], 0.05, x, 0, -5.24, inner));
    });
    m.box(18.8, 0.3, 5.7, 0, 3.72, -3.1, roof);
  });
}
["south", "east", "north", "west"].forEach((d, i) => m.at(0, 0, 0, (i * PI) / 2, () => side(d)));

// Four piers, the passages between them and the vault over the crossing.
m.ring(4, () => {
  barrel(m, 11, 5.7, 6.5, 0.4, F - 1.05 - 5.5, 0, 0, 5.5, inner);
  // Two stacked niches on each reveal.
  for (const s of [-1, 1]) m.at(s * 5.5, 0, 8.85, (-s * PI) / 2, () => {
    m.panel(rect(-3.35, 0, 3.35, 5.75), [shift(parch(1.9, 1.5, 0.95, true), 0, 0.75), shift(parch(1.9, 1.05, 0.95, true), 0, 3.6)], 0.5, 0, 0, -0.5, inner);
    m.box(2, 5.2, 0.05, 0, 0.6, -0.52, deep); for (const [y, a] of [[0.75, 1.5], [3.6, 1.05]]) m.ribbon(parch(2.15, a, 1.1, true), 0.12, 0.06, 0, y, 0, carved);
  });
  wall(m, -5.6, 5.6, 14.2, [parch(11, 5.7, 6.5, true)], [], 0.35, 0, 0, 5.3, inner);
});
m.slab(rect(-5.7, -5.7, 5.7, 5.7), [circle(5.1, 40)], 13.6, 0.3, inner);
m.turn(Array.from({ length: 9 }, (_, i) => [5.15 * cos((i * PI) / 16) + 0.01, 13.7 + 2.3 * sin((i * PI) / 16)]), inner, { flutes: 16, depth: 0.03 });
m.ring(4, () => m.box(5.9, 13.2, 5.9, 9.05, 0.1, 9.05, deep));
m.box(2 * F - 1.6, 0.4, 2 * F - 1.6, 0, S1 - 0.42, 0, deep);
m.box(2 * F - 1.6, 0.3, 2 * F - 1.6, 0, S2 - 0.32, 0, roof);
// Broad steps between the minarets.
m.ring(4, (i) => m.steps(i % 2 ? 9 : 19, 3, 0.13, 0.7, 0, 0.1, 15.7, plinth));
// Round pool under the crossing with its fountain and four lamp posts.
m.turn([[2.35, 0.3], [2.35, 0.95], [2.45, 1.0], [2.8, 1.0], [2.85, 0.92], [2.85, 0.3]], plinth, { seg: 40 }).cyl(2.36, 2.36, 0.05, 0, 0.74, 0, pool, 40);
m.turn([[0.5, 0.75], [0.3, 0.95], [0.2, 1.3], [0.75, 1.55], [0.8, 1.62], [0.15, 1.6], [0.12, 1.9], [0.35, 2.05], [0.05, 2.1]], black, { seg: 16 });
m.ring(4, () => { m.cyl(0.09, 0.07, 3.2, 2.55, 0.95, 2.55, black, 8); m.turn([[0.05, 4.1], [0.2, 4.2], [0.24, 4.4], [0.16, 4.6], [0.03, 4.7]], cloth, { seg: 10, x: 2.55, z: 2.55 }); });

// Four minarets, twelve-sided to the third gallery and round above it.
for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.at(x * C, 0, z * C, 0, () => {
  prism(m, [[2.62, 0.3], [2.62, 0.75], [2.42, 0.85], [2.3, 13.35], [2.42, 13.42], [2.42, 13.55], [2.3, 13.62], [2.3, 13.95], [2.46, 14.02], [2.46, 14.2], [2.34, 14.28], [2.36, 14.7]], 12, lime);
  m.ring(12, () => m.rod([0, 0.85, 2.5], [0, 13.35, 2.38], 0.05, carved, 4), PI / 12);
  for (const y of [5.2, 10.2]) m.ring(4, () => m.box(0.26, 0.5, 0.08, 0, y, 2.36, dark), PI / 4);
  studs(m, 2.36, 36, 13.79, 0.17, carved); studs(m, 2.42, 48, 14.36, 0.12, carved);
  // First balcony: large petals, two rows of arches and a pierced parapet.
  lotus(m, 2.36, 3.2, 1.45, 24, 14.62, carved, { curl: 0.16, bulge: 0.09 });
  prism(m, [[3.0, 16.0], [3.34, 16.08], [3.34, 16.2], [3.22, 16.26], [3.22, 16.72], [3.36, 16.8], [3.36, 16.94], [3.26, 17.02], [2.2, 17.04]], 12, carved);
  studs(m, 3.26, 48, 16.4, 0.16, carved); studs(m, 3.26, 72, 16.62, 0.11, aged);
  storey(m, 3.2, 2.1, 12, 17.02, lime, inner, { w: 0.6, sill: 0.06, spring: 0.44, rise: 0.3, core: 2.35 });
  prism(m, [[3.2, 19.1], [3.34, 19.18], [3.34, 19.34], [3.24, 19.42], [3.24, 19.66], [3.34, 19.74], [3.2, 19.84]], 12, carved); studs(m, 3.27, 60, 19.54, 0.13, aged);
  storey(m, 3.14, 1.95, 12, 19.82, lime, inner, { w: 0.62, sill: 0.05, spring: 0.44, rise: 0.33, core: 2.3 });
  prism(m, [[3.14, 21.72], [3.28, 21.8], [3.28, 21.92], [3.1, 21.98]], 12, carved);
  m.ring(12, () => stars(m, 1.72, 0.7, 4, 0.15, 0.14, 0, 21.96, 3.06, lime)); m.cyl(2.95, 2.95, 0.7, 0, 21.96, 0, deep, 24, true);
  prism(m, [[3.2, 22.64], [3.3, 22.7], [3.3, 22.84], [2.9, 22.88], [1.8, 22.9]], 12, carved);
  prism(m, [[2.06, 22.86], [2.06, 23.05], [1.96, 23.12], [1.9, 27.3], [2.02, 27.38], [2.02, 27.52], [1.92, 27.6], [1.94, 28.0]], 12, lime);
  studs(m, 1.97, 32, 27.8, 0.14, carved);
  // Second balcony.
  lotus(m, 1.95, 2.86, 1.2, 36, 27.95, carved, { curl: 0.14, bulge: 0.05 });
  prism(m, [[2.7, 29.1], [3.0, 29.18], [3.0, 29.3], [2.9, 29.36], [2.9, 29.6], [3.02, 29.68], [2.9, 29.78], [2.1, 29.8]], 12, carved); studs(m, 2.93, 48, 29.48, 0.14, aged);
  storey(m, 2.77, 2.2, 12, 29.78, lime, inner, { w: 0.62, sill: 0.07, spring: 0.36, rise: 0.27, core: 2.0 });
  m.turn([[2.77, 31.9], [2.95, 31.98], [2.95, 32.12], [2.7, 32.2], [1.9, 32.22]], carved, { seg: 36 }); crown(m, 2.93, 0.66, 48, 32.1, lime, 0.12);
  m.turn([[2.05, 32.2], [2.05, 32.4], [1.94, 32.46], [1.92, 36.2], [2.02, 36.28], [2.02, 36.4], [1.93, 36.46], [1.94, 36.8]], lime, { seg: 36 }); studs(m, 1.96, 32, 36.6, 0.13, carved);
  // Third balcony.
  lotus(m, 1.94, 2.4, 1.2, 28, 36.7, carved, { curl: 0.12, bulge: 0.05 });
  m.turn([[2.3, 37.86], [2.52, 37.92], [2.52, 38.04], [2.42, 38.1], [2.42, 38.34], [2.52, 38.42], [2.4, 38.52], [1.8, 38.54]], carved, { seg: 36 }); studs(m, 2.44, 42, 38.22, 0.13, aged);
  storey(m, 2.33, 1.45, 12, 38.52, lime, inner, { w: 0.6, sill: 0.06, spring: 0.42, rise: 0.33, core: 1.72 });
  m.turn([[2.33, 39.92], [2.48, 39.98], [2.48, 40.1], [2.2, 40.16], [1.6, 40.18]], carved, { seg: 36 }); crown(m, 2.46, 0.52, 40, 40.08, lime, 0.1);
  // Drum with small niches, petals and the plain bulbous dome.
  storey(m, 1.72, 2.1, 12, 40.16, lime, inner, { w: 0.5, sill: 0.16, spring: 0.36, rise: 0.22, core: 1.45, depth: 0.2 });
  m.turn([[1.72, 42.2], [1.84, 42.28], [1.84, 42.42], [1.74, 42.5], [1.74, 42.76], [1.86, 42.84], [1.86, 42.98], [1.74, 43.06], [1.75, 43.4]], carved, { seg: 36 }); studs(m, 1.77, 36, 42.63, 0.13, aged); studs(m, 1.8, 48, 43.2, 0.1, aged);
  lotus(m, 1.74, 2.0, 0.95, 24, 43.35, carved, { curl: 0.12, bulge: 0.06 });
  m.turn([[1.7, 44.1], [1.86, 44.35], [1.95, 44.7], [1.93, 45.1], [1.78, 45.5], [1.5, 45.86], [1.1, 46.13], [0.6, 46.32], [0.3, 46.42], [0.2, 46.6]], grey, { seg: 40 });
  finial(m, 0, 46.4, 0, 2.3, gold);
  // The dome in the north-east has been cleaned, the others are dark with age.
  if (x > 0 && z < 0) m.turn([[1.72, 44.1], [1.88, 44.35], [1.97, 44.7], [1.95, 45.1], [1.8, 45.5], [1.52, 45.88], [1.12, 46.15], [0.62, 46.34], [0.32, 46.44]], lime, { seg: 40 });
});
// Temple at the foot of the south-east minaret: open front with a printed board under a dark tent roof. Massing only.
m.at(15.0, 0.1, 13.2, 1.01, () => {
  m.box(7.3, 0.4, 4.0, 0, 0, 0, plinth); for (const x of [-3.5, -1.2, 1.2, 3.5]) m.box(0.2, 3.4, 0.2, x, 0.4, 1.85, red); for (const x of [-3.5, 3.5]) m.box(0.2, 3.4, 0.2, x, 0.4, -1.85, red);
  m.box(7.1, 3.2, 0.14, 0, 0.4, -1.85, red); for (const x of [-3.55, 3.55]) m.box(0.12, 3.0, 3.7, x, 0.4, 0, red);
  m.panel([[-3.7, 0], [3.7, 0], [3.7, 0.95], [0.9, 1.25], [0, 1.6], [-0.9, 1.25], [-3.7, 0.95]], [], 0.1, 0, 3.0, 1.95, pink); m.box(7.0, 0.3, 0.12, 0, 2.72, 1.95, gate); m.box(1.7, 1.6, 0.1, 0.2, 0.5, 1.7, cloth);
  m.loft([[-3.9, -2.3], [3.9, -2.3], [3.9, 2.3], [-3.9, 2.3]], [[1, 3.75], [0.99, 3.85, 0.99], [0.97, 5.2, 0.05]], shed);
});
// Small white tent and the yellow barriers round the forecourt, with a blue sheet in the middle.
m.at(13.2, 0, 21.4, 1.01, () => { for (const x of [-1.4, 1.4]) for (const z of [-1.4, 1.4]) m.box(0.07, 2.3, 0.07, x, 0, z, black); m.loft([[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]], [[1, 2.3], [0.97, 2.45], [0.06, 3.3]], cloth); });
const barrier = [[8.6, 20.6], [9.7, 26.0], [18.4, 25.0], [21.4, 20.3], [24.2, 15.2], [25.8, 12.8], [25.6, 10.2], [23.9, 8.2], [21.1, 5.2]];
barrier.slice(1).forEach((b, i) => { const a = barrier[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = i === 3 ? blue : gate; m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), () => { if (k === blue) m.box(l, 1.5, 0.06, 0, 0.05, 0, blue); else { m.box(l, 0.07, 0.07, 0, 1.15, 0, gate).box(l, 0.07, 0.07, 0, 0.2, 0, gate); const n = Math.round(l / 0.17); for (let j = 0; j <= n; j++) m.box(0.045, 0.95, 0.045, -l / 2 + (l * j) / n, 0.2, 0, gate); } }); });
await m.finish({ edge: 2.4, reach: 6 });
