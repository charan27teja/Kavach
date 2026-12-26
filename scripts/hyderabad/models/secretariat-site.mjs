// What stands in the grounds of the Telangana Secretariat: the great east gate, the gates and domed guard houses at the
// corners, fences and walls with their lamps, the pool with the statue of Telangana Thalli (December 2024), twin lamps,
// floodlight masts and the spiral topiary along the pool. Metres east and south of the Secretariat's own point.
// Places come from seven photographs of 2023 and 2025 with fitted cameras (tmp/lm/l/pts2.py), good to about 1 m inside
// the fence. The ground falls 2 to 3 m towards the lake, so everything stands on the height of the map there.
import { Model, PI, cos, mat, max, min, sd, sin } from "./kit.mjs";
import { letters } from "./hitec/parts.mjs";
import relief from "./secretariat-relief.json";
const m = new Model("secretariat-site");
const white = mat(0xeeece6, "plaster", 0.14), trim = mat(0xf3f1ec, "smooth", 0, 0.62), wall = mat(0xd9ccb4, "plaster", 0.3), red = mat(0xa9766a, "ashlar", 0.15), tile = mat(0xb0563f, "smooth", 0, 0.75), dark = mat(0x3d4147, "smooth", 0, 0.7),
  iron = mat(0x1d1e20, "smooth", 0, 0.5, 0.3), gold = mat(0xc79a3f, "smooth", 0, 0.35, 0.8), glass = mat(0x8fa3b0, "smooth", 0, 0.12, 0.35), lamp = mat(0xf4ead2, "smooth", 0, 0.4), steel = mat(0x9aa1a6, "smooth", 0, 0.45, 0.4),
  granite = mat(0x26282b, "smooth", 0, 0.18, 0.1), mosaic = mat(0x3c4048, "smooth", 0, 0.3, 0.1), rim = mat(0x8b8d90, "smooth", 0, 0.4), water = mat(0x56757a, "smooth", 0, 0.06, 0.35), foam = mat(0xe8eef0, "smooth", 0, 0.5),
  leaf = mat(0x34512a, "grass", 0.2), bark = mat(0x8a7a66, "rock", 0.4), rubble = mat(0x6f665b, "rubble", 0.5), roof = mat(0xc6c0b3, "concrete", 0.5), blue = mat(0x1f3f9e, "smooth", 0, 0.4), green = mat(0x1f5b34, "smooth", 0, 0.6), blouse = mat(0xb3202a, "smooth", 0, 0.6),
  skin = mat(0xd9a27c, "smooth", 0, 0.6), hair = mat(0x1f1a18, "smooth", 0, 0.5), corn = mat(0xd9c25a, "smooth", 0, 0.6);

/** Height of the map's ground, above the point the model stands on. */
const G = (x, z) => {
  const { x0, z0, step, wide, y } = relief, u = max(0, min(wide - 1.001, (x - x0) / step)), v = max(0, min(y.length / wide - 1.001, (z - z0) / step)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = (p, q) => y[q * wide + p];
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
};
/** Walks along a line in steps, each step standing level on the lowest ground below it. */
const run = (pts, step, fn) => { for (let k = 1; k < pts.length; k++) { const [a, b] = [pts[k - 1], pts[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.round(l / step)); for (let i = 0; i < n; i++) { const p = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], q = p(i / n), r = p((i + 1) / n), c = p((i + 0.5) / n); m.at(c[0], min(G(...q), G(...r)), c[1], -Math.atan2(b[1] - a[1], b[0] - a[0]), () => fn(l / n, i, n)); } } };
const lantern = (x, y, z, s = 1) => { m.cyl(0.1 * s, 0.17 * s, 0.34 * s, x, y, z, lamp, 6); m.cyl(0.21 * s, 0.03 * s, 0.17 * s, x, y + 0.34 * s, z, iron, 6); };

/** A line of round Telugu letters, w wide and h high: bowls with their ticks above, too small to be read. */
const telugu = (w, h, x, y, z, mt) => { const n = Math.round(w / (h * 1.02)); m.row(n, w / n, (u, i) => { if (i % 9 === 3 || i % 9 === 8) return; m.ribbon(Array.from({ length: 8 }, (_, k) => { const a = -0.6 - k * 0.78; return [h * 0.36 * cos(a), h * 0.36 + h * 0.34 * sin(a)]; }), h * 0.15, 0.06, x + u, y, z, mt); m.ribbon([[-h * 0.18, h * 0.84], [0, h * 0.72], [h * 0.3, h * 0.98]], h * 0.13, 0.06, x + u, y, z, mt); if (i % 3 === 1) m.ribbon([[0, -h * 0.04], [h * 0.22, -h * 0.24], [h * 0.4, -h * 0.1]], h * 0.12, 0.06, x + u, y, z, mt); }); };
/** A line of Urdu: long strokes with dots. */
const urdu = (w, h, x, y, z, mt) => { const n = Math.round(w / h); m.row(n, w / n, (u, i) => { m.ribbon([[-h * 0.45, h * (0.4 - 0.1 * (i % 3))], [-h * 0.2, h * 0.1], [h * 0.25, h * 0.15], [h * 0.42, h * (0.5 + 0.2 * (i % 2))]], h * 0.13, 0.06, x + u, y, z, mt); m.box(h * 0.12, h * 0.12, 0.06, x + u, y + h * 0.75, z, mt); }); };

/* ---- Fence: black bars with gilded discs and tips on a low stone kerb, a lamp at every post ---- */
const fence = (pts, { base = 0.45, high = 2.9 } = {}) => run(pts, 7.65, (l) => {
  m.box(l, base + 0.8, 0.5, 0, -0.8, 0, rubble);
  for (const y of [base + 0.18, high - 0.62, high - 0.3]) m.box(l, 0.05, 0.05, 0, y, 0, iron);
  const n = Math.round(l / 0.3); m.row(n, l / n, (u, i) => { m.box(0.035, high - base - 0.1, 0.035, u, base, 0, iron); m.box(0.03, 0.2, 0.03, u, high - 0.1, 0, gold); if (i % 2) m.box(0.2, 0.2, 0.03, u, high - 0.54, 0, gold); });
  m.box(0.13, high + 0.3, 0.13, -l / 2, base - 0.2, 0, iron); lantern(-l / 2, high + 0.1, 0, 1.5);
});
const E = 210.2;
fence([[E, -138], [E, -17.4]]); fence([[E, 11.6], [E, 128.2]]); fence([[E, 128.4], [207.2, 128.6]]);
fence([[183.4, 130.4], [-65, 130]]);
// Car park for visitors across the lane: white posts and black screens on a white wall.
run([[75, 189.6], [205.6, 188.8], [208.8, 153]], 4.2, (l) => { m.box(l, 1.8, 0.24, 0, -0.8, 0, white); m.box(0.42, 4, 0.42, -l / 2, -0.8, 0, white); for (const y of [1.15, 2.7]) m.box(l, 0.06, 0.06, 0, y, 0, iron); m.box(l - 0.5, 1.5, 0.03, 0, 1.2, 0, dark); m.row(Math.round(l / 0.28), 0.28, (u) => m.box(0.03, 0.35, 0.03, u, 2.7, 0, gold)); });
m.at(182.6, G(182.6, 184), 183.6, 0, () => { m.box(6, 4.2, 5.4, 0, -0.8, 0, white); m.box(6.4, 0.2, 5.8, 0, 3.4, 0, trim); m.cyl(0.75, 0.75, 1.3, 1.4, 3.6, -1, trim, 14); m.box(1, 2, 0.05, 0.6, 0.1, 2.73, dark); });

/* ---- Beige boundary wall on the north and west, lamps along its coping ---- */
const bound = (pts, h = 4.3) => run(pts, 7.6, (l) => { m.box(l, h + 0.8, 0.32, 0, -0.8, 0, wall).box(l, 0.16, 0.5, 0, h, 0, trim); m.box(0.5, h + 1, 0.5, -l / 2, -0.8, 0, wall); m.cyl(0.05, 0.05, 0.5, -l / 2, h + 0.16, 0, iron, 6); lantern(-l / 2, h + 0.66, 0, 1.2); });
bound([[-64.8, -139.6], [-18, -149.6], [40, -152.2], [181, -152.4]]); bound([[-73, -133.4], [-73, -113.6]]); bound([[-73, -98.4], [-73, 122]]);
// Low wall that carries the northern drive above the car park.
run([[-54, -111.4], [100, -111.6]], 11, (l) => m.box(l, 1.6, 0.3, 0, -0.6, 0, wall).box(l, 0.1, 0.42, 0, 1, 0, trim));

/* ---- Domed guard house: two rooms high, a balcony all round, a tiled roof and a ribbed dome ---- */
const guard = (x, z, turn = 0) => m.at(x, G(x, z), z, turn, () => {
  m.box(5, 1.6, 5, 0, -1, 0, red); m.box(4.7, 6.3, 4.7, 0, 0.6, 0, white);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { m.cyl(0.36, 0.32, 5.9, a * 2.42, 0.6, b * 2.42, trim, 12); m.box(0.95, 0.3, 0.95, a * 2.42, 6.4, b * 2.42, trim); m.box(0.5, 2.6, 0.5, a * 1.9, 8.2, b * 1.9, trim); }
  for (let k = 0; k < 4; k++) m.at(0, 0, 0, (k * PI) / 2, () => { for (const y of [1.4, 4.2]) for (const u of [-1.05, 1.05]) { m.box(1.12, 1.55, 0.1, u, y - 0.08, 2.33, trim); m.box(0.9, 1.35, 0.05, u, y, 2.37, glass); } m.box(6.5, 0.16, 0.2, 0, 8.02, 3.15, trim); m.box(6.5, 0.2, 0.24, 0, 6.95, 3.13, trim); m.row(12, 0.5, (u) => m.box(0.16, 0.9, 0.14, u, 7.12, 3.13, trim)); m.box(2.4, 1.2, 0.06, 0, 8.8, 1.72, dark); });
  m.box(6.4, 0.45, 6.4, 0, 6.7, 0, trim); m.box(3.3, 2.7, 3.3, 0, 8.05, 0, white); m.box(5.7, 0.3, 5.7, 0, 10.7, 0, trim);
  m.loft([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * 3.15, b * 3.15]), [[1, 10.95], [0.74, 11.55]], tile);
  const line = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [2.32 * cos((t * PI) / 2) ** 0.86 + 0.02, 11.6 + 2.75 * sin((t * PI) / 2)]; });
  m.turn([[2.45, 11.45], [2.45, 11.65], ...line], white, { seg: 28 }); m.turn([[0.2, 14.25], [0.32, 14.4], [0.1, 14.6], [0.2, 14.8], [0.01, 15.4]], steel, { seg: 8 });
  m.ring(8, () => m.tube(line.slice(0, 8).map(([r, y]) => [0, y, r + 0.03]), 0.05, trim, 4, 8));
});
guard(206.8, 119.7); guard(207, -142.4, PI); guard(-68.4, -136); guard(-68.6, 126);

/* ---- Corner gate: flat-edged roof on slim square columns, a booth between the lanes. Local +Z faces the road ---- */
const corner = (x, z, turn, flip) => m.at(x, G(x, z), z, turn, () => {
  const s = flip ? -1 : 1, H = 8.2, ring = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  m.box(25, 1.5, 9.4, 0, H, 0, white); m.box(25.3, 0.18, 9.7, 0, H + 1.5, 0, trim); m.loft(ring(1, 1), [[20.5, H + 1.65, 7], [18.4, H + 3.3, 3.2], [18, H + 3.6, 3]], white);
  letters(m, "SECRETARIAT", 0.34, -10, H + 0.62, 4.7, dark); telugu(14.4, 0.72, -0.3, H + 0.46, 4.7, dark); urdu(3.4, 0.5, 9.9, H + 0.52, 4.7, dark);
  for (const u of [-8.3, -9.9, 10.3, 11.6]) for (const v of [-3.4, 3.9]) { m.box(0.85, H, 0.85, s * u, 0, v, white); m.box(1.05, 0.7, 1.05, s * u, -0.4, v, red); }
  m.box(3.2, 3.4, 5, s * 2.6, 0, 0.8, white); m.box(3.5, 0.2, 5.3, s * 2.6, 3.4, 0.8, trim); for (const v of [2.2, -0.6]) for (const q of [-1, 1]) m.box(0.06, 1.3, 2, s * 2.6 + q * 1.62, 1.2, v, glass); m.box(2.2, 1.4, 0.06, s * 2.6, 1.2, 3.33, glass); m.box(4.2, 0.35, 6.6, s * 2.6, -0.1, 0.9, trim);
  // One lane stands open by day, its leaves folded back into the yard.
  for (const u of [-7.6, 0.8]) m.at(s * u, 0, 1.5, PI / 2, () => bars(3.9, 0, 0)); bars(4.9, s * 7.1, 3.6);
});
/** Wrought-iron leaves of a gate, w wide between two piers, rising to the middle. */
function bars(w, x, z, h = 4.2) {
  const n = Math.round(w / 0.34), top = (u) => h * (0.78 + 0.22 * cos((u / w) * PI)); m.row(n, w / n, (u) => m.box(0.05, top(u) - 0.2, 0.05, x + u, 0.2, z, iron));
  for (const y of [0.25, 1.3, 2.7]) m.box(w, 0.09, 0.07, x, y, z, iron);
  m.tube(Array.from({ length: 9 }, (_, i) => { const u = -w / 2 + (i * w) / 8; return [x + u, top(u), z]; }), 0.06, iron, 5, 14);
}
corner(194.6, 126, 0, false); corner(194.6, -148.6, PI, true);
// Security office beside the south-east gate and the plainer gate in the west wall.
m.at(177.8, G(177.8, 125), 125, 0, () => { m.box(12.6, 5, 10.8, 0, -1, 0, white); m.box(13.1, 0.25, 11.3, 0, 4, 0, trim); m.box(12.2, 0.1, 10.4, 0, 4.2, 0, roof); m.box(1.3, 1.5, 1.3, 3, 4.2, 1, trim); for (const u of [-4.4, -1.6, 1.6, 4.4]) for (const v of [-1, 1]) m.box(1.2, 1.2, 0.06, u, 1.4, v * 5.41, glass); for (const v of [-3, 0.4]) m.box(0.06, 1.2, 1.2, 6.31, 1.4, v, glass); m.box(0.06, 2.1, 1.1, 6.31, 0.1, 3.4, dark); });
m.at(-73, G(-73, -106), -106, -PI / 2, () => { for (const u of [-6.4, 6.4]) { m.box(2.4, 6.4, 3, u, -0.5, 0, white); m.box(2.6, 0.9, 3.2, u, -0.5, 0, red); m.box(1, 1.8, 0.06, u, 1.8, 1.52, glass); } m.box(17, 1.3, 5, 0, 5.9, 0, white); m.box(17.4, 0.2, 5.4, 0, 7.2, 0, trim); bars(10.3, 0, 0, 3.6); });

/* ---- The great east gate. Local +Z faces the lake, +X north ---- */
m.at(208.6, G(209, -3), -2.9, PI / 2, () => {
  const H = 9.2;
  for (const s of [-1, 1]) m.at(s * 11.2, 0, 0, 0, () => {
    m.box(5.3, 1.7, 5.7, 0, -0.8, 0, red); m.box(4.9, H - 0.9, 5.3, 0, 0.9, 0, white);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { m.turn([[0.44, 0.9], [0.44, 1.2], [0.34, 1.3], [0.32, H - 1], [0.36, H - 0.9], [0.55, H - 0.25], [0.55, H]], trim, { flutes: 9, depth: 0.08, x: a * 2.35, z: b * 2.55 }); }
    for (const [t, d] of [[0, 2.67], [PI, 2.67], [(s * PI) / 2, 2.47]]) m.at(0, 0, 0, t, () => { m.box(2.3, 4.2, 0.12, 0, 1.3, d - 0.02, trim); m.box(1.75, 3.6, 0.06, 0, 1.6, d + 0.06, glass); for (const u of [-0.29, 0.29]) m.box(0.07, 3.6, 0.05, u, 1.6, d + 0.1, trim); for (let j = 1; j < 5; j++) m.box(1.75, 0.07, 0.05, 0, 1.6 + j * 0.72, d + 0.1, trim); m.box(2.9, 0.3, 0.5, 0, 5.6, d + 0.1, trim); });
  });
  m.box(3.2, 1.7, 3.6, 0.2, -0.8, 0, red); m.box(3, 5.6, 3.4, 0.2, 0.9, 0, white); m.box(3.6, 0.35, 4, 0.2, 6.5, 0, trim); m.box(2.1, 2.4, 2.4, 0.2, 6.8, 0, white); m.box(1.4, 2.5, 0.06, 0.2, 1.5, 1.74, glass);
  bars(6.8, -5, 1.2, 6.2); bars(6.5, 5.2, 1.2, 6.2);
  // Roof slab with its lettering, a raised middle and the curved crest with the emblem.
  m.box(29.6, 0.3, 9, 0, H, 0, trim); m.box(30.2, 1.9, 9.6, 0, H + 0.3, 0, white); m.box(30.5, 0.2, 9.9, 0, H + 2.2, 0, trim); for (const s of [-1, 1]) m.box(4, 0.06, 8.8, s * 12.6, H + 2.4, 0, dark);
  m.loft([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], [[21.5, H + 2.35, 8.6], [19, H + 3, 7.2], [18.4, H + 3.7, 6.4]], white);
  const crest = Array.from({ length: 19 }, (_, i) => { const t = i / 9 - 1; return [t * 6.6, 2.5 * (0.5 + 0.5 * cos(t * PI)) ** 0.85]; });
  m.panel([[-6.6, -0.3], [6.6, -0.3], ...[...crest].reverse()], [], 4.6, 0, H + 3.7, -1.5, white); m.ribbon(crest, 0.35, 5, 0, H + 3.75, -1.7, trim);
  m.at(0, H + 4.85, 3.12, 0, () => m.panel(Array.from({ length: 20 }, (_, i) => [0.8 * cos((i * PI) / 10), 0.8 * sin((i * PI) / 10)]), [], 0.08, 0, 0, 0, gold));
  letters(m, "Dr. B.R. AMBEDKAR".toUpperCase(), 0.42, -11.6, H + 1.4, 4.8, dark); letters(m, "TELANGANA STATE SECRETARIAT", 0.36, -11.2, H + 0.72, 4.8, dark, { step: 0.72 }); telugu(14.6, 0.95, 0.4, H + 0.78, 4.8, dark); urdu(4.6, 0.55, 11.8, H + 1.32, 4.8, dark); urdu(4.9, 0.5, 11.6, H + 0.62, 4.8, dark);
});

/* ---- Pool and statue of Telangana Thalli between the lawns ---- */
const A = -2.6, wallRing = (x0, x1, half, t, y, h, mt) => { m.box(x1 - x0, h, t, (x0 + x1) / 2, y, A - half + t / 2, mt).box(x1 - x0, h, t, (x0 + x1) / 2, y, A + half - t / 2, mt).box(t, h, 2 * half - 2 * t, x0 + t / 2, y, A, mt).box(t, h, 2 * half - 2 * t, x1 - t / 2, y, A, mt); };
{
  // One level of water: the ground falls away under it, so the front wall stands highest.
  const [a, b] = [106.8, 184.5], top = G(108, A) + 0.32, low = G(b, A) - 0.6; wallRing(a, b, 5.7, 0.4, low, top - low, granite); wallRing(a - 0.05, b + 0.05, 5.75, 0.5, top, 0.07, rim); m.box(b - a - 0.7, 0.05, 10.7, (a + b) / 2, top - 0.18, A, water);
  m.row(22, 3.4, (u) => { for (const s of [-1, 1]) m.cyl(0.13, 0.03, 1.5, (a + b) / 2 + u, top - 0.16, A + s * 4.4, foam, 6, true); });
  // Raised dark basin before the statue, seen in the middle of the pool.
  const y = top - 1.15; m.box(12, 1.9, 5, 172, y - 0.3, A, mosaic); m.box(12.2, 0.08, 5.2, 172, y + 1.6, A, granite); m.box(11.4, 0.03, 4.4, 172, y + 1.68, A, water);
  const base = G(100, A);
  for (const [w, d, h, b] of [[12, 11.4, 0.6, 0], [9, 9, 0.6, 0.6]]) m.box(w, h + (b ? 0 : 0.6), d, 100.2, base + b - (b ? 0 : 0.6), A, granite); m.box(3.4, 1.35, 3.4, 99.3, base + 1.2, A, mosaic);
  m.at(99.3, base + 2.55, A, PI / 2, () => { m.turn([[1.25, 0], [1.05, 0.2], [1.0, 0.45], [1.35, 0.85], [1.3, 0.95], [0.1, 0.95]], blue, { flutes: 16, depth: 0.09 }); figure(); });
}
/** Woman in a green sari with a red blouse, one hand raised in blessing, corn in the other, 5.2 m tall. Faces +Z. */
function figure() {
  m.at(0, 0.95, 0, 0, () => {
    m.sculpt((x, y, z) => { let d = sd.limb(x, y, z, [0, 0.45, 0], [0, 2.7, 0], 0.62, 0.5); d = sd.join(d, sd.limb(x, y, z, [0, 0.1, 0.05], [0, 0.6, 0], 0.68, 0.6), 0.2); d = sd.join(d, sd.limb(x, y, z, [0, 2.6, 0], [-0.1, 3.7, 0.02], 0.46, 0.42), 0.15); d = sd.join(d, sd.limb(x, y, z, [0.35, 4.05, -0.02], [-0.3, 2.9, 0.3], 0.18, 0.2), 0.1); return max(d + 0.03 * sin(9 * x + 2.2 * y), -y); }, [-0.95, -0.02, -0.95], [0.95, 4.3, 0.95], 0.09, green);
    m.sculpt((x, y, z) => { let d = sd.egg(x, y, z, 0, 3.72, 0, 0.5, 0.42, 0.34); for (const s of [-1, 1]) d = sd.join(d, sd.limb(x, y, z, [s * 0.5, 3.95, 0], [s * 0.68, 3.35, 0.1], 0.17, 0.16), 0.08); return d; }, [-1, 3.1, -0.6], [1, 4.3, 0.6], 0.08, blouse);
    m.sculpt((x, y, z) => { let d = sd.join(sd.egg(x, y, z, 0, 4.72, 0.05, 0.27, 0.36, 0.3), sd.limb(x, y, z, [0, 4.1, 0], [0, 4.5, 0.02], 0.15, 0.13), 0.06); d = min(d, sd.limb(x, y, z, [-0.68, 3.35, 0.1], [-0.42, 3.62, 0.62], 0.12, 0.09), sd.limb(x, y, z, [-0.42, 3.62, 0.62], [-0.42, 3.98, 0.66], 0.1, 0.08), sd.limb(x, y, z, [0.68, 3.35, 0.1], [0.4, 3.6, 0.6], 0.12, 0.1)); return d; }, [-0.95, 3.1, -0.4], [0.95, 5.2, 0.95], 0.06, skin);
    m.ball(0.31, 0, 4.86, -0.08, hair, 0.95, 14).ball(0.2, 0, 4.62, -0.34, hair, 0.9, 10); for (const [a, b] of [[0.42, 0], [0.62, 0.12], [0.5, -0.08]]) { m.rod([0.4, 3.6, 0.62], [a, 4.6 + b, 0.72], 0.03, green, 5); m.ball(0.11, a, 4.66 + b, 0.72, corn, 2.1, 8); }
  });
}

/* ---- Lamps, floodlights and topiary ---- */
const twin = (x, z, turn = 0) => m.at(x, G(x, z), z, turn, () => { m.cyl(0.26, 0.2, 0.7, 0, -0.2, 0, gold, 10); m.cyl(0.075, 0.06, 4.6, 0, 0.4, 0, iron, 8); m.ball(0.09, 0, 5.08, 0, gold, 1.2, 8); for (const s of [-1, 1]) { m.tube([[0, 3.7, 0], [s * 0.45, 3.75, 0], [s * 0.8, 4.1, 0], [s * 0.82, 4.35, 0]], 0.04, iron, 5, 8); lantern(s * 0.82, 4.35, 0, 1.4); } });
for (let x = 90; x < 188; x += 20) for (const z of [A - 8.6, A + 8.6]) twin(x, z);
for (const x of [84, 104, 125, 146, 167, 188]) { twin(x, -99.6); twin(x, 94.2); }
for (const z of [-86, -62, -36, 30, 54, 78]) twin(80, z, PI / 2);
for (const z of [-90, -66, -42, -20, 16, 40, 64, 88]) twin(204.6, z, PI / 2);
for (const x of [-52, -36, -20, 28, 44, 75, 97, 119, 141, 163]) twin(x, -136.4);
for (const x of [-40, -16, 6, 30, 54, 80, 104, 128, 152]) twin(x, 106.6);
for (let x = -50; x < 200; x += 24) twin(x, 150.2);
// Four masts of floodlights on the lawns.
for (const [x, z] of [[149.5, -82], [149, -29], [149, 23], [152, 79]]) m.at(x, G(x, z), z, 0, () => { m.cyl(0.55, 0.55, 0.4, 0, -0.2, 0, roof, 12); m.cyl(0.2, 0.11, 13.4, 0, 0, 0, steel, 10); m.ring(6, () => { m.rod([0, 13.2, 0], [0, 13.4, 0.9], 0.05, steel, 5); m.box(0.5, 0.34, 0.22, 0, 13.25, 1, dark); }); m.cyl(0.03, 0.015, 1.5, 0, 13.4, 0, steel, 5); });
/** Shrub trained in a spiral round its stem, 2.5 m tall. */
const spiral = (x, z, k) => m.at(x, G(x, z), z, k, () => { m.cyl(0.1, 0.05, 2.1, 0, 0, 0, bark, 6); m.tube(Array.from({ length: 15 }, (_, i) => { const t = i / 14, a = t * 6.2 * PI * 0.8, r = 0.36 * (1 - 0.45 * t); return [r * cos(a), 0.3 + 1.7 * t, r * sin(a)]; }), 0.2, leaf, 6, 30); m.ball(0.42, 0, 2.3, 0, leaf, 0.82, 9); });
for (let i = 0; i < 28; i++) for (const s of [-1, 1]) spiral(102 + i * 3, A + s * 12.1, i * 1.7);
await m.finish({ edge: 6, reach: 5, rays: 20 });
