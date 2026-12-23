// Row of four yellow college buses, parked side by side, in the livery photographed at Sreenidhi Institute (SNIST).
import * as T from "three";
import { Model, black, mat, say, shade, steel } from "./snist-kit.mjs";
const m = new Model("snist-buses"), body = mat(0xe8b024, "smooth", 0.08, 0.4, 0.1), top = mat(0xeeeadc, "smooth", 0.15, 0.5), stripe = mat(0x3a2f22, "smooth", 0, 0.5), navy = mat(0x26386e, "smooth", 0, 0.3), text = mat(0xf2f3f5, "smooth", 0, 0.4), glass = mat(0x2b333b, "smooth", 0, 0.12, 0.45), lamp = mat(0xf4f1e4, "smooth", 0, 0.3), red = mat(0xa8322a, "smooth", 0, 0.4);
m.row(4, 3.35, (x, i) => m.at(x, 0, (i % 2) * 0.5 - 0.25, i === 2 ? 0.02 : -0.01, () => {
  m.box(2.45, 2.45, 10.4, 0, 0.5, 0, body).box(2.3, 0.16, 10, 0, 2.95, 0, top).box(1.5, 0.12, 3, 0, 3.11, 1, top).box(2.3, 0.2, 10.2, 0, 0.34, 0, black);
  for (const s of [-1, 1]) { m.box(0.05, 0.85, 8.9, s * 1.225, 1.72, -0.25, glass); m.row(8, 1.2, (z) => m.box(0.07, 0.9, 0.09, s * 1.23, 1.7, z - 0.3, body)); for (const z of [-3.1, 3]) m.add(new T.CylinderGeometry(0.5, 0.5, 0.3, 14).rotateZ(Math.PI / 2).translate(s * 1.1, 0.5, z), black); m.box(0.3, 0.42, 0.08, s * 1.42, 1.9, 5.25, black); }
  for (const s of [-1, 1]) { m.box(0.03, 0.05, 10.2, s * 1.23, 1.56, 0, red); m.at(s * 1.235, 0, 0, (s * Math.PI) / 2, () => { say(m, "SREENIDHI INSTITUTE", 0.2, 0, 1.24, 0, stripe, 0.22); say(m, "OF SCIENCE AND TECHNOLOGY", 0.14, 0, 1.03, 0, stripe, 0.22); }); }
  m.box(2.2, 1.05, 0.06, 0, 1.55, 5.2, glass).box(2.2, 0.42, 0.07, 0, 2.6, 5.2, navy).box(1.6, 0.12, 0.05, 0, 1.12, 5.21, shade).box(1.6, 0.05, 0.05, 0, 0.98, 5.21, steel); m.box(2.2, 0.75, 0.06, 0, 1.75, -5.2, glass).box(2.5, 0.22, 0.2, 0, 0.42, 5.2, steel).box(2.5, 0.22, 0.2, 0, 0.42, -5.2, steel); for (const s of [-0.9, 0.9]) m.box(0.34, 0.24, 0.06, s, 0.85, 5.2, lamp).box(0.24, 0.3, 0.06, s, 0.9, -5.2, red);
  say(m, "SNIST", 0.28, 0, 2.67, 5.24, text, 0.2);
}));
await m.finish({ edge: 4, reach: 4 });
