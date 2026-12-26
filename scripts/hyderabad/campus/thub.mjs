// node scripts/hyderabad/campus/thub.mjs   The car park and lanes round T-Hub and T-Works for the close-up city.
//
// The forecourt of T-Hub belongs to its model. Here lie the lane along its wall, the car park with its planted strips and
// the drive in front of T-Works. Measured on three aerial photos of 2022 laid flat with fitted cameras. T-Works keeps
// its mapped place, which leaves about 10 m more in front of it than the photos show.
import { box, survey } from "./kit.mjs";

const cos = Math.cos(0.88), sin = Math.sin(0.88), W = (ring) => ring.map(([u, v]) => [u * cos + v * sin, v * cos - u * sin]);
const { C, surface, tree, park, finish } = await survey({
  id: "thub", at: [78.379177, 17.433999], turn: 0.88,
  ring: W([[-70, 25.4], [-70, -88], [-62, -107], [-42, -116], [70, -116], [66, -60], [71, -20], [71, 6], [53, 25.4]]),
  estates: [box(-83.75, -152.5, -0.688, 80, 60)],
});
const on = (l) => l.map(C), quad = (u0, v0, u1, v1) => on([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
surface("concrete", quad(-72, -118, 72, 26));
surface("turf", quad(-70, -36, -62, 26));
surface("earth", quad(62, -60, 74, 10), 1.5);
// The lane is newer than the slabs of the car park.
surface("asphalt", quad(-70, -50.4, 62, -41));
surface("asphalt", quad(-66, -107.4, 70, -97.2));
surface("concrete", box(-83.75, -152.5, -0.688, 84, 62));

// ---- Car park: planted strips every 15.2 m, every second one with a bar at both ends -------------------------------------
const strips = [-50, -34.5, -19.3, -4, 11.2, 26.4, 41.6, 56.8];
strips.forEach((u, i) => {
  surface("turf", quad(u - 0.9, -83.4, u + 0.9, -53));
  if (i % 2) for (const v of [-52.4, -84]) surface("turf", quad(u - 5.4, v - 0.8, u + 5.4, v + 0.8));
  for (let k = 0; k < 5; k++) tree(...C([u, -56 - k * 6.2]), 1.5, 0, { tall: 4 + ((i * 3 + k) % 4) * 0.35, most: 1.5 });
});
// The hedges on these strips and along the drive to T-Works belong to the model of T-Hub.
for (const [u0, u1, v] of [[-52, 22, -95.4], [32, 66, -95.4], [-34, 20, -109.2], [34, 66, -109.2]]) surface("turf", quad(u0, v - 0.9, u1, v + 0.9));
// Young trees by the fence and in the corner towards the road.
for (let i = 0; i < 9; i++) tree(...C([-66.6, -34 + i * 6.6]), 1.9, 0, { most: 2 });
for (const [u, v, r] of [[-62, -62, 2.4], [-60, -72, 2.2], [-61, -83, 2.6], [-57, -92, 2.2], [67, -14, 2.4], [66, -4, 2.2]]) tree(...C([u, v]), r, 0, { most: 3 });

// Cars stand with their noses to the strips. About a third of the places is taken on the pictures.
let n = 0;
for (const u of strips) for (const s of [-1, 1]) for (let k = 0; k < 11; k++) { n = (n * 37 + 11) % 101; if (n < 36 + (k < 5 ? 14 : 0)) park(...C([u + s * 3.7, -55 - k * 2.6]), 0.88 + (s * Math.PI) / 2, [0, 2, 1, 0, 2, 1][(n + k) % 6]); }
for (let i = 0; i < 22; i++) if (i % 5) park(...C([-20 + i * 1.05, -92.8]), 0.88, i % 3 ? 4 : 6);
for (const [u, k] of [[-30, 2], [-12, 5], [22, 0], [44, 1]]) park(...C([u, -43.4]), 0.88 + Math.PI / 2, k);
finish();
