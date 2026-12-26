// Khilwat Mubarak, the durbar hall of Chowmahalla Palace: 53.5 × 46.8 m as mapped, heights measured on square-on photographs
// at that width. +Z is the south face with its seven-arched verandah; the pillared north face looks over the long pool.
// Satellite pictures show four lookout towers at the corners of the upper hall, where a photograph ever shows two.
import { Model, PI, dark, mat } from "./kit.mjs";
import { chhatri, column, finial, rosette } from "./deccan.mjs";
import { cusp, frame, lattice, parch, rect, shift, wall } from "./parts/oldcity.mjs";
const peach = mat(0xe6c59b, "stucco", 0.35), lace = mat(0xeee8da, "stucco", 0.3), stone = mat(0xa5a198, "ashlar", 0.4), roof = mat(0xb3aa9c, "concrete", 0.6), timber = mat(0x7b5a41, "smooth", 0, 0.7), wood = mat(0x5a3527, "smooth", 0, 0.6), pane = mat(0x7f98a8, "smooth", 0, 0.2, 0.3), white = mat(0xf0ece2, "smooth", 0, 0.6), iron = mat(0x23211f, "smooth", 0, 0.6), grey = mat(0xb1a892, "stucco", 0.9), red = mat(0x7c2f22, "smooth", 0, 0.55), lime = mat(0xe4dcca, "stucco", 0.75);
const m = new Model("chowmahalla"), HX = 26.75, HZ = 23.4, B = 1.2, BW = 12.8, R = 13.95, SOUTH = 3, NORTH = 4.5, TOP = 10.4;

/** Cornice on brackets with a pierced white parapet. */
const crown = (l, y, z, x = 0, h = 1.45, posts = 3.4) => {
  m.corbels(l, 0.62, 0.6, 0.75, x, y - 0.75, z, lace, 0.2).box(l + 1.1, 0.2, 1.3, x, y - 0.15, z + 0.35, lace).box(l + 0.3, 0.22, 0.5, x, y + 0.05, z, lace);
  const n = Math.max(1, Math.round(l / posts)), b = l / n;
  m.row(n, b, (u) => lattice(m, rect(-b / 2, 0, b / 2, h - 0.45), x + u, y + 0.27, z - 0.12, lace, { cell: 0.42, bar: 0.13, depth: 0.16 }));
  m.box(l + 0.2, 0.18, 0.4, x, y + h - 0.18, z - 0.04, lace); for (let i = 0; i <= n; i++) m.box(0.42, h + 0.1, 0.42, x - l / 2 + i * b, y, z - 0.04, lace);
};
const kiosk = (x, y, z, s = 1) => m.at(x, y, z, 0, () => { m.box(1.9, 0.5, 1.9, 0, 0, 0, lace); m.at(0, 0.5, 0, 0, () => { m.box(1.5, 0.2, 1.5, 0, 0, 0, lace); for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(0.28, 1.3, 0.28, a * 0.58, 0.2, b * 0.58, lace); m.ring(4, () => m.panel([[-0.7, 0], ...cusp(0.86, 0.02, 0.4, 5), [0.7, 0], [0.7, 0.55], [-0.7, 0.55]], [], 0.14, 0, 0.95, 0.58, lace)); m.cornice(1.5, 1.5, [[0, 1.5], [0.42, 1.44], [0.46, 1.54], [0, 1.74]], lace); m.turn([[0.72, 1.7], [0.84, 1.9], [0.84, 2.1], [0.66, 2.45], [0.34, 2.72], [0.01, 2.85]], lace, { flutes: 12, depth: 0.05 }); finial(m, 0, 2.8, 0, 0.95, iron); }); }, s);
/** One face of a corner block: a tall shuttered window in a lace-stucco field between two niched piers. */
const face = (w) => {
  m.box(w, B, 0.3, 0, 0, 0, stone);
  const wide = w > 9, f = wide ? 5.9 : 4.2, H = TOP - B;
  m.panel(rect(-f / 2, 0.15, f / 2, H - 0.9), [parch(3.3, 3.2, 1.9, true).map(([a, b]) => [a, b + 0.9])], 0.05, 0, B, 0, peach); frame(m, f + 0.3, H - 0.8, 0, B + 0.05, 0, 0.18, 0.24, lace); frame(m, f - 1.7, H - 1.9, 0, B + 0.15, 0, 0.12, 0.22, lace);
  // The field round the window is carved all over, so the band is drawn as an open pattern on its plaster.
  const band = 0.8, top = H - 1.85; m.box(f - 0.1, band, 0.09, 0, B + top + 0.05, 0, lace); lattice(m, rect(-f / 2 + 0.1, 0, f / 2 - 0.1, band), 0, B + top + 0.05, 0.07, lace, { cell: 0.42, bar: 0.12, depth: 0.09 });
  for (const s of [-1, 1]) { m.box(band, top - 0.1, 0.09, s * (f / 2 - 0.45), B + 0.15, 0, lace); lattice(m, rect(-band / 2, 0, band / 2, top - 0.1), s * (f / 2 - 0.45), B + 0.15, 0.07, lace, { cell: 0.42, bar: 0.12, depth: 0.09 }); }
  m.ribbon(parch(3.7, 3.2, 2.2, true), 0.34, 0.26, 0, B + 0.9, 0, lace).panel(parch(3.3, 3.2, 1.9, true), [], 0.05, 0, B + 0.9, 0, wood);
  lattice(m, parch(3.2, 0, 1.85, true).slice(1, -1), 0, B + 4.1, 0.05, dark, { cell: 0.32, bar: 0.08, depth: 0.05 });
  for (const x of [-1.1, 0, 1.1]) m.box(0.1, 3.2, 0.08, x, B + 0.9, 0.05, timber); for (const y of [0, 1.9, 3.1]) m.box(3.3, 0.12, 0.08, 0, B + 0.9 + y, 0.05, timber);
  for (const s of [-1, 1]) { rosette(m, 0.36, s * 1.5, B + 7.0, 0.16, lace, 8);
    const p = (w - f) / 2 - 0.5, x = s * (f / 2 + 0.25 + p / 2); m.box(0.32, H, 0.22, s * (w / 2 - 0.16), B, 0, lace).box(0.24, H, 0.18, s * (f / 2 + 0.5), B, 0, lace);
    if (p > 1.2) { for (const [y, h] of [[0.6, 3.2], [5.0, 2.7]]) { m.ribbon([...parch(1.15, h * 0.72, h * 0.28, true), [-0.575, 0]], 0.18, 0.12, x, B + y, 0, lace).panel(parch(0.7, h * 0.66, h * 0.2), [], 0.06, x, B + y + 0.15, 0, peach); } m.box(1.5, 0.5, 0.14, x, B + 4.1, 0, lace); } }
};
// Body of the hall, corner blocks and flat roofs.
m.box(2 * HX + 1.4, 0.3, 2 * HZ + 1.4, 0, 0, 0, stone).box(2 * R + 1, B, 2 * HZ - SOUTH - NORTH, 0, 0, (NORTH - SOUTH) / 2, stone);
m.box(2 * HX - 1.6, 8.3 - B, 2 * HZ - 2 * BW + 2, 0, B, 0, peach).box(2 * HX - 1.8, 0.3, 2 * HZ - 2 * BW + 2, 0, 8.1, 0, roof).box(2 * R + 1, 8.1 - B, 2 * HZ - 16, 0, B, -0.4, peach);
for (const x of [-1, 1]) for (const z of [-1, 1]) m.at(x * (HX - BW / 2), 0, z * (HZ - BW / 2), 0, () => {
  m.box(BW, TOP, BW, 0, 0, 0, peach).box(BW - 0.6, 0.2, BW - 0.6, 0, TOP + 0.05, 0, roof);
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * PI) / 2, () => { const out = i === 0 ? z > 0 : i === 2 ? z < 0 : i === 1 ? x > 0 : x < 0; if (out) m.at(0, 0, BW / 2, 0, () => face(BW)); crown(BW, TOP, BW / 2); });
  kiosk(x * (BW / 2 - 0.95), TOP + 1.2, z * (BW / 2 - 0.95)); kiosk(-x * (BW / 2 - 0.95), TOP + 1.2, z * (BW / 2 - 0.95));
});
// East and west faces between the blocks: three wide and four narrow lace bays with red doors and fanlights above a broad stair.
for (const t of [PI / 2, -PI / 2]) m.at(0, 0, 0, t, () => {
  const z = HX - 0.8, l = 2 * (HZ - BW), bays = [[-7.9, 1.7], [-5.9, 1.7], [-3.25, 3], [0, 3], [3.25, 3], [5.9, 1.7], [7.9, 1.7]];
  m.box(l, B, 0.4, 0, 0, z, stone).box(17.8, B, 1.2, 0, 0, z + 0.6, stone).steps(17.8, 7, B / 7, 0.4, 0, 0, z + 1.2, stone);
  for (const [x, w] of bays) {
    const big = w > 2; m.panel(rect(-w / 2, 0, w / 2, 4.6), [rect(-w * 0.36, 0.012, w * 0.36, big ? 3.1 : 2.8)], 0.22, x, B, z, lace).box(w * 0.72, big ? 3.1 : 2.8, 0.08, x, B, z + 0.03, red);
    lattice(m, rect(-w / 2 + 0.15, 0, w / 2 - 0.15, 1.1), x, B + 3.35, z + 0.2, lace, { cell: 0.34, bar: 0.13, depth: 0.08 });
    for (const k of big ? [-0.25, 0.25] : [0]) for (const y of [0.25, 1.15, 2.05]) m.box(big ? w * 0.26 : w * 0.5, 0.65, 0.06, x + k * w * 0.62, B + y, z + 0.11, wood);
    m.panel(parch(w * 0.84, 0.35, w * 0.42, true), [], 0.06, x, B + 4.95, z, dark).ribbon(parch(w * 0.95, 0.35, w * 0.48, true), 0.16, 0.16, x, B + 4.95, z, lace);
    for (const s of [-1, 1]) if (big) rosette(m, 0.2, x + s * 1.2, B + 6.45, z + 0.05, lace, 8);
  }
  for (const x of [-8.85, -6.9, -4.85, -1.62, 1.62, 4.85, 6.9, 8.85]) m.box(0.34, 4.5, 0.34, x, B, z + 0.2, lace).box(0.5, 0.3, 0.5, x, B + 4.5, z + 0.2, lace).box(0.5, 0.3, 0.5, x, B, z + 0.2, lace);
  for (const s of [-1, 1]) for (const y of [1.6, 4.8]) m.box(0.7, 1.3, 0.12, s * 9.85, B + y, z, lace).box(0.4, 1, 0.08, s * 9.85, B + y + 0.15, z + 0.07, wood);
  crown(l, 8.3, z, 0, 1.3); m.row(6, l / 6, (x) => m.turn([[0.12, 0], [0.24, 0.12], [0.28, 0.3], [0.08, 0.55], [0.01, 0.75]], grey, { seg: 8, x, y: 9.65, z: z - 0.05 }));
});

// South verandah: seven cusped arches on pale columns, with the inner wall and its doors behind.
m.at(0, 0, HZ - SOUTH, 0, () => {
  const b = (2 * R) / 7, H = 8.6 - B, arcs = [];
  m.row(7, b, (x) => arcs.push(shift(cusp(b - 0.75, 3.15, 1.95, 9), x, 0)));
  wall(m, -R, R, H, arcs, [], 0.55, 0, B, -0.55, peach);
  for (let i = 0; i <= 7; i++) { const x = -R + i * b; if (i && i < 7) { column(m, 0.3, 3.2, x, B, -0.28, lace, 14); m.box(0.95, 0.35, 0.8, x, B + 3.1, -0.28, lace); } m.box(0.22, 2.4, 0.12, x, B + 4.6, 0, lace); }
  m.row(7, b, (x, i) => { m.ribbon(cusp(b - 0.6, 3.15, 2.05, 9), 0.16, 0.1, x, B, 0, lace); for (const s of [-1, 1]) rosette(m, 0.26, x + s * 1.35, B + 5.3, 0.04, lace, 8); if (i < 2 || i > 4) m.rail(b - 0.7, 0.9, x, B, -0.28, lace, 0.34, 4); });
  m.box(2 * R, 5.8, 0.3, 0, B, -4.6, lace); m.row(7, b, (x, i) => { m.panel(parch(1.7, 2.4, 0.7, true), [], 0.08, x, B, -4.3, i % 2 ? lace : wood).box(1.1, 1.3, 0.08, x, B + 4.1, -4.3, wood); });
  crown(2 * R, 8.6, 0, 0, 1.55); m.box(2 * R, 0.2, 5.2, 0, 8.3, -2.7, roof); m.at(0, 0, -4, 0, () => { m.box(2 * R, 1.4, 0.3, 0, 8.4, -0.1, peach); crown(2 * R, 9.7, 0, 0, 0.95); m.row(9, 3.3, (x) => m.turn([[0.12, 0], [0.24, 0.12], [0.28, 0.3], [0.08, 0.55], [0.01, 0.75]], grey, { seg: 8, x, y: 10.65, z: -0.05 })); }); m.steps(18, 6, B / 6, 0.36, 0, 0, 0.2, stone);
});
// North front: eight granite columns with timber screens, and pointed fanlights above each bay.
m.at(0, 0, -HZ + NORTH, PI, () => {
  const b = (2 * R) / 7, lights = [];
  m.row(7, b, (x) => lights.push(shift(parch(2.95, 0.55, 1.35, true), x, 5.0)));
  m.panel(rect(-R, 4.7, R, 8.6 - B + 0.4), lights, 0.5, 0, B, -0.5, peach);
  m.row(7, b, (x) => { m.box(b - 0.6, 4.7, 0.14, x, B, -0.75, timber).row(9, (b - 0.7) / 9, (u) => m.box(0.05, 4.6, 0.05, x + u, B, -0.6, wood)); m.panel(parch(2.95, 0.55, 1.35, true), [], 0.05, x, B + 5, -0.35, pane).ribbon(parch(3.1, 0.55, 1.45, true), 0.16, 0.1, x, B + 5, 0, lace); for (const u of [-0.75, 0, 0.75]) m.box(0.09, u ? 1.5 : 1.85, 0.08, x + u, B + 5, -0.3, white); m.box(2.95, 0.1, 0.08, x, B + 5.5, -0.3, white).box(b, 0.22, 0.7, x, B + 4.7, -0.2, stone); for (const s of [-1, 1]) rosette(m, 0.24, x + s * 1.45, B + 7, 0.04, lace, 8); });
  for (let i = 0; i <= 7; i++) column(m, 0.33, 4.75, -R + i * b + (i ? (i === 7 ? -0.35 : 0) : 0.35), B, 0, stone, 14);
  crown(2 * R, 9, 0, 0, 1.3); m.box(2 * R, 0.2, 6, 0, 8.7, -3, roof); m.steps(2 * R + 1.4, 7, B / 7, 0.38, 0, 0, 0.4, stone);
});

// Upper hall lit by a row of arched windows, and the three-window attic that rises flush over the north front.
m.box(30.4, 13.4 - 8, 18, 0, 8, 0, peach).box(30, 0.2, 17.6, 0, 13.45, 0, roof);
for (const [t, l, z, n] of [[0, 30.4, 9, 9], [PI / 2, 18, 15.2, 5], [-PI / 2, 18, 15.2, 5], [PI, 30.4, 9, 0]]) m.at(0, 0, 0, t, () => { m.row(n, l / n, (x) => { m.panel(parch(1.5, 0.8, 0.9, true), [], 0.05, x, 10.4, z, pane).ribbon(parch(1.7, 0.8, 1.05, true), 0.2, 0.14, x, 10.4, z, lace).box(0.08, 1.6, 0.09, x, 10.4, z, white).box(0.18, 3, 0.12, x + l / n / 2, 10, z, lace); }); crown(l, 13.4, z, 0, 1.4); });
for (const x of [-5.9, 5.9]) kiosk(x, 14.5, 8.5, 0.7);
m.at(0, 0, -13.5, 0, () => {
  m.box(13, 16 - 8.6, 10.7, 0, 8.6, 0, peach).box(12.6, 0.2, 10.3, 0, 16.05, 0, roof);
  for (const [t, l, z, n] of [[PI, 13, 5.35, 3], [PI / 2, 10.7, 6.5, 2], [-PI / 2, 10.7, 6.5, 2], [0, 13, 5.35, 0]]) m.at(0, 0, 0, t, () => { m.row(n, n === 3 ? 3.8 : 3.4, (x) => { m.panel(parch(2.0, 1.9, 1.25, true), [], 0.05, x, 10.6, z, pane).ribbon(parch(2.25, 1.9, 1.45, true), 0.26, 0.16, x, 10.6, z, lace); for (const u of [-0.5, 0, 0.5]) m.box(0.09, u ? 2.6 : 3.1, 0.1, x + u, 10.6, z, white); m.box(2, 0.1, 0.1, x, 12.4, z, white).box(2.6, 0.2, 0.3, x, 10.35, z, lace); frame(m, 3.1, 4.9, x, 10.1, z, 0.16, 0.12, lace); }); crown(l, 16, z, 0, 1.45); });
  for (const s of [-1, 1]) for (const k of [-4.6, 4.6]) kiosk(s * 5.8, 17, k, 0.85);
});
// Four lookout towers off the corners of the hall: a stepped square base with an iron rail, then an open octagonal belvedere.
for (const s of [-1, 1]) for (const k of [-1, 1]) m.at(s * 16.9, 0, k * 11.2, 0, () => {
  m.box(5.6, 14 - 8, 5.6, 0, 8, 0, peach); m.ring(4, () => { crown(5.6, 14, 2.8, 0, 0.9, 6); m.panel(parch(1.5, 1.3, 0.9, true), [], 0.05, 0, 10.6, 2.8, pane).ribbon(parch(1.8, 1.3, 1.1, true), 0.22, 0.14, 0, 10.6, 2.8, lace); frame(m, 4.6, 5.2, 0, 8.2, 2.8, 0.2, 0.14, lace); });
  m.box(5.3, 1.1, 5.3, 0, 14.3, 0, lace).cornice(5.3, 5.3, [[0, 15.2], [0.45, 15.45], [0.45, 15.65], [0, 15.7]], lace); m.box(5.6, 0.2, 5.6, 0, 15.5, 0, lace);
  m.ring(4, () => { m.box(5.7, 0.07, 0.07, 0, 16.6, 2.8, iron).box(5.7, 0.06, 0.06, 0, 15.85, 2.8, iron); m.row(24, 0.235, (x) => m.box(0.035, 0.8, 0.035, x, 15.8, 2.8, iron)); });
  m.ring(8, () => { for (const a of [-0.2, 0.2]) column(m, 0.12, 2.5, a, 15.8, 1.85, lace, 8); m.at(0, 0, 0, PI / 8, () => m.panel([[-0.74, 0], ...cusp(1.15, 0.04, 0.62, 7), [0.74, 0], [0.74, 0.95], [-0.74, 0.95]], [], 0.22, 0, 17.65, 1.62, lace)); });
  m.turn([[1.8, 18.5], [2.75, 18.45], [2.8, 18.6], [2.1, 18.95], [2.05, 19.5], [2.6, 19.65], [2.62, 19.8], [2.45, 19.85], [2.45, 20.6], [2.55, 20.65], [2.5, 20.8], [2.2, 20.8], [2.2, 20.1], [0.01, 20.3]], lace, { seg: 8, crisp: true });
  m.ring(8, () => m.at(0, 20.7, 2.35, 0, () => m.box(0.34, 0.35, 0.34, 0, 0, 0, lace).turn([[0.2, 0.3], [0.24, 0.5], [0.08, 0.75], [0.01, 1.1]], lace, { seg: 8 })));
});
// Gateways beside the south front: a tall arch with two pairs of kiosks between low walls with blind arches.
for (const s of [-1, 1]) m.at(s * (HX + 5.6), 0, HZ - 2.4, 0, () => {
  const low = (x, w, n) => { m.box(w, 4.9, 0.8, x, 0, 0, lime); for (const t of [0, PI]) m.at(x, 0, 0, t, () => { m.row(n, w / n, (u) => m.ribbon(parch(1.4, 2.1, 0.8, true), 0.16, 0.1, u, 0.7, 0.4, lace).panel(parch(1.25, 2.1, 0.7, true), [], 0.05, u, 0.7, 0.4, grey)); m.box(w, 0.18, 0.9, 0, 4.9, 0.3, grey).rail(w, 0.8, 0, 5.05, 0.2, grey, 0.4, 2.4); }); };
  low(-s * 4.3, 2.6, 1); low(s * 5, 4, 2);
  wall(m, -3, 3, 7.4, [parch(4.2, 3.9, 2, true)], [], 2.4, 0, 0, -1.2, lime);
  for (const t of [0, PI]) m.at(0, 0, 0, t, () => { m.ribbon(parch(4.6, 3.9, 2.25, true), 0.2, 0.14, 0, 0, 1.2, lace); m.corbels(6.2, 0.62, 0.5, 0.6, 0, 6.8, 1.2, grey, 0.2).box(7, 0.18, 1, 0, 7.35, 1.4, grey); lattice(m, rect(-2.6, 0, 2.6, 0.7), 0, 7.6, 1.1, lace, { cell: 0.45, bar: 0.13, depth: 0.14 }); m.box(6.2, 0.16, 0.3, 0, 8.3, 1.15, grey); });
  for (const x of [-2.7, 2.7]) { m.box(0.5, 1, 2.6, x, 7.4, 0, lime); for (const z of [-1, 1]) kiosk(x, 8.3, z, 0.62); }
});
void chhatri; await m.finish({ edge: 3.2, reach: 7, rays: 28 });
