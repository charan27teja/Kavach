// node scripts/hyderabad/campus/birla.mjs   Hill of Birla Mandir: woods on the slopes, the garden on top, the forecourt.
//
// The buildings, boulders, stairs and terraces are in models/birla.mjs. The forecourt and the drive come from
// OpenStreetMap and three pictures taken there in 2014, 2023 and 2024 with fitted cameras (tmp/lm/l/pts5.py), about 3 m.
// The woods follow the telephoto view from Tank Bund; single trees on the slopes are not surveyed.
import { circle, ease, hash, lane, survey } from "./kit.mjs";

const ring = [[-54, -44], [-38, -53], [4, -57], [22, -55], [41, -51], [50, -36], [52, -18], [59, -2], [70, 14], [79.6, 28], [80.6, 54], [84, 58], [83, 73], [70.6, 72], [58, 72.6], [46, 72], [37, 66], [34.4, 58.6], [27, 60.4], [14, 57], [4, 55], [-13, 42], [-15.4, 14], [-46, 6], [-56, -12]];
const s = await survey({ id: "birla", at: [78.469196, 17.406064], turn: 0, ring, landmarks: ["birla"] });
const plain = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

s.surface("dry", ring);
// Bare granite shows through on the northern slope; the garden between the wings and on the southern top is watered.
s.surface("earth", [[-52, -42], [-30, -48], [4, -50], [34, -50], [38, -44], [16, -42], [-40, -38], [-50, -14]], 3);
s.surface("lawn", [[19.2, -20.8], [28.4, -20.8], [28.4, 11], [35, 12], [36, 32], [30, 40], [6, 42], [-8, 34], [-13, 18], [-14, 6], [7, 5], [7, 17], [19.2, 17]], 1);
s.surface("concrete", lane(ease([[23.8, -18], [23.8, 10], [28, 20], [32, 28], [36.4, 31.6]]), 2.4)); s.surface("concrete", lane(ease([[10.2, 35.6], [18, 34], [27, 30], [33, 30]]), 2.2));
// Forecourt of worn concrete before the shrines, and the drive that comes up from the west.
s.street("asphalt", ease([[30, 58], [35.4, 63], [46, 69], [58, 70], [70, 67]]), 4.8);
s.surface("concrete", [[67.6, 45], [79.4, 47], [80.4, 55], [83, 59], [82, 72], [71, 71], [62, 70.6], [61.6, 67.6], [68, 53]]);
s.surface("concrete", lane([[69.6, 51], [68.4, 46.6], [66.8, 30], [62, 14], [54, 2], [47.4, -3.4]], 6.4));

// What the model draws at other heights than the ground: terrace, boulders and stairs. Trees keep off them.
s.block([[66.6, 45.2], [67.6, 52.4], [61.4, 68], [49.6, 68], [39.6, 60.6], [39.8, 50], [50, 47]], "terrace");
s.block([[42, 50], [40, 34], [54, 31], [62, 34], [68, 40], [66, 45], [50, 50]], "boulders");
s.block(lane([[69.6, 51], [68.4, 46.6], [66.8, 30], [62, 14], [54, 2], [47.4, -3.4]], 6), "stairs");
s.block(circle(74, 44, 3.2, 10), "boulder"); s.block(plain(33.6, 30.6, 40, 36.4), "bridgehead"); s.block([[36, 36], [38.4, 35.6], [43, 52], [40.6, 52.6]], "bridge");

// Great fig and neem trees of the hilltop, clipped cypresses at the shrines.
for (const [x, z, r, k, tall] of [[13, 28, 7.2, 3, 17], [2, 24, 5.6, 0, 14], [26, 38, 4.6, 0, 12], [-6, 40, 4.4, 0, 12], [24, 6, 2.6, 3, 7], [24, -12, 2, 0, 6], [12, 44, 4.6, 0, 11], [27, 48, 5, 0, 13], [31.4, 22, 2.6, 0, 7]]) s.tree(x, z, r, k, { most: 5, tall });
for (const [x, z] of [[61.4, 32], [58.4, 28.4], [54.4, 25.6]]) s.tree(x, z, 1.2, 1, { most: 3, tall: 8 });
s.tree(75.6, 63, 3, 3, { most: 3, tall: 6 }); // the almond tree in its railing before the terrace
// Thick scrub and wood down the slopes.
const wild = [0, 0, 3, 0, 2, 3];
s.wood([[-53, -46], [-38, -52], [4, -56], [22, -54], [41, -50], [48, -36], [40, -46], [20, -48], [-34, -50], [-52, -40]], 5.4, [2, 3.8], wild);
s.wood([[-55, -40], [-46, -36], [-46, 4], [-55, -12]], 5, [2, 3.6], wild);
s.wood([[45, -44], [50, -36], [52, -18], [59, -2], [70, 14], [79, 28], [79.6, 40], [70, 40], [70, 28], [64, 12], [50, -4], [49, -26], [36, -44]], 5, [2, 4], wild);
s.wood([[-14, 8], [-15, 16], [-13, 41], [4, 54], [14, 56], [27, 59], [33, 56], [38, 48], [36, 40], [20, 46], [4, 44], [-8, 36]], 5.4, [2.2, 4.4], wild);
for (let i = 0; i < 230; i++) { const x = -54 + 132 * hash(i, 3), z = -54 + 112 * hash(5, i); s.shrub(x, z, 0.6 + 0.9 * hash(i, i + 2)); }
// Cars and motorcycles on the forecourt.
for (const [x, z, t, k] of [[72.4, 58, 0.5, 0], [75.4, 57, 0.5, 0], [78.4, 56, 0.5, 2], [80.6, 66, 1.4, 1], [66.4, 67.4, 1.5, 0], [70.6, 68.6, 1.5, 2], [73.4, 50.6, 0.2, 6], [74.6, 50.8, 0.2, 4], [75.8, 51, 0.2, 6], [77, 51.2, 0.2, 4], [78.2, 51.4, 0.2, 6], [79, 60.4, 2, 5]]) s.park(x, z, t, k);
s.finish();
