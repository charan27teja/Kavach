// Spanish Mosque, Begumpet, 1906. The mapped outline (21.2 × 17.8 m) sets the plan and the scale; heights and
// counts are read from square-on photographs of the east front. The model faces +Z, which is east on the map.
import { Model, PI, arch, dark, gold, mat } from "./kit.mjs";
import { portal } from "./deccan.mjs";

const wall = mat(0xdfe5db, "stucco", 0.05), trim = mat(0xeff1ec, "smooth", 0, 0.62), cone = mat(0xe6e9e4, "stucco", 0.12),
  shade = mat(0xb9c0b8, "stucco", 0.2), plinth = mat(0x757d86, "masonry", 0.3), cap = mat(0x868e96, "concrete", 0.2),
  door = mat(0xc3c8bb, "smooth", 0, 0.6), roof = mat(0xc9c9c2, "concrete", 0.5), court = mat(0x6f7476, "paving", 0.35), stripe = mat(0x3b3f43, "paving", 0.2), step = mat(0x8c9196, "concrete", 0.3);
const m = new Model("spanish");
const W = 19, D = 17.2, FACE = 8.6, FLOOR = 1.4, EAVE = 7.3; // Minarets carry the front out to the mapped 21.2 m.
const flat = 1 / Math.cos(PI / 8); // circumradius of an octagon one metre from centre to face

/** Octagonal stage: straight sides with bright ribs down the edges. */
const stage = (r0, r1, h, y, material = wall, rib = 0.045) => {
  m.cyl(r0 * flat, r1 * flat, h, 0, y, 0, material, 8);
  if (rib) m.ring(8, () => m.rod([0, y, r0 * flat], [0, y + h, r1 * flat], rib, trim, 5), PI / 8);
};
/** Fluted roof cone with a thick eave board. */
const hat = (r0, r1, h, y) => {
  m.cyl(r0 * 0.93 * flat, r0 * flat, h * 0.05, 0, y - h * 0.05, 0, trim, 8).cyl(r0 * flat, r0 * flat, h * 0.07, 0, y, 0, trim, 8);
  stage(r0 * 0.985, r1, h * 0.93, y + h * 0.07, cone, r0 * 0.026);
};
/** Gilded bulbs strung on a spike. */
const spire = (h, y, moon = false) => {
  const b = (r, t) => [[0.012 * h, t], [r * h, t + 0.03], [r * h, t + 0.055], [0.012 * h, t + 0.085]];
  m.turn([[0.055, 0], [0.105, 0.02], [0.1, 0.045], [0.045, 0.06]].concat(b(0.082, 0.07), b(0.068, 0.16), b(0.055, 0.25), b(0.042, 0.335), b(0.03, 0.42)).map(([r, t], i) => [i < 4 ? r * h : r, t * h]).concat([[0.018 * h, 0.52 * h], [0.004, h * 0.93], [0.001, h * 0.94]]), gold, { seg: 12, y });
  if (moon) m.ring(9, (i) => m.rod([0.17 * Math.sin(-2.3 + i * 0.52), y + h * 0.98 - 0.17 * Math.cos(-2.3 + i * 0.52), 0], [0.17 * Math.sin(-1.78 + i * 0.52), y + h * 0.98 - 0.17 * Math.cos(-1.78 + i * 0.52), 0], 0.02, gold, 5), 0);
};
/** Arcaded parapet along X: small pointed arches on colonnettes below a leafy crest. */
const parapet = (len, h, y, z, bay = 0.5, back = null) => {
  const n = Math.max(1, Math.round(len / bay)), b = len / n;
  m.arcade(n, b, h * 0.74, 0.16, 0, y + h * 0.1, z - 0.08, trim, { w: b * 0.56, spring: h * 0.36, rise: h * 0.2, foot: h * 0.04, back });
  m.box(len, h * 0.1, 0.3, 0, y, z, wall).box(len, h * 0.05, 0.3, 0, y + h * 0.84, z, trim);
  m.row(n, b, (x) => m.ball(b * 0.24, x, y + h * 0.92, z, trim, 0.72, 8).box(b * 0.5, h * 0.08, 0.05, x, y + h * 0.12, z + 0.09, trim));
  m.row(n + 1, b, (x) => m.box(0.13, h * 0.05, 0.24, x, y + h * 0.46, z, trim));
};
/** Bracketed cornice with rosette panels between the brackets. */
const brackets = (len, y, z, step = 0.82, out = 0.55) => {
  m.box(len, 0.12, 0.12, 0, y - 0.08, z + 0.03, trim).corbels(len, step, 0.62, out, 0, y, z, trim, 0.17);
  const n = Math.max(1, Math.round(len / step));
  m.row(n - 1, len / n, (x) => m.box(0.36, 0.34, 0.05, x, y + 0.12, z + 0.02, shade));
  m.box(len + 0.1, 0.13, out + 0.12, 0, y + 0.62, z + out / 2, trim).box(len + 0.2, 0.16, out + 0.24, 0, y + 0.75, z + out / 2, wall).box(len + 0.26, 0.05, out + 0.32, 0, y + 0.9, z + out / 2, trim);
};
/** Small lantern storey: arched panels all round. */
const lantern = (r, h, y, open = true) => {
  stage(r, r, h, y, wall, r * 0.045);
  const w = 2 * r * Math.tan(PI / 8);
  m.ring(8, () => {
    m.panel(arch(w * 0.5, h * 0.42, h * 0.2, "pointed", 5), [], 0.03, 0, y + h * 0.16, r, open ? dark : shade).ribbon(arch(w * 0.62, h * 0.42, h * 0.25, "pointed", 5).map(([a, b]) => [a, b + h * 0.16]), w * 0.07, 0.05, 0, y, r, trim);
    m.box(w * 0.7, h * 0.05, 0.06, 0, y + h * 0.09, r + 0.02, trim);
  });
  m.ring(8, () => m.box(r * 0.13, h * 0.2, r * 0.26, 0, y + h * 0.8, r * flat + r * 0.08, trim), PI / 8);
};
/** Everything above the parapet of a minaret, as drawn for the front pair and shrunk for the turrets. */
const upper = (s, y, square = false) => m.at(0, y, 0, 0, () => {
  // Balcony, lantern, cone, second lantern, second cone and spire, in metres of the front pair.
  if (square) { m.box(2.5, 0.42, 2.5, 0, 0, 0, trim); m.ring(4, () => parapet(2.3, 1.25, 0.35, 1.12, 0.46)); m.box(2.1, 1.4, 2.1, 0, 0.2, 0, wall); }
  else {
    m.cyl(1.36 * flat, 1.44 * flat, 0.2, 0, 0, 0, trim, 8).cyl(1.36 * flat, 1.36 * flat, 0.32, 0, 0.2, 0, wall, 8).cyl(1.42 * flat, 1.42 * flat, 0.07, 0, 0.5, 0, trim, 8);
    m.ring(8, () => parapet(2.7 * Math.tan(PI / 8), 1.2, 0.56, 1.29, 0.4));
  }
  lantern(0.88, 1.5, 1.7);
  hat(1.2, 0.54, 1.5, 3.2);
  m.cyl(0.6 * flat, 0.6 * flat, 0.1, 0, 4.66, 0, trim, 8);
  lantern(0.5, 0.86, 4.74, false);
  hat(0.68, 0.14, 1.5, 5.6);
  spire(2.45, 7.05);
}, s);

// Rock-faced plinth, hall and flat roof.
const base = (w, d, x, z) => m.box(w, FLOOR - 0.16, d, x, 0, z, plinth).box(w + 0.1, 0.16, d + 0.1, x, FLOOR - 0.16, z, cap);
base(W + 0.3, D + 0.3, 0, 0);
m.box(W - 0.3, EAVE - FLOOR, D - 0.3, 0, FLOOR, 0, wall).box(W, 0.12, D, 0, EAVE - 0.02, 0, roof);

/** A window bay: sunk panel, horseshoe moulding, lancet with tracery above a pale lattice. */
const bay = (x, z) => {
  m.box(2.5, 0.09, 0.1, x, 6.18, z + 0.05, trim);
  for (const s of [-1, 1]) m.box(0.07, 4.75, 0.08, x + s * 1.25, FLOOR, z + 0.04, trim);
  const shoe = arch(2.16, 0, 2.05, "pointed", 12).slice(1, -1).map(([a, b]) => [a, b + 3.5]);
  m.ribbon([[-0.92, 3.3], [-1.05, 3.38], ...shoe, [1.05, 3.38], [0.92, 3.3]], 0.1, 0.09, x, 0, z, trim);
  const h = arch(0.92, 1.85, 0.87, "pointed", 10);
  m.panel(h, [], 0.05, x, 2.25, z, dark).ribbon(h, 0.08, 0.12, x, 2.25, z, trim);
  m.box(0.84, 1.72, 0.07, x, 2.27, z + 0.02, shade).box(0.9, 0.07, 0.14, x, 4.0, z + 0.04, trim).box(1.1, 0.09, 0.2, x, 2.16, z + 0.05, trim);
  for (const s of [-1, 1]) for (const k of [0.1, 0.32]) m.box(0.025, 1.7, 0.1, x + s * k, 2.28, z + 0.03, trim);
  for (let i = 1; i < 6; i++) m.box(0.82, 0.025, 0.1, x, 2.28 + i * 0.29, z + 0.03, trim);
  // Crossing ribs in the pointed light.
  for (const s of [-1, 1]) m.rod([x - s * 0.36, 4.06, z + 0.07], [x + s * 0.16, 4.72, z + 0.07], 0.025, trim, 4);
};
/** One long wall in its own frame: cornice and parapet between the corner towers. */
const side = (len, z, bays) => { bays.forEach((x) => bay(x, z)); brackets(len, 6.4, z); parapet(len, 1.2, EAVE + 0.02, z + 0.12); };
for (const s of [-1, 1]) m.at(s * 5.65, 0, 0, 0, () => side(5.9, FACE, [-1.85, 1.95].map((x) => x * s)));
// The other sides repeat the cornice and parapet that the north-east view shows. Annexes hide their windows.
m.at(0, 0, 0, PI / 2, () => side(D - 2.4, W / 2, []));
m.at(0, 0, 0, -PI / 2, () => side(D - 2.4, W / 2, []));
m.at(0, 0, 0, PI, () => side(W - 1.6, FACE, []));

// Front minarets.
for (const s of [-1, 1]) m.at(s * 9.5, 0, 8.0, 0, () => {
  m.cyl(1.0 * flat, 1.0 * flat, FLOOR - 0.16, 0, 0, 0, plinth, 8).cyl(1.05 * flat, 1.05 * flat, 0.18, 0, FLOOR - 0.16, 0, cap, 8);
  stage(0.88, 0.74, 6.2, FLOOR, wall, 0.05);
  m.cyl(0.8 * flat, 0.8 * flat, 0.12, 0, 7.05, 0, trim, 8);
  m.cyl(0.75 * flat, 1.18 * flat, 0.8, 0, 7.6, 0, wall, 8).cyl(1.2 * flat, 1.46 * flat, 0.14, 0, 8.36, 0, trim, 8);
  m.ring(8, () => { m.rod([0, 7.2, 0.76 * flat], [0, 8.3, 1.3 * flat], 0.08, trim, 5); m.ball(0.12, 0, 7.18, 0.78 * flat, trim, 1.4, 8); }, PI / 8);
  upper(1, 8.5);
});
// Smaller turrets on the rear corners and beside the prayer niche, and four slim spirelets.
for (const s of [-1, 1]) {
  m.at(s * 9.0, 0, -7.9, 0, () => { m.box(1.5, 2.6, 1.5, 0, EAVE, 0, wall).box(1.75, 0.16, 1.75, 0, 9.85, 0, trim); upper(0.555, 10.0, true); });
  m.at(s * 4.3, 0, -7.9, 0, () => { m.box(1.4, 2.7, 1.4, 0, EAVE, 0, wall).box(1.65, 0.16, 1.65, 0, 9.9, 0, trim); upper(0.48, 10.05, true); });
  m.at(s * 6.8, EAVE, -8.1, 0, () => { m.box(0.7, 1.7, 0.7, 0, 0, 0, wall); m.at(0, 1.7, 0, 0, () => { hat(0.4, 0.06, 1.35, 0.1); spire(1.45, 1.45); }); });
}

// Raised square terrace, drum and the two-tier octagonal roof over the hall.
m.box(6.7, 3.0, 6.7, 0, EAVE, 0, wall);
m.ring(4, () => { m.at(0, 0, 0, 0, () => { m.corbels(6.4, 0.75, 0.5, 0.42, 0, 9.55, 3.35, trim, 0.15).box(7.6, 0.2, 0.6, 0, 10.05, 3.6, trim); parapet(6.0, 1.05, 10.25, 3.55, 0.48); }); });
for (const x of [-3.4, 3.4]) for (const z of [-3.4, 3.4]) m.box(0.95, 1.25, 0.95, x, 10.2, z, wall).box(1.15, 0.12, 1.15, x, 11.42, z, trim);
stage(2.5, 2.5, 2.1, 10.2, wall, 0.06);
m.ring(8, () => m.box(0.26, 0.42, 0.5, 0, 11.85, 2.72 * flat, trim), PI / 8);
m.ring(8, () => m.panel(arch(1.1, 0.7, 0.35, "pointed", 6), [], 0.05, 0, 10.9, 2.5, shade));
hat(3.05, 1.12, 2.2, 12.3);
m.cyl(1.2 * flat, 1.2 * flat, 0.14, 0, 14.48, 0, trim, 8);
m.ring(24, () => m.ball(0.1, 0, 14.68, 1.2, trim, 1, 6));
stage(1.0, 1.0, 2.0, 14.6, wall, 0.05);
m.ring(8, () => {
  m.panel(arch(0.5, 0.75, 0.3, "pointed", 6), [], 0.04, 0, 15.0, 1.0, dark).ribbon(arch(0.62, 0.75, 0.38, "pointed", 6).map(([a, b]) => [a, b + 15]), 0.07, 0.08, 0, 0, 1.0, trim);
  for (const s of [-1, 1]) for (let i = -1; i < 4; i++) m.rod([-0.24, 15.1 + i * 0.24 + (s > 0 ? 0 : 0.4), 1.05], [0.24, 15.1 + i * 0.24 + (s > 0 ? 0.4 : 0), 1.05], 0.018, trim, 4);
});
m.ring(8, () => m.box(0.2, 0.4, 0.34, 0, 16.3, 1.08 * flat, trim), PI / 8);
hat(1.44, 0.2, 2.85, 16.8);
spire(2.95, 19.6, true);

// Projecting porch on four piers, open on three sides below cusped arches.
const P = 2.0, Z0 = FACE, Z1 = FACE + 3.1;
for (const s of [-1, 1]) for (const z of [Z1 - 0.5, Z0 + 0.35]) m.at(s * P, 0, z, 0, () => {
  const d = z > FACE + 1 ? 1.06 : 0.7;
  m.box(1.2, FLOOR - 0.12, d + 0.14, 0, 0, 0, plinth).box(1.28, 0.12, d + 0.22, 0, FLOOR - 0.12, 0, cap);
  m.box(1.16, 0.86, d + 0.08, 0, FLOOR, 0, wall).box(1.24, 0.09, d + 0.16, 0, FLOOR + 0.86, 0, trim).box(0.5, 0.42, 0.06, 0, FLOOR + 0.2, d / 2 + 0.04, trim);
  m.box(1.0, 5.1, d - 0.08, 0, FLOOR + 0.9, 0, wall).box(1.14, 0.12, d + 0.08, 0, 5.42, 0, trim).box(1.08, 0.08, d + 0.02, 0, 5.26, 0, trim);
});
const lobes = [[-1.38, 0], [-1.38, 5.25], [-1.28, 5.42], [-1.1, 5.44], [-1.02, 5.62], [-0.86, 5.95], [-0.62, 6.02], [-0.56, 6.16], [-0.3, 6.2], [0.3, 6.2], [0.56, 6.16], [0.62, 6.02], [0.86, 5.95], [1.02, 5.62], [1.1, 5.44], [1.28, 5.42], [1.38, 5.25], [1.38, 0]];
const head = (w, out) => { const k = w / 2.76, top = lobes.slice(1, -1).map(([a, b]) => [a * k, b]); m.panel([...top, [out / 2, 5.25], [out / 2, 6.55], [-out / 2, 6.55], [-out / 2, 5.25]], [], 0.42, 0, 0, 0, wall).ribbon(top, 0.07, 0.05, 0, 0, 0.42, trim); };
m.at(0, 0, Z1 - 0.5 + 0.02, 0, () => head(2.76, 3.0));
for (const s of [-1, 1]) m.at(s * P, 0, (Z0 + Z1) / 2 + 0.1, (s * PI) / 2, () => { m.at(0, 0, 0, 0, () => head(1.5, 1.7)); m.box(1.5, 0.12, 0.2, 0, FLOOR + 0.62, 0.2, trim); m.row(6, 0.26, (x) => m.box(0.08, 0.6, 0.1, x, FLOOR, 0.2, trim)); m.box(1.7, FLOOR, 0.4, 0, 0, 0.2, plinth); });
m.box(5.0, 0.1, 3.0, 0, 6.5, FACE + 1.5, wall).box(3.0, FLOOR, 1.7, 0, 0, FACE + 0.85, step);
m.steps(2.8, 7, FLOOR / 7, 0.29, 0, 0, FACE + 1.7, step);
m.at(0, 0, 0, 0, () => brackets(5.1, 6.55, Z1, 0.62));
for (const s of [-1, 1]) m.at(0, 0, FACE + 1.55, (s * PI) / 2, () => brackets(3.2, 6.55, 2.5, 0.62));
m.box(5.0, 0.7, 3.1, 0, 6.5, FACE + 1.55, wall).box(5.6, 0.08, 3.6, 0, 7.42, FACE + 1.7, roof);
// Porch parapet between two square towers, each with its own small lantern.
m.at(0, 0, 0, 0, () => parapet(3.0, 1.45, 7.5, Z1 - 0.15, 0.5));
for (const s of [-1, 1]) {
  m.at(s * 2.45, 0, FACE + 1.3, (s * PI) / 2, () => parapet(2.2, 1.25, 7.5, -0.1, 0.5));
  m.at(s * 2.0, 0, Z1 - 0.45, 0, () => { m.box(1.0, 1.75, 1.0, 0, 7.45, 0, wall).box(1.2, 0.12, 1.2, 0, 9.16, 0, trim); upper(0.4, 9.25, true); });
}
// Great door behind the porch.
portal(m, 3.0, 5.1, 1.62, 3.3, 1.35, 0.25, 0, FLOOR, FACE, wall, { n: 12 });
m.panel(arch(1.6, 3.3, 1.33, "pointed", 12), [], 0.06, 0, FLOOR, FACE, dark).ribbon(arch(1.78, 3.3, 1.45, "pointed", 12), 0.12, 0.12, 0, FLOOR, FACE + 0.22, trim);
for (const s of [-1, 1]) m.box(0.76, 3.2, 0.08, s * 0.39, FLOOR, FACE + 0.06, door).box(0.5, 1.2, 0.05, s * 0.39, FLOOR + 0.25, FACE + 0.12, shade).box(0.5, 1.2, 0.05, s * 0.39, FLOOR + 1.75, FACE + 0.12, shade);
m.box(1.6, 0.1, 0.12, 0, FLOOR + 3.2, FACE + 0.1, trim);

// Plain flat-roofed annexes set back on both sides, each with a door up a few steps.
for (const s of [-1, 1]) m.at(s * 12.1, 0, -0.6, 0, () => {
  base(3.7, 13.4, 0, 0);
  m.box(3.5, 4.1, 13.2, 0, FLOOR, 0, wall).box(3.6, 0.1, 13.3, 0, 5.48, 0, roof);
  m.at(s * 0.3, 0, 6.6, 0, () => {
    m.box(1.3, 2.3, 0.1, 0, FLOOR, 0, s < 0 ? dark : door).box(1.8, 0.1, 0.5, 0, FLOOR + 2.5, 0.2, shade);
    if (s > 0) for (const x of [-0.32, 0.32]) m.box(0.42, 0.85, 0.05, x, FLOOR + 1.3, 0.06, dark);
    m.steps(1.9, 5, FLOOR / 5, 0.3, 0, 0, 0.15, step);
    for (const x of [-1.05, 1.05]) m.rod([x, FLOOR + 0.8, 0.2], [x, 0.85, 1.7], 0.03, trim, 5).rod([x, 0, 1.7], [x, 0.85, 1.7], 0.03, trim, 5);
  });
  m.at(s * 1.75, 0, 0, (s * PI) / 2, () => m.row(4, 2.9, (x) => m.box(1.1, 1.3, 0.08, x, 2.7, 0.02, dark).box(1.3, 0.08, 0.3, x, 4.05, 0.1, shade)));
});

// Paved forecourt with the dark cross lines worshippers line up on.
m.box(24, 0.12, 27, 0, 0, FACE + 13.4, court);
m.box(0.55, 0.05, 25, 0, 0.12, FACE + 14.4, stripe).box(24, 0.05, 0.5, 0, 0.12, FACE + 6.4, stripe);
await m.finish({ edge: 1.6, reach: 5, rays: 28 });
