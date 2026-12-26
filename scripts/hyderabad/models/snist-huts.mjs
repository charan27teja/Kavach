// Bus yard and low sheds east of the library of Sreenidhi Institute (SNIST). Sheds, light mast and the six buses stand where
// the drone stills show them. The sheds are half hidden by trees, so their walls are plain.
import { Model, PLACE, bus, gable, grid, mat, shade, slabs, steel, win } from "./snist-kit.mjs";
import { buses } from "../campus/trees.mjs";
import { high } from "./snist-ground.mjs";
const m = new Model("snist-huts"), [ox, oz] = grid(...PLACE.huts), base = high(...PLACE.huts), PI = Math.PI, sheet = mat(0xe3ded6, "smooth", 0.35, 0.55, 0.1), rose = mat(0xc9a79c, "smooth", 0.35, 0.55, 0.1), wall = mat(0xe6e2d8, "plaster", 0.35), board = mat(0xf1efe8, "smooth", 0.05, 0.5);
m.at(-ox, 0, -oz, 0, () => {
  for (const [a, b, c, d, top] of [[30, -153.5, 43, -145.5, sheet], [52, -153, 75, -145, rose]]) {
    m.box(c - a, 4.1, d - b, (a + c) / 2, -1, (b + d) / 2, wall).box(c - a + 1.2, 0.7, d - b + 1.2, (a + c) / 2, -0.65, (b + d) / 2, slabs); gable(m, a, b, c, d, 3.1, 1.3, top, wall, 0.6);
    for (const [z, t] of [[d, 0], [b, PI]]) m.at((a + c) / 2, 0, z, t, () => m.row(Math.round((c - a) / 3.2), 3.2, (x, i) => { if (i % 3 === 1) m.box(1.1, 2.1, 0.08, x, 0.05, 0.03, shade); else win(m, x, 1.1, 1.3, 1.1, { glass: shade, bars: 2, sill: 0.1 }); }));
  }
  for (const [u, v, turn] of buses) bus(m, u, 0.02, v, turn);
  // Mast with a ring of floodlights in the yard.
  const [x, z, h] = [52.5, -100, 24]; m.cyl(1.3, 1.3, 0.5, x, -0.3, z, slabs, 20).cyl(0.26, 0.12, h, x, 0.1, z, steel, 12).cyl(0.7, 0.7, 0.14, x, h - 0.3, z, steel, 14); for (let i = 0; i < 8; i++) { const a = (i * PI) / 4; m.rod([x, h, z], [x + 1.3 * Math.cos(a), h + 0.1, z + 1.3 * Math.sin(a)], 0.04, steel).box(0.42, 0.14, 0.34, x + 1.4 * Math.cos(a), h, z + 1.4 * Math.sin(a), board, -a); }
});
await m.finish({ edge: 4.5, reach: 6 });
