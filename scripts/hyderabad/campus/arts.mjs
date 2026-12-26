// node scripts/hyderabad/campus/arts.mjs   The grounds of Osmania University's Arts College for the close-up city.
//
// Drives and forecourt, the two lawns, the royal palms and the closed wood that surrounds the college on every aerial.
// The long basin, the round basins, hedges and flower banks belong to the model. Measured on four drone stills of 2022 to
// 2024 laid flat with fitted cameras, which agree within two or three metres. Behind the college the wood is as dense as
// the pictures show it, but the single trees there are not measured.
import { ease, survey } from "./kit.mjs";

const cos = Math.cos(0.5096), sin = Math.sin(0.5096), W = (ring) => ring.map(([u, v]) => [u * cos + v * sin, v * cos - u * sin]);
const { C, surface, street, tree, wood, park, shrub, finish } = await survey({
  id: "arts", at: [78.52631, 17.419187], turn: 0.5096,
  ring: W([[-116, -122], [62, -122], [62, -20], [98, -20], [92, 30], [76, 62], [60, 94], [50, 113], [36.5, 145], [22, 169], [2, 206], [-8, 224], [-78, 224], [-116, 170]]),
});
const on = (l) => l.map(C), quad = (u0, v0, u1, v1) => on([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);

surface("turf", on([[-120, -126], [100, -126], [100, 230], [-120, 230]]));
// Bare earth on the west side, where paths have worn the grass away, and along the lane on the east side.
surface("earth", on([[-86, -96], [-60, -100], [-56, 48], [-66, 60], [-80, 40], [-78, -20]]), 3);
surface("earth", on([[51, -100], [66, -100], [68, 58], [55, 58]]), 2);
surface("sand", on([[56, 84], [66, 92], [40, 146], [26, 170], [10, 200], [-3, 218], [-3, 200], [16, 172], [36, 146], [52, 112]]), 1.5);
// Forecourt, the two drives beside the basin, and their way on to the road.
surface("concrete", on([[-56, 64], [-48, 65], [48, 65], [57, 62], [58, 82], [14, 80], [13.2, 80], [-13, 80], [-14, 79.6], [-52, 79.4], [-60, 74]]));
surface("concrete", quad(-12.9, 76, 13.1, 138));
surface("concrete", on(ease([[-12.9, 136], [-8, 146], [-3, 158], [-0.6, 172], [-1, 196], [-5, 224], [-0.4, 224], [3.2, 196], [3.6, 174], [9, 170.5], [18, 175], [22, 170], [14.6, 162], [13.1, 150], [13.1, 136]], 1)));
surface("concrete", quad(-14, 50, 14, 66));
street("concrete", ease(on([[54, 72], [61, 78], [66, 90]]), 2), 9);
street("concrete", ease(on([[58, 66], [58.4, 30], [57.6, -18], [54, -80], [49, -122]]), 2), 5.4);
street("concrete", ease(on([[-52, 71], [-62, 62], [-78, 48], [-100, 34], [-118, 20]]), 2), 5.4);
street("earth", ease(on([[-62, 60], [-72, 24], [-75, -8], [-71, -60], [-62, -102], [-40, -118]]), 2), 3);
street("earth", ease(on([[-13, 141], [-22, 131], [-34, 130], [-48, 142], [-58, 168]]), 2), 3.6);
// The green triangle where the drive meets the road, and the one beside the eastern way out.
surface("turf", on([[4.6, 176], [9, 173], [14.5, 178], [12, 190], [7, 201], [4.4, 199]]));
surface("turf", on([[65.4, 66], [73, 64], [68.5, 82], [66, 86]]));

// ---- Trees ---------------------------------------------------------------------------------------------------------------
// Clipped trees on the banks before the wings and along the forecourt.
for (const u of [-52, -46.4, -39.4, -31.4, -23.8, 17.6, 23.6, 31, 38.6, 45.8]) tree(...C([u, 53.4]), 1.5, 3, { tall: 4.3, most: 1.2 });
for (const [u, v] of [[-24, 82.2], [-16.4, 83.4], [-17, 108], [-17.4, 118], [22.4, 82], [35.6, 82.2], [16.8, 89], [17.4, 118], [18.6, 124]]) tree(...C([u, v]), 1.8, 3, { tall: 4.6, most: 1.5 });
// Royal palms: bases of the trunks from two directions.
for (const [u, v, h] of [[-15.6, 95.5, 14], [-16, 121, 15], [-18.4, 106.5, 10], [28.6, 84.2, 14], [17, 99, 14], [17.2, 111.4, 14], [16.4, 81.2, 13], [18.8, 85.4, 12], [25, 117, 6]]) tree(...C([u, v]), 2.4, 2, { tall: h, most: 1.5 });
// Large single trees round the lawns.
for (const [u, v, r] of [[50, 79, 6.4], [53, 94, 3], [51, 103, 3.4], [44, 109, 3.2], [34, 126, 3.6], [24, 130, 4], [32, 136, 4.8], [25, 143, 4.6], [21, 152, 5], [9.4, 183, 4], [8, 194, 3], [-51, 95, 4], [-53, 104, 4.6], [-46, 113, 5.4], [-37, 121, 5.6], [-27, 122, 4.2], [-58, 80, 4.6], [-62, 72, 4.8]]) tree(...C([u, v]), r, r > 5 ? 3 : 0, { most: 3 });
// The wood: west, south-west, north and the strip towards the road.
wood(on([[-114, -118], [-90, -118], [-80, -96], [-84, -40], [-84, 10], [-90, 26], [-114, 14]]), 8.4, [4.3, 5.8], [0, 0, 3, 3, 0]);
wood(on([[-114, 42], [-86, 50], [-66, 66], [-58, 88], [-58, 108], [-46, 122], [-26, 127], [-14, 146], [-6, 160], [-4, 200], [-10, 222], [-76, 222], [-114, 166]]), 8.4, [4.3, 6], [0, 0, 3, 3, 0]);
wood(on([[-62, -64], [48, -64], [48, -118], [-34, -118], [-60, -104]]), 8.4, [4.3, 5.8], [0, 0, 3, 3, 0]);
wood(on([[63, -16], [96, -18], [89, 30], [76, 56], [64, 58]]), 8.2, [4, 5.4], [0, 0, 3, 3, 0]);
wood(on([[-58, -50], [-66, -44], [-62, 30], [-58, 36]]), 8, [3.6, 4.6], [0, 3]);
for (let i = 0; i < 90; i++) { const u = -112 + ((i * 61) % 170), v = -116 + ((i * 97) % 330); shrub(...C([u, v]), 0.5 + (i % 5) * 0.12); }

// ---- Cars and scooters, as the stills show them ----------------------------------------------------------------------------
for (const [u, v, k, t] of [[-47, 77, 0, 0.3], [-43.6, 77.2, 1, 0.3], [-34, 77.4, 0, 0], [-27, 77.2, 2, 0], [44, 67.4, 0, 0.1], [41, 67.4, 1, 0.1], [38, 67.4, 2, 0.1], [61, 87, 0, 0.7]]) park(...C([u, v]), 0.5096 + t, k);
for (const [a, b] of [[-31, -16], [16, 26], [38, 50]]) for (let u = a; u < b; u += 1.15) park(...C([u, 66.6]), 0.5096, Math.round(u * 7) % 3 ? 4 : 6);
finish();
