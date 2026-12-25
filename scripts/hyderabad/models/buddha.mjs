// Hussain Sagar Buddha, 1992: an 18 m granite monolith, right palm raised, on a lotus drum and carved base, facing east to Tank Bund.
// Heights and widths scaled from telephoto views of the front and side. y = 0 is the lake, +Z the front, +X north.
import { Model, PI, cos, hypot, mat, max, min, mix, sd, sin, smoothstep } from "./kit.mjs";
import { rosette } from "./deccan.mjs";
import { CapsuleGeometry } from "three";
const granite = mat(0xc4bfb2, "concrete", 0.2), carved = mat(0xa9a394, "ashlar", 0.35), lotus = mat(0xbab3a3, "concrete", 0.3), quay = mat(0xa39d92, "concrete", 0.55), paving = mat(0xb3aa9a, "paving", 0.3), slate = mat(0x55524e, "paving", 0.25), white = mat(0xe8e8e4, "smooth", 0, 0.45), rock = mat(0x87796a, "rock", 0.4), rail = mat(0xd4d2ca, "smooth", 0, 0.5), green = mat(0x55703a, "grass", 0.2), bark = mat(0x5a4632, "smooth", 0, 0.9), leaf = mat(0x47632f, "grass", 0.2);
const m = new Model("buddha");
const { join, cut, limb, egg, box } = sd;

/** Figure in metres, feet at 0, crown at 17.2, facing +Z. */
function figure(x, y, z) {
  // Robe: an oval column that widens to the hem and swells at the hips and shoulders.
  const t = max(0, min(1, y / 12.6));
  const a = mix(2.05, 2.15, smoothstep(0, 0.35, t)) + 0.22 * Math.exp(-(((y - 7.6) / 1.9) ** 2)) + 0.72 * smoothstep(0.72, 0.95, t), b = mix(1.45, 1.35, t) + 0.22 * Math.exp(-(((y - 7.0) / 2) ** 2)) + 0.12 * smoothstep(0.7, 0.9, t);
  let d = max((hypot(x / a, z / b) - 1) * b * 0.8, y - 12.4, 0.25 - y);
  // Legs read faintly through the cloth.
  d = join(d, limb(x, y, z, [-0.95, 1, 0.55], [-0.85, 6.2, 0.6], 0.95, 1.0), 0.8);
  d = join(d, limb(x, y, z, [0.95, 1, 0.5], [0.85, 6.2, 0.55], 0.95, 1.0), 0.8);
  // Shoulders and chest.
  d = join(d, egg(x, y, z, 0, 12.2, 0, 2.75, 1.35, 1.35), 0.9);
  d = join(d, egg(x, y, z, 0, 11.2, 0.55, 1.9, 1.3, 1.0), 0.7);
  // Folds hang from the left shoulder: steep on that side, sweeping across the body almost level on the other.
  if (y > 0.5 && y < 12.9 && z > -1.7) {
    const w = smoothstep(0.75, 1.35, x), hang = y - 0.42 * Math.exp((min(x, 2.4) + 0.35) / 1.02) + 0.05 * x * x, bare = smoothstep(0, 0.5, 13.2 + 0.62 * (x - 1.2) - y + 0.9 * smoothstep(-1.4, -2.4, x));
    d -= (mix(0.06, 0, w) * (0.5 + 0.5 * cos((hang * 2 * PI) / 0.4)) + 0.09 * w * (0.5 + 0.5 * cos(((x + 0.045 * (12 - y)) * 2 * PI) / 0.44))) * smoothstep(0.5, 1.2, y) * bare * smoothstep(-1.6, -0.3, z);
    // The upper edge of the robe crosses the chest below the bare right shoulder.
    d -= 0.07 * bare;
  }
  // Hem and feet.
  d = join(d, max((hypot(x / 2.25, z / 1.6) - 1) * 1.5, y - 0.8, 0.3 - y), 0.3);
  for (const s of [-1, 1]) { d = join(d, egg(x, y, z, s * 0.82, 0.3, 1.55, 0.6, 0.36, 1.05), 0.12); for (let k = 0; k < 5; k++) d = join(d, egg(x, y, z, s * 0.82 + (k - 2) * 0.22, 0.2, 2.52 - Math.abs(k - 1.2) * 0.07, 0.12, 0.13, 0.2), 0.05); }
  // Right arm (viewer's left) raised in blessing.
  d = join(d, limb(x, y, z, [-2.35, 12.5, 0], [-2.75, 10.6, 0.3], 0.9, 0.7), 0.5);
  d = join(d, limb(x, y, z, [-2.75, 10.6, 0.3], [-2.8, 13.1, 1.35], 0.68, 0.44), 0.3);
  d = join(d, box(x, y, z, -2.8, 14.05, 1.5, 0.6, 0.66, 0.2, 0.16), 0.25);
  for (let k = 0; k < 4; k++) d = join(d, limb(x, y, z, [-3.24 + k * 0.3, 14.5, 1.52], [-3.26 + k * 0.31, 15.6 - Math.abs(k - 1.6) * 0.16, 1.45], 0.16, 0.12), 0.06);
  d = join(d, limb(x, y, z, [-2.25, 13.8, 1.55], [-1.98, 14.7, 1.55], 0.18, 0.12), 0.1);
  // Left arm folded to hold the robe at the shoulder.
  d = join(d, limb(x, y, z, [2.35, 12.4, 0], [3.0, 10.7, 0.5], 0.95, 0.8), 0.5);
  d = join(d, limb(x, y, z, [3.0, 10.7, 0.5], [1.5, 12.95, 1.65], 0.74, 0.46), 0.3);
  d = join(d, egg(x, y, z, 1.2, 13.45, 1.7, 0.5, 0.56, 0.42), 0.15);
  for (let k = 0; k < 4; k++) d = join(d, limb(x, y, z, [0.86 + k * 0.24, 13.65, 2.0], [0.82 + k * 0.24, 14.1, 1.62], 0.14, 0.12), 0.05);
  // Robe falling from the left forearm to the hem.
  d = join(d, limb(x, y, z, [2.85, 10.4, 0.2], [2.05, 1.2, 0], 0.72, 0.6), 0.5);
  // Neck with three folds, head, long ears, curls and crown.
  d = join(d, limb(x, y, z, [0, 12.8, 0.05], [0, 14.2, 0.12], 0.82, 0.72), 0.3);
  for (const h of [13.35, 13.65, 13.95]) d = cut(d, max(Math.abs(y - h) - 0.03, 0.72 - hypot(x, z - 0.1)), 0.05);
  let f = join(egg(x, y, z, 0, 15.35, 0.12, 1.1, 1.42, 1.22), egg(x, y, z, 0, 14.6, 0.5, 0.72, 0.62, 0.74), 0.4);
  f = join(f, limb(x, y, z, [0, 15.65, 1.24], [0, 15.12, 1.52], 0.11, 0.2), 0.12);
  for (const s of [-1, 1]) {
    f = join(f, egg(x, y, z, s * 0.16, 15.04, 1.4, 0.14, 0.1, 0.13), 0.08);
    f = cut(f, egg(x, y, z, s * 0.42, 15.56, 1.46, 0.27, 0.1, 0.13), 0.1);
    f = join(f, egg(x, y, z, s * 0.42, 15.5, 1.18, 0.27, 0.13, 0.14), 0.05);
    f = join(f, limb(x, y, z, [s * 0.14, 15.74, 1.3], [s * 0.74, 15.82, 1.02], 0.06, 0.05), 0.08);
    f = join(f, limb(x, y, z, [s * 1.1, 15.75, 0.05], [s * 1.06, 14.35, 0.15], 0.17, 0.2), 0.1);
  }
  f = join(f, egg(x, y, z, 0, 14.76, 1.2, 0.34, 0.09, 0.16), 0.05); f = join(f, egg(x, y, z, 0, 14.62, 1.17, 0.27, 0.09, 0.15), 0.05);
  // Hair with rows of small curls, and the ushnisha.
  let hair = join(max(egg(x, y, z, 0, 15.55, -0.02, 1.2, 1.4, 1.3), 15.95 - y + 0.62 * smoothstep(0.35, -0.5, z) * -2.2), egg(x, y, z, 0, 16.72, -0.05, 0.66, 0.46, 0.66), 0.3);
  const q = Math.atan2(x, z) * 9, lat = (y - 14) * 7.2; hair -= 0.045 * max(0, cos(q + (Math.floor(lat / PI) % 2) * PI)) * Math.abs(sin(lat));
  return join(d, join(f, hair, 0.04), 0.14);
}
const P = 3.6, FEET = P + 8.6, capsule = (r, l) => new CapsuleGeometry(r, l, 3, 8);
m.at(0, FEET, 0, 0, () => m.sculpt(figure, [-4, 0, -2.2], [4.1, 17.7, 3.2], 0.085, granite));
// Lotus drum: petals turned down below, a scalloped flange above, then a smooth cushion under the feet.
m.turn([[5.9, 0], [5.95, 0.25], [5.5, 0.85], [4.9, 1.2], [4.8, 1.45], [5.1, 1.6]], lotus, { seg: 64, y: P + 5.3 });
m.turn([[5.1, 1.6], [5.45, 1.85], [5.6, 2.3], [5.55, 2.5], [4.6, 2.62], [4.4, 2.75], [4.3, 2.95], [3.1, 3.18], [2.9, 3.3], [0.01, 3.32]], lotus, { seg: 64, y: P + 5.3 });
m.ring(28, () => m.panel([[-0.58, 0], [0.58, 0], [0.5, 0.75], [0.2, 1.05], [-0.2, 1.05], [-0.5, 0.75]].map(([x, y]) => [x, y]), [], 0.5, 0, P + 5.4, 5.25, lotus)); m.ring(36, () => m.ball(0.49, 0, P + 7.3, 5.28, lotus, 0.95, 8));
const lion = (x, y, z, t) => m.at(x, y, z, t, () => { m.box(0.8, 0.2, 1, 0, 0, 0, lotus).add(capsule(0.32, 0.45).translate(0, 0.65, -0.1), carved).ball(0.36, 0, 1.2, 0.12, carved, 1, 10); for (const s of [-0.2, 0.2]) m.box(0.16, 0.6, 0.18, s, 0.2, 0.3, carved); });
/** Rectangular tier with mouldings above and below, and a lion on each corner. */
const tier = (w, d, h, y, lions = true) => { m.box(w, h, d, 0, y, 0, carved); m.cornice(w, d, [[0, 0], [0.35, 0.05], [0.35, 0.3], [0.1, 0.5]], lotus, 0, y, 0).cornice(w, d, [[0, -0.55], [0.3, -0.4], [0.5, -0.25], [0.5, 0], [-0.4, 0.02]], lotus, 0, y + h, 0); if (lions) for (const a of [-1, 1]) for (const b of [-1, 1]) lion(a * (w / 2 - 0.35), y + h, b * (d / 2 - 0.45), b > 0 ? 0 : PI); };
const faces = (w, d, fn) => { for (const [t, l, z] of [[0, w, d / 2], [PI, w, d / 2], [PI / 2, d, w / 2], [-PI / 2, d, w / 2]]) m.at(0, 0, 0, t, () => fn(l, z)); };
m.box(18, 0.5, 20.2, 0, P, 0, quay).box(17.2, 0.55, 19.4, 0, P + 0.5, 0, quay); tier(15.7, 17.8, 3.1, P + 1);
// Five carved panels to a face: two scenes, two wheels and the seated Buddha in a projecting niche.
faces(15.7, 17.8, (l, z) => { const b = l / 5, y = P + 1.55, h = 2;
  for (const x of [-2.42, -1.5, -0.55, 0.55, 1.5, 2.42]) m.box(0.42, h + 0.35, 0.3, x * b, y - 0.1, z + 0.08, lotus).box(0.6, 0.25, 0.42, x * b, y + h, z + 0.1, lotus);
  m.box(b * 1.1, 3.1, 0.35, 0, P + 1, z + 0.12, carved).box(b * 0.72, h, 0.1, 0, y, z + 0.32, lotus); const arc = Array.from({ length: 13 }, (_, i) => [b * 0.3 * cos((i * PI) / 12), 1 + 0.75 * sin((i * PI) / 12)]); m.ribbon([[b * 0.3, 0], ...arc, [-b * 0.3, 0]], 0.13, 0.16, 0, y + 0.1, z + 0.38, lotus);
  m.box(b * 0.5, 0.25, 0.3, 0, y + 0.1, z + 0.5, lotus).ball(0.42, 0, y + 0.55, z + 0.45, granite, 0.5, 10).add(capsule(0.26, 0.4).translate(0, y + 0.95, z + 0.45), granite).ball(0.2, 0, y + 1.5, z + 0.47, granite, 1.1, 8);
  for (const s of [-1, 1]) { rosette(m, 0.72, s * b, y + h / 2, z + 0.1, lotus, 12); for (const q of [-1, 1]) m.add(capsule(0.17, 0.75).translate(s * b + q * 1.15, y + 0.75, z + 0.1), lotus).ball(0.17, s * b + q * 1.15, y + 1.5, z + 0.12, lotus, 1, 6); for (let k = 0; k < 6; k++) { const u = s * 2 * b + ((k % 3) - 1) * 0.75, v = y + 0.4 + (k > 2 ? 0.95 : 0); m.add(capsule(0.2, 0.42).translate(u, v, z + 0.08), lotus).ball(0.17, u, v + 0.48, z + 0.12, lotus, 1, 6); } } });
tier(13, 15, 1.2, P + 4.1); faces(13, 15, (l, z) => m.row(12, (l - 0.6) / 12, (x) => m.at(0, 0, 0, 0, () => rosette(m, 0.4, x, P + 4.68, z + 0.06, lotus, 8))));
// Rectangular quay on Gibraltar Rock, reaching well forward of the statue, with a chequered court.
m.box(36.4, 6.6, 60.5, 0, -3, 17.75, quay).box(37, 0.45, 61.1, 0, P - 0.55, 17.75, quay).box(36, 0.05, 60, 0, P, 17.75, paving);
for (let i = 0; i < 16; i++) for (let k = 0; k < 16; k++) if ((i + k) % 2) m.box(1.9, 0.03, 1.9, (i - 7.5) * 1.95, P + 0.05, 12.3 + k * 1.95, slate);
m.sculpt((x, y, z) => { const dx = max(0, Math.abs(x) - 14), dz = max(0, Math.abs(z - 17.75) - 26), r = hypot(dx, dz), e = 5.6 + 0.9 * sin(x * 0.7 + z * 0.35) + 0.7 * sin(z * 1.1 - x * 0.4) + 0.4 * sin(x * 2.1 + z * 1.7 + y); return max(r - e + max(0, y + 0.4) * 2, y - 0.9 - 0.4 * sin(x * 1.3) * cos(z * 1.1), -3 - y) * 0.6; }, [-22, -3.2, -20], [22, 2, 55], 0.62, rock);
const fence = (x, z, l, t) => m.at(x, P, z, t, () => { m.box(l, 0.12, 0.3, 0, 0.95, 0, quay).box(l, 0.14, 0.3, 0, 0, 0, quay); const n = Math.round(l / 0.6); for (let i = 0; i <= n; i++) m.box(i % 5 ? 0.14 : 0.36, i % 5 ? 0.85 : 1.25, i % 5 ? 0.14 : 0.36, -l / 2 + (i * l) / n, 0.1, 0, quay); });
fence(-18, 17.75, 60, PI / 2); fence(18, 17.75, 60, PI / 2); fence(0, -12.2, 36, 0); fence(-10.6, 47.7, 14.8, 0); fence(10.6, 47.7, 14.8, 0);
m.steps(6.4, 14, 0.28, 0.4, 0, -0.3, 48, quay); m.box(12, 0.3, 4, 0, 0.1, 55, quay);
// White shelter along the landing, lamps, planters and palms on both flanks.
m.box(27, 0.22, 4, 0, P + 2.9, 45, white).box(27.2, 0.4, 0.15, 0, P + 2.75, 47, white); for (let i = 0; i < 10; i++) for (const z of [43.4, 46.6]) m.box(0.14, 2.9, 0.14, (i - 4.5) * 2.9, P, z, white);
for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = -6 + i * 9.4, h = 3.6 + ((i * 37 + (s > 0 ? 13 : 0)) % 10) / 6; if (i % 3 === 2) { m.cyl(0.12, 0.08, 5.4, s * 16.6, P, z, white, 8).ball(0.3, s * 16.6, P + 5.6, z, white, 1, 10); continue; } m.box(3.2, 0.6, 5, s * 15.9, P, z, quay).box(2.9, 0.35, 4.7, s * 15.9, P + 0.45, z, green); m.cyl(0.24, 0.15, h, s * 15.9, P + 0.6, z, bark, 7); for (let k = 0; k < 15; k++) { const a = (k / 15) * 2 * PI + z, c = cos(a), q = sin(a), y = P + 0.5 + h, x = s * 15.9, e = 0.35 * (k % 3); m.rod([x, y, z], [x + c * 1.1, y + 0.75 + e, z + q * 1.1], 0.1, leaf, 5, 0.24).rod([x + c * 1.1, y + 0.75 + e, z + q * 1.1], [x + c * 2.1, y + 0.55 + e, z + q * 2.1], 0.24, leaf, 5, 0.2).rod([x + c * 2.1, y + 0.55 + e, z + q * 2.1], [x + c * 2.8, y - 0.35 + e, z + q * 2.8], 0.2, leaf, 5, 0.03); } }
await m.finish({ edge: 2.4, reach: 7 });
