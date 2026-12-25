// Former ticket and reception kiosk inside the museum's eastern gate, 2005: octagonal, tiled roof, striped awning.
import { Model, PI, arch, cos, dark, mat, sin } from "./kit.mjs";
const m = new Model("salarjung-kiosk"), cream = mat(0xe9dcb4, "plaster", 0.35), pink = mat(0xb39a92, "stucco", 0.4), tile = mat(0xa8504a, "stucco", 0.5), slate = mat(0x59605f, "ashlar", 0.4), pale = mat(0xe6dcc6, "plaster", 0.3), red = mat(0x8d4a55, "plaster", 0.3), green = mat(0x3f6b58, "plaster", 0.3);
const R = 3, a = R * cos(PI / 8), f = 2 * R * sin(PI / 8);
m.cyl(R + 1, R + 1, 0.15, 0, 0, 0, slate, 8).cyl(R + 0.5, R + 0.5, 0.15, 0, 0.15, 0, slate, 8).cyl(R - 0.15, R - 0.15, 3, 0, 0.3, 0, cream, 8);
m.ring(8, () => { m.box(f, 0.95, 0.2, 0, 0.3, a - 0.1, cream).box(f * 0.7, 0.6, 0.05, 0, 0.45, a, pink).box(f, 0.12, 0.35, 0, 1.25, a, cream); m.panel([[-f / 2, 1.3], [f / 2, 1.3], [f / 2, 3.3], [-f / 2, 3.3]], [-1, 1].map((s) => arch(f * 0.36, 0.95, 0.3, "round", 6).map(([x, y]) => [x + s * f * 0.22, y + 1.4])), 0.2, 0, 0, a - 0.2, cream); m.box(f * 0.9, 1.6, 0.05, 0, 1.4, a - 0.22, dark).box(f + 0.3, 0.75, 0.12, 0, 2.95, a + 0.12, pale); });
m.turn([[R + 0.95, 0], [R + 1, 0.12], [R + 0.7, 0.3], [0.4, 1.5], [0.15, 1.75], [0.02, 1.9]], tile, { seg: 8, y: 3.65, crisp: true }).cyl(R + 0.9, R + 0.9, 0.12, 0, 3.6, 0, tile, 8);
for (const k of [0, 1]) m.at(0, 0, 0, (k * PI) / 4, () => m.row(10, f / 9, (u, i) => m.at(u, 2.95, a + 0.1, 0, () => m.panel([[0, 0], [1.3, -0.75], [1.3, -1.05], [1.24, -0.72], [0, 0.05]].map(([x, y]) => [-x, y]), [], f / 9, 0, 0, 0, i % 2 ? red : green), 1)));
await m.finish({ edge: 1.2 });
