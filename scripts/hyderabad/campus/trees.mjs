// Trees, buses and lanes of the Sreenidhi campus (SNIST), read by hand from two drone stills that were laid flat with a
// fitted camera. "Sheet" coordinates are pixels of that flat picture: 6 per metre, with 0, 0 at -170, -190 on the campus
// grid. Crowns stand above the ground, so the picture shows them pushed away from the camera, and `true_` pulls them back.
import { drives } from "../models/snist-ground.mjs";
const EYE = [-6.56, 171.73], HIGH = 156.84;
const true_ = (px, py, up) => [px / 6 - 170, py / 6 - 190].map((p, i) => EYE[i] + (p - EYE[i]) * (1 - up / HIGH));
/** [x, y, reach of the crown in metres, kind]: 0 rain tree or neem, 1 silver oak, 2 palm, 3 mango or fig. */
const sheet = [
  // Belt between the plaza and the library.
  [902, 622, 4.6], [958, 596, 5, 3], [1012, 640, 5], [1068, 578, 5.2], [1104, 622, 4.8, 3], [876, 690, 4.4, 3], [930, 684, 5], [986, 702, 5, 3], [1040, 690, 5.2], [1096, 690, 4.8], [902, 748, 4.4], [962, 752, 4.6, 3], [1022, 754, 4.6], [1078, 744, 4.8, 3],
  [813, 737, 4], [768, 640, 3.4, 1], [776, 590, 3, 1], [1166, 722, 4.4, 3], [1206, 612, 4.4], [1240, 584, 3.6, 3], [1286, 596, 4], [1384, 592, 5.4], [1500, 498, 4.6, 3], [1494, 560, 4.6], [1498, 618, 4.4, 3], [1598, 612, 7.6],
  // Along the path to the sheds.
  [1508, 330, 5], [1502, 388, 5, 3], [1512, 440, 4.4], [1598, 244, 5], [1600, 362, 4.6, 3],
  // West and north of the west block.
  [318, 512, 5.6], [392, 508, 5.2, 3], [340, 566, 5.2, 3], [360, 632, 5.4], [382, 690, 4.4], [268, 584, 3.6, 3], [364, 745, 3.4, 3], [352, 834, 5, 3], [362, 896, 5.2], [372, 944, 4.6, 3], [416, 886, 5.8], [432, 944, 5.8, 3], [452, 992, 4.4], [374, 990, 2.6, 3], [292, 988, 1.6, 3],
  // Between the west block and the old lawn.
  [452, 1052, 5.6], [462, 1100, 4.6, 3], [530, 1062, 5.2, 3], [566, 1104, 5], [610, 1048, 4.6], [636, 1086, 3.6, 3], [690, 1080, 3.8, 1], [734, 1068, 3.8, 1], [384, 1110, 5.2], [482, 1160, 3], [480, 1212, 3.2, 3], [402, 1216, 2, 3],
  // The large single tree in the west yard and the clump south of it.
  [320, 1256, 9.4], [262, 1400, 5.4, 3], [312, 1392, 5.6], [354, 1398, 5, 3], [292, 1436, 4.4], [246, 1304, 1.8, 3],
  // Broad belt on both sides of the west arm.
  [530, 1240, 5.6], [474, 1290, 6, 3], [548, 1296, 6], [610, 1302, 5.6, 3], [446, 1322, 4.6], [500, 1340, 5.4], [560, 1356, 6, 3], [622, 1356, 5.6], [540, 1406, 6], [598, 1412, 6, 3], [660, 1404, 5], [470, 1392, 4.8, 3], [474, 1444, 4.4], [554, 1462, 5.4, 3], [612, 1468, 5.8], [494, 1500, 3.8], [488, 1552, 4.4, 3], [516, 1606, 4.6], [414, 1622, 5.2], [430, 1674, 5, 3], [514, 1662, 4.6, 3],
  [600, 1512, 4.8], [656, 1530, 5.6, 3], [706, 1510, 5.4], [670, 1586, 5.6], [728, 1562, 5.6, 3], [722, 1624, 5.6], [782, 1602, 5.4, 3], [780, 1662, 5.6, 3], [838, 1638, 5.4], [838, 1694, 5.6], [884, 1682, 4.6, 3],
  // Belt on the east arm.
  [1254, 1372, 5.4], [1276, 1524, 5.6, 3], [1318, 1548, 5.2], [1236, 1566, 5.2], [1284, 1586, 5, 3], [1198, 1610, 5.6, 3], [1246, 1636, 5], [1172, 1654, 5.2], [1212, 1684, 5, 3], [1154, 1706, 4.4],
  // Row inside the western wall.
  [150, 622, 5, 3], [172, 690, 5.6], [214, 736, 5.4, 3], [150, 764, 5], [152, 836, 4.8], [148, 896, 4.6, 3], [152, 956, 5], [160, 1012, 5, 3], [150, 1068, 5], [146, 1124, 4.6, 3], [152, 1180, 4.4], [150, 1236, 4.6, 3], [156, 1296, 4.4], [148, 1386, 4.6, 3], [164, 1446, 5],
];
/** Buses in the yard behind the east block as photographed: u, v on the campus grid and the way they face. */
export const buses = [[40.9, -106.8, Math.PI / 2], [40.9, -102.7, Math.PI / 2], [60.2, -117.2, 0], [64.4, -117.2, 0.02], [68.1, -117.2, 0], [62.3, -104, 0]];
/** In front of the V block, measured with its model: u, v and reach at the foot of the trunk. */
const beside = [[87.4, 26.8, 3.3], [79.6, 35.8, 2.5], [67.6, 48.6, 3.4], [70, 61.4, 2.2], [75.4, 62, 1.9], [81, 62.4, 2], [87, 63.4, 2.2], [101, 62.6, 1.7], [121.6, 63.4, 2.5], [130.6, 63.2, 2.4], [135.8, 63, 2.6], [144, 62.6, 2.6]];
/** Trees read singly, on the campus grid: u, v, reach, kind. */
export const single = [...sheet.map(([x, y, r, kind = 0]) => [...true_(x, y, 1.15 * r + 1), r, kind]), ...beside.map((p) => [...p, 3])];
/** Avenue on both sides of the entrance drives, on the map: x, z, reach, kind. Spacing follows the dark rows on the satellite scenes. */
export const avenue = Array.from({ length: 9 }, (_, i) => i).flatMap((i) => {
  const z = 118 + i * 8.6, on = ([a, b], t) => a[0] + ((b[0] - a[0]) * (t - a[1])) / (b[1] - a[1]);
  return [[on(drives[0], z) - 6.8, z, 4.6 + (i % 3) * 0.4, i % 3 ? 0 : 3], [on(drives[1], z + 4) + 5.4, z + 4, 3.4 + (i % 2) * 0.4, i % 2 ? 3 : 0]];
});
