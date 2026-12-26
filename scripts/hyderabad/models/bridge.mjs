// Durgam Cheruvu Bridge, 2020. Extradosed, 96 + 233.85 + 96 m, 25.8 m wide, one central plane of 52 stays (13 each side
// of each pylon). X runs along the deck from Madhapur to Jubilee Hills and heights are above the lake. The straight
// stretch of the mapped road between its two bends is 428 m, which fixes the centre and the ends.
import { Model, PI, max, mix, smoothstep, mat } from "./kit.mjs";
import { beam } from "./hitec/parts.mjs";
import * as T from "three";
const painted = mat(0xbcc2c5, "concrete", 0.12), under = mat(0x9da4a9, "concrete", 0.18), road = mat(0x716e71, "asphalt", 0.3), paint = mat(0xeeece4, "smooth", 0, 0.6), sheath = mat(0xeceeec, "smooth", 0, 0.35), sleeve = mat(0x7d868d, "smooth", 0, 0.4, 0.4),
  skin = mat(0xc3cacf, "smooth", 0.05, 0.35, 0.35), louvre = mat(0x67717a, "smooth", 0, 0.45, 0.4), bronze = mat(0x57514b, "smooth", 0, 0.45, 0.4), walk = mat(0xb3aea5, "paving", 0.25), black = mat(0x26272a, "smooth", 0, 0.7), yellow = mat(0xe0b02e, "smooth", 0.05, 0.6), worn = mat(0x9a938a, "concrete", 0.6), grime = mat(0x6d6964, "concrete", 0.6), leaf = mat(0x50713a, "grass", 0.2), median = mat(0x4b4a40, "grass", 0.5), board = mat(0xf3f3ef, "smooth", 0, 0.5);
const m = new Model("bridge");
const P = 116.925, X0 = -214.4, X1 = 217.2, HALF = 12.9, Y0 = 16.9, Y1 = 27.4, N = 86;
// The two carriageways of the viaduct beyond leave at different levels, the outer one higher, so the deck banks towards that end.
const bank = (x) => 0.164 * smoothstep(118, X1, x);
const y = (x, z = 0) => { const t = (x - X0) / (X1 - X0); return mix(Y0, Y1, t) + 2.4 * t * (1 - t) + bank(x) * z; };
/** Depth of the box girder: 4.7 m in the spans, deeper over each pier. */
const depth = (x) => 4.7 + 1.9 * (1 - smoothstep(4, 17, Math.min(Math.abs(x - P), Math.abs(x + P))));
/** Ribbon along the deck between z0 and z1, `dy` above the road. `thick` may vary along the bridge. */
const strip = (z0, z1, dy, material, thick = 0, [a0, a1] = [X0, X1], n = N) => {
  const pos = [], deep = typeof thick === "function" ? thick : () => thick;
  for (let i = 0; i < n; i++) {
    const a = mix(a0, a1, i / n), b = mix(a0, a1, (i + 1) / n), [ya, yb, Ya, Yb] = [y(a, z0) + dy, y(b, z0) + dy, y(a, z1) + dy, y(b, z1) + dy], ta = deep(a), tb = deep(b);
    const quad = (p, q, r, s) => pos.push(...p, ...q, ...r, ...r, ...q, ...s);
    quad([a, Ya, z1], [b, Yb, z1], [a, ya, z0], [b, yb, z0]);
    if (thick) { quad([a, Ya - ta, z1], [b, Yb - tb, z1], [a, Ya, z1], [b, Yb, z1]); quad([b, yb - tb, z0], [a, ya - ta, z0], [b, yb, z0], [a, ya, z0]); quad([a, ya - ta, z0], [b, yb - tb, z0], [a, Ya - ta, z1], [b, Yb - tb, z1]); }
  }
  m.add(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)), material);
};
// Box girder and the thin wings it carries.
strip(-4.6, 4.6, -0.3, under, (x) => depth(x) - 0.3, [X0, X1], 172); strip(-HALF, HALF, -0.12, painted, 0.62);
// Curved fins under the wings, one to each 3.5 m precast segment.
for (let x = -P - 26 * 3.5 - 1.75; x < X1 - 1; x += 3.5) {
  if (x < X0 + 1) continue;
  const d = depth(x) - 0.25, curve = Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [mix(4.4, 12.5, t), mix(-d, -0.85, 1 - (1 - t) ** 2.1)]; });
  for (const s of [-1, 1]) {
    const shape = new T.Shape([[4.4, -0.6], ...curve, [12.5, -0.6]].map((p) => new T.Vector2(...p)));
    m.add(new T.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false }).rotateY(-s * PI / 2).translate(x + s * 0.12, y(x), 0).applyMatrix4(new T.Matrix4().set(1, 0, 0, 0, 0, 1, bank(x), 0, 0, 0, 1, 0, 0, 0, 0, 1)), under);
  }
}
// Six lanes, a planted median, and a raised 1.8 m footpath along each edge.
for (const s of [-1, 1]) {
  const lane = (a, b, dy, material, thick) => strip(Math.min(s * a, s * b), max(s * a, s * b), dy, material, thick);
  lane(1.5, 10.75, 0, road, 0.14); lane(11, 12.8, 0.16, walk, 0.3); lane(1.72, 1.86, 0.02, paint); lane(10.42, 10.56, 0.02, paint);
  lane(10.78, 11, 0.62, painted, 0.75); lane(1.3, 1.5, 0.34, painted, 0.5);
  for (let x = X0 + 3; x < X1 - 4; x += 9) for (const z of [4.6, 7.6]) m.box(3, 0.03, 0.15, x + 1.5, y(x + 1.5, s * z) + 0.01, s * z, paint);
  // Yellow and black kerbs near both ends. Along the spans the paint is gone.
  for (let x = X0 + 0.75, i = 0; x < X1 - 0.5; x += 1.5, i++) { const bare = Math.abs(x - 8) < 158, a = bare ? worn : yellow, b = bare ? grime : black; m.box(1.5, 0.3, 0.05, x, y(x, s * 1.5) + 0.03, s * 1.53, i % 2 ? a : b); m.box(1.5, 0.42, 0.05, x, y(x, s * 10.8) + 0.05, s * 10.76, i % 2 ? a : b); }
  // Inner guard rail.
  for (let x = X0 + 1.5; x < X1; x += 3) m.box(0.09, 0.55, 0.09, x, y(x, s * 10.9) + 0.62, s * 10.89, bronze);
  strip(s * 10.89 - 0.05, s * 10.89 + 0.05, 1.18, bronze, 0.09); strip(s * 10.89 - 0.04, s * 10.89 + 0.04, 0.92, bronze, 0.07);
  // Outer parapet: two crossing waves with slender bars between.
  const z = s * 12.68, wave = 2.7, cells = Math.floor((X1 - X0) / wave), step = (X1 - X0) / cells, seg = 6;
  for (let i = 0; i < cells; i++) for (let k = 0; k < seg; k++) for (const q of [-1, 1]) {
    const at = (t) => { const x = X0 + (i + t) * step; return [x, y(x, z) + 0.85 + q * (i % 2 ? 1 : -1) * 0.6 * Math.sin(t * PI), z + q * 0.03]; };
    m.rod(at(k / seg), at((k + 1) / seg), 0.055, bronze, 4);
  }
  for (let x = X0 + 0.3; x < X1; x += 0.54) m.rod([x, y(x, z) + 0.2, z], [x, y(x, z) + 0.85 + 0.56 * Math.abs(Math.sin(((x - X0) / step) * PI)), z], 0.018, bronze, 3);
  // Speed boards along the footpath.
  for (let x = -P + 4 - 4 * 21.4, i = 0; x < X1 - 4; x += 21.4, i++) { m.cyl(0.05, 0.05, 2.3, x, y(x, s * 11.2) + 0.16, s * 11.25, sleeve, 6); m.box(0.06, 1.1, 0.8, x, y(x, s * 11.2) + 2, s * 11.25, board); m.box(0.07, 0.3, 0.3, x, y(x, s * 11.2) + 2.45, s * 11.25, black); }
}
strip(-1.3, 1.3, 0.28, median);
// Rumble strips: six white bars across a carriageway, at the places where a drone still shows them.
for (const [s, x] of [[1, -200], [1, -171], [1, -123.5], [1, -89.5], [1, -58], [-1, -210], [-1, -186]]) for (let i = 0; i < 6; i++) m.box(0.3, 0.03, 8.5, x + i * 0.95, y(x + i * 0.95, s * 6.1) + 0.012, s * 6.1, paint);
for (const p of [-P, P]) for (const d of [-9, -7, -5.4, 5.4, 7, 9]) m.cyl(0.28, 0.32, 0.45, p + d, y(p + d) + 0.28, 0, painted, 10).ball(0.55, p + d, y(p + d) + 1.35, 0, leaf, 1.5, 8);

// Pylon seen from the side: a plain shaft opening into two horns that hold a pointed steel bud.
const EDGE = [[0, 2.1], [11.5, 2.1], [14, 2.2], [16, 2.45], [18, 2.95], [20, 3.7], [22, 4.65], [23.6, 5.3], [24.8, 5.55], [25.5, 5.45], [25.95, 5.05], [26.1, 4.5]];
const BUD = [[17.2, 0.02], [26.2, 3.35], [27.3, 3.5], [28.3, 3.35], [29.4, 3], [30.7, 2.4], [32, 1.72], [33.4, 0.98], [34.6, 0.38], [35.3, 0.04]];
const width = (table, h) => { for (let i = 1; i < table.length; i++) if (h <= table[i][0]) { const [a, u] = table[i - 1], [b, v] = table[i]; return mix(u, v, (h - a) / (b - a)); } return table.at(-1)[1]; };
const sweep = (table, s) => table.map(([h, w]) => [s * w, h]);
for (const s of [-1, 1]) {
  const px = s * P, base = y(px);
  m.at(px, base, 0, 0, () => {
    m.panel([...sweep(EDGE, 1), [3.32, 26], [0, 17.2], [-3.32, 26], ...sweep(EDGE, -1).reverse()], [], 3.3, 0, 0, -1.65, painted);
    m.panel([...sweep(BUD, 1), ...sweep(BUD, -1).reverse()], [], 3.8, 0, 0, -1.9, skin);
    for (const z of [-1.93, 1.93]) {
      for (let h = 18.3; h < 35; h += 1.12) m.box(2 * width(BUD, h), 0.1, 0.09, 0, h, z, louvre);
      m.box(0.06, 17.6, 0.08, 0, 17.4, z, louvre);
    }
    // The end faces are clad in panels too.
    for (let i = 1; i < BUD.length - 1; i++) for (const e of [-1, 1]) { const [h, w] = BUD[i]; m.box(0.08, 0.09, 3.7, e * (w + 0.01), h, 0, louvre); }
    m.rod([0, 35.2, 0], [0, 38, 0], 0.05, sleeve, 5);
    for (const z of [-0.95, 0.95]) for (const e of [-1, 1]) m.box(0.06, 9, 0.35, e * 2.12, 0.2, z, under);
  });
  // Pier from the shore to the girder.
  m.at(px, 0, 0, 0, () => m.loft([[-2.7, -2.3], [2.7, -2.3], [2.7, 2.3], [-2.7, 2.3]], [[1.16, -8], [1, base - 6.4]], painted, false));
  // Thirteen stays on each side, in a fan.
  for (let k = 0; k < 13; k++) for (const e of [-1, 1]) {
    const h = 9.5 + k * 1.03, x = px + e * (16.5 + k * 6.6), a = [px + e * width(EDGE, h), base + h, 0], b = [x, y(x) + 0.55, 0], at = (t) => a.map((v, i) => mix(v, b[i], t)), l = Math.hypot(a[0] - b[0], a[1] - b[1]);
    m.rod(a, b, 0.13, sheath, 8); m.rod(at(-0.5 / l), at(1.3 / l), 0.27, sleeve, 8); m.rod(at(1 - 3 / l), b, 0.2, sleeve, 8);
    beam(m, at(-0.6 / l), at(0.35 / l), 0.75, 0.6, [0, 0, 1], under); m.box(1.5, 0.45, 0.9, x, y(x) + 0.25, 0, painted);
  }
}
// End pier on the Jubilee Hills side, abutment on the Madhapur side.
for (const z of [-7, 7]) m.box(2.2, 20, 3, X1 - 2, y(X1, z) - 23.6, z, painted);
m.box(3.4, 15, 25.6, X0 + 1.9, y(X0) - 15.7, 0, painted);
await m.finish({ edge: 7, reach: 9, ground: -2 });
