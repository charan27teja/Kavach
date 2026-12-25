// Krishna Nagar community hall No. 6, Golnaka, the hall nearest to the Kamela named in the reports of September 2025.
// Two floors, 20.7 m × 9.4 m, about 6 m high, from the measured outline. Front faces +Z, toward the main road. The front is typical.
import { Model, PI } from "./kit.mjs";
import { block, blue, door, floor, maroon, openings, rooftop, sign, steel, vents, white } from "./parts/civic.mjs";
const m = new Model("krishnahall"), W = 20.7, D = 9.4, P = 0.4, F = 2.75, side = (fn) => [-1, 1].forEach(fn), H = block(m, W, D, { floors: 2, height: F, plinth: P, wall: blue, trim: white, bay: 4.14, parapet: 0.75 });
const bays = [-2, -1, 0, 1, 2].map((i) => i * 4.14);
m.at(0, 0, D / 2, 0, () => {
  door(m, 0, 2.2, 2.2, P); for (const x of bays) if (x) openings(m, [x], P + 0.85, 1.9, 1.25); openings(m, bays, P + F + 0.8, 1.9, 1.2);
  m.box(4.6, 0.16, 1.5, 0, P + 2.52, 0.75, white); side((s) => m.box(0.26, P + 2.5, 0.26, s * 2.05, 0, 1.3, white)); sign(m, ["KRISHNA NAGAR", "COMMUNITY HALL"], 5.4, 1.15, 0, H - 0.3, 0.14);
});
m.at(0, 0, -D / 2, PI, () => { for (let f = 0; f < 2; f++) openings(m, bays, P + f * F + 0.85, 1.7, 1.2); });
side((s) => m.at((s * W) / 2, 0, 0, (s * PI) / 2, () => { for (let f = 0; f < 2; f++) { openings(m, [-2.6], P + f * F + 0.85, 1.5, 1.2); vents(m, [2.6], P + f * F + 1.8, 1.1, 0.5); } m.cyl(0.06, 0.06, H, D / 2 - 0.5, 0, 0.12, steel, 8); }));
// Outside stair to the upper hall along the right end.
for (let i = 0; i < 16; i++) m.box(1.1, 0.18, 0.3, W / 2 + 0.62, P + ((i + 1) * F) / 16 - 0.18, 3.8 - i * 0.3, floor); m.box(1.3, 0.16, 1.6, W / 2 + 0.68, P + F - 0.16, -1.7, floor); m.rod([W / 2 + 1.18, P + 1.0, 3.95], [W / 2 + 1.18, P + F + 0.9, -0.9], 0.03, steel); for (let i = 0; i < 9; i++) m.box(0.03, 0.95, 0.03, W / 2 + 1.18, P + ((i * 2 + 1) * F) / 17, 3.8 - i * 0.58, steel);
rooftop(m, H, { room: [W / 2 - 2, -2.4, 3.2, 3.6, 2.2], tanks: [[-7.6, -2.6], [-5.6, -2.6]], wall: blue }); m.box(W - 1, 0.05, 0.6, 0, H + 0.03, 3, maroon);
await m.finish({ edge: 2.2, reach: 5, rays: 24 });
