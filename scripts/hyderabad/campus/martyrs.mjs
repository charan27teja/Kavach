// node scripts/hyderabad/campus/martyrs.mjs   Grounds of the Telangana Martyrs Memorial and the park beside NTR Marg.
//
// Promenade, garden, fence line and the lawn in the west come from two night aerials of 20 August 2023 laid flat with
// fitted cameras (tmp/lm/l), about 3 m; the lanes round them from OpenStreetMap. The strip between NTR Marg and the lane was
// bare ground in 2023 and is a park in the pictures of September 2025. Walls, beds, arch and lamps: models/martyrs-site.mjs.
import { ease, hash, lane, survey } from "./kit.mjs";

const ring = [[-88, -46], [-80, -54.6], [-66, -62], [-64, -72.4], [-12, -72.4], [-12, -83.8], [60.6, -83.8], [61.4, -46], [60.4, 28.6], [6, 31.4], [-6, 31], [-21, 26.6], [-34, 17.4], [-47, 12.2], [-60, 11.6], [-87, 12]];
const park = [[-150, -118], [-106, -118], [-106, 11.4], [-150, 11.4]];
const s = await survey({ id: "martyrs", at: [78.47298, 17.40866], turn: 0, ring, estates: [park], landmarks: ["martyrs", "secretariat"] });
const plain = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

s.surface("lawn", ring);
// Promenade from the arch along the northern wall, the forecourt at the arch and the paved round west of the podium.
s.surface("concrete", [[-89, -46], [-80, -54.8], [-66, -62], [-63, -66], [58.6, -66], [58.6, -53], [-30, -53], [-34, -23], [-56, -25], [-65, -33], [-73, -36], [-88, -34]]);
s.surface("setts", [[-62, -64.8], [57.4, -64.8], [57.4, -62.6], [-60, -62.6]]); s.surface("setts", plain(-32, -56.4, 57.4, -54.4));
s.surface("concrete", lane(ease([[-59, -30], [-54, -17], [-46.6, -5], [-38, 5.4], [-27, 14.6], [-14, 21.6]]), 5.4));
// Paving between the beds, before the cascade and along the podium.
s.surface("concrete", plain(-31, -53, 38, -20)); s.surface("concrete", plain(37, -22, 57.6, -18)); s.surface("concrete", plain(37, -20, 40.4, 23));
for (const r of [plain(-30.4, -50, -15.4, -22.4), plain(24.6, -48.4, 37.4, -22.4), plain(41, -16, 57.4, 22)]) s.surface("lawn", r);
for (const [l, w] of [[[[-30, -34], [-22, -34.4], [-17, -38], [-15.6, -46]], 1.4], [[[25, -35.4], [31, -35.2], [37, -36]], 1.4], [[[41, -5], [57, -5]], 1.4], [[[41, 7], [57, 7]], 1.4]]) s.surface("concrete", lane(ease(l, 2), w));
// Pavement and kerb outside the white fence.
s.surface("concrete", lane(ease([[-67.4, -30], [-62, -18], [-53.6, -3.4], [-45.4, 6.6], [-33, 17], [-19.4, 25.8], [-4, 30], [6, 30.4], [59, 27.8]]), 2.6));

// ---- Park beside NTR Marg: lawns between clipped hedges, a walk down the middle, two cross walks.
s.surface("lawn", park); s.surface("concrete", plain(-131.4, -116, -124.6, 9.4)); for (const z of [-57.4, -112, 4]) s.surface("concrete", plain(-149.4, z - 3, -107, z + 3));

const ball = (x, z, size) => s.shrub(x, z, size), line = (l, gap, size) => { for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap)); for (let k = 0; k < n; k++) ball(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, size); } };
line([[-60, -68.6], [57, -68.6]], 1.6, 0.75);
line([[-62.6, -27], [-57, -14.6], [-49.6, -2.6], [-41.6, 7], [-30.4, 17], [-17, 24.8]], 1.7, 0.6);
for (const x of [-146, -132.6, -123.4, -110.4]) for (const [a, b] of [[-107, -62], [-52, -0.4]]) line([[x, a], [x, b]], 1.7, 0.7);
for (const x of [-141, -115]) for (let z = -104; z < 0; z += 9) if (Math.abs(z + 57) > 7) { ball(x, z, 0.9); ball(x + 3, z + 4, 0.75); }

// Cypresses and golden palms stand in turn along the park walk, as in September 2025.
for (let i = 0; i < 12; i++) { const z = -103 + i * 9.4; if (Math.abs(z + 57) < 5.4) continue; s.tree(-143.4, z, 0.95, 1, { most: 1.5, tall: 3.4 }); s.tree(-113, z + 4, 0.95, 1, { most: 1.5, tall: 3.2 }); if (i % 2) { s.tree(-137.4, z + 4.4, 1.7, 2, { most: 2, tall: 4.2 }); s.tree(-118.8, z, 1.7, 2, { most: 2, tall: 4 }); } }
// The dark tree inside the bend of the fence, young trees along the promenade and in the garden.
s.tree(-39, -4, 4.4, 0, { most: 5 }); s.tree(-48, -26, 2.2, 0, { most: 3 });
for (let x = -52; x < 56; x += 9.6) s.tree(x + 2 * hash(x, 1), -68.4, 1.5, 2, { most: 2, tall: 5 });
for (const [x, z, r] of [[-27, -46.6, 1.8], [-17.6, -47.6, 1.6], [36, -25.4, 1.7], [26.6, -24.6, 1.6], [42.8, 18.6, 2], [56, -13.6, 1.8], [43, -8, 1.6]]) s.tree(x, z, r, 3, { most: 3 });
// Trees of the pavement towards the junction.
for (const [x, z, r] of [[-79, 6.6, 3.8], [-68, 7, 3.4]]) s.tree(x, z, r, 0, { most: 4 });
s.finish();
