// node scripts/hyderabad/campus/ogh.mjs   Grounds of the Osmania General Hospital between the building and the river road.
//
// Metres east and south of the hospital's point; C([u, v]) is the grid of the building. Drives, bare ground and single crowns
// come from an aerial picture (good to about 2 m), the row of coconut palms before the front from photographs. The garden is a
// closed wood in the picture, so its crowns are placed as densely as they stand and not one by one.
import { circle, ease, survey } from "./kit.mjs";

const T = 0.3011, ring = [[-59, 116.6], [38, 88.4], [98, 65.6], [102, 34], [92, 14], [97, -20], [92, -52], [70, -76.5], [36, -78], [0, -80], [-60, -80], [-78, -74], [-72, -40], [-57.4, 3.6], [-95.6, 14.4], [-98, 37], [-81, 45], [-76, 62], [-60, 92]];
const P = await survey({ id: "ogh", at: [78.473822, 17.372458], turn: T, ring, landmarks: ["ogh"] });
const { C, surface, street, tree, row, wood, park, shrub } = P, K = (pts) => pts.map(C);
surface("wild", ring); surface("earth", K([[-95, 19], [95, 19], [95, 48], [-95, 48]]), 3); surface("earth", [[-78, -76], [90, -78], [92, -20], [62, -22], [8, -8], [-70, -36]], 3);
surface("sand", circle(...C([33, 70]), 13, 24), 4); surface("sand", K([[12, 50], [24, 48], [44, 62], [40, 78], [22, 74]]), 3); surface("sand", K([[-40, 38], [-14, 44], [-12, 56], [-30, 54]]), 3); surface("sand", K([[-78, 22], [-50, 30], [-40, 46], [-60, 44]]), 3);
// Entrance drive with the ring round the granite pillar, the lane before the building and the carriage way to its door.
surface("concrete", K([[-2, 104], [9, 104], [8.6, 84], [10, 70], [-7, 70], [-2.8, 82]])); surface("concrete", circle(...C([-0.6, 59.4]), 12.2, 36)); surface("dry", circle(...C([-0.6, 59.4]), 5.6, 24), 0.4);
street("concrete", ease(K([[-108, 40], [-85, 39.6], [-50, 44.6], [-20, 46.6], [27, 46.4], [44, 40], [92, 37]]), 2), 6);
street("concrete", ease(K([[-27, 45], [-29, 33], [-20, 23.4], [16, 23.4], [26, 27], [30, 36], [28, 46]]), 2), 5.4);
surface("setts", K([[-6, 18.2], [6, 18.2], [6, 21], [-6, 21]]));
street("earth", [[-60, -56], [-28, -58], [0, -56]], 4, { soft: 1 });

// Coconut palms, 15 to 18 m high, along the front.
for (const [u, h] of [[-80, 16], [-66, 17], [-36, 15], [-24, 16.5], [-15, 15.5], [-6.5, 17], [8.5, 16], [18, 18], [31, 15], [42, 17], [63, 16], [78, 15]]) tree(...C([u, Math.abs(u) > 41 && Math.abs(u) < 62 ? 26 : 30]), 3, 2, { most: 5, tall: h });
// Broad dark trees between the carriage way and the lane, and close to the wings.
for (const t of [[-12, 30.5, 4.6, 3], [0, 31, 5, 3], [12, 31, 4.8], [-9, 39.4, 4.4], [4, 39.6, 4.8, 3], [17, 38.6, 4.4], [-38, 34, 5, 3], [-52, 35, 4.8], [-70, 28, 5, 3], [-84, 27, 4.6], [-62, 24, 4], [38, 27, 5, 3], [50, 30, 4.8], [66, 27, 5.2, 3], [80, 26, 4.8], [58, 32, 4.2], [27, 18.4, 4], [-27, 15, 3.6], [36, 14, 3.4]]) tree(...C([t[0], t[1]]), t[2], t[3] ?? 0, { most: 6 });
// The wood between the lane and the road.
wood(K([[-104, 47], [-52, 53], [-18, 54], [-11, 70], [-5, 84], [-4, 106], [-80, 106]]), 8.4, [4.2, 6.2], [3, 0, 3, 0, 3]); wood(K([[14, 76], [22, 78], [44, 82], [56, 60], [60, 46], [74, 44], [110, 42], [108, 98], [12, 98]]), 8.4, [3.8, 5.8], [0, 3, 0, 3]);
wood(K([[28, 52], [46, 48], [56, 46], [50, 56]]), 7, [3, 4.4], [0, 3]);
// Courts and the north side.
for (const [u, v, r, kind, tall] of [[41, -25, 2.2, 1, 19], [36, -23, 2.4, 1, 20], [30, -25, 2.2, 1, 18], [19, -26, 3, 2, 19], [15, -18, 4.6, 3, 0], [25, -16.6, 4, 3, 0], [24, -31, 4, 0, 0], [34, -30.6, 3.6, 3, 0], [51, -24, 4, 0, 0]]) tree(...C([u, v]), r, kind, { most: 5, tall });
for (const t of [[-64, -60, 6.4, 3], [-52, -62, 6, 3], [-38, -60, 6.4], [-26, -52, 5.4, 3], [-36, -72, 5.6, 3], [-50, -73, 5], [-65, -72, 5.4], [-33, -48, 4.4], [6, -76, 5], [24, -76.4, 4], [80, -62, 6.4, 3], [90, -46, 5.4], [86, -30, 5.2, 3], [92, -34, 4], [66, -58, 4], [76, -27, 4], [-68, -50, 4.4]]) tree(t[0], t[1], t[2], t[3] ?? 0, { most: 6 });
for (const [u, v] of [[34, 61], [38, 74]]) tree(...C([u, v]), 3.4, 0);
row(K([[-90, 21.5], [-62, 21.5]]), 7, 3, 0); for (let i = 0; i < 60; i++) shrub(...C([-88 + i * 3, 50 + 4.5 * Math.sin(i * 1.9)]), 0.6 + 0.35 * ((i * 7) % 5) / 5);
for (let i = 0; i < 26; i++) { const a = (i / 26) * 2 * Math.PI; shrub(...C([-0.6 + 4.9 * Math.cos(a), 59.4 + 4.9 * Math.sin(a)]), 0.5); }

// Cars and motorcycles along the lane, under the trees and on the sandy lot, as in the pictures.
for (const [u, v, t, k] of [[-46, 48.4, 1.57, 1], [-40, 48.6, 1.57, 2], [-33, 48.8, 1.57, 0], [16, 49, 1.57, 2], [22, 49, 1.57, 1], [28, 70, 0.3, 2], [32, 71, 0.3, 1], [37, 66, 1.2, 0], [30, 64, 0.2, 5], [-30, 20.6, 1.57, 2], [-36, 20.6, 1.57, 1], [44, 22, 1.57, 1]]) park(...C([u, v]), T + t, k);
for (let i = 0; i < 14; i++) if (i % 5) park(...C([-74 + i * 1.05, 20.6]), T, i % 3 ? 4 : 6); for (let i = 0; i < 5; i++) park(...C([-9.8 + i * 0.1, 50 + i * 1.6]), T + 1.4, 3);
P.finish();
