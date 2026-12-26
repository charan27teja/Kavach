// What stands at the water under the Durgam Cheruvu Bridge: the boat house with its turquoise roof beside the eastern
// pier, landing stages with boats, the hut on the wooded spit and a light mast. Places and heights from two drone stills
// with fitted cameras (rays miss by less than two metres). Origin: the middle of the bridge at lake level, X east, Z south.
import { Model, PI, mat, steel } from "./kit.mjs";
import * as T from "three";
const cyan = mat(0x3fb0b3, "smooth", 0.1, 0.5), teal = mat(0x2c8c92, "smooth", 0.1, 0.5), white = mat(0xe9e8e2, "smooth", 0.05, 0.5), glass = mat(0x3b4a50, "smooth", 0, 0.15, 0.35), stage = mat(0x9c9284, "concrete", 0.5), hull = mat(0x4a4540, "smooth", 0.1, 0.6), red = mat(0xc85238, "concrete", 0.3), post = mat(0x8a7356, "smooth", 0, 0.8), slabs = mat(0xb9b3a6, "concrete", 0.5), lampWhite = mat(0xf2efe6, "smooth", 0, 0.3), blue = mat(0x3a6fa6, "smooth", 0, 0.4);
const m = new Model("bridge-shore");
// Boat house: wide at the pier, narrow at its southern tip.
m.at(107.4, 0, -15.4, -0.5, () => {
  const plan = [[-6.4, -9.5], [6.4, -9.5], [2.6, 8.5], [-2.6, 8.5]];
  m.slab(plan, [], 1, 5.4, teal).slab(plan.map(([x, z]) => [x * 1.005, z * 1.005]), [], 5.1, 1, glass).slab([[-8, -10.5], [8, -10.5], [5, 9.5], [-5, 9.5]], [], 0.6, 3.6, slabs);
  const p = [[-7.2, 7, -10.4], [0, 8.3, -10.4], [7.2, 7, -10.4], [-3.2, 7, 9.4], [0, 8.1, 9.4], [3.2, 7, 9.4]], tri = [[0, 3, 1], [1, 3, 4], [1, 4, 2], [2, 4, 5]], pos = tri.flatMap((t) => t.flatMap((i) => p[i])), under = tri.flatMap((t) => [...t].reverse().flatMap((i) => [p[i][0], p[i][1] - 0.25, p[i][2]]));
  m.add(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute([...pos, ...under], 3)), cyan);
  m.rod([0, 8.32, -10.4], [0, 8.12, 9.4], 0.35, white, 6);
});
// Landing stage north of the pier, with pedal boats and two launches. The mapped shore runs some 15 m farther out than on
// the pictures, so they lie that much farther north than in reality.
m.at(104, 0, -71, 0.02, () => { m.box(22, 0.35, 5, 4, 0.35, 0, stage); m.box(4, 0.35, 16, -6, 0.35, 6, stage); for (let x = -5; x < 15; x += 5) for (const z of [-2.2, 2.2]) m.cyl(0.14, 0.14, 2.4, x, -1.4, z, post, 7); });
const boat = (x, z, t, l, w, colour, roofed) => m.at(x, 0.05, z, t, () => { m.slab([[-w / 2, -l / 2 + 1], [-w * 0.2, -l / 2 - 0.3], [w * 0.2, -l / 2 - 0.3], [w / 2, -l / 2 + 1], [w / 2, l / 2], [-w / 2, l / 2]], [], -0.2, 0.75, colour); if (roofed) { m.box(w * 0.9, 0.1, l * 0.62, 0, 2.2, 0.3, white); for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(0.07, 1.7, 0.07, a * w * 0.4, 0.5, 0.3 + b * l * 0.28, white); } else m.box(w * 0.6, 0.5, l * 0.3, 0, 0.5, 0.2, white); });
for (let i = 0; i < 8; i++) boat(96 + i * 4.1, -78 - (i % 2) * 0.6, 0.1, 3, 1.7, white, i % 3 === 1);
boat(65.5, -36, 0.1, 11, 3.2, hull, true); boat(64, -22, 0.2, 7, 2.4, blue, true);
// The spit, a bank of earth and stones just above the water.
m.slab([[-121, 56], [-113, 42], [-98, 34], [-86, 37], [-79, 49], [-81, 63], [-93, 73], [-108, 76], [-117, 70]], [], -1, 1.35, mat(0x6d5f47, "dirt", 0.5));
for (let i = 0; i < 26; i++) { const a = -1.9 + i * 0.16; m.ball(0.55 + 0.35 * ((i * 7) % 3) / 2, -99 + 19.6 * Math.cos(a), 0.25, 55 + 19 * Math.sin(a), slabs, 0.6, 7); }
// Hut with a pyramid of red tiles on the spit.
m.at(-93, 0, 48.5, 0.25, () => { m.box(6.4, 1.6, 6.4, 0, 0, 0, slabs); for (const x of [-2.2, 2.2]) for (const z of [-2.2, 2.2]) m.box(0.28, 2.6, 0.28, x, 1.6, z, post); m.cyl(4.6, 0.15, 2.1, 0, 4.1, 0, red, 4); });
// Light masts on both paths.
for (const [x, z, h, y] of [[72.4, 100.1, 19.6, 1], [-142, 74, 19, 2]]) { m.cyl(0.24, 0.12, h - y, x, y - 1, z, steel, 10); for (let k = 0; k < 6; k++) { const a = (k * PI) / 3; m.box(0.5, 0.35, 0.4, x + 0.8 * Math.cos(a), h - 0.9, z + 0.8 * Math.sin(a), lampWhite, -a); } m.cyl(0.95, 0.95, 0.12, x, h - 1, z, steel, 12); }
await m.finish({ edge: 3, reach: 6, ground: 0 });
