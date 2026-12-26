// node scripts/hyderabad/campus/cyber.mjs   Lays out the ground round Cyber Towers for the close-up city.
//
// The terrace with its gardens belongs to the model. This plan holds what lies round it at street level: the red forecourt,
// the paved drives, footpaths, rows of trees and parked cars. Measured on drone stills of 2020 and 2025 laid flat with a
// fitted camera; the south-west side lies in the shadow of the building there, so its planting is an estimate.
import { ease, survey } from "./kit.mjs";

const { C, surface, street, tree, row, park, shrub, finish } = await survey({
  id: "cyber", at: [78.381121, 17.450483], turn: 0.5836,
  ring: [[-34, -79], [24, -79], [40, -66], [52, -52], [61, -33], [66, -12], [68.5, 20], [69, 62], [64, 78], [-42, 78], [-49, 57], [-80, -21], [-40, -72]].map(([u, v]) => { const c = Math.cos(0.5836), s = Math.sin(0.5836); return [u * c + v * s, v * c - u * s]; }),
});
const on = (l) => l.map(C);

surface("turf", on([[-80, -80], [70, -80], [70, 80], [-80, 80]]));
// Forecourt of red pavers, and the strip of grass between grid stones along the road.
surface("brick", on([[52, -24], [63.4, -24], [63.4, 57], [55.8, 57], [55.8, 49.6], [52, 49.6]]));
// Drives: pavers on the south side, the north side and behind the building.
surface("concrete", on([[-46, 49.9], [55.8, 49.9], [55.8, 63.6], [-46, 63.6]]));
surface("concrete", on([[-40, -69.6], [44, -69.6], [52, -52], [56, -40], [56, -24], [53, -24], [52, -45], [44, -58], [-34, -58]]));
street("concrete", ease(on([[-30, -64.5], [-46, -52], [-72, -20], [-58, 12], [-45, 40], [-44, 60]]), 2), 8);
surface("brick", on([[-40, -78.6], [23, -78.6], [38, -66], [36, -66], [22, -74.6], [-40, -74.6]]));
surface("concrete", on([[-42, 37.6], [-55, 8], [-61, -10], [-46, -10], [-30, 30], [-30, 38]]));
surface("brick", on([[-44, 34], [-31, 37], [-31, 49.9], [-40, 49.9]]));
// Garden in the south-west corner, inside the low wall.
surface("dry", on([[-60, -9], [-66, -19], [-46, -41], [-34, -53], [-33, -48], [-40, -30], [-47, -12]]), 1);

// ---- Trees -------------------------------------------------------------------------------------------------------------
// The dense row between the south drive and the neighbour, crowns of 7 to 8 m touching each other.
row(on([[-38, 71.5], [62, 71.5]]), 7.6, 4.6, 3, { most: 3 });
row(on([[-34, 66.6], [60, 66.6]]), 9.4, 3.4, 0, { most: 2.5 });
// North side: the footpath trees and the two that stand alone in the paving.
for (const [u, v, r] of [[-30, -73, 4.2], [-24, -76, 3.4], [-1.5, -77, 2.6], [4, -73.5, 2.6], [10, -76, 2.8], [-39, -60.5, 3.2], [-46, -58, 3.4], [58.6, -29.4, 2.2], [45, -61.5, 2]]) tree(...C([u, v]), r, 0);
// South-west garden, dark crowns in the shadow on the only pictures.
for (const [u, v, r] of [[-60, -16, 3], [-53, -21, 3.4], [-54, -28.5, 3], [-46, -27, 3.6], [-45, -36, 3.2], [-38, -40, 3.2], [-38, -48, 2.6], [-52, -14, 2.8]]) tree(...C([u, v]), r, 3);
// Planted corner beside the red path.
for (const [u, v] of [[-27, 44], [-23, 46.6]]) tree(...C([u, v]), 2.2, 2);
for (let i = 0; i < 26; i++) shrub(...C([66 + (i % 2) * 0.9, -8 + i * 2.6]), 0.55);
for (let i = 0; i < 12; i++) shrub(...C([-37 + (i % 4) * 4, 41 + Math.floor(i / 4) * 3]), 0.7);

// ---- Cars ---------------------------------------------------------------------------------------------------------------
// The film of 2025 shows cars along the trees of the south drive and on the grid stones in front.
for (let i = 0; i < 30; i++) if (i % 7 !== 3) park(...C([-34 + i * 2.75, 61.2]), 0.5836 + (i % 5 === 2 ? Math.PI : 0), [0, 2, 1, 0, 2][i % 5]);
for (let i = 0; i < 9; i++) if (i !== 4) park(...C([-28 + i * 6.2, -67.8]), 0.5836 + Math.PI / 2, [1, 2, 0][i % 3]);
finish();
