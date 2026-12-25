// Volleyball court of Sreenidhi Institute (SNIST), on the outline mapped in OpenStreetMap: bare earth, one net.
import { Model, mat, steel, strip } from "./snist-kit.mjs";
const m = new Model("snist-court"), clay = mat(0xbd7f52, "dirt", 0.35), line = mat(0xf3f1ea, "smooth", 0.1, 0.7), net = mat(0xd9dadb, "smooth", 0, 0.7);
m.slab([[-12, -11.4], [11.8, -9.6], [11, 10.6], [-13, 11]], [], -0.7, 1.05, clay); const c = [[-4.5, -9], [4.5, -9], [4.5, 9], [-4.5, 9], [-4.5, -9]]; strip(m, c, 0.08, 0.02, line, 0.35); for (const z of [-3, 0, 3]) strip(m, [[-4.5, z], [4.5, z]], 0.08, 0.02, line, 0.35);
for (const x of [-5.2, 5.2]) m.cyl(0.06, 0.05, 2.6, x, 0.3, 0, steel, 8); for (let i = 0; i <= 5; i++) m.box(10.3, i % 5 ? 0.02 : 0.05, 0.02, 0, 1.75 + i * 0.2, 0, net); m.row(26, 0.4, (x) => m.box(0.02, 1, 0.02, x, 1.75, 0, net));
await m.finish({ edge: 8, reach: 4 });
