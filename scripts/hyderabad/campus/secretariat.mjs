// node scripts/hyderabad/campus/secretariat.mjs   Lays out the grounds of the Telangana Secretariat inside its fence.
//
// The lawns, drives, car parks and planted strips come from OpenStreetMap as edited in 2025 and from seven photographs of
// 2023 and 2025 with fitted cameras (tmp/lm/l), which agree within about 1 m. Since December 2024 a pool with the
// statue of Telangana Thalli lies where the middle drive was, and a drive runs along the eastern fence instead.
// Gates, fences, lamps, pool and topiary are in models/secretariat-site.mjs.
import { ease, hash, lane, survey } from "./kit.mjs";

const ring = [[-74.6, -132], [-74.6, -138], [-62, -142.6], [-18, -152.4], [44, -155.8], [113, -156.8], [196, -160], [212, -161], [219.4, -158], [219.4, 151], [211.8, 153], [208.4, 190.2], [73.6, 190.6], [73.6, 152], [-74.6, 152]];
const s = await survey({ id: "secretariat", at: [78.469216, 17.409777], turn: 0, ring, landmarks: ["secretariat"] });
const A = -2.6; // Line of the porch, the pool and the great gate.
/** Rectangle with round corners. */
const pill = (x0, z0, x1, z1, r) => [[x0 + r, z0 + r, 180], [x1 - r, z0 + r, 270], [x1 - r, z1 - r, 0], [x0 + r, z1 - r, 90]].flatMap(([x, z, a]) => [0, 22.5, 45, 67.5, 90].map((b) => [x + r * Math.cos(((a + b) * Math.PI) / 180), z + r * Math.sin(((a + b) * Math.PI) / 180)]));
const plain = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// Drives and car parks are one sheet of asphalt, everything else lies on it.
s.surface("asphalt", ring);
const lawns = [[82, -97.6, 187.6, -14], [82, 8.8, 187.6, 92.4]];
for (const [x0, z0, x1, z1] of lawns) { s.surface("concrete", pill(x0 - 3.4, z0 - 3.4, x1 + 3.6, z1 + 3.4, 9)); s.surface("lawn", pill(x0, z0, x1, z1, 7)); }
s.surface("concrete", plain(81, A - 11.4, 190, A + 11.4)); // Paths on both sides of the pool.
for (const k of [-1, 1]) s.surface("lawn", plain(90, Math.min(A + k * 6, A + k * 8.9), 187, Math.max(A + k * 6, A + k * 8.9)));
// Planted strips. Each is a kerbed bed with a paved edge.
const beds = [
  ...[[50.8, -96, 56.4, -23], [50.8, 23, 56.4, 96], [65.6, -84, 68.8, -24], [65.6, 24, 68.8, 85]], // before the front
  [203.2, -120, 209.4, -20], [203.2, 14, 209.4, 112], // inside the eastern fence
  [16, 104.8, 96, 108.4], [101, 104.8, 156, 108.4], [161, 104.8, 176, 108.4], // beside the southern drive
  [102, -114.4, 183, -111.8], [-55, -114.4, 99, -112.2], [-70, -138, -32, -135], [62, -138, 183, -135], // northern car park
  [-72, 148.8, 70, 151.6], [76, 148.8, 164, 151.6], [170, 148.8, 206, 151.6], // between the southern lane and the car park
  [-54, -150.6, 0, -147.4], [0, -151.6, 180, -147.2], [-60, 128, 164, 129.6], [-72.4, -90, -69.6, 118],
];
for (const b of beds) { s.surface("concrete", plain(b[0] - 0.5, b[1] - 0.5, b[2] + 0.5, b[3] + 0.5)); s.surface("lawn", plain(...b)); }
for (const [l, w] of [[[[176, 106.6], [182, 107.6], [186.5, 112], [187.6, 118]], 3], [[[183, -113], [188.6, -115], [191, -121], [191, -132], [188, -136.6], [183, -136.6]], 2.6]]) { const c = ease(l); s.surface("concrete", lane(c, w + 1)); s.surface("lawn", lane(c, w)); }
// Outside the fence: a red stone footpath and a clipped border along the road, a hedge bank on the south side.
for (const [a, b] of [[-156, -21], [15, 133], [150.4, 190]]) { s.surface("brick", plain(210.6, a, 215.9, b)); s.surface("lawn", plain(215.9, a, 219.4, b)); }
s.surface("brick", plain(-74.6, 130.4, 182, 133.4)); s.surface("lawn", plain(-74.6, 133.4, 181, 138.2));
s.surface("earth", [[-62, -142.2], [-18, -152.2], [44, -155.6], [113, -156.6], [181, -159], [181, -152.7], [40, -152.5], [-18, -149.9], [-62, -140.4]]);
s.surface("concrete", plain(-75, -111.4, -72, -100.6));

/** Clipped round bush. The kit keeps shrubs off paving, but here the beds lie on the asphalt sheet. */
const ball = (x, z, size) => { const d = Math.round(x * 10) / 10, e = Math.round(z * 10) / 10; if (s.own(d, e) && s.nearest(d, e, 4)[0] > 0.75 + size * 0.4) s.shrubs.push([d, e, Math.round((size + 0.16 * (hash(x, z) - 0.5)) * 100) / 100]); };
const balls = (x0, z0, x1, z1, gap, size) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / gap)); for (let i = 0; i <= n; i++) ball(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, size); };
for (const k of [-1, 1]) balls(91, A + k * 7.3, 186, A + k * 7.3, 1.75, 0.62);
for (const [x0, z0, x1, z1] of lawns) { balls(x0 + 0.7, z0 + 8, x0 + 0.7, z1 - 8, 2.3, 0.6); balls(x0 + 8, z0 < -50 ? z0 + 0.7 : z1 - 0.7, x1 - 8, z0 < -50 ? z0 + 0.7 : z1 - 0.7, 2.3, 0.6); balls(x1 - 0.7, z0 + 8, x1 - 0.7, z1 - 8, 2.6, 0.6); }
for (const [x0, z0, x1, z1] of beds) if (x1 - x0 > z1 - z0) balls(x0 + 0.8, (z0 + z1) / 2, x1 - 0.8, (z0 + z1) / 2, 2.5, 0.68); else balls((x0 + x1) / 2, z0 + 0.8, (x0 + x1) / 2, z1 - 0.8, 2.5, 0.68);
balls(217.6, -150, 217.6, -26, 2.2, 0.75); balls(217.6, 18, 217.6, 130, 2.2, 0.75); balls(-68, 135.8, 178, 135.8, 2.6, 0.8); balls(217.6, 154, 217.6, 188, 2.2, 0.75);

// Trees that shade the edges of the visitors' car park, seen dark in the photograph from the south-east and in 2025.
for (const [x, z, r, k] of [[80, 185, 4.4, 0], [91, 186, 3.8, 3], [103, 185.4, 4.6, 0], [116, 186, 3.6, 0], [130, 185.6, 4.2, 3], [146, 186, 3.4, 0], [162, 185.8, 3.8, 0], [196, 178, 4.4, 0], [197, 169, 3.4, 1], [79, 170, 4, 0], [79, 158, 3.4, 3]]) s.tree(x, z, r, k);
// Young trees in a row of pits outside the northern wall, planted in 2023.
for (let x = 60; x < 178; x += 8.6) s.tree(x, -154.9 - (x - 60) * 0.012, 1.8, 0, { most: 1.5 });

// Car parks of the staff, about half full, with the white vans of 2023 in the northern one.
const SOUTH = 0, NORTH = Math.PI;
const bays = (x0, x1, z, turn, share, step = 2.75) => { for (let x = x0; x < x1; x += step) { const h = hash(x, z); if (h < share) s.park(x + 0.25 * (hash(z, x) - 0.5), z, turn, [2, 1, 2, 0, 1, 5, 2, 0][Math.floor((h / share) * 8)]); } };
bays(-50, 150, -118.4, SOUTH, 0.5); bays(152, 168, -118.4, SOUTH, 1); bays(-24, 58, -132.4, NORTH, 0.55); bays(66, 180, -131.8, NORTH, 0.5);
bays(-56, 90, 112, NORTH, 0.5); bays(104, 166, 112, NORTH, 0.6); bays(-58, 160, 124.6, SOUTH, 0.42);
for (let z = -88; z < 100; z += 2.75) if (hash(z, 3) < 0.6) s.park(-66.4, z, Math.PI / 2, [2, 0, 1, 2][Math.floor(hash(3, z) * 4)]);
bays(84, 200, 156.4, SOUTH, 0.5); bays(84, 176, 178, NORTH, 0.5); bays(92, 190, 167, SOUTH, 0.35);
// Motorcycles near the corner by the road.
for (let x = 178; x < 200; x += 1.1) if (hash(x, 8) < 0.7) s.park(x, 173.4, SOUTH, hash(x, 5) < 0.6 ? 6 : 4);
s.finish();
