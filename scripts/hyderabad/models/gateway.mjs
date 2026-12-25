// Cyber Gateway, 2003. Two blocks in line, each a pair of leaning office bars with a garden court between them. White
// frame walls close both ends of a block, and a beam with round holes turns each into a giant arch over the court.
// X runs along the bars, plan from the mapped outline. `s` is the distance in from the long side.
import { Model, PI, cos, hypot, mat, min, mix, sin, steel } from "./kit.mjs";
import { beam, fillet, joints, letters } from "./hitec/parts.mjs";
import * as T from "three";
const white = mat(0xdedacf, "smooth", 0.16, 0.5, 0.12), seam = mat(0x9d9a92, "smooth", 0, 0.6), jamb = mat(0xd3d0c6, "concrete", 0.2), blue = mat(0x7fb0d6, "smooth", 0, 0.07, 0.5), bar = mat(0x55748c, "smooth", 0, 0.35, 0.5), pane = mat(0x3f5160, "smooth", 0, 0.12, 0.45),
  stone = mat(0xc9c5ba, "concrete", 0.35), roof = mat(0xb4aea3, "concrete", 0.55), ink = mat(0x3f5a78, "smooth", 0, 0.5), shade = mat(0x2d3338, "smooth", 0, 0.5), lawn = mat(0x64804a, "grass", 0.3), walk = mat(0xb9ad9c, "paving", 0.3), rail = mat(0xd9dadb, "smooth", 0, 0.4, 0.3);
const m = new Model("gateway");
const HALF = 46.3, BASE = -2, TOP = 28, LEAN = 0.32, DEEP = 6.6;
/** Slanted lines of the end walls: distance from the long side at a given height. */
const line = (at, y) => at - LEAN * (26 - y);
const GLASS = 9.6, OPEN = 12.6, SLOT = 22.8, SLOT2 = 26.4, PIER = 33.6;
const quad = (a, b, c, d, material) => m.add(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute([a, b, c, c, b, d].flat(), 3)), material);

/** One leaning bar, seen with its long side facing +Z. */
function office(length) {
  const z = (s) => HALF - s, half = length / 2;
  m.at(0, 0, 0, PI / 2, () => m.panel([[-z(line(GLASS, 2)) , 2], [-z(line(PIER, 2)), 2], [-z(line(PIER, 26.4)), 26.4], [-z(GLASS), 26.4]], [], length, 0, 0, -half, white));
  m.box(length, 0.9, 0.35, 0, 26.4, z(GLASS + 0.2), white).box(length, 0.9, 0.35, 0, 26.4, z(PIER - 0.4), white).box(length, 0.05, PIER - GLASS - 1, 0, 26.4, z((GLASS + PIER) / 2), roof);
  // Recessed ground storey on columns.
  m.box(length, 2 - BASE + 4, 15, 0, BASE - 4, z(15.5), shade); m.row(Math.round(length / 8), 8, (x) => { for (const s of [5.2, 25]) m.cyl(0.42, 0.42, 2 - BASE + 4, x, BASE - 4, z(s), stone, 12); });
  // Leaning glass on the long side, broken by the round core.
  const core = 8.4, g = (x, y, out = 0) => [x, y, z(line(GLASS, y)) + 0.12 + out];
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-half, -core + 1] : [core - 1, half];
    quad(g(a, 2.2), g(b, 2.2), g(a, 25.6), g(b, 25.6), blue);
    const n = Math.round((b - a) / 1.55);
    for (let i = 0; i <= n; i++) beam(m, g(mix(a, b, i / n), 2.2), g(mix(a, b, i / n), 25.6), 0.06, 0.09, [0, 0, 1], bar);
    for (let j = 0; j <= 16; j++) beam(m, g(a, mix(2.2, 25.6, j / 16)), g(b, mix(2.2, 25.6, j / 16)), 0.06, 0.09, [0, 0, 1], bar);
  }
  // Strip windows on the court side, which leans out over the garden.
  const c = (x, y, out = 0) => [x, y, z(line(PIER, y)) - 0.06 - out], [w0, w1] = [-half + 3, half - 3];
  for (let f = 0; f < 6; f++) {
    const y0 = 3.5 + f * 4, y1 = y0 + 1.9, n = Math.round((w1 - w0) / 2.2);
    quad(c(w1, y0), c(w0, y0), c(w1, y1), c(w0, y1), pane);
    for (let i = 0; i <= n; i++) { const x = mix(w0, w1, i / n); beam(m, c(x, y0), c(x, y1), i % 4 ? 0.08 : 0.55, 0.12, [0, 0, -1], i % 4 ? rail : white); }
    beam(m, c(w0, y0 - 0.1, 0.1), c(w1, y0 - 0.1, 0.1), 0.2, 0.4, [0, 0, -1], white); beam(m, c(w0, y1 + 0.1, 0.25), c(w1, y1 + 0.1, 0.25), 0.2, 0.7, [0, 0, -1], white);
  }
  // Round-cornered core halfway along, with tall windows and the lift room above.
  const front = z(6.4), plan = fillet([[-core, z(15)], [-core, front, 6.5], [core, front, 6.5], [core, z(15)]], 9);
  m.slab(plan, [], BASE - 4, 34, white).slab(plan, [], 30, 0.5, white).box(9, 4.6, 9, -1.5, 30, z(16.5), white).box(24, 2.6, 8, 0, 27.3, z(18), white);
  for (const [y0, h] of [[5, 6.4], [13.6, 9.2], [25.6, 2.2]]) { m.box(h < 3 ? 2 : 4.4, h, 0.12, h < 3 ? 3.1 : 1.9, y0, front, blue); if (h > 3) { m.row(4, 1.4, (x) => m.box(0.08, h, 0.2, 1.9 + x, y0, front, bar)); for (let i = 1; i < h / 2; i++) m.box(4.4, 0.08, 0.2, 1.9, y0 + 2 * i, front, bar); } }
  for (let y = 1.5; y < 30; y += 1.55) m.slab(fillet([[-core - 0.03, z(14)], [-core - 0.03, front + 0.03, 6.5], [core + 0.03, front + 0.03, 6.5], [core + 0.03, z(14)]], 9), [], y, 0.05, seam);
  // Rooftop plant behind the parapet.
  m.row(7, length / 8, (x, i) => { if (i !== 3) for (const d of [-3, 3]) { m.box(3.4, 1.9, 2.4, x, 26.4, z(21 + d), rail); m.cyl(0.8, 0.8, 0.25, x, 28.3, z(21 + d), steel, 12); } });
  m.rod([6, 30, z(14)], [6, 36, z(14)], 0.16, steel, 6);
}

/** Frame wall across one end of a block, its outer face towards +Z. */
function portal(named) {
  const at = (s, side) => side * (HALF - s), hole = (y0, y1, side) => fillet([[at(1.7, side), y0, 0.5], [at(line(OPEN, y0), side), y0, 1], [at(line(OPEN, y1), side), y1, 1.6], [at(1.7, side), y1, 0.5]], 4);
  const rows = [[1, 8.4], [9.9, 17.2], [18.7, 26]], slots = [-1, 1].map((side) => [[at(line(SLOT, 1.2), side), 1.2], [at(line(SLOT2, 1.2), side), 1.2], [at(line(SLOT2, 27), side), 27], [at(line(SLOT, 27), side), 27]]);
  const eyes = Array.from({ length: 5 }, (_, i) => Array.from({ length: 20 }, (_, k) => [(i - 2) * 3.7 + 1.15 * cos((k * PI) / 10), 26 + 1.15 * sin((k * PI) / 10)]));
  const leg = (y) => HALF - line(PIER, y);
  const outline = fillet([[-HALF, BASE - 4], [-leg(BASE), BASE - 4], [-leg(BASE), BASE], [-leg(23.6), 23.6, 1.6], [leg(23.6), 23.6, 1.6], [leg(BASE), BASE], [leg(BASE), BASE - 4], [HALF, BASE - 4], [HALF, TOP], [-HALF, TOP]], 5);
  m.panel(outline, [...rows.flatMap(([a, b]) => [hole(a, b, -1), hole(a, b, 1)]), ...slots, ...eyes], DEEP, 0, 0, -DEEP, white);
  const inside = (x, y) => { const s = HALF - Math.abs(x); if (y < BASE || y > TOP) return false; if (Math.abs(x) < leg(min(y, 23.6)) && y < 23.7) return false; if (s > line(SLOT, y) && s < line(SLOT2, y) && y > 1 && y < 27) return false; if (rows.some(([a, b]) => y > a && y < b && s > 1.7 && s < line(OPEN, y))) return false; return !eyes.some((e, i) => hypot(x - (i - 2) * 3.7, y - 26) < 1.3); };
  joints(m, [-HALF, HALF, BASE, TOP], 1.5, 0.01, seam, inside);
  for (const side of [-1, 1]) {
    // The slot holds an open steel stair that folds back on itself at every floor.
    m.panel(slots[side < 0 ? 0 : 1].map(([x, y]) => [x, y]), [], 0.2, 0, 0, -2.4, shade);
    for (let f = 0; f < 6; f++) {
      const y0 = 1.4 + f * 4.1, mid = line((SLOT + SLOT2) / 2, y0 + 2), x = (d) => at(mid + d, side);
      beam(m, [x(-3), y0, 0.6], [x(2.6), y0 + 2.05, 0.6], 0.32, 1.3, [0, 0, 1], jamb); beam(m, [x(2.6), y0 + 2.05, 1.95], [x(-3 + LEAN * 4.1), y0 + 4.1, 1.95], 0.32, 1.3, [0, 0, 1], jamb);
      m.box(1.7, 0.3, 2.8, x(-3.6), y0 - 0.25, 1.2, jamb); m.box(1.7, 0.3, 2.8, x(3.2), y0 + 1.85, 1.2, jamb); beam(m, [x(-1), y0 + 0.6, -2], [x(-1), y0 + 0.6, 0.4], 0.3, 0.5, [0, 1, 0], jamb);
      for (const [a, b, z] of [[[-4.3, y0], [2.6, y0 + 2.05], 1.25], [[4, y0 + 2.05], [-3 + LEAN * 4.1, y0 + 4.1], 2.6]]) {
        for (const h of [0.55, 1.05]) m.rod([x(a[0]), a[1] + h, z], [x(b[0]), b[1] + h, z], 0.045, rail, 5);
        for (let i = 0; i <= 5; i++) m.rod([x(mix(a[0], b[0], i / 5)), mix(a[1], b[1], i / 5), z], [x(mix(a[0], b[0], i / 5)), mix(a[1], b[1], i / 5) + 1.05, z], 0.035, rail, 4);
      }
    }
    if (named) m.at(side * HALF, 0, -DEEP / 2, side * PI / 2, () => letters(m, "CYBER GATEWAY", 1.2, 0, 24.6, 0.01, ink, { down: true, bold: 0.17, step: 1.02 }));
  }
}

for (const [b, x0, x1] of [[0, -116.9, -6.6], [1, 7.5, 116]]) {
  const c = (x0 + x1) / 2, length = x1 - x0;
  m.at(c, 0, 0, 0, () => {
    for (const turn of [0, PI]) m.at(0, 0, 0, turn, () => office(length - 2 * DEEP + 0.4));
    m.at(length / 2, 0, 0, PI / 2, () => portal(b === 1)); m.at(-length / 2, 0, 0, -PI / 2, () => portal(false));
    // Beams across the court, and the garden walk below.
    const gap = 2 * (HALF - PIER);
    for (let i = 1; i < 9; i++) m.box(1, 2.2, gap + 1.4, -length / 2 + (i * length) / 9, 24, 0, white);
    m.box(length - 2, 0.3, 40, 0, BASE - 0.4, 0, lawn).box(length + 6, 0.36, 7, 0, BASE - 0.4, 0, walk);
    m.row(9, length / 9, (x) => m.box(4, 0.7, 5, x, BASE, (x > 0 ? 1 : -1) * 8, stone).box(3.6, 0.5, 4.6, x, BASE + 0.4, (x > 0 ? 1 : -1) * 8, lawn));
  });
}
await m.finish({ edge: 6, reach: 9, ground: -2.4 });
