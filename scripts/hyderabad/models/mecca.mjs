// Mecca Masjid. Plan from the mapped outlines (hall 64.8 m across its minarets, tombs hall 59.3 × 10.5 m, pool 15.3 m).
// Heights and court positions are measured on an aerial photograph with a camera fitted to those outlines.
// Local axes: +Z east toward the courtyard, +X north, y = 0 at the lower court.
import { Model, PI, dark, mat } from "./kit.mjs";
import { crown, onion, finial, rosette } from "./deccan.mjs";
import { frame, lattice, lotus, parch, prism, rect, shift, storey, wall } from "./parts/oldcity.mjs";

const granite = mat(0xbba58a, "ashlar", 0.55), trim = mat(0xc4b096, "stucco", 0.55), aged = mat(0x9c8b75, "stucco", 0.9), paint = mat(0xe2dccd, "stucco", 0.5),
  roof = mat(0x77736c, "stucco", 1), floor = mat(0x857b6f, "paving", 0.75), stone = mat(0x92887b, "paving", 0.6), carpet = mat(0x3f2a24, "stucco", 0.3, 0.95), inner = mat(0x8d7b66, "ashlar", 0.4),
  white = mat(0xe4e2da, "smooth", 0, 0.55), wire = mat(0xcfcabf, "smooth", 0, 0.6), marble = mat(0xd8d2c6, "smooth", 0.1, 0.4), cream = mat(0xdccfae, "stucco", 0.4), water = mat(0x17503b, "smooth", 0, 0.12), metal = mat(0x8b9093, "smooth", 0, 0.5, 0.4);
const m = new Model("mecca");
const U = 1.2, FRONT = 22.9, BACK = -15.3, HX = 28.8, EAVE = 17.4, TOP = 22.9;

/** Slender ringed turret of height h. */
const slim = (y, h, r) => {
  m.turn([[r * 1.25, 0], [r * 1.25, 0.1 * h], [r * 0.8, 0.13 * h], [r * 0.78, 0.24 * h], [r * 1.3, 0.28 * h], [r * 1.32, 0.31 * h], [r * 0.75, 0.33 * h], [r * 0.72, 0.42 * h], [r * 1.2, 0.46 * h], [r * 1.2, 0.485 * h], [r * 0.7, 0.505 * h], [r * 0.7, 0.55 * h]], aged, { seg: 14, y });
  onion(m, r * 0.85, h * 0.2, y + h * 0.56, granite, { petals: 10, tip: h * 0.24 });
};
/** Pedestal with a small bulb. */
const bud = (y, h, r) => { m.box(r * 2.4, h * 0.3, r * 2.4, 0, y, 0, trim); prism(m, [[r * 0.8, 0], [r * 0.75, h * 0.18]], 8, aged, y + h * 0.3); onion(m, r, h * 0.3, y + h * 0.49, granite, { petals: 10, tip: h * 0.22 }); };

m.at(0, U, 0, PI / 2, () => {
  // Front wall: five arches, the middle one wider, in raised panels with roundels and a bud over each point.
  const F = 0.9, bays = [[-20.05, 7.6, 7.2, 4.5], [-10.15, 7.6, 7.2, 4.5], [0, 8.9, 7.4, 5.2], [10.15, 7.6, 7.2, 4.5], [20.05, 7.6, 7.2, 4.5]];
  m.box(2 * HX, F, FRONT - BACK, 0, 0, (FRONT + BACK) / 2, stone).box(53, F, 2.2, 0, 0, FRONT + 1.1, stone).box(53.4, F / 2, 2.8, 0, 0, FRONT + 1.4, stone);
  m.at(0, F, FRONT, 0, () => {
    const H = EAVE - F - 0.3;
    wall(m, -HX, HX, H, bays.map(([x, w, s, r]) => shift(parch(w, s, r, true), x, 0)), [], 1.5, 0, 0, -1.5, granite);
    for (const [x, w, s, r] of bays) {
      wall(m, x - w / 2 - 0.3, x + w / 2 + 0.3, s + r + 0.6, [shift(parch(w - 0.7, s, r - 0.35, true), x, 0)], [], 0.6, 0, 0, -2.1, trim);
      m.ribbon(parch(w + 0.35, s, r + 0.2, true), 0.28, 0.16, x, 0, 0, trim).ribbon(parch(w + 1.15, s, r + 0.65, true), 0.16, 0.1, x, 0, 0, trim);
      for (const k of [-1, 1]) { rosette(m, 0.62, x + k * (w / 2 - 0.6), s + r - 0.1, 0.05, trim, 10); m.box(0.85, 0.5, 0.3, x + k * (w / 2 + 0.5), s - 0.4, 0, trim).box(0.7, 0.3, 0.22, x + k * (w / 2 + 0.5), s - 0.75, 0, trim); }
      m.ball(0.26, x, s + r + 0.95, 0.12, trim, 1.5, 10).box(0.12, 0.5, 0.1, x, s + r + 1.3, 0, trim);
      // Netting frame well inside the arch, over the carpeted floor.
      for (let i = 1; i < 9; i++) m.box(0.05, s + r - 0.3 - 2.2 * Math.abs(i / 4.5 - 1), 0.05, x - w / 2 + (i * w) / 9, 0, -2.5, wire);
      for (const y of [2.4, 4.8, 7.1]) m.box(w - 0.6, 0.05, 0.05, x, y, -2.5, wire);
    }
    for (const x of [-25.2, -15.1, -5.1, 5.1, 15.1, 25.2]) m.box(0.5, H - 1.2, 0.2, x, 0, 0, trim);
    m.box(51, 0.3, 0.26, 0, H - 1.5, 0, trim);
    // White railing with gaps at the entrances.
    for (const [x, l] of [[-22.7, 5.2], [-7.2, 7.6], [6.2, 5.6], [15.6, 9.6], [23.6, 3.6]]) { m.box(l, 0.12, 0.12, x, 0.85, 1.9, white).box(l, 0.1, 0.1, x, 0.1, 1.9, white); m.row(Math.round(l / 0.3), 0.3, (u) => m.box(0.06, 0.8, 0.06, x + u, 0.1, 1.9, white)); m.row(Math.round(l / 1.8) + 1, l / Math.round(l / 1.8), (u) => m.box(0.26, 1.15, 0.26, x + u, 0, 1.9, white)); }
  });
  m.box(2 * HX - 2, 0.04, 21, 0, F, FRONT - 11.5, carpet).box(2 * HX - 2, EAVE - 1.5, 0.4, 0, F, FRONT - 15, inner);
  for (const x of [-15.1, -5.1, 5.1, 15.1]) m.box(1.7, EAVE - 1.5, 1.7, x, F, FRONT - 9, inner);
  // Eave on brackets, plain band and leaf battlements over the courtyard.
  const eave = (w, x, z, out = 1.7) => { m.corbels(w, 1.17, 1.25, out - 0.35, x, EAVE - 1.55, z, trim); m.box(w, 0.26, out + 0.2, x, EAVE - 0.3, z + out / 2 - 0.1, trim).box(w, 0.1, out + 0.35, x, EAVE - 0.04, z + out / 2, aged); };
  eave(53, 0, FRONT);
  m.box(53.4, 1.65, 0.6, 0, EAVE, FRONT - 0.3, granite).box(53.4, 0.18, 0.86, 0, EAVE + 0.55, FRONT - 0.3, trim).box(53.4, 0.22, 0.9, 0, EAVE + 1.5, FRONT - 0.3, trim);
  m.merlons(53.2, 1.17, 1.1, 0, EAVE + 1.72, FRONT - 0.3, granite, 0.3);

  /** Upper storey: groups of open arches, a pierced parapet, painted white toward the roof. */
  const upper = (x0, x1, z, n, top) => {
    const w = x1 - x0, x = (x0 + x1) / 2, step = Math.min(1.5, (w - 1.6) / n), holes = [];
    m.row(n, step, (u) => holes.push(shift(parch(step * 0.68, 1.6, 0.75, true), x + u, 0.75)));
    m.panel(rect(x0, 0, x1, top - 1.75 - EAVE), holes, 0.5, 0, EAVE, z - 0.5, granite).panel(rect(x0, 0, x1, top - 1.75 - EAVE), holes, 0.12, 0, EAVE, z - 0.62, paint);
    m.box(w, 0.24, 0.95, x, top - 1.85, z - 0.3, trim).box(w, 0.2, 0.8, x, top - 0.32, z - 0.3, trim);
    m.panel(rect(x0, 0, x1, 1.3), Array.from({ length: Math.floor(w / 0.62) }, (_, i) => [0, 1].map((j) => { const u = x0 + 0.45 + i * 0.62, v = 0.36 + j * 0.56; return [[u - 0.2, v], [u, v - 0.22], [u + 0.2, v], [u, v + 0.22]]; })).flat(), 0.3, 0, top - 1.61, z - 0.45, aged);
    m.merlons(w, 0.62, 0.34, x, top - 0.12, z - 0.3, trim, 0.2);
  };
  // North and south walls: three tall blind arches, the middle one a screened opening.
  const C = (FRONT + BACK) / 2, L = FRONT - BACK;
  for (const s of [-1, 1]) m.at(s * HX, 0, C, (s * PI) / 2, () => {
    m.box(L, EAVE, 1.2, 0, 0, -0.6, granite); eave(L - 3, s * 1.5, 0);
    for (const [i, x] of [-11.4, -0.2, 11].entries()) {
      const u = -s * -x * 1, w = i === 1 ? 6.2 : 7;
      m.ribbon(parch(w, 8.4, 4.4, true), 0.34, 0.16, u, 0, 0, trim); if (i === 1) { m.ribbon(parch(w + 1.3, 8.4, 5, true), 0.18, 0.1, u, 0, 0, trim); m.panel(parch(w - 0.3, 8.4, 4.2, true), [], 0.06, u, 0, 0, dark); m.row(8, 0.7, (k) => m.box(0.06, 9.5, 0.06, u + k, 0.4, 0.08, wire)); for (const y of [3, 5.6, 8.2]) m.box(w - 0.5, 0.06, 0.06, u, y, 0.08, wire); }
    }
    // Groups of 5, 5 and 7 from the courtyard to the rear.
    const f = s, a = [[19.1 - 3.2, 5.4], [4.7, -5.6], [-6.4, -18.6]];
    a.forEach(([p, q], i) => upper(Math.min(p * f, q * f), Math.max(p * f, q * f), 0, i === 2 ? 7 : 5, TOP));
    for (const p of [5.05, -6]) m.at(p * f, 0, -0.3, 0, () => { m.box(0.9, TOP - EAVE, 0.9, 0, EAVE, 0, trim); if (p < 0) bud(TOP, 3.7, 0.55); });
  });
  // Rear wall with the deeper prayer-niche bay, 13.9 m wide.
  m.at(0, 0, BACK, PI, () => {
    m.box(2 * HX, EAVE, 1.2, 0, 0, -0.6, granite).box(13.9, EAVE, 10.5, -1.1, 0, 5.25, granite);
    eave(20.2, -18.6, 0); eave(22.4, 17.5, 0); eave(13.9, -1.1, 10.5);
    for (const [a, b, n] of [[-28.2, -17.1, 7], [-16.2, -8.05, 5], [5.85, 15.6, 5], [16.5, 28.2, 7]]) upper(a, b, 0, n, TOP);
    upper(-8.05, 5.85, 10.5, 7, TOP + 1);
    for (const s of [-1, 1]) m.at(-1.1 + s * 6.95, 0, 5.25, (s * PI) / 2, () => { eave(10, 0, 0); m.box(10.5, TOP + 1 - EAVE, 0.5, 0, EAVE, -0.25, granite).box(10.5, TOP + 1 - EAVE - 0.4, 0.05, 0, EAVE, -0.53, paint); });
    for (const x of [-16.65, 16.05]) m.at(x, 0, -0.3, 0, () => { m.box(0.95, TOP - EAVE, 0.9, 0, EAVE, 0, trim); bud(TOP, 3.7, 0.6); });
    for (const x of [-8.05, 5.85]) { m.at(x, 0, -0.3, 0, () => { m.box(1.1, TOP - EAVE, 1, 0, EAVE, 0, trim); bud(TOP, 3.7, 0.6); }); m.at(x, 0, 10.1, 0, () => { m.box(1.2, TOP + 1 - EAVE, 1.2, 0, EAVE, 0, trim); bud(TOP + 1, 3.6, 0.6); }); }
    for (const s of [-1, 1]) m.at(s * 28.3, 0, -0.6, 0, () => { prism(m, [[1.15, 0], [1.05, TOP + 0.3]], 8, granite); slim(TOP + 0.3, 7.6, 0.85); });
  });
  m.box(2 * HX - 1, 0.3, L - 1, 0, EAVE - 0.1, C, roof).box(13, 0.3, 11, 1.1, EAVE - 0.1, BACK - 5, roof);

  // The two great minarets: twelve-sided shaft, lotus collar, arcaded gallery under a wide eave, bulbous dome.
  for (const s of [-1, 1]) m.at(s * 29.4, 0, 22.7, 0, () => {
    prism(m, [[3.0, 0], [3.0, 0.55], [2.78, 0.75], [2.6, 13.6], [2.74, 13.7], [2.74, 14.0], [2.6, 14.1], [2.6, 14.4]], 12, granite);
    m.ring(4, () => m.box(0.28, 0.4, 0.06, 0, 12.7, 2.58, dark));
    lotus(m, 2.62, 3.85, 1.7, 24, 14.4, trim, { rows: 4 });
    prism(m, [[2.6, 0], [3.95, 0.02], [4.02, 0.12], [3.95, 0.25], [2.2, 0.27]], 12, trim, 16.05);
    m.ring(12, () => lattice(m, rect(-1.0, 0, 1.0, 0.95), 0, 16.3, 3.68, trim, { cell: 0.34, bar: 0.08, depth: 0.1 })); prism(m, [[3.66, 0], [3.86, 0], [3.86, 0.12], [3.66, 0.12]], 12, trim, 17.22);
    storey(m, 3.5, 4.2, 12, 16.3, granite, dark, { w: 0.68, sill: 0.02, spring: 0.52, rise: 0.26, core: 1.7 });
    m.ring(24, () => m.box(0.18, 0.5, 1.1, 0, 20.35, 3.95, trim), PI / 24);
    prism(m, [[3.4, 0.35], [5.0, 0], [5.06, 0.14], [3.8, 0.75], [3.72, 0.8], [3.72, 1.55], [3.45, 1.6], [2.6, 1.6]], 12, trim, 20.75);
    crown(m, 3.72, 0.55, 30, 22.3, granite, 0.2);
    m.turn([[2.75, 0], [2.7, 0.9], [2.95, 1.05], [2.95, 1.3], [2.7, 1.4], [2.7, 1.9], [3.0, 2.15], [3.05, 2.4], [2.75, 2.6]], granite, { seg: 36, y: 22.35 });
    crown(m, 3.05, 0.55, 26, 24.4, trim, 0.2, 0.05);
    onion(m, 2.85, 5.9, 25.05, granite, { petals: 22, tip: 5.3, bulge: 1.13 });
    m.turn([[1.15, 0], [0.95, 0.12], [0.5, 0.42], [0.3, 0.7]], trim, { seg: 20, y: 30.25 });
  });
});

// Tombs of the Nizams: an arcaded hall running east from the front wall.
const turret = (r, y0, tall) => {
  prism(m, [[r, 0], [r, 0.7], [r * 0.9, 0.8], [r * 0.88, y0 - 0.5]], 8, granite);
  lotus(m, r * 0.88, r * 1.35, 0.7, 12, y0 - 0.5, trim, { rows: 3 }); prism(m, [[r * 1.36, 0], [r * 1.36, 0.55], [r * 1.2, 0.55], [r * 1.2, 0.05], [0.1, 0.05]], 8, trim, y0 + 0.2);
  prism(m, [[r * 0.8, 0], [r * 0.8, tall * 0.18], [r * 0.95, tall * 0.2], [r * 0.95, tall * 0.23], [r * 0.62, tall * 0.25], [r * 0.58, tall * 0.46], [r * 0.8, tall * 0.49], [r * 0.8, tall * 0.52], [r * 0.55, tall * 0.54]], 8, granite, y0 + 0.2);
  onion(m, r * 0.68, tall * 0.2, y0 + 0.2 + tall * 0.55, granite, { petals: 10, tip: tall * 0.24 });
};
m.at(0, U, 0, PI / 2, () => m.at(-7.25, 0, 55.35, -PI / 2, () => {
  const L = 59.3, W = 9.4, H = 5, B = 0.5, pitch = 2.98, open = [];
  m.row(15, pitch, (x) => open.push([x, 1.95, 2.45, 1.1])); for (const s of [-1, 1]) open.push([s * 25.55, 3.0, 2.5, 1.45]);
  m.box(L, B, W + 1.2, 0, 0, 0, stone).box(L - 1, 0.03, W - 0.8, 0, B, 0, marble);
  const hung = ([x, w, s, r], z, rail) => {
    const head = parch(w, 0, r, true).slice(1, -1);
    lattice(m, head, x, B + s, z - 0.25, white, { cell: 0.3, bar: 0.06, depth: 0.07 });
    m.box(w, 0.08, 0.1, x, B + s - 0.08, z - 0.22, white); if (rail) lattice(m, rect(-w / 2, 0, w / 2, 0.95), x, B, z - 0.25, white, { cell: 0.26, bar: 0.06, depth: 0.08 });
  };
  const band = (w, x, z) => { m.corbels(w, 0.75, 0.55, 0.7, x, H - 0.75, z, trim, 0.2).box(w, 0.16, 1.05, x, H - 0.2, z + 0.42, trim).box(w, 0.35, 0.4, x, H - 0.05, z - 0.2, granite).merlons(w, 0.62, 0.85, x, H + 0.3, z - 0.2, paint, 0.2); };
  for (const t of [0, PI]) m.at(0, 0, 0, t, () => {
    const z = W / 2;
    wall(m, -L / 2 + 0.6, L / 2 - 0.6, H - 0.2 - B, [...open].sort((a, b) => a[0] - b[0]).map(([x, w, s, r]) => shift(parch(w, s, r, true), x, 0)), [], 0.55, 0, B, z - 0.55, granite);
    for (const o of open) { hung(o, z, true); m.ribbon(parch(o[1] + 0.3, o[2], o[3] + 0.2, true), 0.12, 0.08, o[0], B, z, trim); for (const k of [-1, 1]) m.box(0.42, 0.22, 0.14, o[0] + k * (o[1] / 2 + 0.2), B + o[2] - 0.22, z, trim); m.ball(0.1, o[0], B + o[2] + o[3] + 0.42, z + 0.04, trim, 1.6, 6); }
    band(L - 2, 0, z);
    for (const x of [-28.75, -22.35, 22.35, 28.75]) m.at(x, 0, z - 0.35, 0, () => turret(0.95, H + 0.4, 6.4));
    for (const x of [-7.45, 7.45]) m.at(x, 0, z - 0.15, 0, () => turret(0.5, H + 0.3, 3.4));
  });
  for (const s of [-1, 1]) m.at((s * (L - 1.1)) / 2, 0, 0, (s * PI) / 2, () => {
    const ends = [-2.45, 0, 2.45].map((x) => [x, 1.65, 2.4, 1.0]);
    wall(m, -W / 2 + 0.3, W / 2 - 0.3, H - 0.2 - B, ends.map(([x, w, a, r]) => shift(parch(w, a, r, true), x, 0)), [], 0.5, 0, B, -0.5, granite);
    ends.forEach((o, i) => { hung(o, 0, i !== 1); m.ribbon(parch(o[1] + 0.3, o[2], o[3] + 0.2, true), 0.12, 0.08, o[0], B, 0, trim); frame(m, 2.3, H - 1.3, o[0], B, 0, 0.08, 0.05, trim); for (const k of [-1, 1]) rosette(m, 0.13, o[0] + k * 0.72, B + 3.5, 0.03, trim, 6); });
    band(W - 1.6, 0, 0); if (s > 0) m.box(2, 0.32, 0.6, 0, 0, 0.75, stone).box(2, 0.16, 1.1, 0, 0, 1.1, stone);
  });
  m.box(L - 1.4, 0.2, W - 0.5, 0, H - 0.25, 0, roof);
  m.row(14, 3.5, (x) => m.box(1.9, 0.18, 0.95, x, B, 0.6, marble).box(1.5, 0.2, 0.65, x, B + 0.18, 0.6, stone).box(1.2, 0.18, 0.35, x, B + 0.38, 0.6, stone));
}));

m.at(0, 0, 0, PI / 2, () => {
  // Upper court, eight steps down to the lower court, both in stone flags.
  m.box(74, U + 2, 70, 8, -2, 57, floor); m.box(72, U + 1.96, 50, 5, -2, -3, floor);
  // Flags of slightly different stone in long rows, with the bands of darker stone that cross the court.
  const flags = [0x8f8578, 0x7b7166, 0x968b7c, 0x82786c, 0x746b61].map((c) => mat(c, "paving", 0.8));
  for (let i = 0; i < 34; i++) for (let j = 0; j < 24; j++) { const x = -27.8 + i * 2.15, z = 24 + j * 2.8, k = (i * 73 + j * 151 + ((i * j) % 7) * 31) % 11; if (k > 6 || (x > -1.4 && x < 16.6 && z > 67)) continue; m.box(k > 3 ? 2.1 : 4.25, 0.03, 2.74, x + 1.05, U, z + 1.4, flags[k % 5]); }
  for (const x of [17.4, 44.4]) m.box(0.7, 0.045, 66, x, U, 57, flags[4]); m.box(26, 0.045, 0.7, 31, U, 68, flags[4]);
  for (let i = 0; i < 8; i++) m.box(51, 0.15 * (8 - i) + 2, 0.56, 8.5, -2, 92 + 0.28 + i * 0.55, stone);
  m.box(60, 2.14, 16, 13, -2, 104, floor);
  // Ablution pool: pale chequered kerb, a ring of pipe and a small fountain.
  m.at(7.4, U, 78.3, 0, () => {
    m.box(15.3, 0.12, 15.3, 0, 0, 0, water);
    for (const t of [0, PI / 2, PI, -PI / 2]) m.at(0, 0, 0, t, () => { m.box(17.3, 0.34, 0.55, 0, 0, 7.92, marble).box(17.6, 0.18, 0.5, 0, 0, 8.4, stone); m.row(34, 0.5, (x) => m.box(0.24, 0.02, 0.5, x, 0.34, 7.93, dark)); });
    m.turn([[3.75, 0], [3.8, 0.06], [3.75, 0.12], [3.7, 0.06], [3.75, 0]], metal, { seg: 40, y: 0.25 });
    m.box(1, 0.5, 1, 0, 0, 0, marble); m.turn([[0.32, 0], [0.16, 0.2], [0.14, 0.7], [0.6, 0.95], [0.62, 1.05], [0.12, 1.05], [0.1, 1.5], [0.32, 1.65], [0.05, 1.8]], marble, { seg: 14, y: 0.5 });
  });
  // Gate minarets at each end of the steps.
  for (const [x, z] of [[-18.6, 93.6], [33.7, 92.2]]) m.at(x, 0, z, 0, () => {
    prism(m, [[1.55, 0], [1.55, 0.5], [1.35, 0.6], [1.25, 5.4]], 8, granite); lotus(m, 1.25, 2.0, 0.9, 16, 5.4, trim, { rows: 3 });
    prism(m, [[2.05, 0], [2.05, 0.75], [1.9, 0.75], [1.9, 0.1], [0.1, 0.1]], 8, trim, 6.2); storey(m, 1.3, 2.5, 8, 6.3, granite, dark, { w: 0.7, sill: 0.02, spring: 0.6, rise: 0.22, core: 0.35 });
    prism(m, [[1.2, 0.2], [2.1, 0], [2.12, 0.1], [1.4, 0.4], [1.2, 0.75]], 8, trim, 8.75); onion(m, 1.12, 1.7, 9.5, granite, { petals: 14, tip: 1.4 });
  });
  // White gate on the avenue: a pointed arch between two turrets. Place and width are measured on the photograph of 2026
  // whose camera was fitted to the pool, the front to the street is typical.
  m.at(8.8, 0, 111.2, 0, () => {
    wall(m, -4.6, 4.6, 7.2, [parch(3.6, 3.2, 1.9, true)], [], 3.4, 0, 0, -1.7, paint); for (const s of [-1, 1]) m.at(0, 0, s * 1.72, s > 0 ? 0 : PI, () => { m.ribbon(parch(4, 3.25, 2.15, true), 0.18, 0.1, 0, 0, 0, aged); frame(m, 5.6, 6.4, 0, 0.1, 0, 0.18, 0.1, trim); for (const x of [-3.7, 3.7]) m.panel(parch(0.9, 1.5, 0.7), [], 0.06, x, 3.4, 0, aged); });
    m.box(9.6, 0.25, 3.9, 0, 7.2, 0, trim); m.merlons(9.2, 0.62, 0.8, 0, 7.45, 1.7, paint, 0.2); m.merlons(9.2, 0.62, 0.8, 0, 7.45, -1.7, paint, 0.2);
    for (const x of [-4.3, 4.3]) m.at(x, 0, 0, 0, () => { m.cyl(0.85, 0.75, 7.4, 0, 0, 0, paint, 8); prism(m, [[0.75, 0], [1.15, 0.35], [1.15, 0.6], [0.8, 0.75]], 8, trim, 7.4); storey(m, 0.85, 1.9, 8, 8.1, paint, dark, { w: 0.6, sill: 0.05, spring: 0.5, rise: 0.25, core: 0.4 }); prism(m, [[0.85, 0], [1.1, 0.08], [1.1, 0.2], [0.75, 0.35]], 8, trim, 10); onion(m, 0.78, 1.2, 10.35, paint, { petals: 10, tip: 0.9 }); });
  });
  // White lamp posts and the floodlight mast.
  for (const [x, z] of [[0.5, 32], [0.5, 42], [0.5, 52], [25.5, 32], [26, 42], [26.5, 52], [28, 68], [30, 84]]) { m.cyl(0.2, 0.14, 0.6, x, U, z, white, 8).cyl(0.07, 0.05, 3, x, U + 0.6, z, white, 8).cyl(0.13, 0.22, 0.4, x, U + 3.6, z, white, 6).cyl(0.24, 0.03, 0.25, x, U + 4, z, white, 6); }
  m.cyl(0.3, 0.16, 24, 42.6, U, 84, metal, 12).box(2.4, 0.9, 0.5, 42.6, U + 24, 84, metal);
});
await m.finish({ edge: 5, reach: 8 });
