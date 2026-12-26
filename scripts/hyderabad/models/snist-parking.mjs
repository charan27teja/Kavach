// Visitors' range on the parking ground beside the entrance of Sreenidhi Institute (SNIST), and the white shed in the south-west
// corner. A film of June 2024 shows a long low white range with a leaning entrance behind the parked cars. The satellite
// scenes place pale roofs here. That both are the same building is an assumption, and the shed's walls are not on any picture.
import { Model, PLACE, beam, gable, grid, mass, mat, pane, quad, shade, slabs, steel, white, win } from "./snist-kit.mjs";
import { high } from "./snist-ground.mjs";
const m = new Model("snist-parking"), PI = Math.PI, base = high(...PLACE.parking), [ox, oz] = grid(...PLACE.parking), grey = mat(0xb9b6ae, "plaster", 0.2), sheet = mat(0xe9e7e0, "smooth", 0.3, 0.5, 0.1), wall = mat(0xeceae3, "plaster", 0.3);
m.at(-ox, 0, -oz, 0, () => {
  mass(m, quad(-73, 163.5, -28, 171.5), 3.9, white, { up: 0.45 }); m.box(47, 0.7, 11, -50.5, -0.55, 167, slabs);
  m.at(-50.5, 0, 163.5, PI, () => {
    m.box(44, 0.3, 1.8, 0, 3.55, 0.8, white); for (const [a, b] of [[-21.5, -5.5], [6.5, 21.5]]) { m.box(b - a, 1.3, 0.08, (a + b) / 2, 1.7, 0.03, shade); const n = Math.round((b - a) / 1.6); for (let i = 0; i <= n; i++) m.box(0.09, 1.3, 0.12, a + ((b - a) * i) / n, 1.7, 0.06, grey); }
    // Entrance: a plain white block whose side leans outward, with glass between.
    m.panel([[-5, -0.4], [3.4, -0.4], [5.6, 5.4], [-5, 5.4]], [[[-3.6, 0.1], [2.2, 0.1], [3.3, 3.1], [-3.6, 3.1]]], 3.2, 0, 0, 0, white); m.box(6.4, 3, 0.1, -0.4, 0.1, 0.3, pane); for (const x of [-3.4, -1.3, 0.8, 2.6]) m.box(0.09, 3, 0.14, x, 0.1, 0.36, grey); m.box(9, 0.3, 2, -0.5, -0.4, 4, slabs);
  });
  for (let i = 0; i < 7; i++) win(m, -70 + i * 6.4, 1.6, 2, 1.1, { z: 171.5, bars: 2, sill: 0.1 });
});
// White shed: 12 by 30 m on the satellite scenes, long side along the campus wall.
const [sx, sz] = [-143, 156], y = high(sx, sz) - base, [u, v] = grid(sx, sz);
m.at(u - ox, y, v - oz, 0.03, () => {
  m.box(11.6, 5, 29.4, 0, -1, 0, wall).box(12.8, 0.7, 30.6, 0, -0.65, 0, slabs); gable(m, -5.8, -14.7, 5.8, 14.7, 4, 1.7, sheet, wall, 0.6);
  for (const s of [-1, 1]) m.at(s * 5.8, 0, 0, (s * PI) / 2, () => m.row(8, 3.6, (x) => win(m, x, 1.4, 1.7, 1.2, { glass: shade, bars: 2, sill: 0.12 }))); m.at(0, 0, 14.7, 0, () => { m.box(3.6, 3, 0.1, 0, 0.05, 0.04, grey); for (let i = 0; i < 10; i++) m.box(3.6, 0.04, 0.05, 0, 0.2 + i * 0.28, 0.1, steel); });
});
await m.finish({ edge: 5, reach: 6 });
