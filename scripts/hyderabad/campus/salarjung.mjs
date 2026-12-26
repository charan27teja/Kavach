// node scripts/hyderabad/campus/salarjung.mjs   Front grounds of the Salar Jung Museum and the river terrace below them.
//
// Metres east and south of the museum's point. The drives are mapped; the coconut palms and the trees along the railing were
// placed with the sight lines of two photographs whose cameras are known (tmp/lm/m-joint.py, m-ray.py). The lawns, the lane
// behind the western block and the trees there are estimated. Walls, gate and railings: models/salarjung-yard.mjs and -bank.mjs.
import { ease, survey } from "./kit.mjs";

const road = [[-148, -37.9], [-67.1, -61.6], [18.4, -100.2], [99.9, -135.3], [142.7, -161.3]];
const off = (line, d) => line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + ((b[1] - a[1]) / l) * d, p[1] - ((b[0] - a[0]) / l) * d]; });
const front = off(road, -8), walk = [[-215, -39.4], [-193.6, -45.8], [-143.4, -69], [-125.8, -75.8], [-53.4, -92.2], [-28.9, -101.3], [-2.1, -115.5], [23.6, -130.2], [50.3, -151.7], [84, -172.7], [125.6, -194.2], [150, -210]];
const ring = [...front.slice(0, 4), [108, -133], [105, -96], [117, -47], [113, -41], [67, -18], [64, -3], [50, -6], [10, 0], [-40, 8], [-56, 14], [-54, 32], [-86, 60], [-100, 62], [-134, 50], [-141, 8]];
const terrace = [...off([[-215, -12.8], ...road.slice(0, 4), [140, -159.6]], 9.6), [150, -200], ...off(walk, 4).reverse()];
const P = await survey({ id: "salarjung", at: [78.480404, 17.371314], turn: 0, ring, estates: [terrace], landmarks: ["salarjung"], open: ["salarjung-bank"] });
const { surface, street, tree, row, wood, park, shrub, block } = P;
surface("dry", ring); surface("wild", terrace); surface("turf", [[-84, -44], [-64, -50], [14, -86], [17, -78], [6, -58], [-14, -50], [-48, -34], [-78, -28]], 1); surface("turf", [[-140, -26], [-96, -40], [-92, -30], [-88, -24], [-128, -4], [-138, -2]], 1);
surface("earth", [[-64, -51], [14, -88], [15, -83.4], [-62, -46.4]], 2); surface("earth", [[36, -92], [100, -120], [98, -106], [46, -84]], 3);
// Forecourt of worn concrete at the eastern gate, the drive before the crescent and the lanes between the blocks.
surface("concrete", [[15, -100], [25, -104], [31, -86], [43, -74], [46, -62], [54, -46], [52, -34], [42, -46], [36, -52], [22, -52], [14, -56], [22, -66], [25, -78], [20, -90]]);
street("concrete", ease([[24, -56], [6, -50], [-14, -41], [-40, -31], [-62, -23.4], [-79, -21]], 2), 7);
street("concrete", ease([[-95, -56], [-83, -28.8], [-78, -18], [-71, -3], [-61, 16], [-57, 30]], 2), 5); street("concrete", ease([[50, -44], [58, -34], [61, -20], [61, -8]], 2), 5);
street("concrete", ease([[-57, 30], [-64, 41], [-88, 53], [-100, 58]], 2), 4.6);
surface("concrete", [[-23, -36], [-8, -42], [-10, -47], [-26, -40]]);
// Terrace: promenade, and lawn with young coconut palms in the west.
street("concrete", walk, 4, { soft: 0.3 }); surface("turf", [[-215, -34], [-190, -40], [-142, -62], [-124, -69], [-54, -85], [-56, -74], [-150, -49], [-216, -25]], 1);
block([[42, -127], [54, -132], [57, -125], [45, -120]], "cabin"); block([[-41.4, -52], [-30.6, -52], [-30.6, -43], [-41.4, -43]], "engine");
for (const [x, z] of [[88, -166.4], [10, -118.4], [-60, -84], [-128, -68], [-196, -40.4]]) block([[x - 1.4, z - 1.4], [x + 1.4, z - 1.4], [x + 1.4, z + 1.4], [x - 1.4, z + 1.4]], "cone");

// Coconut palms before the western half, each on the crossing of two sight lines, and the ones only one picture shows.
for (const [x, z] of [[-6.5, -66.3], [-16.9, -62.2], [-27, -58.2], [-36.4, -54.6], [-45.4, -51], [-54.6, -47.5], [-78.9, -37.9], [39.9, -84.4]]) tree(x, z, 2.8, 2, { most: 4, tall: 14 });
// Dark broad trees along the railing.
for (const [x, z, r] of [[78, -104, 6], [66, -98, 5.6], [54, -92.6, 5.4], [92, -112, 5.6], [29, -86, 4.4], [8, -78, 5.2], [-2, -74, 5], [-22, -66, 5], [-33, -61, 4.8], [-60, -50, 4.8], [-72, -44.6, 4.6], [-104, -36, 5.4], [-116, -31, 5.2], [-127, -27, 5], [-137, -22, 4.6]]) tree(x, z, r, r > 5 ? 3 : 0, { most: 5 });
for (const [x, z, r, k] of [[-66, -36, 3.4, 0], [-52, -36, 3, 1], [2, -61, 3.6, 0], [-9, -56, 3, 1], [12, -68, 3.4, 3], [-134, 14, 4, 0], [-134, 30, 4.4, 3], [-126, 44, 4, 0], [102, -100, 4.4, 0], [108, -80, 4.2, 3], [-70, 48.6, 3.4, 0], [-108, 56, 3.6, 3]]) tree(x, z, r, k, { most: 5 });
// Terrace: palms in rows on the lawn, thicket from the museum's middle on.
for (let i = 0; i < 3; i++) row([[-208, -31 - i * 1.6], [-148, -53 - i * 3.6], [-64, -76.5 - i * 2.6]], 9.5 + i, 2.3, 2, { tall: 6.5, most: 2 });
wood([[-54, -76], [20, -108.6], [40, -118], [40, -138], [22, -124], [-4, -109], [-32, -96], [-54, -87]], 7, [2.2, 3.8], [0, 0, 3, 2]); wood([[60, -128], [100, -145], [138, -168], [140, -194], [90, -167], [58, -148]], 7, [2.4, 4], [0, 3, 0, 2]);
for (let i = 0; i < 70; i++) { const f = i / 69, x = -50 + 185 * f; shrub(x, -92 - 82 * f + 7 * Math.sin(i * 2.7), 0.8 + 0.5 * ((i * 7) % 5) / 5); }
for (let i = 0; i < 40; i++) shrub(-76 + i * 2.2, -31 - 0.36 * i * 2.2 - 6 * Math.abs(Math.sin(i * 1.3)), 0.6);
for (const [x, z, t, k] of [[52, -40, 0.4, 1], [57.4, -29.6, 0.2, 2], [-68, 7.6, 0.4, 0], [-90, 54, 1.1, 1], [-83, 50.6, 1.1, 2], [30, -72.6, -0.4, 3]]) park(x, z, t, k);
P.finish();
