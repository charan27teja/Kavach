// The long fountain pool in Chowmahalla's northern court, at its mapped position.
import { Model, mat } from "./kit.mjs";
const paving = mat(0xb7ab97, "paving", 0.35), trim = mat(0xd6c9ab, "stucco", 0.45), water = mat(0x3f6b68, "smooth", 0, 0.05, 0.2);
const m = new Model("pool");
m.box(20, 0.5, 50, 0, 0, 0, paving).box(14.6, 0.12, 44.6, 0, 0.42, 0, water).cornice(14.6, 44.6, [[0, 0.4], [0, 0.95], [0.7, 0.95], [0.7, 0.3]], trim, 0, 0, 0);
m.row(4, 9, (x) => m.at(0, 0.4, x, 0, () => m.cyl(0.9, 0.7, 0.5, 0, 0, 0, trim, 16).cyl(0.14, 0.12, 1.4, 0, 0.5, 0, trim, 8).turn([[0.12, 1.8], [0.9, 2.1], [0.95, 2.2]], trim, { seg: 20 })));
await m.finish({ edge: 3, reach: 4 });
