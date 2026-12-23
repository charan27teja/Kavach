// Moosa Nagar community hall, a flood shelter in September 2025. A narrow hall between houses, 4.6 m wide and 10.8 m deep, about 5 m high,
// from the measured outline at the point the city lists. It opens on the lane (+Z). The front is typical.
import { Model, PI } from "./kit.mjs";
import { block, door, green, openings, rooftop, sign, vents, white } from "./parts/civic.mjs";
const m = new Model("moosahall"), W = 4.6, D = 10.8, P = 0.45, H = block(m, W, D, { floors: 1, height: 3.7, plinth: P, wall: green, trim: white, bay: 2.7, parapet: 0.8 });
m.at(0, 0, D / 2, 0, () => { door(m, -0.2, 1.7, 2.2, P); vents(m, [-0.2], 3.1, 1.7, 0.4); m.box(W, 0.12, 0.8, 0, 2.86, 0.4, white); sign(m, ["GHMC", "COMMUNITY HALL"], 3.9, 1.05, 0, H - 0.4, 0.14); });
m.at(0, 0, -D / 2, PI, () => openings(m, [0], P + 1, 1.4, 1.2));
for (const s of [-1, 1]) m.at((s * W) / 2, 0, 0, (s * PI) / 2, () => vents(m, [-4, -1.35, 1.35, 4], 3.2, 1.2, 0.45));
rooftop(m, H, { room: [0.6, -D / 2 + 1.9, 2.6, 3.2, 2.1], tanks: [[-1.1, 1.4]], wall: green });
await m.finish({ edge: 1.8, reach: 4, rays: 24 });
