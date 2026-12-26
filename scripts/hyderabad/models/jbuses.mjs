// Example buses at Jubilee Bus Station, in the liveries of the reference photographs. A model of its own, so that streets do not make way for them.
import * as T from "three";
import { Model, PI, mat, seeded } from "./kit.mjs";
const m = new Model("jbuses"), paint = (c) => mat(c, "smooth", 0.05, 0.3, 0.1), black = mat(0x2a2c30, "smooth", 0.1, 0.7), tyre = mat(0x232325, "smooth", 0, 0.9), glassy = mat(0x33434d, "smooth", 0, 0.14, 0.4), unit = paint(0xdfe1de);
// [body, skirt, stripe]
const fleet = [[0xd8ebe6, 0x3c67b0, 0x7fb3d6], [0xf4f1ea, 0xc4453b, 0xe5b04a], [0xc4443c, 0xefeae0, 0xefeae0], [0xa6cc52, 0x6f9f35, 0xf0f3e2], [0xf3f2ee, 0x3f74b4, 0xd9dde0]].map((r) => r.map(paint));
/** Coach with its nose toward +Z, tapered roof edges and a raked windscreen. */
function bus(k) {
  const [body, skirt, stripe] = fleet[k], L = 11, W = 2.5;
  const shape = new T.Shape([[-W / 2, 0.95], [W / 2, 0.95], [W / 2, 2.85], [W / 2 - 0.22, 3.12], [-W / 2 + 0.22, 3.12], [-W / 2, 2.85]].map((p) => new T.Vector2(...p)));
  m.add(new T.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false }).translate(0, 0, -L / 2), body); m.box(W + 0.02, 0.62, L + 0.02, 0, 0.38, 0, skirt).box(W + 0.03, 0.16, L - 0.3, 0, 1.12, 0, stripe).box(W + 0.03, 0.85, L - 1.7, 0, 1.75, -0.2, glassy);
  for (let i = 1; i < 6; i++) m.box(W + 0.05, 0.87, 0.08, 0, 1.74, -L / 2 + 0.65 + i * 1.55, body);
  m.box(W - 0.25, 1.35, 0.06, 0, 1.45, L / 2 + 0.01, glassy).box(W - 0.6, 0.24, 0.07, 0, 2.82, L / 2 + 0.01, black).box(W - 0.6, 0.7, 0.06, 0, 1.95, -L / 2, glassy).box(W + 0.02, 0.2, 0.18, 0, 0.42, L / 2, black).box(1.9, 0.2, 2.9, 0, 3.1, -1.2, unit);
  for (const s of [-1, 1]) { m.box(0.34, 0.2, 0.06, s * 0.92, 0.72, L / 2 + 0.04, unit); m.box(0.12, 0.42, 0.22, s * 1.42, 1.9, L / 2 - 0.1, black); }
  for (const z of [3.2, -2.9]) m.add(new T.CylinderGeometry(0.5, 0.5, W + 0.05, 16).rotateZ(PI / 2).translate(0, 0.5, z), tyre);
}
// North platforms: bays of 6.4 m, buses at an angle with their noses to the platform.
for (let i = 0; i < 16; i++) if (seeded(i * 5.3 + 2) < 0.72) { const x = -36 + i * 6.4 + 1.5, z = -27, d = Math.SQRT1_2; m.at(x - d * 5.9, 0, z - d * 5.9, PI / 4, () => bus(Math.floor(seeded(i * 11 + 4) * 5))); }
// Waiting in the yard south of the station road.
for (let i = 0; i < 5; i++) if (i !== 3) m.at(-34 + i * 4.4, 0, 54 + (i % 2) * 0.6, i === 2 ? 3.13 : 3.16, () => bus((i * 2 + 1) % 5));
await m.finish({ edge: 5, reach: 5, rays: 20 });
