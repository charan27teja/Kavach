// The long pool of Chowmahalla's northern court: 14.4 × 45 m of water in a raised basin of ochre stone, with three iron
// fountains of three bowls each. Size and place from satellite pictures, heights and fountains from photographs.
import { Model, PI, mat } from "./kit.mjs";
import { rect } from "./parts/oldcity.mjs";
const ochre = mat(0xb39a74, "ashlar", 0.75), trim = mat(0xcfc4ad, "stucco", 0.6), water = mat(0x38604f, "smooth", 0, 0.06, 0.2), iron = mat(0x262a2b, "smooth", 0, 0.5, 0.4), foam = mat(0xdfe9ea, "smooth", 0, 0.3), dirt = mat(0x9b7a5c, "paving", 0.6);
const m = new Model("pool"), W = 15.4, L = 46, h = 1.15;
m.slab(rect(-W / 2, -L / 2, W / 2, L / 2), [rect(-7.2, -22.5, 7.2, 22.5).reverse()], 0, h, ochre).box(14.5, 0.1, 45.1, 0, h - 0.32, 0, water).cornice(14.4, 45, [[0, h - 0.4], [0, h + 0.1], [0.62, h + 0.1], [0.62, h - 0.06], [0.5, h - 0.1]], trim, 0, 0, 0);
m.box(W + 1.1, 0.22, 0.6, 0, 0, L / 2 + 0.25, dirt).box(W + 1.1, 0.22, 0.6, 0, 0, -L / 2 - 0.25, dirt).box(0.6, 0.22, L, W / 2 + 0.25, 0, 0, dirt).box(0.6, 0.22, L, -W / 2 - 0.25, 0, 0, dirt);
for (const [t, l, e] of [[0, W, L / 2], [PI, W, L / 2], [PI / 2, L, W / 2], [-PI / 2, L, W / 2]]) m.at(0, 0, 0, t, () => m.row(Math.round(l / 2.3), 2.3, (x) => m.box(0.05, h - 0.2, 0.03, x, 0.1, e, trim)));
m.row(3, 11.3, (z) => m.at(0, h - 0.3, z + 0.3, 0, () => {
  m.turn([[0.55, 0], [0.5, 0.12], [0.16, 0.3], [0.2, 0.7], [0.14, 0.95], [1.05, 1.15], [1.12, 1.24], [0.14, 1.2], [0.12, 1.75], [0.66, 1.9], [0.7, 1.97], [0.1, 1.95], [0.08, 2.35], [0.36, 2.45], [0.38, 2.5], [0.05, 2.5], [0.04, 2.8], [0.01, 2.85]], iron, { seg: 20 });
  m.turn([[0.03, 2.8], [0.05, 4.2], [0.02, 4.9]], foam, { seg: 6 });
}, 0.82));
await m.finish({ edge: 3, reach: 4 });
