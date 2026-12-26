// node scripts/hyderabad/campus/ambedkar.mjs   Lays out the park of the Ambedkar statue between NTR Marg and NTR Gardens.
//
// Read from two aerial photographs of 14 April 2023, the opening day, laid flat with fitted cameras (tmp/lm/l). They
// agree within 1 to 2 m. The planting has grown since then; the large rain trees along the road stood there before.
// Pool, gate, houses, rocks and lamps are in models/ambedkar-site.mjs.
import { circle, ease, hash, lane, survey } from "./kit.mjs";

const ring = [[-61.6, -124.2], [-40, -117.8], [-13.7, -110], [25, -102.8], [60, -101.6], [62, -72], [86, -66], [85, -40], [83.4, 20.4], [31, 20], [24, 27], [-3.5, 31], [-34, 29], [-45, 36.4], [-73, 36.6], [-72.4, -18], [-78, -42], [-73.6, -54], [-73.4, -75], [-63.4, -76]];
const s = await survey({ id: "ambedkar", at: [78.467483, 17.413288], turn: 0, ring, landmarks: ["ambedkar"] });
const O = [-3.5, -1.5], T = 3.0146, cos = Math.cos(T), sin = Math.sin(T);
/** From the statue's own axes, x to its left hand and z to the front, to the map. */
const L = ([a, b]) => [O[0] + a * cos + b * sin, O[1] - a * sin + b * cos];
const plain = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

s.surface("lawn", ring);
// The road is widened with asphalt up to the fence.
s.surface("asphalt", [[-61.6, -124.2], [-40, -117.8], [-13.7, -110], [25, -102.8], [60, -101.6], [60, -96.4], [33, -97], [-61.6, -98.4]]);
// Ring drive of pale concrete with the branch to the east, and the bare edge below the eastern lawn.
s.street("concrete", ease([[31, -22], [44, -27.4], [60, -30.6], [72, -36], [83, -38.6]]), 6.4);
s.surface("concrete", circle(...O, 40.6, 64)); s.surface("lawn", circle(...O, 28.6, 40, 0.35, Math.PI - 0.35).concat([[O[0] - 27, 8], [O[0] + 27, 8]]));
// Plaza before the stairs, walks beside the pool, forecourt at the gate: pale slabs with a dark key pattern.
s.surface("concrete", [L([-15.6, 27]), L([15.6, 27]), L([23, 24]), L([23, 46.5]), L([-15.6, 46.5])]);
s.surface("concrete", [L([-11.6, 44]), L([11.6, 44]), L([11.6, 88]), L([-11.6, 88])]);
s.surface("concrete", [[-10.4, -99.4], [23.6, -98.7], [22, -82], [-9, -83.4]]);
const dark = (a, b, w, l) => s.surface("setts", [[a - w / 2, b - l / 2], [a + w / 2, b - l / 2], [a + w / 2, b + l / 2], [a - w / 2, b + l / 2]].map(L));
for (let i = 0; i < 4; i++) for (const z of [39.4, 44]) { const x = -11.4 + i * 7.6; dark(x, z - 1.5, 5, 0.55); dark(x, z + 1.5, 5, 0.55); dark(x - 2.3, z, 0.55, 2.6); dark(x + 2.3, z, 0.55, 2.6); dark(x, z, 1.8, 1); }
for (let i = 0; i < 3; i++) { dark(18.6, 28 + i * 6.4, 5.4, 0.6); dark(18.6, 31 + i * 6.4, 2.4, 1.4); dark(21.4, 29.5 + i * 6.4, 0.6, 4); }
for (const k of [-1, 1]) for (let i = 0; i < 11; i++) { dark(k * 7.9, 48.6 + i * 3.4, 5.6, 0.7); dark(k * (i % 2 ? 6.6 : 9.2), 50.3 + i * 3.4, 1.6, 1.4); }
for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) dark(-13 + i * 6.4 + 3.2 * k, 86 + k * 5.4, 3, 1.5);
// Striped steps west of the plaza, the lane beside the lawn and the concrete yard of the service houses.
s.street("concrete", [[-23.4, -44], [-20, -84]], 5); for (let i = 0; i < 11; i++) s.surface("setts", lane([[-25.6 + i * 0.32, -47 - i * 3.4], [-20.8 + i * 0.32, -46.6 - i * 3.4]], 0.7));
s.surface("concrete", [[-48, -45.4], [-26, -40.6], [-26, -28.6], [-48, -31]]);
for (let i = 0; i < 9; i++) { const x = -46.4 + i * 2.35; s.surface("setts", lane([[x, -44.6 + i * 0.5], [x + 0.4, -39.8 + i * 0.5]], 0.9)); s.surface("setts", lane([[x + 0.2, -36.4 + i * 0.3], [x + 0.5, -32 + i * 0.3]], 0.9)); }
s.surface("concrete", [[-62.6, -46], [-48.4, -45], [-48.4, -31], [-61, -31]]); s.surface("concrete", plain(-61.4, -76, -58.6, -50));
// Stepping paths over the rock garden.
for (const [l, w] of [[[[44, -67], [42.4, -60], [40.6, -50], [32, -44.6], [24.6, -36.6], [15, -36.4]], 2.4], [[[39, -47.6], [43.6, -40], [48, -34.4]], 2.2], [[[17, -44], [15.6, -50], [16, -55]], 1], [[[28.6, -61.4], [31, -55.4], [35.4, -53], [40, -53.2]], 0.9], [[[58, -38], [62, -48], [66.6, -59]], 0.8]]) s.surface("concrete", lane(ease(l), w));
for (const r of [[[13, -67], [22, -69], [24, -56], [20, -46], [14, -48]], [[45, -66], [55, -62], [57, -52], [50, -50], [46, -56]], [[40, -48], [50, -46], [50, -39], [42, -38]]]) s.surface("earth", r, 1.2);
// Dry corner of the eastern lawn, bare in 2023.
s.surface("dry", [[60, -24], [80, -33], [79.4, 16], [40, 16], [46, 8], [62, 6]], 2);
// Two curved kerbs through the western lawn.
const arcs = [[46.4, 0.7], [54, 0.7]].map(([r, w]) => { const l = circle(...O, r, 26, Math.PI - 0.62, Math.PI + 0.62); s.surface("concrete", lane(l, w)); return l; });

const bush = (x, z, size = 0.55) => s.shrub(x, z, size), hedge = (l, gap, size) => { for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap)); for (let k = 0; k < n; k++) bush(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, size); } };
for (const l of arcs) hedge(l.map(([x, z]) => [x - 0.9, z]), 1.7, 0.5);
hedge(circle(...O, 41.8, 60, -0.9, 0.55), 1.8, 0.5); hedge(circle(...O, 41.8, 60, Math.PI - 0.6, Math.PI + 0.9), 1.8, 0.5);
hedge([[-44.6, -47.4], [-42.6, -72.6], [-24.4, -70.2]], 1.3, 0.6); hedge([[-35.4, -45.6], [-33.6, -61.2], [-24.6, -60]], 1.3, 0.6);
hedge([[-18.4, -47.6], [-15.4, -82], [-9.6, -81.4]], 1.4, 0.55); hedge([[-17, -70.2], [-9.4, -69]], 1.3, 0.55); hedge([[14.4, -48], [18.6, -80]], 1.5, 0.6); hedge([[24, -34.6], [44, -31.6]], 1.6, 0.6); hedge([[44, -23.6], [80, -33.6]], 1.8, 0.6); hedge([[-60, -47.6], [-48, -46.8]], 1.6, 0.6);
for (let i = 0; i < 46; i++) bush(14 + 42 * hash(i, 1), -80 + 46 * hash(1, i), 0.45 + 0.5 * hash(i, i));

// The rain trees that reach over the road, and the smaller trees of the gardens.
for (const [x, z, r, k, most] of [[50, -80, 9.6, 0, 6], [71.5, -84, 8.2, 0, 8], [74, -62, 6.6, 0, 6], [60.5, -64, 5.4, 0, 5], [-46, -92.4, 6.4, 0, 4], [-55, -86, 4.2, 3, 4], [62, -19, 6.8, 0, 5], [69, -7, 5.6, 0, 5], [58, -8, 4.8, 3, 5], [54, -36.6, 3.6, 0, 4], [47.4, -52, 3.4, 0, 4], [36, -71, 3, 0, 4], [77.4, 11, 4, 0, 4], [-66, 30, 3, 0, 4], [66.4, -52, 3.6, 0, 4]]) s.tree(x, z, r, k, { most });
for (const [x, z] of [[-14, -75], [-16, -52.6], [-37, -66], [-29.6, -65], [22.4, -74], [33, -62], [36, -40], [-64, 8], [-60, 24]]) s.tree(x, z, 1.7, 3, { most: 3 });
for (const [x, z] of [[-27, -47.4], [-27.6, -37.6], [-38, -38.4], [27, -40], [31, -79]]) s.tree(x, z, 1.9, 2, { most: 3 });
// Cars of the staff in the service yard.
for (const [x, z, t, k] of [[-59.4, -42.6, 0, 2], [-56.4, -42.4, 0, 1], [-53.2, -42.2, 0, 0], [-56, -34, 0, 5]]) s.park(x, z, t, k);
s.finish();
