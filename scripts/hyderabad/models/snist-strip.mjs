// Long shed behind the university block of Sreenidhi Institute (SNIST). The Sentinel-2 scenes show its grey-blue roof since
// November 2025, about 56 by 12 m. No picture shows it from the ground: height, posts and the open front are estimates.
import { Model, PLACE, gable, mat, slabs, steel, white } from "./snist-kit.mjs";
const m = new Model("snist-strip"), sheet = mat(0x8c9bab, "smooth", 0.3, 0.45, 0.25), wall = mat(0xb9b7ae, "plaster", 0.3);
m.box(56, 0.7, 11.4, 0, -0.6, 0, slabs).box(56, 3.4, 0.22, 0, 0, -5.6, wall);
for (const x of [-27.9, 27.9]) m.box(0.22, 3.4, 11.2, x, 0, 0, wall);
for (let i = 0; i <= 8; i++) m.box(0.22, 3.9, 0.22, -27.6 + i * 6.9, 0, 5.5, steel);
m.box(56, 0.5, 0.16, 0, 3.5, 5.55, white);
gable(m, -28.4, -6.1, 28.4, 6.1, 3.9, 1.5, sheet, wall, 0.4);
await m.finish({ edge: 5, reach: 6 });
