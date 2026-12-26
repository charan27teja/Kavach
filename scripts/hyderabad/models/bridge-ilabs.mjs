// iLabs Centre, the white banded offices that stand behind the Durgam Cheruvu Bridge on every picture, and the smaller
// block with the solar roof beside them. Outlines from the map. Roof heights of three steps from two drone stills with
// fitted cameras: 45, 52 and 60 m above the lake; the origin stands 12.4 m above it. X runs along the building to the
// south-east, where the rounded end looks at the bridge.
import { Model, PI, cos, mat, sin } from "./kit.mjs";
import { inset } from "./hitec/parts.mjs";
const white = mat(0xe8e7e1, "smooth", 0.12, 0.5), cream = mat(0xe3dfd2, "stucco", 0.2), glass = mat(0x34474d, "smooth", 0, 0.12, 0.4), bar = mat(0x9aa3a4, "smooth", 0, 0.4, 0.3), roof = mat(0xbdb8ac, "concrete", 0.55), solar = mat(0x2a3038, "smooth", 0, 0.25, 0.4), foot = mat(0x5c5a55, "concrete", 0.4), steel = mat(0xd4d6d4, "smooth", 0, 0.45, 0.3);
const m = new Model("bridge-ilabs");
/** Storeys of glass between white bands, counted down from the roof. */
const tower = (ring, top, floors, { pitch = 3.55, band = 1.5, skin = white, fin = 0 } = {}) => {
  m.slab(inset(ring, 0.35), [], top - floors * pitch - 0.2, floors * pitch, glass);
  for (let f = 0; f <= floors; f++) m.slab(ring, [], top - f * pitch - (f ? band * 0.55 : 1.1), f ? band : 1.9, skin);
  m.slab(inset(ring, 0.5), [], top + 0.7, 0.12, roof);
  m.slab(inset(ring, 1.2), [], -9, top - floors * pitch + 9, foot);
  if (fin) m.walls(inset(ring, 0.25), (l) => { const n = Math.max(1, Math.round(l / fin)); m.row(n + 1, l / n, (x) => m.box(0.35, floors * pitch, 0.3, x, top - floors * pitch, 0, skin)); });
};
const half = (x, z0, z1, r, way, n = 14) => { const c = (z0 + z1) / 2, h = (z1 - z0) / 2; return Array.from({ length: n + 1 }, (_, i) => { const a = -PI / 2 + (PI * i) / n; return [x + way * r * cos(a), c + (way > 0 ? 1 : -1) * h * sin(a)]; }); };
// South-east wing: the rounded end is one storey lower than the block behind it, and the north side steps out.
tower([[40, 14], [40, -12], ...half(66, -12, 14, 14, 1)], 32.6, 8);
tower([[10, 14], [10, -12], [41, -12], [41, 14]], 39.6, 10);
tower([[1, -10.5], [1, -26], [32.5, -26], [32.5, -10.5]], 39.4, 10, { skin: cream });
// North-west wing with the other rounded end, and its tall step to the north.
tower([[-10, 13.5], ...half(-64, -17, 13.5, 16, -1), [-10, -17]], 46.6, 11);
tower([[-33, -9], [-33, -24.6], [0.4, -24.6], [0.4, -9]], 47.6, 12, { skin: cream });
// Lift tower and stairs in the gap between the wings, with the footbridges.
m.box(12, 58, 9, -4, -6, 1, white); m.box(12.6, 0.6, 9.6, -4, 52, 1, roof);
for (let y = 2; y < 39; y += 3.55) { m.box(21, 0.25, 2.2, 0, y, 9.6, steel); m.rod([-10, y, 10.6], [10, y + 3.5, 10.6], 0.09, steel, 5); }
for (const x of [-9, 0, 9]) m.box(0.35, 46, 0.35, x, -6, 10.8, steel);
// Machine rooms, solar panels in rows and the letters' frame on the north-west end.
m.box(14, 3.6, 10, -22, 47.4, -4, white); m.box(9, 3, 8, 22, 40.4, 2, white); m.box(6, 2.6, 5, 16, 40.2, -18, cream);
for (let i = 0; i < 9; i++) m.at(-40 - i * 3.6, 47.9, -2, 0, () => m.box(2.4, 0.12, 21 - i * 0.9, 0, 0.35 + (i % 2) * 0.1, 0, solar));
for (const [x, z] of [[-18, -7], [-25, -1], [-20, 0]]) m.rod([x, 51, z], [x, 56, z], 0.1, steel, 5);
// The block with the solar roof: five white storeys over an open car park.
m.at(19.5, 0, -84.1, 0.6066, () => {
  const plan = [[-37.8, -7.8], [-13.3, -29.9], [-10.5, -31.6], [-5.9, -32.2], [0.4, -30.5], [22.6, -12.9], [27.7, -5], [31.1, 14.3], [19.7, 31.8]];
  tower(plan, 15.2, 5, { pitch: 3.5, band: 1.9, fin: 7.5 });
  for (let i = 0; i < 7; i++) m.at(-9 + i * 4.6, 16.2, -12 + i * 3.4, -0.66, () => m.box(3.6, 0.12, 24 - Math.abs(i - 3) * 2, 0, 0.5, 2, solar));
  m.box(8, 2.8, 6, -14, 15.8, -10, white);
});
await m.finish({ edge: 6, reach: 9, ground: -3 });
