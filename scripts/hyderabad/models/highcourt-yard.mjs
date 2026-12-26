// Grounds of the Telangana High Court: the domed entrance on the river road with its iron gate and memorial arcades, the
// two garden fountains, the later annexes with their small domes, the court building in the west and the halls round the
// car park. In the grid of the court, metres from the middle of the building; -v is towards the river.
// Measured on an aerial picture laid on the mapped outlines: positions, within about 2 m. From photographs: the entrance, lamps,
// steps with pots. Estimated: storeys of the annexes, every side that no picture shows, the inside of the car park's sheds.
import * as T from "three";
import { Model, PI, arch, boundary, cope, fountain, hip, house, iron, lamp, mat, pale, place, plaster, rect, say, sheet, steel, blueSheet, tile, water } from "./musi-kit.mjs";
const m = new Model("highcourt-yard"), TURN = 0.226, { G, up } = place("highcourt", TURN), k8 = 1 / Math.cos(PI / 8);
const stone = mat(0xa89a8d, "ashlar", 0.4), trim = mat(0xb8aa9c, "ashlar", 0.35), granite = mat(0x9a958c, "masonry", 0.45), crimson = mat(0xb3333a, "stucco", 0.25), white = mat(0xe9e6df, "stucco", 0.2), dark = mat(0x2a211a, "smooth", 0, 0.95), navy = mat(0x27345f, "smooth", 0.05, 0.4, 0.2), sign = mat(0x2a45a0, "smooth", 0, 0.45), slate = mat(0x17181b, "smooth", 0, 0.2), pink = mat(0xb0887a, "concrete", 0.4), grey = mat(0x9c9a94, "plaster", 0.4), roof = mat(0xa79e8c, "concrete", 0.65);
const at = (u, v, turn, fn, y = 0) => m.at(u, up(u, v) + y, v, turn, fn);
/** Red dome over a ring of white leaves, with the white lotus and finial of the court. R is the radius, y its foot. */
const bulb = (R, y, tip = R * 1.5) => m.at(0, y, 0, 0, () => {
  m.turn([[0.72, -0.5], [0.8, -0.42], [1.02, 0.05], [0.97, 0.1], [0.86, 0.06]].map(([r, h]) => [r * R, h * R]), white, { flutes: 14, depth: 0.05 });
  m.turn([[0.9, 0], [1, 0.3], [0.99, 0.5], [0.92, 0.74], [0.8, 0.94], [0.62, 1.1], [0.42, 1.2]].map(([r, h]) => [r * R, h * R]), crimson, { seg: 22 });
  m.turn([[0.6, 1.06], [0.64, 1.09], [0.5, 1.24], [0.34, 1.42], [0.2, 1.7], [0.16, 1.8]].map(([r, h]) => [r * R, h * R]), white, { flutes: 10, depth: 0.07 });
  m.turn([[0.12, 0], [0.24, 0.12], [0.24, 0.2], [0.1, 0.32], [0.2, 0.46], [0.08, 0.6], [0.02, 1]].map(([r, h]) => [r * tip * 0.6, h * tip * 0.75 + 1.78 * R]), white, { seg: 10 });
});

// ---- The entrance: four open stone kiosks with red domes, blue pillars and gates between the front pair, and on each side of
// the drive a white tablet wall between round pillars (the Golden Jubilee Commemoration Arcade of 2006).
const kiosk = (u, v) => at(u, v, 0, () => {
  m.box(3.1, 1.7, 3.1, 0, -0.6, 0, granite).box(3.2, 0.14, 3.2, 0, 1.1, 0, trim).box(2.8, 0.3, 2.8, 0, 1.24, 0, stone);
  for (const t of [0, 1, 2, 3]) m.at(0, 0, 0, (t * PI) / 2, () => {
    m.panel([[-1.25, 0], [1.25, 0], [1.25, 1.25], [-1.25, 1.25]], [-0.45, 0, 0.45].map((x) => arch(0.24, 0.5, 0.24, "pointed", 4).map(([a, b]) => [a + x, b + 0.25])), 0.28, 0, 1.5, 0.97, stone);
    m.box(2.76, 0.2, 0.34, 0, 2.7, 1.16, trim);
    m.panel([[-1.15, 0], [1.15, 0], [1.15, 2.5], [-1.15, 2.5]], [arch(1.42, 1.35, 0.72, "pointed", 7).map(([a, b]) => [a, b + 0.02])], 0.3, 0, 2.9, 0.85, stone);
    for (const s of [-0.62, 0, 0.62]) m.box(0.16, 0.24, 0.4, s, 5.12, 1.28, trim);
    m.add(eave(1.12, 1.78, 5.62, 5.36), trim);
  });
  m.box(2.3, 0.12, 2.3, 0, 5.4, 0, trim).box(2.16, 0.42, 2.16, 0, 5.5, 0, stone); bulb(1.02, 6.4, 1.3);
});
/** Sloping stone eave on one side of a square. */
function eave(a, b, y1, y0) { const p = [-a, y1, a, -b, y0, b, b, y0, b, -a, y1, a, b, y0, b, a, y1, a, -b, y0, b, -a, y0 - 0.02, a, b, y0, b, b, y0, b, -a, y0 - 0.02, a, a, y0 - 0.02, a]; const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; }
const VF = -62, VB = -52.4, UK = 6.2;
for (const s of [-1, 1]) {
  kiosk(s * UK, VF); kiosk(s * UK, VB);
  // Tablet wall, facing the drive, with three black boards and round pillars at its ends.
  at(s * (UK + 0.3), (VF + VB) / 2, (-s * PI) / 2, () => {
    m.box(4.3, 3.1, 0.5, 0, 0, 0, white).box(4.5, 0.16, 0.7, 0, 3.1, 0, white); m.row(7, 0.62, (x) => m.panel([[-0.22, 0], [0.22, 0], [0.22, 0.32], [0, 0.55], [-0.22, 0.32]], [], 0.3, x, 3.26, -0.15, trim));
    for (const [x, w] of [[-1.38, 1], [0, 1.45], [1.38, 1]]) m.panel(arch(w, 1.9, 0.5, "pointed", 6), [], 0.05, x, 0.35, 0.25, slate); m.box(0.5, 0.85, 0.03, 0, 1.15, 0.29, mat(0xb08a4a, "smooth", 0, 0.5, 0.4));
    for (const x of [-2.05, 2.05]) m.box(0.62, 0.75, 0.62, x, 3.26, 0, stone).cyl(0.2, 0.02, 0.4, x, 4.0, 0, crimson, 8);
    for (const x of [-2.85, 2.85]) { m.cyl(0.5, 0.46, 3, x, 0, 0, stone, 14).cyl(0.56, 0.56, 0.12, x, 1.5, 0, trim, 14).cyl(0.6, 0.6, 0.14, x, 3, 0, trim, 14).cyl(0.4, 0.4, 0.7, x, 3.14, 0, stone, 8); m.at(x, 0, 0, 0, () => bulb(0.44, 4.05, 0.5)); }
  });
}
at(0, VF - 1.25, 0, () => {
  const post = (x, h) => { m.box(0.5, h, 0.5, x, -0.4, 0, navy).box(0.62, 0.16, 0.62, x, h - 0.4, 0, navy).box(0.4, 0.3, 0.4, x, h - 0.24, 0, white); for (let y = 0.4; y < h - 1; y += 0.75) m.box(0.3, 0.5, 0.56, x, y, 0, navy); m.at(x, 0, 0, 0, () => bulb(0.22, h + 0.14, 0.4)); };
  for (const s of [-1, 1]) { post(s * 2.5, 4.4); post(s * 4.45, 3.6); }
  // Main leaves with a bowed head, and the wickets beside them.
  const leaf = (x0, x1, h0, h1) => { const n = Math.round((x1 - x0) / 0.15); for (let i = 0; i <= n; i++) { const t = i / n; m.box(0.03, h0 + (h1 - h0) * Math.sin(PI * t) + 0.12, 0.03, x0 + (x1 - x0) * t, 0.08, 0, navy); } for (const y of [0.15, 0.85, 1.7, h0 - 0.1]) m.box(x1 - x0, 0.06, 0.05, (x0 + x1) / 2, y, 0, navy); m.ribbon(Array.from({ length: 15 }, (_, i) => [x0 + ((x1 - x0) * i) / 14, h0 + (h1 - h0) * Math.sin((PI * i) / 14)]), 0.08, 0.05, 0, 0, -0.02, navy); };
  leaf(-2.2, 2.2, 2.5, 3.6); m.box(0.12, 3.8, 0.08, 0, 0.05, 0, navy); for (const s of [-1, 1]) { leaf(s > 0 ? 2.8 : -4.15, s > 0 ? 4.15 : -2.8, 2.3, 2.7); m.box(0.5, 1, 0.05, s * 1.1, 1.25, 0.02, navy); }
  // Turned to the road.
  m.at(0, 0, -0.32, PI, () => { m.box(6.3, 0.95, 0.12, 0, 4.7, 0, sign); for (const s of [-1, 1]) m.box(0.1, 1.2, 0.1, s * 2.6, 3.9, -0.1, navy); say(m, "HIGH COURT FOR THE STATE OF TELANGANA", 0.17, 0, 5.08, 0.12, white, 0.17); m.box(0.42, 0.62, 0.05, -1.1, 1.5, -0.22, sign); });
});
// Stone plinth and iron railing between square pillars along the river road (as in the pictures of the 1920s; hidden by trees today).
const edge = (u) => -62.7 + 0.0134 * u, fence = { wall: 0.9, rail: 1.25, stone: granite, post: 5.6, size: 0.62, tall: 2.35, bars: iron };
boundary(m, up, [[-8, edge(-8)], [-91, edge(-91)]], fence); boundary(m, up, [[8, edge(8)], [90, edge(90)]], fence);
boundary(m, up, [[105, edge(105)], [168, edge(168) + 0.4]], { ...fence, post: 6.4 });
// Second entrance, for cars, in the east: two plain pillars with a guard room.
for (const u of [91.5, 103.5]) at(u, edge(u), 0, () => m.box(1, 3.4, 1, 0, -0.6, 0, stone).box(1.2, 0.18, 1.2, 0, 2.8, 0, trim));

// ---- Gardens and forecourt.
at(-48.2, -55.2, 0, () => fountain(m, 0, 0, 0, 3.9, { rim: mat(0x8fa6b4, "plaster", 0.3), inside: water, tiers: 3, tone: mat(0xb9c6cc, "plaster", 0.3), tall: 2.6 }));
at(46.6, -54.4, 0, () => { fountain(m, 0, 0, 0, 4.7, { rim: pale, inside: mat(0x8d8778, "concrete", 0.6), tiers: 2, tone: mat(0xc7c0b2, "concrete", 0.4), tall: 1.7 }); m.ring(12, () => m.box(0.12, 0.1, 3.0, 0, 0.36, 2.7, pale)); });
// Low cream kerbs along the beds.
const low = mat(0xd9c795, "plaster", 0.35);
for (const l of [[[-9.5, -38.6], [-58, -38.6]], [[9.5, -39.4], [50, -39.4]], [[-9.5, -51], [-9.5, -38.6]], [[9.5, -51], [9.5, -39.4]], [[-16.5, -25.2], [-33.6, -25.2]], [[16.5, -25.2], [33.6, -25.2]]]) boundary(m, up, l, { wall: 0.42, thick: 0.22, stone: low, cap: low, foot: 0.3 });
for (const [u, v] of [[-15.8, -27.6], [15.8, -27.6], [-9.9, -40.6], [9.9, -41], [-36, -39.4], [36, -40.2], [-60, -27], [60, -27]]) lamp(m, u, up(u, v), v, 5.4, 2, 0);
// Tiled roof over the basement door west of the steps.
at(-19.6, -14.9, 0, () => { hip(m, 9.6, 4.2, 2.7, 1.1, tile, { out: 0.35 }); for (const x of [-4.4, 0, 4.4]) m.box(0.16, 2.7, 0.16, x, 0, -1.7, trim); });

// ---- Annexes in the style of the court. `domes` lists the corners that carry one.
const annex = (u0, v0, u1, v1, floors, { storey = 4.1, domes = [], holes = [], ring = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] } = {}) => {
  const h = floors * storey + 0.6, y = up((u0 + u1) / 2, (v0 + v1) / 2);
  m.at(0, y, 0, 0, () => {
    m.slab(ring, holes, -1.5, h + 1.5, stone).slab(ring, holes, h, 0.05, roof);
    const face = (l) => {
      const n = Math.max(1, Math.round(l / 3.7)), b = l / n;
      if (l > 2.5) m.row(n, b, (x) => { for (let k = 0; k < floors; k++) { const f = 1 + k * storey; m.panel(arch(1.45, 1.75, 0.6, "pointed", 5), [], 0.05, x, f, 0, dark).ribbon(arch(1.7, 1.75, 0.75, "pointed", 5), 0.13, 0.09, x, f, 0, trim).box(1.9, 0.12, 0.26, x, f - 0.14, 0.12, trim).box(0.06, 1.9, 0.05, x, f, 0.05, white).box(1.4, 0.06, 0.05, x, f + 1.3, 0.05, white); } });
      for (let k = 1; k < floors; k++) m.box(l + 0.16, 0.2, 0.1, 0, k * storey + 0.35, 0.05, trim);
      m.box(l + 1.2, 0.14, 0.8, 0, h - 0.5, 0.3, trim).box(l + 0.1, 0.55, 0.32, 0, h - 0.05, -0.16, stone); m.merlons(l - 0.3, 0.95, 0.75, 0, h + 0.5, -0.16, stone, 0.26);
    };
    m.walls(ring, face); for (const r of holes) m.walls(r, face, true);
    for (const [u, v] of domes) m.at(u, h, v, 0, () => { m.box(4.2, 0.8, 4.2, 0, 0, 0, stone).cyl(1.75 * k8, 1.75 * k8, 2.4, 0, 0.8, 0, stone, 8); m.ring(8, () => m.panel(arch(0.62, 0.9, 0.35, "pointed", 4), [], 0.05, 0, 1.4, 1.75, dark)); m.cyl(2.15 * k8, 2.0 * k8, 0.24, 0, 3.2, 0, trim, 8); bulb(1.62, 4.3, 1.7); for (const a of [-1.75, 1.75]) for (const c of [-1.75, 1.75]) m.at(a, 0.8, c, 0, () => { m.cyl(0.36, 0.34, 1.9, 0, 0, 0, stone, 8); bulb(0.38, 2.15, 0.5); }); });
  });
  return y + h;
};
const wr = annex(-58.8, 31.4, -38, 55, 3, { domes: [[-55.6, 51.8], [-41.2, 51.8]] }), er = annex(36.4, 30.8, 57, 54.4, 3, { domes: [[39.6, 51.2], [53.8, 51.2]] });
for (const [c, y] of [[-48.4, wr], [46.7, er]]) { m.box(9.4, 2.5, 3.4, c, y, 51.4, stone).box(10, 0.16, 4, c, y + 2.5, 51.4, trim).box(3.4, 0.9, 2.6, c - 4, y, 42, grey); for (let i = 0; i < 6; i++) m.box(1.1, 0.8, 0.9, c - 8.6 + (i % 2) * 17, y, 35.5 + i * 2.2, grey); }
m.box(3.4, 2.6, 6, 42.6, er, 41, pale);
// The older annex against the west pavilion: three wings round two courts.
annex(-90.4, -24.4, -58.4, 20.6, 3, { storey: 4.2, ring: [[-90.4, -24.4], [-58.4, -24.4], [-58.4, -17.6], [-77.4, -17.6], [-77.4, -7.6], [-60, -7.6], [-60, 4.2], [-75.6, 4.2], [-75.6, 11.8], [-58.4, 11.8], [-58.4, 20.6], [-90.4, 20.6]] });
m.at(-67, up(-67, 8), 8, 0, () => { m.box(16, 0.12, 7.2, 0, 7.4, 0, blueSheet); for (const x of [-7.4, 7.4]) for (const z of [-3.2, 3.2]) m.box(0.16, 7.4, 0.16, x, 0, z, steel); });

// ---- Eight-storey court block in the west, cream with grey sheds on its roof, seen beside the domes from every bridge.
{
  const cream = plaster(0xe0d9c6, 0.3), ring = [[-162, -25], [-120, -34], [-113.5, -5.5], [-155.6, 3.6]].map(G), hole = [[-146, -15.5], [-131, -18.8], [-128.4, -7.4], [-143.4, -4.2]].map(G), y = Math.min(...ring.map((p) => up(...p)));
  house(m, ring, 8, { storey: 3.55, wall: cream, trim: plaster(0xeae5d8, 0.25), y, holes: [hole], seed: 4, bay: 3.5, wide: 1.7, tall: 1.6, parapet: 1.1, tanks: false, foot: 3 });
  const h = y + 8 * 3.55 + 0.3; for (const [x, z, w, d] of [[-143, -23.6, 27, 6.4], [-131, -1.4, 27, 5.2]]) { const [u, v] = G([x, z]); m.box(w, 2.6, d, u, h, v, grey).box(w + 0.8, 0.14, d + 0.8, u, h + 2.6, v, sheet); } for (const [x, z] of [[-149.5, -9], [-123.5, -21]]) { const [u, v] = G([x, z]); m.box(7, 3.4, 5.4, u, h, v, cream).box(7.5, 0.18, 5.9, u, h + 3.4, v, cope); }
}

// ---- Round the car park in the east.
const world = (x, z, turn, fn, y = 0) => { const [u, v] = G([x, z]); at(u, v, turn - TURN, fn, y); };
const shed = (x, z, turn, w, d, h, wall, cover) => world(x, z, turn, () => { house(m, rect(0, 0, w, d), Math.max(1, Math.round(h / 3.6)), { storey: h / Math.max(1, Math.round(h / 3.6)), wall, parapet: cover ? 0 : 0.7, seed: x, tanks: false, foot: 1.6 }); cover?.(); });
shed(120.5, -52.6, 0.232, 54.5, 17.6, 6, plaster(0xd9cdb4, 0.35), () => hip(m, 54.5, 17.6, 6.3, 3.6, tile, { out: 0.9 }));
shed(122, -38.2, 0.232, 15, 6.6, 3.4, pink); shed(98, -2.8, 0.05, 22.6, 13.4, 4.6, plaster(0xd6cfbf, 0.4)); shed(137.4, -83, 0.232, 20.6, 8.8, 4.4, pale); shed(141.8, -76.6, 0.232, 6.4, 3.8, 3.2, pale);
const open = (x, z, turn, w, d, h, cover) => world(x, z, turn, () => { for (const a of [-1, 0, 1]) for (const b of [-1, 1]) m.cyl(0.13, 0.13, h, (a * (w - 0.6)) / 2, -0.2, (b * (d - 0.6)) / 2, trim, 8); cover(); });
open(75, -41.2, 0.226, 18, 8.6, 3, () => hip(m, 18, 8.6, 3, 2, tile)); open(127, 5.6, 0.226, 10.4, 10.4, 3.2, () => hip(m, 10.4, 10.4, 3.2, 2.6, tile, { out: 1 })); open(70.4, 3.2, 0.226, 6.4, 4.4, 3, () => hip(m, 6.4, 4.4, 3, 1.3, tile)); open(66.6, 10, 0.226, 4.6, 4, 3, () => hip(m, 4.6, 4, 3, 1.2, tile));
open(131, 39, 0.02, 11.4, 10, 5, () => { m.box(12, 0.16, 7.4, 0, 5, -1.4, pale).box(12, 0.14, 2.4, 0, 4.7, 3.8, pale).box(12, 0.9, 0.2, 0, 4.6, 5, sign); });
open(92.4, -77, 0.226, 6.4, 8.6, 3.2, () => m.box(7, 0.12, 9.2, 0, 3.2, 0, sheet)); shed(140.4, 24.4, 0, 3.6, 3.6, 2.8, pale); shed(106, 48.6, 0.02, 11, 3.6, 2.8, grey);

// ---- South of the court: the low houses with a blue sheet roof, and the wall on the old city road.
shed(8, 45.6, 0.14, 14.6, 8, 6.4, plaster(0xc9bfaa, 0.5)); shed(9.4, 55, 0.14, 24, 9.4, 7.2, plaster(0xb9b09e, 0.5), () => { hip(m, 24, 9.4, 7.4, 1.3, blueSheet, { out: 0.5 }); }); shed(20.8, 47, 0.14, 5.6, 5.6, 6.6, plaster(0xb9b09e, 0.5), () => m.box(6.4, 0.14, 6.4, 0, 6.9, 0, blueSheet)); shed(-3.4, 60, 0.14, 7, 5.6, 3.4, plaster(0xc9bfaa, 0.5));
const south = [[-90, 77.4], [-51, 72.6], [-21.4, 66.4], [0.3, 65.2], [34.5, 60.7], [74, 55.8]];
boundary(m, up, south.map(G), { wall: 2, thick: 0.4, stone: granite, post: 6, size: 0.55, tall: 2.35 }); boundary(m, up, [[86, 55], [124, 54.8]].map(G), { wall: 2, thick: 0.4, stone: granite, post: 6, size: 0.55, tall: 2.35 }); boundary(m, up, [[138, 54.6], [180, 54]].map(G), { wall: 2, thick: 0.4, stone: granite, post: 6, size: 0.55, tall: 2.35 });
await m.finish({ edge: 5, reach: 6, rays: 24, ground: null });
