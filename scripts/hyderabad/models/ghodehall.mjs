// Ghode ki Khabar community hall, Goshamahal, a flood shelter in September 2025. One tall hall, 25.5 m deep and 14.0 m wide,
// 6.5 m high, from the measured outline. It opens on the lane to the west (+Z). The front is typical.
import { Model, PI } from "./kit.mjs";
import { block, cream, door, floor, maroon, openings, roof, rooftop, sign, steel, vents, white } from "./parts/civic.mjs";
const m = new Model("ghodehall"), W = 25.5, D = 14.0, P = 0.6, V = 2.4, side = (fn) => [-1, 1].forEach(fn);
const d = D - V; m.at(0, 0, -V / 2, 0, () => {
  const H = block(m, W, d, { floors: 1, height: 5, plinth: P, wall: cream, trim: maroon, bay: 4.25, parapet: 0.9 });
  // Porch along the lane: six bays, a low roof and the name board above.
  m.at(0, 0, d / 2, 0, () => {
    m.box(W, P + 1.2, V, 0, -1.2, V / 2, floor).box(W + 0.4, 0.28, V + 0.7, 0, 3.75, V / 2 + 0.15, white).box(W + 0.4, 0.5, 0.14, 0, 3.85, V + 0.43, maroon);
    for (let i = 0; i <= 6; i++) { const x = -W / 2 + 0.2 + (i * (W - 0.4)) / 6; m.box(0.38, 3.2, 0.38, x, P, V - 0.2, white).box(0.5, 0.35, 0.5, x, P, V - 0.2, maroon); }
    door(m, 0, 2.6, 2.6, P, { steps: false }); side((s) => { door(m, s * 8.4, 1.6, 2.3, P, { steps: false }); openings(m, [s * 4.6], P + 0.9, 1.9, 1.5, { hood: 0 }); });
    vents(m, [-10.6, -6.4, -2.1, 2.1, 6.4, 10.6], 4.5, 1.5, 0.6); m.at(0, 0, V, 0, () => m.steps(6, 4, P / 4, 0.32, 0, 0, 0, floor)); sign(m, ["GHMC COMMUNITY HALL", "GHODE KI KHABAR"], 9.6, 1.4, 0, H - 0.35, 0.16);
  });
  m.at(0, 0, -d / 2, PI, () => { openings(m, [-10.6, -6.4, -2.1, 2.1, 6.4, 10.6], P + 1, 1.8, 1.6); vents(m, [-10.6, -6.4, -2.1, 2.1, 6.4, 10.6], 4.4, 1.5, 0.55); });
  side((s) => m.at((s * W) / 2, 0, 0, (s * PI) / 2, () => { openings(m, [-3.9, 3.9], P + 1, 1.8, 1.6); door(m, 0, 1.5, 2.2, P, { steps: true }); vents(m, [-3.9, 0, 3.9], 4.4, 1.5, 0.55); m.cyl(0.06, 0.06, H, d / 2 - 0.5, 0, 0.12, steel, 8); }));
  // Roof beams, stair room and tanks.
  for (let i = 1; i < 6; i++) m.box(0.3, 0.22, d - 0.5, -W / 2 + (i * W) / 6, H + 0.02, 0, roof); rooftop(m, H, { room: [W / 2 - 2, -d / 2 + 2.6, 3.4, 4.6, 2.3], tanks: [[-9.4, -3.4], [-7.4, -3.4]], r: 0.68 });
});
await m.finish({ edge: 2.5, reach: 5, rays: 24 });
