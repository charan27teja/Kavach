// Second community hall of Moosa Nagar, listed by the city with its nursery (anganwadi), 62 m west of the other. 7.6 m wide and 4.6 m deep,
// about 4 m high, from the measured outline. It opens on the lane to the east (+Z). The front is typical.
import { Model, PI } from "./kit.mjs";
import { block, door, openings, pink, rooftop, sign, vents, white } from "./parts/civic.mjs";
const m = new Model("moosacare"), W = 7.6, D = 4.6, P = 0.35, H = block(m, W, D, { floors: 1, height: 3.1, plinth: P, wall: pink, trim: white, bay: 2.5, parapet: 0.6 });
m.at(0, 0, D / 2, 0, () => { door(m, -0.1, 1.3, 2.1, P); openings(m, [-2.5, 2.4], P + 0.85, 1.4, 1.2, { hood: 0.45 }); m.box(2, 0.1, 0.8, -0.1, 2.62, 0.4, white); sign(m, ["COMMUNITY HALL", "ANGANWADI"], 3.4, 0.86, -0.1, H - 0.42, 0.14); });
m.at(0, 0, -D / 2, PI, () => vents(m, [-2.4, 0, 2.4], 2.4, 1, 0.45));
for (const s of [-1, 1]) m.at((s * W) / 2, 0, 0, (s * PI) / 2, () => openings(m, [0], P + 0.9, 1.2, 1.1, { hood: 0.4 }));
rooftop(m, H, { tanks: [[2.4, -0.9]] });
await m.finish({ edge: 1.8, reach: 4, rays: 24 });
