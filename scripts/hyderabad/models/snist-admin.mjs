// Administrative block of Sreenidhi Institute (SNIST): white, two storeys, symmetrical, with a passage straight through
// from the garden to the plaza. Drawn on [s, v]: metres right of the axis and metres south of the campus origin, read
// from drone stills and checked against the mapped outline. The garden front follows three ground photographs.
import { Model, black, bush, curtain, leaf, leafDark, mass, mat, pane, quad, roof, shade, solar, steel, water, white, win } from "./snist-kit.mjs";
const m = new Model("snist-admin"), H = 9.4, WING = 7.6, PI = Math.PI;
const sheet = mat(0x74c3dd, "smooth", 0.1, 0.42, 0.1), rib = mat(0x5fb0cc, "smooth", 0.05, 0.42, 0.1), yellow = mat(0xcfae55, "paving", 0.25), teal = mat(0x9dbab3, "smooth", 0, 0.1, 0.38), tealFrame = mat(0xe6ebe6, "smooth", 0, 0.45), court = mat(0x3b3f43, "paving", 0.5), beige = mat(0xcfc3a4, "concrete", 0.45), soft = mat(0xdedbd0, "plaster", 0.3), step = mat(0xe0cf98, "concrete", 0.2), ash = mat(0xd3d4d2, "plaster", 0.2), pool = mat(0x26302f, "smooth", 0, 0.05, 0.35), rim = mat(0x34383a, "smooth", 0.1, 0.35), slate = mat(0x7d6a58, "paving", 0.35), tile = mat(0xc9bda2, "paving", 0.15), dusk = mat(0x6d6f70, "plaster", 0.2);
const flip = (s, ring) => ring.map(([x, z]) => [x * s, z]);
m.at(-1.3, 0, -29.8, 0, () => {
  // Rear range: two halves joined above the passage.
  for (const s of [-1, 1]) {
    mass(m, flip(s, [[4.6, 10.2], [32, 10.2], [32, 23.6], [4.6, 23.6]]), H, white);
    mass(m, flip(s, [[4.6, 23.5], [15.2, 23.5], [15.2, 41], [4.6, 41]]), H - 0.3, white);
  }
  m.slab(quad(-4.7, 8.2, 4.7, 34), [], 4.5, H - 0.95 - 4.5, white).slab(quad(-4.7, 33.9, 4.7, 41), [], 7.5, H - 0.95 - 7.5, white).slab(quad(-4.7, 8.2, 4.7, 41), [], H - 0.95, 0.1, roof).slab(quad(-4.7, 5.4, 4.7, 52), [], -0.9, 1.65, tile);
  m.box(9.2, 0.85, 0.25, 0, 4, 34.1, dusk).box(9.2, 2.6, 0.1, 0, 4.9, 33.98, shade).box(1.1, 2.2, 0.12, -2.4, 4.9, 34.05, dusk); m.row(5, 1.3, (x) => m.box(1.1, 1.5, 0.12, 2 + x * 0.8, 5.6, 34.04, pane)); for (const y of [5.25, 5.6, 5.95]) m.box(9.2, 0.05, 0.05, 0, y, 34.3, steel); m.row(8, 1.3, (x) => m.box(0.05, 1.1, 0.05, x, 4.85, 34.3, steel));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = 13 + i * 4.8; m.box(0.5, z > 33 ? 7.1 : 4.1, 0.5, s * 4.45, 0.45, z, soft); if (i < 5) m.box(0.08, 2.4, 2.1, s * 4.55, 0.45, z + 2.4, i % 2 ? shade : pane); }
  for (const x of [-4.8, 4.9]) m.box(0.16, 0.12, 30, x, H - 0.8, 23.5, black);

  // Rear front, facing the plaza.
  m.at(0, 0, 0, PI, () => {
    const Z = -8.2; // The face towards the plaza lies at v = 8.2.
    m.box(13, 1.9, 0.6, 0, H - 0.75, Z - 0.1, white).box(13.3, 0.14, 0.9, 0, H + 1.15, Z - 0.1, white).box(13, 0.95, 1, 0, 4.45, Z - 0.2, white);
    for (const x of [-5.9, 5.9]) m.box(1.25, H - 0.6, 1.4, x, -0.6, Z - 0.4, white); m.box(0.5, 4.2, 0.6, -4.55, 0.3, Z, white).box(0.5, 4.2, 0.6, 4.55, 0.3, Z, white);
    m.box(10.6, 3.3, 0.1, 0, 5.4, Z - 2.1, pane); for (let i = -2; i <= 2; i++) m.box(0.3, 3.3, 0.3, i * 2.4, 5.4, Z - 2, white); for (const y of [5.75, 6.1, 6.45]) m.box(10.5, 0.05, 0.05, 0, y, Z + 0.15, steel); m.row(8, 1.45, (x) => m.box(0.05, 1.1, 0.05, x, 5.4, Z + 0.15, steel));
    m.steps(13.5, 5, 0.15, 0.4, 0, 0, Z + 0.4, step);
    for (const s of [-1, 1]) {
      // Broad blank pier, then columns under open beams with louvres and windows behind, then the stepped end towers.
      m.box(4.6, H + 0.75, 4.2, s * 11, -0.6, Z - 0.6, white).box(4.8, 0.12, 4.4, s * 11, H + 0.15, Z - 0.6, white).box(0.45, 2.6, 0.06, s * 9.6, 5.3, Z + 1.52, shade);
      m.box(2.2, H - 0.4, 0.5, s * 7.6, 0, Z - 1.9, soft); win(m, s * 7.6, 5.4, 1.7, 1.6, { bars: 2, z: Z - 1.65 }); win(m, s * 7.6, 1.5, 1.7, 1.5, { bars: 2, z: Z - 1.65 });
      const a = 13.4, b = 28, n = 5, w = (b - a) / n;
      m.box(b - a, 0.35, 0.5, (s * (a + b)) / 2, H - 1.55, Z + 0.1, white).box(b - a, 0.3, 1.1, (s * (a + b)) / 2, 4.05, Z - 1.4, white);
      for (let i = 0; i <= n; i++) { const x = s * (a + i * w); m.box(0.5, H - 1.5, 0.6, x, -0.6, Z + 0.1, white).box(0.24, 0.35, 2.2, x, H - 1.55, Z - 0.9, white); }
      for (let i = 0; i < n; i++) {
        const x = s * (a + (i + 0.5) * w); m.box(w - 0.6, 2.1, 0.08, x, 5.2, Z - 1.94, pane); for (const k of [-1, 0, 1]) m.box(0.07, 2.1, 0.12, x + k * 0.7, 5.2, Z - 1.9, white);
        for (const k of [-0.25, 0.25]) m.box(0.2, 0.3, 2.2, x + k * w, H - 1.55, Z - 0.9, white);
        if (i > 1) for (let j = 0; j < 9; j++) m.box(w - 0.5, 0.17, 0.3, x, 0.8 + j * 0.36, Z - 0.3, white); else { m.box(w - 0.6, 1.9, 0.08, x, 1, Z - 1.94, pane); for (const k of [-0.6, 0.6]) m.box(0.07, 1.9, 0.12, x + k, 1, Z - 1.9, white); }
      }
      m.box(2.3, H + 0.2, 3.4, s * 29.1, -0.6, Z - 0.4, white).box(3.1, H + 1, 4.4, s * 31.6, -0.6, Z - 1.1, white).box(3.3, 0.12, 4.6, s * 31.6, H + 0.4, Z - 1.1, white);
    }
  });

  for (const s of [-1, 1]) {
    // Sides: stair tower, then terraces stepping down to the front wing.
    m.at(s * 32, 0, 16.8, (s * PI) / 2, () => { for (const y of [1.3, 5.1]) for (const x of [-3.6, 0, 3.6]) win(m, x, y, 1.9, 1.5, { bars: 2, hood: 0.5 }); });
    mass(m, flip(s, [[15, 23.5], [31, 23.5], [31, 35.4], [24, 35.4], [24, 41], [15, 41]]), 8, white, { up: 0.3 });
    mass(m, flip(s, [[30.8, 24.4], [34.6, 24.4], [34.6, 31.6], [30.8, 31.6]]), 8.3, white);
    mass(m, flip(s, [[30.8, 31.5], [35, 31.5], [35, 38], [30.8, 38]]), 5.6, white, { top: beige }); mass(m, flip(s, [[24, 35.3], [31, 35.3], [31, 44.2], [24, 44.2]]), 6.4, white, { top: beige }); mass(m, flip(s, [[30.8, 38], [35.4, 38], [35.4, 44.4], [30.8, 44.4]]), 4.3, white, { top: beige });
    m.at(s * 34.6, 0, 28, (s * PI) / 2, () => { for (const y of [1.6, 5.2]) for (const x of [-1.7, 0, 1.7]) win(m, x, y, 0.75, 0.75, { bars: 0, sill: 0.15 }); });
    m.at(s * 35, 0, 34.8, (s * PI) / 2, () => { for (const x of [-1.6, 1.4]) win(m, x, 1.5, 1.4, 1.3, { bars: 1 }); }); m.at((s * 66.2) / 2, 0, 44.4, 0, () => { win(m, -1.1, 1.3, 1.2, 1.2, { bars: 1 }); win(m, 1.1, 1.3, 1.2, 1.2, { bars: 1 }); });
    m.box(4.4, 0.12, 7.4, s * 37.4, -0.08, 40.4, yellow);
    // Light-blue sheet roof over the middle, with panels on it.
    const ring = flip(s, [[14.4, 27.8], [17.4, 27.8], [17.4, 23.3], [31.4, 23.3], [31.4, 35.7], [24, 35.7], [24, 41], [14.4, 41]]); m.slab(ring, [], 8.35, 0.14, sheet);
    for (let i = 0; i < 17; i++) { const x = 15 + i; m.box(0.09, 0.07, (x > 24 ? 35.6 : 40.9) - (x < 17.4 ? 27.9 : 23.4), s * x, 8.49, ((x > 24 ? 35.6 : 40.9) + (x < 17.4 ? 27.9 : 23.4)) / 2, rib); }
    for (const [a, b, c, d] of [[17.6, 23.8, 29.4, 27.6], [15, 28.4, 29.6, 34.6], [15.3, 35.2, 23.3, 40.2]]) solar(m, Math.min(s * a, s * c), b, Math.max(s * a, s * c), d, 8.2);
    // Front wing: a tall blank wall that swells forward a little. Low slanting windows sit between five fins at its foot.
    const curve = Array.from({ length: 19 }, (_, i) => { const t = i / 18; return [26.4 - 13.1 * t, 54.3 + 1.7 * Math.sin(Math.min(1, t * 1.15) * PI) ** 1.4 * (1 - 0.35 * t)]; }), on = (x) => { const k = Math.min(17.999, Math.max(0, ((26.4 - x) / 13.1) * 18)), i = Math.floor(k), p = curve[i], q = curve[i + 1]; return p[1] + (q[1] - p[1]) * (k - i); };
    mass(m, flip(s, [...curve, [13.3, 41], [26.4, 41]]), WING, white);
    const fins = [24, 21.9, 19.8, 17.7, 15.7]; for (const [i, x] of fins.entries()) {
      m.box(0.45, 3.75 - 0.36 * i, 0.95, s * x, -0.2, on(x) + 0.35, ash); if (i > 3) continue;
      const q = fins[i + 1], z = Math.max(on(x), on(q)), a = 2.95 - 0.36 * i, b = a - 0.3; m.panel([[s * (x - 0.2), a - 0.62], [s * (q + 0.2), b - 0.62], [s * (q + 0.2), b], [s * (x - 0.2), a]], [], 0.1, 0, 0, z - 0.02, shade);
      m.box(1.35, 1.75 - 0.28 * i, 0.8, (s * (x + q)) / 2, 0.1, z + 0.55, i % 2 ? leaf : leafDark);
    }
    m.box(0.12, WING + 0.4, 0.3, s * 26.4, -0.6, 54.35, ash);
    // Its outer end leans outward and rises past the wall, with a lower block, two buttress fins and a ramp wall beyond.
    m.panel(flip(s, [[26.3, -0.8], [30.5, -0.8], [29.7, 8.15], [26.3, 7.7]]), [], 0.5, 0, 0, 53.75, white); mass(m, flip(s, [[26.3, 46.6], [29.6, 46.6], [29.6, 53.8], [26.3, 53.8]]), 7.2, white); mass(m, flip(s, [[29.5, 45.4], [32.4, 45.4], [32.4, 52.4], [29.5, 52.4]]), 5.9, white);
    m.box(1.2, 0.36, 0.1, s * 31, 4.75, 52.43, shade); for (const [x, z] of [[33.6, 53.2], [31.7, 53.2]]) m.panel(flip(s, [[x - 0.3, -0.6], [x + 0.35, -0.6], [x + 0.2, 4.1], [x - 0.15, 4.1]]), [], 1.5, 0, 0, z - 0.7, ash); m.panel(flip(s, [[33.8, -0.6], [38.4, -0.6], [38.4, 0.7], [36.6, 1.7], [33.8, 2.2]]), [], 0.3, 0, 0, 52.6, white);
    m.cyl(0.09, 0.07, 1.7, s * 32.7, 0, 54.1, dusk, 6); bush(m, s * 32.7, 54.1, 1.25, leaf, 4, 1.5); for (let i = 0; i < 16; i++) m.ball(0.17, s * 32.7 + 1.15 * Math.cos(i * 2.4), 2.1 + 0.11 * i, 54.1 + 1.15 * Math.sin(i * 2.4), white, 1, 6);
    // Band of glass under the thin roof that shows above the wing.
    m.box(10.6, 1.45, 0.1, s * 19.4, 6.95, 41.06, pane).box(11.4, 0.14, 1.5, s * 19.4, 8.42, 41.5, steel); m.row(9, 1.3, (x) => m.box(0.08, 1.45, 0.14, s * 19.4 + x, 6.95, 41.1, steel));
    solar(m, Math.min(s * 12.9, s * 25.6), 41.8, Math.max(s * 12.9, s * 25.6), 45.8, WING - 0.85); solar(m, Math.min(s * 12.9, s * 25.6), 47.2, Math.max(s * 12.9, s * 25.6), 51.2, WING - 0.85);
    // Low block with a tiled terrace beside the glass corner: grooved ash-grey walls keyed into the wing, two tiny windows.
    mass(m, flip(s, [[7.9, 41], [13.5, 41], [13.5, 53.9], [7.9, 53.9]]), 4.95, ash, { top: tile, up: 0.75 }); for (let i = 1; i < 6; i++) { m.box(5.6, 0.05, 0.05, s * 10.7, i * 0.82, 53.9, dusk); m.box(0.05, 0.05, 12.8, s * 7.89, i * 0.82, 47.5, dusk); }
    for (const y of [0.75, 2.4, 4.05]) m.box(1.2, 0.82, 0.5, s * 13.9, y, 54.5, ash); for (const y of [1.3, 3]) m.box(0.75, 0.75, 0.1, s * 12.1, y - 0.1, 53.9, white).box(0.55, 0.55, 0.1, s * 12.1, y, 53.94, shade);
    mass(m, flip(s, [[7.9, 39.4], [15, 39.4], [15, 41.1], [7.9, 41.1]]), H - 0.3, white); for (const x of [9.6, 10.6, 11.6]) m.box(0.78, 0.78, 0.08, s * x, 7.05, 41.13, ash).box(0.6, 0.6, 0.1, s * x, 7.14, 41.14, shade);
    // Dark reflecting pool in front of the glass corner, with a stone rim and a raised corner block.
    m.slab(flip(s, quad(2.5, 43.9, 7.9, 53.6)), [flip(s, quad(3.1, 44.5, 7.4, 52.9))], -0.9, 1.65, rim).slab(flip(s, quad(3, 44.4, 7.5, 53)), [], -0.5, 0.75, pool); m.box(1.7, 0.62, 1.5, s * 6.5, 0.1, 45.3, rim).box(1.4, 0.05, 1.2, s * 6.5, 0.72, 45.3, pool); m.box(5.6, 1.5, 0.4, s * 5.2, -0.75, 53.8, ash);
    m.at(s * 6.35, 0, 43.8, 0, () => curtain(m, 3, WING - 0.2, { glass: teal, frame: tealFrame, floors: 3, bay: 1, y: 0 })); m.box(3, 0.2, 2.9, s * 6.35, WING - 0.2, 42.3, teal); m.at(s * 4.86, 0, 42.4, (-s * PI) / 2, () => curtain(m, 2.8, WING - 0.2, { glass: teal, frame: tealFrame, floors: 3, bay: 0.95 }));
    m.box(1, 7.2, 1.1, s * 4.55, 0, 44.9, white);
  }
  // Thin canopy between the piers with a shallow dark tiled roof, and a high wall behind it.
  m.box(9.9, 1.5, 3.2, 0, 7.2, 41.2, white).box(10.2, 0.12, 3.5, 0, 8.7, 41.2, white).box(10.8, 0.2, 4.6, 0, 6.95, 45.1, white); m.at(0, 7.15, 45.1, 0, () => m.loft([[-5.2, 2.1], [5.2, 2.1], [5.2, -2.1], [-5.2, -2.1]], [[1, 0], [0.55, 0.55, 0.12]], slate));
  m.steps(5, 6, 0.085, 0.36, 0, 0.23, 52, yellow);

  // Main roof: solar panels, stair heads, a tank and the open steel frame.
  for (const [a, b, c, d] of [[-9.2, 10.4, 10.4, 15.2], [10.9, 10.4, 30.4, 15.2], [-29.4, 10.4, -24.6, 14.6], [-29.2, 17, -14.5, 21.6], [15.8, 17, 30.4, 21.8]]) solar(m, a, b, c, d, H - 0.85);
  for (const [b, d] of [[28, 32.8], [34.2, 38.8]]) { solar(m, -14, b, -5, d, H - 1.15); solar(m, -4.5, b, 4.5, d, H - 1); solar(m, 5.2, b, 14.4, d, H - 1.15); }
  m.box(3.2, 2.3, 6, 4.4, H - 0.85, 20, white).box(3.5, 0.14, 6.3, 4.4, H + 1.45, 20, white).box(3, 1.5, 5, 8, H - 0.85, 20, white).box(3.4, 1.9, 6, -7, H - 0.85, 20, white).box(2.6, 0.1, 5.2, -7, H + 1.06, 20, beige);
  m.box(3.4, 1.7, 4, -16.4, H - 0.85, 12.4, white); for (let i = 0; i < 6; i++) m.box(3.5, 0.08, 0.35, -16.4, H + 0.95, 10.7 + i * 0.68, teal); water(m, -19.6, H - 0.85, 15.4, 0.9, 1.6);
});
await m.finish({ edge: 5, reach: 7 });
