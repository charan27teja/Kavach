// Teaching block of Sreenidhi Institute (SNIST), used twice: four storeys, yellow and white, with a tall entrance between
// two raised piers, open stair balconies at both ends of the front bay and solar panels on the roof. Colours, bays and
// levels follow ground photographs of both blocks; width and depth come from drone stills and the mapped outlines. The
// storey height of 3.75 m is an estimate from the same pictures.
import { Model, black, mat, mass, pane, quad, roof, shade, solar, steel, water, white } from "./snist-kit.mjs";
const m = new Model("snist-block"), PI = Math.PI, F = 3.75, TOP = 4 * F, W = 23.2, B = 18, Z0 = -19.9, Z1 = 12.9, Z2 = 20.4, OPEN = 4.2, END = Z1 - OPEN;
const gold = mat(0xe6d68c, "plaster", 0.16), pink = mat(0xdcae98, "plaster", 0.15), slate = mat(0x767d8b, "plaster", 0.18), clay = mat(0xb5785f, "plaster", 0.2), louvre = mat(0x202225, "smooth", 0.05, 0.6), mirror = mat(0x6d8797, "smooth", 0, 0.12, 0.45), sash = mat(0xe9e7df, "smooth", 0.05, 0.5), cover = mat(0xddd5bf, "concrete", 0.3), rubble = mat(0x9a8f80, "rubble", 0.6), step = mat(0xcfc8b8, "concrete", 0.3), dim = mat(0x4a4843, "plaster", 0.2), rail = mat(0x57636f, "smooth", 0.05, 0.45);
const rect = (a, b, c, d) => [[a, d], [c, d], [c, b], [a, b]], well = rect(-4.7, -8.6, 4.7, 2.4), front = Z2 - 0.9, HALL = 2.35;
const plan = [[-W, Z0], [W, Z0], [W, END], [B, END], [B, front], [-B, front], [-B, END], [-W, END]], low = [[-W, Z0], [W, Z0], [W, END], [B, END], [B, front], [HALL, front], [HALL, front - 4.6], [-HALL, front - 4.6], [-HALL, front], [-B, front], [-B, END], [-W, END]];
m.slab(plan, [], -1.2, 1.5, white).slab(low, [], 0.3, 6.4, white).slab(plan, [], 6.7, 3 * F - 6.7, white).slab(plan, [well], 3 * F, F - 0.1, white).slab(plan, [well], TOP - 0.1, 0.12, roof).slab(well, [], 3 * F, 0.3, rubble);
m.box(3.4, 3.1, 3.2, 0.6, 3 * F, -2.6, white).box(3.8, 0.2, 3.6, 0.6, 3 * F + 3.1, -2.6, roof).box(1.1, 0.5, 2.2, -3, 3 * F + 0.3, -6, white);
/** Pair of dark sashes set back in an opening w wide and h high, standing on y. */
const pair = (x, y, w, h, z) => m.box(w, h, 0.06, x, y, z, pane).box(0.06, h, 0.08, x, y, z + 0.03, sash).box(w, 0.06, 0.08, x, y, z + 0.03, sash).box(w, 0.06, 0.08, x, y + h - 0.06, z + 0.03, sash).box(0.06, h, 0.08, x - w / 2 + 0.03, y, z + 0.03, sash).box(0.06, h, 0.08, x + w / 2 - 0.03, y, z + 0.03, sash);
const hole = (x, y, w, h) => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];

m.at(0, 0, front, 0, () => {
  for (const s of [-1, 1]) {
    // Wing: d is the distance from its outer corner. Six windows on every floor, unevenly spaced as photographed.
    const X = (d) => s * (B - d), at = [0.95, 3, 4.4, 6.4, 7.8, 9.6], w = 10.5, c = X(w / 2);
    // Two lower floors: slate panels between yellow fins, windows straight under each beam.
    m.box(w, 0.55, 0.62, c, 0, 0.2, gold).box(w, 0.26, 0.85, c, 2.34, 0.3, gold);
    for (const [y0, y1] of [[0.55, 2.34], [2.6, 6]]) { m.box(w, y1 - y0, 0.1, c, y0, 0.04, slate); if (y1 > 5) m.box(w, 0.05, 0.05, c, 3.7, 0.1, dim); }
    for (let i = 0; i <= 6; i++) m.box(0.26, 5.6, 0.55, X(Math.min(w - 0.13, Math.max(0.13, i * 1.75))), 0.5, 0.26, gold);
    for (let i = 0; i < 6; i++) for (const y of [1.22, 4.86]) pair(X((i + 0.5) * 1.75), y, 1.24, 1.08, 0.11);
    // Second floor: a yellow band standing forward, one white and one pink panel let into it.
    m.panel([[Math.min(X(0), X(w)), 6], [Math.max(X(0), X(w)), 6], [Math.max(X(0), X(w)), 10.15], [Math.min(X(0), X(w)), 10.15]], [...[0, 2, 5].map((i) => hole(X(at[i]), 8.6, 0.95, 1.05)), hole(X(3), 6.35, 1.5, 3.4), hole(X(7.1), 7.05, 2.9, 2.75)], 0.62, 0, 0, 0, gold);
    m.box(1.5, 3.4, 0.4, X(3), 6.35, 0.1, white).box(2.9, 2.75, 0.4, X(7.1), 7.05, 0.1, pink); for (const [i, d] of at.entries()) pair(X(d), 8.6, 0.95, 1.05, i === 1 || i > 2 && i < 5 ? 0.32 : 0.2); m.box(w + 0.1, 0.12, 0.75, c, 10.15, 0.3, gold);
    // Top floor in white with windows under a yellow ledge, then a parapet of white and pink bays.
    m.box(w, 13.5 - 10.27, 0.36, c, 10.27, 0.18, white).box(w, 0.05, 0.05, c, 11.3, 0.37, cover); for (const d of at) pair(X(d), 12.32, 0.98, 1.1, 0.35); for (const d of [0.12, 3.5, 6.9]) m.box(0.16, 3.2, 0.12, X(d), 10.3, 0.4, white);
    m.box(w + 0.15, 0.2, 1.05, c, 13.5, 0.42, gold).box(6.9, 2.35, 0.36, X(3.45), 13.7, 0.18, white).box(7, 0.12, 0.5, X(3.45), 16.05, 0.18, white).box(3.6, 1.45, 0.36, X(8.7), 13.7, 0.18, pink); for (const d of [0.14, 3.5, 6.86]) m.box(0.2, 2.4, 0.2, X(d), 13.7, 0.42, white); m.box(6.8, 0.05, 0.05, X(3.45), 14.3, 0.37, cover);
    for (const y of [15.4, 15.7, 16]) m.box(3.5, 0.05, 0.05, X(8.7), y, 0.15, rail); for (let i = 0; i < 5; i++) m.box(0.05, 0.9, 0.05, X(7.1 + i * 0.85), 15.15, 0.15, rail);
    // Raised pier beside the entrance, its top sloping up towards the middle.
    const a = s * 3.5, b = s * 7.5; m.panel([[a, -0.3], [b, -0.3], [b, 15.5], [a, 16.8]], [0, 1, 2, 3].flatMap((k) => [4.45, 6.5].map((x) => hole(s * x, k * F + 1.1, 1, 1.08))), 1.15, 0, 0, 0, gold); for (let k = 0; k < 4; k++) for (const x of [4.45, 6.5]) { pair(s * x, k * F + 1.1, 1, 1.08, 0.55); m.box(1.04, 0.05, 0.6, s * x, k * F + 1.06, 0.85, sash); }
    m.box(1.15, 6.7, 1, s * 2.92, 0, 0.5, gold);
    // Black louvres beside the glass of the two upper floors.
    for (const y of [7.2, 10.8]) { m.box(1.1, 3.1, 0.3, s * 2.75, y, 0.3, louvre); for (let i = 0; i < 13; i++) m.box(1.16, 0.07, 0.42, s * 2.75, y + 0.08 + i * 0.235, 0.36, louvre); m.box(0.36, 3.1, 0.5, s * 1.98, y, 0.3, gold); }
  }
  // Middle: glass on two floors between pink ledges, and an open hall behind the entrance.
  for (const y of [7.2, 10.8]) { m.box(3.7, 3.1, 0.1, 0, y, 0.1, mirror); for (let i = 0; i <= 4; i++) m.box(0.05, 3.1, 0.1, -1.6 + i * 0.8, y, 0.17, dim); for (let i = 1; i < 4; i++) m.box(3.3, 0.05, 0.1, 0, y + i * 0.78, 0.17, dim); }
  for (const [y, h, d] of [[6.68, 0.52, 1.75], [10.3, 0.5, 1.6], [13.9, 0.5, 1.75]]) m.box(6.98, h, d, 0, y, d / 2 - 0.1, pink); m.box(6.98, 0.95, 0.5, 0, 14.4, 0.2, gold); for (const x of [-2.3, 0, 2.3]) m.box(0.34, 1.5, 0.4, x, 14.6, 0.2, gold); for (const y of [15.45, 15.75, 16.05]) m.box(6.9, 0.05, 0.05, 0, y, 0.2, rail);
  m.box(2 * HALL, 0.36, 4.6, 0, 0.1, -2.3, step).box(2 * HALL, 0.45, 1.4, 0, 3.4, -3.9, white).box(2 * HALL, 0.7, 0.14, 0, 3.85, -3.25, white).box(2 * HALL, 1.25, 0.08, 0, 4.6, -4.5, pane).box(2 * HALL, 2.9, 0.08, 0, 0.46, -4.5, shade); for (let i = 0; i <= 5; i++) m.box(0.06, 1.25, 0.1, -2.3 + i * 0.92, 4.6, -4.44, sash); m.box(1.1, 0.55, 0.05, 0, 3.55, -3.17, rail);
  m.steps(2 * HALL + 0.6, 3, 0.15, 0.36, 0, 0, 0.6, step);
});
for (const s of [-1, 1]) {
  // End wall of the front bay: white above, slate below, without a single opening.
  m.box(0.14, 7.6, front - END, s * (B + 0.02), 0, (END + front) / 2, slate).box(0.36, 1.2, front - END, s * (B - 0.15), TOP - 0.15, (END + front) / 2, white);
  // Open stair with deep yellow balconies on every landing and terracotta walls inside.
  const x = (s * (B + W + 0.5)) / 2, w = W + 0.5 - B, z = END + (OPEN + 0.5) / 2, d = OPEN + 0.5;
  m.box(2.7, TOP - 0.6, 0.1, s * (B + 1.5), 0, END + 0.06, clay).box(2.3, TOP - 0.6, 0.08, s * (W - 1.1), 0, END + 0.05, shade); for (let k = 1; k < 4; k++) m.box(1.2, 2.1, 0.1, s * (W - 1), k * F, END + 0.1, clay);
  for (const [y, h] of [[0, 1.05], [3, 1.5], [6.75, 1.5], [10.5, 1.5], [13.6, 1.95]]) { m.box(w, h, 0.22, x, y, END + d - 0.11, gold).box(0.22, h, d, s * (W + 0.39), y, z, gold); if (y) m.box(w, 0.22, d, x, y > 13 ? 14.9 : y + 0.35, z, gold); }
  for (let k = 0; k < 4; k++) m.at(s * (B + 2.6), 0, END + 1.5, s > 0 ? 0 : PI, () => m.panel([[-2, k * F + 0.4], [2, k * F + 2.2], [2, k * F + 1.95], [-2, k * F + 0.15]], [], 1.3, 0, 0, -0.65, cover));
  m.box(0.4, TOP, 0.4, s * (W - 0.9), 0, Z1 - 0.7, gold);
  // Slate fin between the stair and the long side, taller than the parapet.
  m.box(2.1, TOP + 2, 0.75, s * (W + 0.05), 0, END - 0.1, slate); m.rod([s * (B + 0.3), 0, END + 0.25], [s * (B + 0.3), TOP, END + 0.25], 0.07, black);
  // Long side: ledges over the windows, yellow bands below them upstairs and slate ones on the two lower floors.
  m.at(s * W, 0, (Z0 + END) / 2 - 0.3, (s * PI) / 2, () => {
    const l = END - Z0 - 0.6, n = 9, b = l / n;
    for (let k = 0; k < 4; k++) {
      const y = k * F; m.box(l, 1.2 + (k ? 1.05 : 0), 0.24, 0, y - (k ? 1.05 : 0), 0.1, k > 1 ? gold : slate).box(l, 1.3, 0.06, 0, y + 1.2, 0.03, pane).box(l, 0.16, 1.05, 0, y + 2.52, 0.5, white).box(l, 0.1, 0.4, 0, y + 1.16, 0.2, white);
      m.row(n * 4, b / 4, (u, i) => m.box(i % 4 ? 0.06 : 0.3, 1.3, 0.12, u - b / 8, y + 1.2, 0.08, i % 4 ? sash : white));
    }
    m.row(n + 1, b - 0.02, (u) => m.box(0.2, TOP - 1.2, 0.85, u, 0.2, 0.42, white)); m.box(l, 1.2, 0.3, 0, TOP - 0.15, -0.12, white).box(l, 0.12, 0.45, 0, TOP + 1.05, -0.12, white); m.row(n + 1, b - 0.02, (u) => m.box(0.24, 2.3, 0.2, u, TOP - 1.2, 0.1, white));
  });
}
// Rear, not photographed from the ground: rows of small windows between two slots, as the drone stills suggest.
const small = (x, y, w, h, z) => m.box(w + 0.2, h + 0.2, 0.08, x, y - 0.1, z + 0.03, sash).box(w, h, 0.06, x, y, z + 0.06, pane).box(0.05, h, 0.05, x, y, z + 0.09, sash).box(w + 0.4, 0.09, 0.42, x, y + h + 0.14, z + 0.2, white);
m.at(0, 0, Z0, PI, () => {
  m.box(17, TOP + 0.95, 0.5, 0, 0, 0.1, white); for (const k of [1, 2, 3]) m.row(8, 1.95, (u) => small(u, k * F + 1.2, 1.15, 0.95, 0.34)); m.row(6, 2.6, (u) => small(u, 1.1, 1.3, 1.3, 0.34));
  for (const s of [-1, 1]) { m.box(1.9, TOP - 0.3, 0.1, s * 9.6, 0, 0.04, shade).box(12.6, TOP + 0.95, 0.5, s * 16.9, 0, 0.1, white); for (let k = 1; k < 4; k++) m.box(1.9, 0.9, 0.3, s * 9.6, k * F - 0.2, 0.12, white); for (const k of [1, 2, 3]) small(s * 21.4, k * F + 1.2, 0.9, 0.95, 0.34); }
  m.box(2 * W, 0.12, 0.45, 0, TOP + 0.95, -0.1, white);
});
// Roof: two long flat covers either side of the light well, solar panels around them, a stair head, a tank and a steel frame.
for (const s of [-1, 1]) { m.box(4.7, 1.15, 23.6, s * 7.7, TOP, -7.2, cover).box(4.95, 0.12, 23.9, s * 7.7, TOP + 1.15, -7.2, white); for (let i = 1; i < 5; i++) m.box(4.95, 0.05, 0.12, s * 7.7, TOP + 1.26, -19 + i * 4.72, roof); }
for (const [a, b, c, d] of [[-22.4, -18.8, -10.6, 7.8], [10.6, -18.8, 22.4, 7.8], [-13.6, 9.2, 16.6, 17.8], [-4.6, -18.9, 4.6, -9.4]]) solar(m, a, b, c, d, TOP);
water(m, -15.8, TOP + 0.5, 12.2); mass(m, quad(-17.6, 10.6, -14.2, 14), TOP + 0.6, white, { foot: TOP - 0.2, up: 0.2 }); m.box(1.6, 1.1, 1.3, -16.4, TOP, 16.2, white);
for (const x of [-22.6, -19.4]) for (const z of [-19.4, -17.2]) m.box(0.18, 2.6, 0.18, x, TOP, z, white); m.box(3.6, 0.16, 2.6, -21, TOP + 2.6, -18.3, white).box(0.1, 1.4, 0.1, 6, TOP, 18.6, steel);
await m.finish({ edge: 5, reach: 7 });
