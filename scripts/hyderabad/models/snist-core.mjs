// Grounds in the middle of Sreenidhi Institute (SNIST): the paved fan between the teaching blocks with its round stage,
// the front garden, the roundabout and the campus road. Points are [s, v]: metres right of the axis of the administrative
// block and metres south of the campus origin, traced from two near-vertical drone stills with a fitted camera.
import { Model, ark, beam, bush, clump, grass, hedge, kerb, kerbBlack, kerbYellow, leaf, leafDark, leafLight, mat, rosette, slabs, soil, steel, strip, tree } from "./snist-kit.mjs";
const m = new Model("snist-core"), PI = Math.PI;
const joint = mat(0x7d9455, "grass", 0.3), edge = mat(0x4a5058, "smooth", 0.1, 0.6), plum = mat(0x6d3442, "grass", 0.2), lime = mat(0xa9b83a, "grass", 0.2), red = mat(0x96583f, "grass", 0.3), yellow = mat(0xd2b268, "paving", 0.25), blue = mat(0x2a4c93, "smooth", 0, 0.5), pale = mat(0xbdb3a3, "concrete", 0.35), pink = mat(0xc49a90, "paving", 0.3), board = mat(0xf1efe8, "smooth", 0.05, 0.5), brick = mat(0x9a6a55, "masonry", 0.3), blossom = mat(0xd9dfcf, "grass", 0.1);
m.at(-6.3, 0, -21.1, 0, () => {
  // Paved fan and the paving in front of both blocks.
  m.slab([[-70, -24.4], [-39.6, -24.4], [-36.2, -24.4], [-36.2, -57], [-31.5, -56.4], [-22.9, -60], [-12, -61.4], [0, -61.8], [10, -61.4], [17.3, -60.4], [31.5, -55], [38, -53], [38, -21], [77, -21], [77, -19.8], [65.2, -19.8], [65.2, -1.2], [31.9, -1.2], [31.9, -2.6], [-70, -2.6]], [], -0.6, 0.82, slabs);
  const strips = [[[-6, -55.9], [-3.5, -30.3]], [[4.5, -50.4], [1.1, -23.7]], [[-1.7, -50.7], [6.7, -50], [14.8, -47.7]], [[1.6, -43.7], [7, -42.6]], [[2.9, -36.2], [9.8, -35.1]], [[-7.8, -29.1], [-0.2, -30.2], [7.6, -29.3]], [[-8.2, -21.3], [-2.1, -22.8], [4, -22.9]], [[-9.5, -35.6], [-4.5, -36.7]], [[-15.5, -39.7], [-2.7, -10.1]], [[-19.6, -38.6], [-14.2, -41.1], [-8, -42.8]], [[19.6, -52.5], [7.6, -21.8]], [[12, -42], [16.7, -40.6]], [[-18.1, -29.8], [-10.2, -20.2]], [[18, -30.6], [3.5, -9.5]], [[-24.2, -18.3], [-5.3, -7.5]], [[-21.7, -16.6], [-23.5, -12.3], [-24.4, -8.2]], [[-14, -17.1], [-17.2, -11.1], [-18.4, -4.1]], [[-51.2, -19.2], [-38, -15.4], [-24.2, -11.7]], [[-4, -16.3], [-7.9, -13.2], [-11.3, -8]], [[1.8, -16.6], [6.5, -14.7], [10.2, -10.9]], [[13, -17.2], [16.1, -12.6], [17.9, -6.9]], [[15.9, -14.2], [24.7, -19.9]], [[11.3, -8.1], [23.7, -11.7], [36.7, -16.1]], [[36.7, -16.1], [35.3, -21.1], [32.8, -25.2]], [[29.8, -14], [30.9, -9.3], [31.2, -4]], [[-32.4, -24.6], [-35.7, -17.4], [-37.3, -8.9]], [[-20.1, -49.6], [-13.7, -54.8], [-0.5, -57.9], [11.7, -56.1], [19.8, -51.7]]];
  for (const [i, p] of strips.entries()) { strip(m, p, 0.95, 0.03, joint, 0.215); strip(m, p.map(([x, z]) => [x + 0.62, z + 0.1]), 0.32, 0.035, edge, 0.215); if (i > 21) strip(m, p.map(([x, z]) => [x - 0.62, z - 0.1]), 0.32, 0.035, edge, 0.215); }
  for (const p of [[[-31.5, -55.6], [-27.3, -58.4], [-22.9, -59.6]], [[17.3, -59.8], [25.1, -57.9], [31.5, -54.3]], [[-66, -16.8], [-51.3, -17], [-50.7, -3.3]], [[42.2, -19.2], [51.9, -19.1], [51.1, -10.9], [41.9, -7.5], [41.4, -19.2]], [[65, -19.6], [64.7, -13.6]], [[-66, -3], [31.9, -3]], [[32, -3], [31.9, -1.5], [64.9, -1.5], [64.9, -7.3]]]) strip(m, p, 0.55, 0.035, edge, 0.215);
  // Paving grid, drawn as thin joints out from the stage.
  for (let i = 0; i < 25; i++) { const a = PI + 0.12 + (i * (PI - 0.24)) / 24, r1 = Math.min(56, 33 / Math.max(0.02, Math.abs(Math.cos(a)))); if (r1 > 12) strip(m, [[9 * Math.cos(a), -3.7 + 9 * Math.sin(a)], [r1 * Math.cos(a), Math.max(-59, -3.7 + r1 * Math.sin(a))]], 0.07, 0.012, soil, 0.215); }
  for (const r of [16, 25.5, 32, 38.5, 45, 51]) { const lim = Math.acos(Math.min(1, 33 / r)); strip(m, ark(0, -3.7, r, PI + Math.max(0.1, lim), 2 * PI - Math.max(0.1, lim), 36), 0.07, 0.012, soil, 0.215); }
  // Round stage with a stone rim.
  m.cyl(6.3, 6.3, 1.05, 0, -0.5, -3.7, slabs, 64).cyl(6.35, 6.35, 0.1, 0, 0.5, -3.7, edge, 64).cyl(6.05, 6.05, 0.07, 0, 0.56, -3.7, slabs, 64).cyl(0.28, 0.28, 0.05, 0, 0.63, -3.7, edge, 16); strip(m, ark(0, -3.7, 7.1, 0, 2 * PI, 48), 0.55, 0.035, joint, 0.215);
  // Lawns beside the fan, planters, hedges against the blocks and low walls along the north edge.
  for (const l of [[[-33.3, -53], [-22.6, -54.7], [-19.1, -47.8], [-21.8, -42.6], [-19.4, -35.6], [-21.9, -28.6], [-26.7, -24.4], [-32.4, -24.3], [-34.2, -28], [-34.5, -49.4]], [[19.8, -51.7], [31.9, -53], [34, -50], [34, -28], [32.1, -26], [27, -25.8], [20.5, -29.2], [18, -32.1], [16.8, -42.4]]]) { m.slab(l, [], 0, 0.27, grass); strip(m, [...l, l[0]], 0.22, 0.32, edge, 0); }
  for (const [x, z, r] of [[-24.9, -41.8, 2.9], [-27.3, -21.2, 3], [24.2, -41.7, 2.9], [26.8, -21.7, 3], [-18.5, -32.3, 1.6], [17.7, -32.3, 1.6]]) { m.at(x, 0, z, 0.55, () => { for (const [k, y, h] of [[1.75, 0, 0.42], [1.4, 0.42, 0.24], [1.05, 0.66, 0.24]]) m.box(r * k, h, r * k, 0, y, 0, edge); m.box(r * 0.85, 0.3, r * 0.85, 0, 0.68, 0, soil); }); clump(m, r * 0.42, x, 1.25, z, leaf, x, 0.7); }
  for (const s of [-1, 1]) { hedge(m, [[s < 0 ? -34.1 : 36.4, -55], [s < 0 ? -34.1 : 36.4, -27.5]], 0.9, 0.95, plum, 0.2); for (let i = 0; i < 6; i++) bush(m, s * 31.6, -50 + i * 4.4, 0.75, i % 2 ? leaf : leafLight, i + 3, 0.25); }
  m.box(13, 0.75, 0.4, -13.5, 0, -61.2, brick).box(13, 0.75, 0.4, 12.5, 0, -61.2, brick).box(13.2, 0.1, 0.5, -13.5, 0.75, -61.2, slabs).box(13.2, 0.1, 0.5, 12.5, 0.75, -61.2, slabs);
  m.slab([[-33, -2.4], [33, -2.4], [33, 7], [-33, 7]], [], -0.5, 0.64, grass); m.slab([[-8, -2.4], [7.2, -2.4], [7.2, 6.6], [-8, 6.6]], [], -0.3, 0.5, slabs);

  // Paving between the administrative block and the front garden.
  m.slab([[-27, 41.2], [26.8, 41.2], [26.8, 51.3], [-27, 51.3]], [], -0.4, 0.52, pale);
  // Front garden: two lawns cut by the yellow path and a narrow cross path.
  const west = [[-28.1, 51.4], [-37.2, 51.7], [-41.7, 54.3], [-43, 57.4], [-36.7, 63.5], [-32.1, 68.2], [-17, 84.2], [-14.6, 86.6], [-13.2, 86.6], [-11.4, 83.6], [-8.4, 81.1], [-5, 79.9], [-2.7, 79.8], [-2.7, 51.4]], east = [[2.7, 51.4], [30.5, 51.4], [36, 52.9], [39.1, 56.8], [40.6, 61], [40.1, 62.5], [33.5, 68.2], [22.4, 78.5], [15.1, 86], [12.8, 86.6], [10.8, 85], [8.8, 81.6], [5.8, 80.1], [2.7, 79.8]];
  for (const l of [west, east]) m.slab(l, [], -0.5, 0.74, grass);
  m.slab([[-2.65, 50.9], [2.65, 50.9], [2.65, 80.4], [-2.65, 80.4]], [], -0.5, 0.76, yellow); for (const s of [-1, 1]) m.box(0.16, 0.2, 29, s * 2.72, 0.14, 65.6, slabs);
  strip(m, [[-31.6, 67.4], [-3, 65.9]], 0.6, 0.05, slabs, 0.24); strip(m, [[3, 65.4], [33.8, 63.8]], 0.6, 0.05, slabs, 0.24); strip(m, [[34, 52.9], [33.8, 67.6]], 0.9, 0.05, slabs, 0.24);
  for (const s of [-1, 1]) {
    for (const z of [56, 61.8, 67.4, 73, 78.6]) bush(m, s * 3.6, z, 0.95, leafDark, z + s, 0.2, 1.3); rosette(m, s * 27.5, 74 - Math.abs(s - 1) * 2, 1.9, 1.7, leaf, 18, 0.2);
    hedge(m, [[s * 3.3, 52.2], [s * 5.8, 52.2], [s * 5.8, 53.8]], 0.9, 0.8, lime, 0.2); bush(m, s * 9.9, 53.4, 1.1, leaf, s + 5, 0.2);
  }
  for (const [x, z, r, k] of [[-27.2, 52.4, 1.3, blossom], [28.6, 53, 1.3, blossom], [-6, 76.6, 1.9, blossom], [6, 75.6, 1.9, blossom], [-33.9, 58, 1.9, leafDark], [32.4, 58.5, 2.3, leafDark], [-12.9, 85, 0.9, leaf], [12.8, 84.8, 0.9, leaf]]) { bush(m, x, z, r, k === blossom ? leafLight : k, x, 0.2); if (k === blossom) for (let i = 0; i < 9; i++) m.ball(0.16, x + r * 0.8 * Math.cos(i * 2.4), 0.2 + r * (0.7 + 0.1 * (i % 4)), z + r * 0.8 * Math.sin(i * 2.4), blossom, 1, 6); }
  hedge(m, west.slice(0, 4), 0.8, 1, leaf, 0.2); hedge(m, west.slice(3, 6), 0.8, 0.8, plum, 0.2); hedge(m, west.slice(5, 8), 0.7, 0.8, lime, 0.2); hedge(m, west.slice(8, 13), 1.1, 1, red, 0.2);
  hedge(m, east.slice(1, 6), 0.8, 0.9, lime, 0.2); hedge(m, east.slice(5, 8), 0.8, 0.8, plum, 0.2); hedge(m, east.slice(7, 10), 0.7, 0.8, lime, 0.2); hedge(m, east.slice(9, 14), 1.1, 1, red, 0.2);

  // Campus road in pale concrete, with a tiled walk and a painted kerb along the gardens.
  const arm = (x, z) => [x, z], O = 92.3;
  m.slab(ark(0, O, 12.6, 0, 2 * PI, 56).slice(0, -1), [ark(0, O, 6.2, 0, 2 * PI, 40).slice(0, -1)], -0.4, 0.55, pale);
  m.slab([arm(-8.7, 98), arm(8.4, 98), arm(8.6, 130.4), arm(-9.2, 130.4)], [], -0.45, 0.59, pale);
  const roadW = [[-9, 90], [-19.9, 86.6], [-34.6, 71], [-39.4, 66], [-46.5, 59], [-47.5, 50], [-46, 44]], roadE = [[9, 90], [16.6, 88.2], [24.6, 81], [35.8, 70.6], [43.2, 63.4], [56.4, 55.7], [84, 26], [89.2, 14.5], [90, 2], [90.4, -14], [92.4, -36], [92.8, -62], [94, -92]];
  strip(m, roadW, 6, 0.55, pale, -0.42); strip(m, roadE, 6.6, 0.55, pale, -0.42);
  m.slab([[26.8, 41.2], [39, 41.2], [40, 34], [42, 40], [53.6, 53.8], [44, 64], [40.9, 61.8], [39.4, 56.6], [36.2, 52.6], [30.5, 51.2], [26.8, 51.2]], [], -0.4, 0.52, pale); m.slab([[-48, 41.2], [-27, 41.2], [-27, 51.2], [-37.4, 51.4], [-42, 54], [-48, 56]], [], -0.4, 0.52, pale); m.slab([[65.3, -14.6], [91, -14.6], [91, -5.2], [86.5, -3], [77.5, -6.9], [65.3, -7.1]], [], -0.4, 0.55, pale);
  const walk = [[40.9, 62.9], [33.9, 69], [22.8, 79.3], [15.4, 86.7], [12.6, 87.4]]; strip(m, walk, 1.1, 0.12, pink, 0.1); kerb(m, walk.map(([x, z]) => [x + 0.45, z + 0.5])); kerb(m, [[-42.9, 58.4], [-37.2, 64.2], [-32.6, 68.9], [-17.5, 84.9], [-14.6, 87.5]], red, kerbBlack);
  for (const s of [-1, 1]) { const arcs = ark(0, O, 12.3, s > 0 ? -0.42 : PI + 0.42, s > 0 ? -1.3 : PI + 1.3, 16); strip(m, arcs, 0.9, 0.12, pink, 0.1); kerb(m, ark(0, O, 11.8, s > 0 ? -0.42 : PI + 0.42, s > 0 ? -1.3 : PI + 1.3, 16)); kerb(m, [[s * 8.9, 102.6], [s * 8.9, 130.4]]); }
  // Roundabout island: three rings of hedge and a tall light mast in the middle.
  m.cyl(6.3, 6.3, 0.75, 0, -0.4, O, slabs, 48).cyl(6.05, 6.05, 0.08, 0, 0.34, O, grass, 48); hedge(m, ark(0, O, 5.35, 0, 2 * PI, 32), 1.1, 0.55, lime, 0.36); hedge(m, ark(0, O, 4.25, 0, 2 * PI, 28), 0.5, 0.5, plum, 0.36); hedge(m, ark(0, O, 3.2, 0, 2 * PI, 22), 0.65, 0.5, leaf, 0.36); for (const a of [0.5, 2.2, 3.7, 5.2]) bush(m, 2.6 * Math.cos(a), O + 2.6 * Math.sin(a), 0.5, lime, a, 0.4);
  const mast = (x, z, h) => { m.cyl(0.55, 0.55, 0.5, x, 0.2, z, slabs, 12).cyl(0.2, 0.1, h, x, 0.4, z, steel, 12); m.cyl(0.5, 0.5, 0.12, x, h - 0.2, z, steel, 12); for (let i = 0; i < 6; i++) { const a = (i * PI) / 3, c = Math.cos(a), d = Math.sin(a); m.rod([x, h, z], [x + 1.2 * c, h + 0.1, z + 1.2 * d], 0.04, steel).box(0.42, 0.14, 0.34, x + 1.3 * c, h, z + 1.3 * d, board, -a); } };
  mast(0, O, 17);
  // Nose of the planted strip that divides the entrance drive, and yellow rumble bars.
  m.slab([...ark(0, 117.6, 1.1, PI, 2 * PI, 10), [1.1, 130.4], [-1.1, 130.4]], [], -0.3, 0.7, soil); kerb(m, [[-1.1, 130.4], [-1.1, 117.6], [0, 116.5], [1.1, 117.6], [1.1, 130.4]]); for (let i = 0; i < 6; i++) { m.box(0.5, 0.05, 1.7, 2.3 + i * 1.05, 0.13, 115.4, kerbYellow); }
  // Directory board beside the roundabout.
  m.at(-12.4, 0, 84.4, 0.5, () => { for (const x of [-0.8, 0.8]) m.box(0.09, 3.1, 0.09, x, 0, 0, steel); m.box(1.75, 1.75, 0.08, 0, 1.35, 0, blue).box(1.75, 0.45, 0.08, 0, 0.9, 0, kerbYellow); for (let i = 0; i < 9; i++) m.box(1.3 - 0.25 * (i % 3), 0.06, 0.02, -0.05, 1.48 + i * 0.155, 0.05, board); m.box(1.2, 0.12, 0.02, 0, 2.92, 0.05, board); });

  // Lawn east of the administrative block, behind a kerb, and the clipped hedges on both sides of the building.
  const lawn = [[39, -0.6], [64.6, -0.6], [64.6, -6.4], [77.5, -6.2], [84.4, -3], [86, 2], [85.9, 13.2], [80.7, 23.6], [53.6, 53], [48, 47.6], [41.6, 38], [40.6, 27]]; m.slab(lawn, [], -0.5, 0.74, grass); hedge(m, lawn.slice(2, 9), 0.7, 0.6, plum, 0.2); kerb(m, [[65, -7.2], [77.6, -7], [84.9, -3.6], [86.8, 2], [86.7, 13.4], [81.4, 24], [54, 53.8]]);
  for (const s of [-1, 1]) hedge(m, [[s * 38.9, 0], [s * 39.3, 14], [s * 38.9, 28]], 1.1, 1.3, leaf, 0.1);
  for (const [x, z, r] of [[80, -1.5, 0.8], [73.5, 26, 1.1], [58, 43.5, 1.6], [70, 5, 0.7]]) bush(m, x, z, r, leaf, x, 0.2);
  // Planted corner by the east block.
  m.slab([[81.1, -20.6], [84.4, -19.4], [86.8, -24], [87.6, -45], [85.6, -52], [84.5, -30], [81.1, -29]], [], -0.4, 0.62, grass); hedge(m, [[80.9, -19.4], [84.6, -18.6], [87.2, -24], [87.9, -45]], 0.8, 0.8, plum, 0.1); kerb(m, [[66, -15.2], [83.8, -15.6], [87.8, -19.6], [89, -40], [89.4, -62]]); for (const [x, z] of [[83.4, -24], [86, -33], [86.2, -42]]) bush(m, x, z, 1.3, leafDark, x, 0.2);

  // In front of each teaching block: a planted bed behind a painted kerb, a blue sign, and the flagpole of the west block.
  for (const [x, z] of [[-59.2, -19.1], [61.1, -17.2]]) for (const s of [-1, 1]) {
    const a = x + s * 4.2, b = x + s * 15.8, p = [[a, z + 0.4], [a + s * 1.6, z + 2.6], [b, z + 2.6]]; m.slab([p[0], p[1], p[2], [b, z + 0.4]], [], -0.2, 0.52, grass); kerb(m, p, kerbYellow, kerbBlack, 0.8, 0.2, 0.36, 0.05); for (let i = 0; i < 4; i++) bush(m, a + s * (2.6 + i * 3), z + 1.4, 0.5, i % 2 ? red : leaf, i + x, 0.3);
  }
  for (const [x, z] of [[-52.4, -17], [54.2, -15]]) m.at(x, 0, z, 0, () => { m.box(0.07, 2.5, 0.07, 0, 0.2, 0, steel).box(1.35, 1.05, 0.06, 0, 1.85, 0.03, blue).box(1.35, 0.2, 0.06, 0, 1.65, 0.03, kerbYellow); for (let i = 0; i < 4; i++) m.box(1, 0.06, 0.02, 0, 2 + i * 0.22, 0.07, board); });
  m.box(1.1, 0.35, 1.1, -61.4, 0.2, -10.8, board).box(0.7, 0.35, 0.7, -61.4, 0.55, -10.8, board).cyl(0.06, 0.035, 9, -61.4, 0.8, -10.8, board, 8).ball(0.09, -61.4, 9.85, -10.8, kerbYellow, 1, 8);

  // Trees. Crowns were read from the stills; their heights are estimates.
  const north = [[-29.2, -63.7, 6.5, 3.6], [-17.5, -65.5, 9, 5.2], [-12.6, -75.5, 9, 5], [-5, -65, 9.5, 5.6], [-6.8, -79, 8.5, 4.8], [6.2, -65.5, 9.5, 5.6], [12.2, -78, 9.5, 5.6], [17, -66, 9, 5.2], [27.9, -64, 7.5, 4.2], [39.6, -80.5, 8, 4], [47.8, -80.5, 8, 4], [64.4, -80.5, 8.5, 5], [-76.3, -1.8, 9, 5.5], [-68, -0.5, 8, 4.5], [-42.5, 0.2, 8, 4.4], [-12, -0.4, 7.8, 3.3], [12.2, -0.4, 7.8, 3.3], [-53, 0.8, 5.5, 2.6]];
  for (const [i, [x, z, h, r]] of north.entries()) tree(m, x, z, h, r, i + 1);
  const south = [[-64, 58.7, 5.6], [-57.4, 69, 5], [-47.3, 71.3, 6], [-41.2, 77, 5.4], [-36.2, 82.5, 5.2], [-29.6, 88.4, 5.2], [-23.4, 95, 5], [-17.4, 101.4, 4.8], [-13.4, 112.5, 4.4], [-13, 122, 4.4], [-29.1, 108.4, 5], [-38, 95, 5], [46.7, 73, 5.8], [54.5, 69.4, 5], [40.4, 80, 5.6], [34, 87.6, 5.2], [28.6, 93, 5], [23, 98.6, 4.8], [17.8, 105, 4.6], [12, 113.4, 3.3], [45.2, 89.3, 4], [-49, 86, 4.6]];
  for (const [i, [x, z, r]] of south.entries()) tree(m, x, z, 7.4 + 0.45 * r + (i % 3) * 0.5, r, i + 40);
  // Three antenna masts seen on the roof of the east teaching block.
  for (const [x, z, h] of [[58.5, -45.9, 9], [63.3, -47.4, 7.5], [60.5, -51.4, 6]]) { m.cyl(0.09, 0.05, h, x, 15, z, steel, 6); for (let i = 1; i < 5; i++) m.box(0.5, 0.05, 0.05, x, 15 + (h * i) / 5, z, steel); beam(m, [x, 15 + h * 0.8, z], [x + 2.6, 15, z + 1], 0.03, 0.03, [0, 0, 1], steel); beam(m, [x, 15 + h * 0.8, z], [x - 2.6, 15, z + 1], 0.03, 0.03, [0, 0, 1], steel); }
});

await m.finish({ edge: 7, reach: 6 });
