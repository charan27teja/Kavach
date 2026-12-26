// node scripts/hyderabad/campus/mjmarket.mjs   Ground of the Moazzam Jahi Market: the round court, the yards on both sides of the
// clock tower with their old trees and parked two-wheelers, the lane behind the north range and the footpaths round the block.
//
// Metres east and south of the market's point; C([u, v]) is the grid of the building. Read from an aerial picture laid on the
// mapped outlines. The fruit sellers along the court's west side stand as in the picture, the others are typical.
import { survey } from "./kit.mjs";

const T = 0.0606, ring = [[-67.5, 0.5], [-49.5, -17], [-36.5, -28.4], [-12.4, -38], [16.5, -37], [43, -28.4], [64, -15], [62.4, -6], [44.6, 15.4], [16, 55.6], [9, 60.8], [-1, 61.2], [-9, 57.6], [-38, 27.4]];
const P = await survey({ id: "mjmarket", at: [78.475064, 17.384558], turn: T, ring, town: 260 });
const { C, surface, street, tree, row, park, stall, shrub } = P, K = (pts) => pts.map(C);
surface("concrete", ring); surface("asphalt", K([[-47, 14], [-28, 8], [-24, 22], [-11, 31], [-11, 41], [-19, 46]]), 0.6); surface("asphalt", K([[33, 6], [48, 11], [21, 45], [12, 40], [12, 31], [24, 20]]), 0.6);
surface("asphalt", K([[-44, -18], [-34, -19.6], [-31, -14], [-20, -12.4], [-15, -9.4], [-40, -9.6], [-45, -16]]), 0.4); surface("asphalt", K([[44, -20], [36, -22], [30.4, -16], [20, -12.4], [15, -9.4], [40, -11], [45, -18]]), 0.4);
surface("dry", K([[-37, -25], [-24, -29.6], [0, -33], [24, -31], [40, -27], [42, -31], [16, -39], [-14, -39.4], [-38, -30.4]]), 0.5);
for (const [a, b] of [[[-49, 16.6], [-20.6, 49]], [[49, 16.6], [20.6, 49]]]) street("earth", K([a, b]), 3, { soft: 0.6, walk: true });
// Old trees: a closed row on the bank behind the north range, broad crowns in the eastern yard, young ones along the western railing.
for (const t of [[-27, -32.6, 4.4, 3], [-18, -35.4, 4.6], [-9, -36, 4.6, 3], [0.5, -36, 4.8, 3], [10, -35.6, 4.6], [19.5, -34.4, 4.8, 3], [29, -31.8, 4.6], [38, -28.8, 4.2, 3], [44, 9.6, 4.6, 3], [38, 18, 5.2, 3], [32.6, 27, 5.2, 3], [27, 35.6, 5, 3], [22.4, 43.4, 3.6], [30.6, 14, 3.4], [55, -26, 2.6], [-39.6, 14.4, 2.8]]) tree(t[0], t[1], t[2], t[3] ?? 0, { most: 5 });
row(K([[-45.6, 16], [-21.6, 43.6]]), 6.4, 2.4, 0, { most: 2 }); for (const [u, v] of [[-13.6, 45], [14.4, 46.4], [23, 47.6]]) tree(...C([u, v]), 2.2, 2, { most: 4 });

for (let i = 0; i < 30; i++) shrub(...C([-35 + i * 2.4, -31.4 - 0.9 * Math.sin(i * 1.7) + 0.006 * (i - 14.5) ** 2]), 0.7);
// Fruit sellers in the court.
const hue = [3, 5, 2, 0, 4, 8, 1];
[[-15.4, 6.6, 1.2], [-15.8, 3.4, 1.45], [-12.6, 10.6, 0.9], [-9.6, 13, 0.62], [15.8, 3.6, -1.45], [15, 7.6, -1.15], [12.4, 10.8, -0.85], [-6.6, -13.6, -0.45], [-10.2, -11.6, -0.7], [6.6, -13.6, 0.45], [10.2, -11.6, 0.7]].forEach(([u, v, t], i) => stall(...C([u * 0.93, v * 0.93]), T + Math.PI + (Math.abs(u) < 11 && v < 0 ? Math.PI - t : t + (v > 0 ? 0 : 0)), 2.1, 1.3, hue[i % 7], i % 3 ? 2 : 0));
// Two-wheelers in rows in the western yard, cars and rickshaws in the other corners.
for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) if ((r * 7 + i * 3) % 8) park(...C([-28.6 + i * 1.25 + r * 2.3, 27.6 + r * 3.6 + i * 1.02]), T + 0.75, (i + r) % 4 ? 4 : 6);
for (let i = 0; i < 9; i++) park(...C([-42 + i * 1.05, 13 + (i % 2) * 0.2]), T + 0.2, 4);
for (const [u, v, t, k] of [[-38.6, -13.4, 0.7, 1], [-34.6, -12.4, 0.9, 0], [-24.6, -11.2, 1.5, 3], [-21, -11, 1.5, 3], [22, -11.4, 1.6, 1], [27.6, -12.2, 1.6, 0], [34.6, -14.8, 0.9, 2], [39.4, -17.4, 0.8, 3], [22, 27, 0.5, 2], [28.4, 24.4, 1.2, 1], [15, 36, 0.1, 3], [15.4, 33, 0.1, 3], [36, 11, 1.2, 0]]) park(...C([u, v]), T + t, k);
P.finish();
