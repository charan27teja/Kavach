// Dr B. R. Ambedkar Telangana Secretariat, 2023. Plan from the mapped ring; heights from three
// photographs of 2023 and 2025 with fitted cameras (tmp/lm/l/ba_sec.py): 83 m at the emblem, published are 81 m (265 ft). 34 domes: 2 main, 8 beside them, 8 on the stair towers, 16 on the wings.
// Walls are single faces: nothing is built where another part hides it.
import { BufferGeometry, Float32BufferAttribute, Shape, ShapeGeometry, Path, Vector2 } from "three";
import { Model, PI, abs, arch, cos, hypot, mat, sd, sin } from "./kit.mjs";
const white = mat(0xeeece6, "plaster", 0.12), trim = mat(0xf3f1ec, "smooth", 0, 0.62), beige = mat(0xe0d0ba, "plaster", 0.1), red = mat(0xa9766a, "ashlar", 0.12), redTrim = mat(0xb07a6c, "smooth", 0, 0.7),
  tile = mat(0xb96a4a, "smooth", 0, 0.75), roof = mat(0xb9b4aa, "concrete", 0.45), blue = mat(0x2b62a6, "smooth", 0, 0.1, 0.35), shade = mat(0x4b4a4a, "smooth", 0, 0.9), inner = mat(0xc9c5bc, "plaster", 0.2),
  bronze = mat(0x352c26, "smooth", 0, 0.45, 0.55), gold = mat(0xc79a3f, "smooth", 0, 0.35, 0.8), door = mat(0x33211a, "smooth", 0, 0.5), pave = mat(0xd3ccc0, "paving", 0.15), lawn = mat(0x74863d, "grass", 0.1),
  foam = mat(0xe8eef0, "smooth", 0, 0.5), flagGreen = mat(0x138808, "smooth", 0, 0.7), flagOrange = mat(0xf08a24, "smooth", 0, 0.7),
  asphalt = mat(0x55555a, "asphalt", 0.3), clear = mat(0x9db4b2, "smooth", 0, 0.08, 0.3), water = mat(0x4b7f96, "smooth", 0, 0.06, 0.35), grey = mat(0x9a9993, "smooth", 0, 0.6), black = mat(0x2c2d31, "smooth", 0, 0.25, 0.2), shrub = mat(0x5f7a2c, "grass", 0.1);
const m = new Model("secretariat");
const PLINTH = 5.3, ARCH = 13.4, SILL = 15.2, CORNICE = 32.2, TOP = 33.2, EAVE = 36.5, ROOF = 38.9, ROWS = [15.9, 20.2, 24.6, 29.0];

/* ---- One-sided pieces ---- */
const faces = (q, mt) => {
  const p = [];
  for (const [a, b, c, d] of q) p.push(...a, ...b, ...c, ...a, ...c, ...d);
  const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return m.add(g, mt);
};
const quad = (w, h, x, y, z, mt) => faces([[[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]]], mt);
/** Block standing out from a wall at z: no back, and no underside unless asked. */
const bar = (w, h, d, x, y, z, mt, { top = true, under = false, sides = true } = {}) => {
  const a = x - w / 2, b = x + w / 2, t = y + h, f = z + d, q = [[[a, y, f], [b, y, f], [b, t, f], [a, t, f]]];
  if (sides) q.push([[b, y, f], [b, y, z], [b, t, z], [b, t, f]], [[a, y, z], [a, y, f], [a, t, f], [a, t, z]]);
  if (top) q.push([[a, t, f], [b, t, f], [b, t, z], [a, t, z]]);
  if (under) q.push([[a, y, z], [b, y, z], [b, y, f], [a, y, f]]);
  return faces(q, mt);
};
const flat = (ring, holes, y, mt) => {
  const s = new Shape(ring.map(([x, z]) => new Vector2(x, -z)));
  s.holes = holes.map((r) => new Path(r.map(([x, z]) => new Vector2(x, -z))));
  return m.add(new ShapeGeometry(s).rotateX(-PI / 2).translate(0, y, 0), mt);
};
const rect = (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
/** Sweep [[out, y], …] along a ring that runs with its face on the left-hand side of the south wall. */
const sweep = (ring, profile, mt, skip = () => false) => {
  const n = ring.length, dir = ring.map((p, i) => { const q = ring[(i + 1) % n], l = hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
  const mitre = ring.map((_, i) => { const a = dir[(i + n - 1) % n], b = dir[i], k = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / k, (a[1] + b[1]) / k]; });
  const at = (i, [o, y]) => [ring[i][0] + mitre[i][0] * o, y, ring[i][1] + mitre[i][1] * o], q = [];
  for (let i = 0; i < n; i++) if (!skip(i)) for (let j = 0; j < profile.length - 1; j++) { const k = (i + 1) % n; q.push([at(i, profile[j]), at(k, profile[j]), at(k, profile[j + 1]), at(i, profile[j + 1])]); }
  return faces(q, mt);
};
const inset = (ring, d) => { const n = ring.length; return ring.map((p, i) => { const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = hypot(...u), lv = hypot(...v), na = [-u[1] / lu, u[0] / lu], nb = [-v[1] / lv, v[0] / lv], k = 1 + na[0] * nb[0] + na[1] * nb[1]; return [p[0] - ((na[0] + nb[0]) / k) * d, p[1] - ((na[1] + nb[1]) / k) * d]; }); };
const along = (a, b, fn) => m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => fn(hypot(b[0] - a[0], b[1] - a[1])));
/** Raised border: front, reveal and outer edge. */
const band = (pts, t, d, x, y, z, mt, closed = false) => {
  const n = pts.length, q = [], out = pts.map((p, i) => {
    const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = hypot(...u) || 1, lv = hypot(...v) || 1;
    const na = hypot(...u) ? [-u[1] / lu, u[0] / lu] : [-v[1] / lv, v[0] / lv], nb = hypot(...v) ? [-v[1] / lv, v[0] / lv] : na, k = 1 + na[0] * nb[0] + na[1] * nb[1];
    return [p[0] + ((na[0] + nb[0]) / k) * t, p[1] + ((na[1] + nb[1]) / k) * t];
  });
  const P = ([a, b], f) => [x + a, y + b, z + f];
  for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n; q.push([P(pts[i], d), P(pts[j], d), P(out[j], d), P(out[i], d)], [P(pts[i], 0), P(pts[j], 0), P(pts[j], d), P(pts[i], d)], [P(out[i], d), P(out[j], d), P(out[j], 0), P(out[i], 0)]); }
  return faces(q, mt);
};
const sheet = (pts, x, y, z, mt) => m.add(new ShapeGeometry(new Shape(pts.map((p) => new Vector2(...p)))).translate(x, y, z), mt);
const box4 = (w, h) => [[-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0]];
const grid = (w, h, cols, rows, x, y, z, t = 0.07) => { for (let i = 1; i < cols; i++) quad(t, h, x - w / 2 + (i * w) / cols, y, z, trim); for (let j = 1; j < rows; j++) quad(w, t, x, y + (j * h) / rows - t / 2, z, trim); };
/** Glazed opening with a raised white surround. */
const pane = (w, h, x, y, cols, rows, t = 0.22, glassMat = blue) => { quad(w, h, x, y, 0.05, glassMat); grid(w, h, cols, rows, x, y, 0.09); band(box4(w, h), t, 0.24, x, y, 0, trim, true); };
const hooded = (w, h, x, y, cols, rows) => { pane(w, h, x, y, cols, rows); bar(w + 1.0, 0.28, 0.55, x, y + h + 0.24, 0, trim, { under: true }); bar(w + 0.8, 0.24, 0.45, x, y - 0.5, 0, trim); };
const lancet = (w, spring, rise, x, y, cols, rows, t = 0.26, n = 5) => {
  const a = arch(w, spring, rise, "round", n);
  sheet(a, x, y, 0.05, blue); grid(w, spring, cols, rows, x, y, 0.09); quad(w, 0.08, x, y + spring, 0.09, trim);
  for (const s of cols > 2 ? [-1, 0, 1] : [0]) m.at(x, y + spring, 0.09, 0, () => faces([[[-0.04, 0, 0], [0.04, 0, 0], [s * w * 0.33 + 0.04, rise * (s ? 0.7 : 0.98), 0], [s * w * 0.33 - 0.04, rise * (s ? 0.7 : 0.98), 0]]], trim));
  band(a, t, 0.22, x, y, 0, trim); bar(w + t * 2 + 0.3, 0.22, 0.34, x, y - 0.22, 0, trim);
};
const roundWindow = (r, x, y, z = 0) => { const c = Array.from({ length: 16 }, (_, i) => [-r * cos((i * PI) / 8), r * sin((i * PI) / 8)]); sheet(c, x, y, z + 0.05, blue); band(c, 0.22, 0.2, x, y, z, trim, true); };
/** Small office window under a shallow curved hood. */
const office = (w, h, x, y, curved = true) => {
  quad(w, h, x, y, 0.05, blue); quad(0.12, h, x, y, 0.1, trim); quad(w, 0.12, x, y + h * 0.68, 0.1, trim); band(box4(w, h), 0.17, 0.2, x, y, 0, trim, true); bar(w + 0.7, 0.16, 0.3, x, y - 0.32, 0, trim);
  if (curved) band([-1, -0.5, 0, 0.5, 1].map((t) => [t * (w / 2 + 0.55), h + 0.5 + 0.3 * (1 - t * t)]), 0.2, 0.26, x, y, 0, trim);
};
const pair = (x, y, h, z = 0, cap = true) => { for (const s of [-1, 1]) bar(0.34, h, 0.3, x + s * 0.27, y, z, trim, { top: false }); if (cap) bar(1.05, 0.5, 0.44, x, y + h - 0.5, z, trim, { top: false, under: true }); };
const shaft = (r, h, x, y, z, seg = 8, cap = true) => { m.cyl(r, r * 0.86, h, x, y, z, trim, seg + 1, true); if (cap) { m.turn([[r * 0.9, 0], [r * 1.05, 0.12], [r * 0.95, 0.2], [r * 1.65, 0.75]], trim, { seg: 9, x, y: y + h - 0.95, z }); bar(r * 3.4, 0.2, r * 3.4, x, y + h - 0.2, z - r * 1.7, trim, { under: true }); bar(r * 2.7, 0.45, r * 2.7, x, y, z - r * 1.35, trim); } };
const rail = (l, x, y, z, h = 1.05, step = 0.52) => { const n = Math.max(1, Math.round(l / step)); bar(l, 0.16, 0.3, x, y + h - 0.16, z - 0.15, trim, { sides: false, under: true }); bar(l, 0.14, 0.26, x, y, z - 0.13, trim, { sides: false }); m.row(n, l / n, (u) => faces([[[u + x - 0.1, y + 0.14, z + 0.05], [u + x + 0.1, y + 0.14, z + 0.05], [u + x + 0.07, y + h - 0.16, z + 0.05], [u + x - 0.07, y + h - 0.16, z + 0.05]], [[u + x + 0.1, y + 0.14, z + 0.05], [u + x + 0.1, y + 0.14, z - 0.1], [u + x + 0.07, y + h - 0.16, z - 0.1], [u + x + 0.07, y + h - 0.16, z + 0.05]], [[u + x - 0.1, y + 0.14, z - 0.1], [u + x - 0.1, y + 0.14, z + 0.05], [u + x - 0.07, y + h - 0.16, z + 0.05], [u + x - 0.07, y + h - 0.16, z - 0.1]]], trim)); };

/* ---- Domes: closed, with raised ribs and a band of leaves ---- */
const ribbed = (r, h, y, { seg = 28, ribs = 8, leaves = 20, tip = 2.4 } = {}) => {
  const n = 9, at = (t) => [r * cos(t * PI * 0.5) ** 0.86 * (1 + 0.035 * sin(Math.min(1, t * 2.4) * PI)), y + r * 0.13 + h * (0.93 * sin(t * PI * 0.5) + 0.07 * t ** 5)], line = Array.from({ length: n + 1 }, (_, i) => at((i / n) * 0.985));
  m.turn([[r * 1.0, y - 0.05], [r * 1.09, y + r * 0.02], [r * 1.09, y + r * 0.06], [r * 0.99, y + r * 0.1], ...line], white, { seg });
  m.ring(ribs, () => { const w = r * 0.035, q = []; for (let i = 0; i < n; i++) { const [a, b] = line[i], [c, d] = line[i + 1], k = i > n - 3 ? 0.55 : 1, o = 0.03 * r; q.push([[-w * k, b, a + o], [w * k, b, a + o], [w * k, d, c + o], [-w * k, d, c + o]], [[w * k, b, a + o], [w * k, b, a - 0.05], [w * k, d, c - 0.05], [w * k, d, c + o]], [[-w * k, b, a - 0.05], [-w * k, b, a + o], [-w * k, d, c + o], [-w * k, d, c - 0.05]]); } faces(q, trim); }, PI / ribs);
  const w = ((2 * PI * r) / leaves) * 0.9, k = r * 0.17, [r1, y1] = at(0.13);
  m.ring(leaves, () => m.at(0, y1, r1 + r * 0.03, 0, () => faces([[[-w / 2, -k * 0.7, 0.02], [w / 2, -k * 0.7, 0.02], [w / 2, 0, 0], [-w / 2, 0, 0]], [[-w / 2, 0, 0], [w / 2, 0, 0], [w * 0.2, k * 0.65, -0.02], [-w * 0.2, k * 0.65, -0.02]], [[-w * 0.2, k * 0.65, -0.02], [w * 0.2, k * 0.65, -0.02], [0, k, -0.04], [0, k, -0.04]]], trim)));
  if (tip) m.turn([[0.3, -0.25], [0.55, 0.05], [0.2, 0.3], [0.42, 0.55], [0.42, 0.7], [0.12, 0.95], [0.26, 1.15], [0.08, 1.4], [0.01, 2.2]].map(([a, b]) => [a * tip * 0.42, b * tip * 0.45]), grey, { seg: 8, y: line.at(-1)[1] });
};
/** Lion capital of the national emblem: bell, drum and four lions back to back. */
const emblem = (y) => {
  m.turn([[1.5, -0.35], [1.62, 0], [1.05, 0.25], [1.0, 0.5]], bronze, { seg: 20, y });
  m.at(0, y, 0, 0, () => m.sculpt((x, h, z) => {
    let d = sd.join(sd.box(x, h, z, 0, 0.62, 0, 1.12, 0.16, 1.12, 0.2), sd.limb(x, h, z, [0, 0.5, 0], [0, 3.0, 0], 0.62, 0.5), 0.15);
    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 2, u = x * cos(a) - z * sin(a), v = x * sin(a) + z * cos(a);
      let l = sd.join(sd.egg(u, h, v, 0, 1.95, 0.62, 0.52, 0.95, 0.5), sd.egg(u, h, v, 0, 3.05, 0.72, 0.58, 0.62, 0.52), 0.25);
      l = sd.join(l, sd.egg(u, h, v, 0, 2.95, 1.2, 0.3, 0.3, 0.34), 0.12);
      for (const s of [-1, 1]) { l = sd.join(l, sd.limb(u, h, v, [s * 0.34, 0.82, 1.0], [s * 0.36, 2.1, 0.86], 0.19, 0.2), 0.08); l = sd.join(l, sd.ball(u, h, v, s * 0.36, 3.52, 0.78, 0.15), 0.08); l = sd.join(l, sd.egg(u, h, v, s * 0.34, 0.86, 1.16, 0.17, 0.12, 0.24), 0.06); }
      d = sd.join(d, l, 0.12);
    }
    return d;
  }, [-1.75, 0.3, -1.75], [1.75, 3.95, 1.75], 0.13, bronze));
};

/* ---- Plan ---- */
const Q = [[48.4, -20.2], [49.4, -20.2], [49.4, -27.8], [46.9, -27.8], [46.9, -44.8], [50, -48.3], [50, -52.9], [46.9, -56.4], [46.9, -81.4], [50, -84.9], [50, -90], [43.7, -96.3], [39.2, -96.3], [35.7, -93.1], [16.8, -93.1], [13.7, -96.2], [9.1, -96.2], [6, -93.1]];
const KIND = ["step", "stair", "step", "wing", "chamfer", "tower", "chamfer", "wing", "chamfer", "tower", "blank", "tower", "chamfer", "wing", "chamfer", "tower", "chamfer"];
const mirror = (l, sx, sz) => l.map(([x, z]) => [x * sx, z * sz]), back = (l) => [...l].reverse();
const OUT = [...Q, ...back(mirror(Q, -1, 1)), ...mirror(Q, -1, -1), ...back(mirror(Q, 1, -1))], kinds = [...KIND, "end", ...back(KIND), "centre", ...KIND, "end", ...back(KIND), "centre"];
const QI = [[26.3, -27.8], [28.6, -27.8], [28.6, -74.6]], IN = back([...QI, ...back(mirror(QI, -1, 1)), ...mirror(QI, -1, -1), ...back(mirror(QI, 1, -1))]);

/* ---- Outer walls ---- */
const wing = (l) => {
  const n = Math.max(3, Math.round(l / 3.6)), b = l / n;
  m.row(n, b, (x, i) => {
    lancet(1.75, 5.1, 0.95, x, 6.25, 3, 6);
    if (i % 2 === (n === 3 ? 1 : 0)) m.at(x, 1.1, 0.35, 0, () => { const a = arch(1.5, 2.1, 0.7, "round", 4); sheet(a, 0, 0, 0.04, shade); grid(1.5, 2.1, 5, 6, 0, 0, 0.08); band(a, 0.22, 0.16, 0, 0, 0, redTrim); });
    for (const y of ROWS) { office(1.45, 1.85, x, y + 0.35); if (y > 16) bar(1.7, 0.95, 0.12, x, y - 1.15, 0, trim); }
    office(1.45, 1.9, x, TOP + 0.55, false);
  });
  m.row(n + 1, b, (x, i) => { const e = i && i < n ? x : x - Math.sign(x) * 0.6; pair(e, SILL + 0.1, CORNICE - SILL - 0.1); pair(e, TOP, EAVE - TOP, 0, false); shaft(0.36, ARCH - 6.1, e, 6.1, 0.34); bar(1.25, 0.8, 0.8, e, PLINTH, 0, trim); });
  bar(l, 0.55, 1.05, 0, CORNICE, 0, trim, { sides: false, under: true }); bar(l, 0.45, 0.6, 0, CORNICE + 0.55, 0, trim, { sides: false });
  rail(l - 0.6, 0, SILL, 0.75);
  slope(l);
};
/** Tiled lean-to between the top windows and the flat roof. */
const slope = (l, w = l) => { faces([[[-l / 2, EAVE, 1.0], [l / 2, EAVE, 1.0], [w / 2, ROOF, -2.4], [-w / 2, ROOF, -2.4]]], tile); bar(l, 0.3, 1.15, 0, EAVE - 0.3, 0, trim, { sides: false, under: true, top: false }); };
const towerFace = (l, big) => { const w = big ? 2.4 : 2.3; lancet(1.95, 5.2, 1.0, 0, 6.2, 3, 6); bar(2.9, 3.0, 0.1, 0, 30.2, 0, trim); pane(1.8, 1.7, 0, 15.9, 2, 2); hooded(w, 5.0, 0, 22.8, 4, 8); roundWindow(0.95, 0, 34.7); if (l > 4) for (const s of [-1, 1]) shaft(0.34, ARCH - 6.1, s * 1.75, 6.1, 0.3); };
const stairFace = () => { lancet(2.5, 5.0, 1.3, 0, 6.2, 4, 6, 0.34); pane(2.0, 2.0, 0, 16, 2, 2); hooded(2.4, 6.4, 0, 21.4, 4, 10); roundWindow(1.0, 0, 33.2); pane(2.4, 4.1, 0, 36.2, 4, 5); };
m.at(2.6, 0, 0.2, 0, () => {
  sweep(OUT, [[0.55, 0], [0.55, 0.5], [0.35, 0.65], [0.35, PLINTH - 0.5], [0.6, PLINTH - 0.35], [0.6, PLINTH - 0.05], [0, PLINTH]], red);
  sweep(OUT, [[0, PLINTH], [0, 37.1]], white, (i) => kinds[i] === "centre");
  sweep(OUT, [[0, ARCH - 0.1], [0.35, ARCH + 0.1], [0.35, ARCH + 0.75], [0.7, ARCH + 0.95], [0.95, ARCH + 1.45], [0.95, SILL], [0, SILL + 0.02]], trim, (i) => kinds[i] === "centre");
  OUT.forEach((p, i) => along(p, OUT[(i + 1) % OUT.length], (l) => { const k = kinds[i]; if (k === "wing" || k === "end") wing(l); else if (k === "tower") towerFace(l, i % 2); else if (k === "stair") stairFace(); }));
  // Flat roof, open over the courtyard.
  flat(inset(OUT, 2.4), [back(inset(IN, 2.4))], ROOF, roof);
  // Eight-sided towers: flared cornice on corbels, terrace and dome.
  const turret = (ring, x, z, r, h) => {
    sweep(ring, [[0, 36], [0, 39.4], [0.35, 39.55], [0.45, 40.0], [1.25, 40.7], [1.25, 41.05], [-0.5, 41.1]], white); flat(ring, [], 41.08, white);
    ring.forEach((p, i) => along(p, ring[(i + 1) % ring.length], (l) => { const n = Math.max(2, Math.round(l / 0.95)); m.row(n, l / n, (u) => bar(0.3, 0.75, 0.75, u, 39.75, 0.1, trim, { top: false, under: true })); }));
    m.at(x, 0, z, 0, () => { m.turn([[r * 1.12, 41.05], [r * 1.12, 41.35], [r, 41.4]], trim, { seg: 28 }); ribbed(r, h, 41.4); });
  };
  const eight = [[5.5, -2.3], [5.5, 2.3], [2.3, 5.5], [-2.3, 5.5], [-5.5, 2.3], [-5.5, -2.3], [-2.3, -5.5], [2.3, -5.5]].reverse();
  const corner = [[50, -84.9], [50, -90], [43.7, -96.3], [39.2, -96.3], [35.7, -93.1], [35.7, -84.9], [39, -81.4], [46.9, -81.4]];
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    turret(a * b > 0 ? mirror(corner, a, b) : back(mirror(corner, a, b)), a * 43, b * -88.6, 4.35, 4.7);
    turret(eight.map(([x, z]) => [x + a * 44.5, z + b * 50.6]), a * 44.5, b * 50.6, 4.0, 4.4);
    // Wide dome on a low pavilion behind the parapet.
    m.at(a * 38.6, 0, b * 69, 0, () => { const s = rect(-6.6, -6.6, 6.6, 6.6); sweep(s, [[0, ROOF - 0.4], [0, 40.7], [0.4, 40.8], [1.5, 41.5], [1.5, 41.75], [0.2, 42.1], [-1.2, 42.3]], white); flat(s, [], 42.05, white); for (let k = 0; k < 4; k++) m.at(0, 0, 0, (k * PI) / 2, () => m.row(6, 1.9, (u) => bar(0.9, 0.7, 0.05, u, 39.6, 6.6, shade, { top: false, sides: false }))); ribbed(5.3, 5.4, 42.1, { seg: 32, leaves: 24, tip: 2.7 }); });
  }
  for (const s of [-1, 1]) for (const x of [-11.4, 11.4]) turret(eight.map(([p, q]) => [p + x, q + s * 90.7]), x, s * 90.7, 4.0, 4.4);
  yard(); heart(1); heart(-1); entrance(); grounds();
});

/* ---- Courtyard: open verandas between plain window bays ---- */
function solid(w, x) {
  m.at(x, 0, 0, 0, () => {
    quad(w, EAVE - PLINTH, 0, PLINTH, 0, white);
    for (const s of [-1, 1]) m.at(0, 0, 0, 0, () => faces([s > 0 ? [[w / 2, PLINTH, 0], [w / 2, PLINTH, -2.6], [w / 2, EAVE, -2.6], [w / 2, EAVE, 0]] : [[-w / 2, PLINTH, -2.6], [-w / 2, PLINTH, 0], [-w / 2, EAVE, 0], [-w / 2, EAVE, -2.6]]], white));
    lancet(1.7, 5.0, 0.95, 0, 6.2, 3, 6); pane(1.5, 1.5, 0, 16, 2, 2); hooded(1.6, 4.9, 0, 21.4, 3, 8); pane(1.5, 1.4, 0, 33.9, 2, 2);
    bar(w, 0.45, 0.5, 0, ARCH + 0.9, 0, trim); bar(w, 0.4, 0.45, 0, CORNICE, 0, trim);
  });
}
function veranda(n, b, x, { floors = [PLINTH, 9.35, SILL - 0.1, 19.5, 23.85, 28.2, TOP], top = EAVE, columns = true, z = 0 } = {}) {
  const w = n * b;
  m.at(x, 0, z, 0, () => {
    quad(w, top - PLINTH, 0, PLINTH, -2.6, inner);
    floors.forEach((y, f) => {
      const next = floors[f + 1] ?? top;
      if (f) { faces([[[-w / 2, y - 0.75, -2.6], [w / 2, y - 0.75, -2.6], [w / 2, y - 0.75, 0], [-w / 2, y - 0.75, 0]], [[-w / 2, y, 0], [w / 2, y, 0], [w / 2, y, -2.6], [-w / 2, y, -2.6]]], inner); quad(w, 0.8, 0, y - 0.75, 0, white); } else faces([[[-w / 2, y, 0], [w / 2, y, 0], [w / 2, y, -2.6], [-w / 2, y, -2.6]]], inner);
      m.row(n, b, (u, i) => { quad(i % 2 ? 1.0 : 1.7, next - y - 1.9, u, y + (i % 2 ? 0.02 : 0.8), -2.54, i % 2 ? door : shade); rail(b - 0.7, u, y, 0.02, 1.0, 0.56); });
    });
    bar(w, 0.6, 0.35, 0, top - 0.6, -0.2, trim, { sides: false, under: true });
    if (columns) m.row(n + 1, b, (u, i) => { const e = i && i < n ? u : u - Math.sign(u) * 0.3; for (const [y0, y1] of [[PLINTH, ARCH + 0.9], [SILL - 0.1, CORNICE], [TOP, top - 0.55]]) shaft(0.33, y1 - y0, e, y0, 0.05); });
    if (columns) for (const y of [ARCH + 0.9, CORNICE]) bar(w, 0.45, 0.62, 0, y, 0, trim, { sides: false, under: true });
  });
}
function yard() {
  sweep(IN, [[0.2, 0], [0.2, PLINTH - 0.4], [0.4, PLINTH - 0.3], [0.4, PLINTH - 0.05], [0, PLINTH]], red);
  IN.forEach((p, i) => along(p, IN[(i + 1) % IN.length], (l) => {
    if (l < 4) return void quad(l, 39, 0, PLINTH, 0, white);
    if (l > 50 && l < 56) return; // The centre blocks have their own courtyard fronts.
    const g = l > 50 ? [4, 3.55] : [3, 3.72], w = g[0] * g[1], pier = 3.4, k = Math.round(l / (w + pier));
    const step = (l - (l > 50 ? pier : 0)) / k;
    for (let j = 0; j < k; j++) { const c = -l / 2 + (l > 50 ? pier / 2 : 0) + (j + 0.5) * step; veranda(g[0], (step - pier) / g[0], c, {}); if (l > 50 || j < k - 1) solid(pier, c + step / 2); }
    if (l > 50) solid(pier, -l / 2 + pier / 2);
    slope(l, l - 5);
    m.row(k * 2, step / 2, (u) => m.at(u, 1.2, 0.2, 0, () => { const a = arch(1.4, 2.0, 0.7, "round", 4); sheet(a, 0, 0, 0.04, shade); grid(1.4, 2.0, 5, 6, 0, 0, 0.08); band(a, 0.2, 0.14, 0, 0, 0, redTrim); }));
  }));
  // Drive, footpath and lawn as mapped.
  flat(rect(-25.6, -74, 28, 74), [], 0.08, asphalt); flat(rect(-20, -67.6, 23.4, 66), [], 0.16, pave); flat([[-15, 60], [-12, 62.2], [15.6, 62.2], [18.4, 59], [18.4, -60.8], [15.6, -64.2], [-12, -64.2], [-15, -61]], [], 0.26, lawn);
}

/* ---- Centre blocks: local +Z faces out to the street ---- */
function heart(s) {
  m.at(0, 0, 0, (s * PI) / 2, () => {
    const F = 48.4, B = 29.3, C = (F + B) / 2;
    // Lower street front: nine bays, three rows, a frieze, two rows, a frieze.
    m.at(0, 0, F, 0, () => {
      quad(40.4, 38.8 - PLINTH, 0, PLINTH, 0, beige);
      m.row(9, 4.07, (x) => { for (const y of [...ROWS.slice(0, 3), 29.3, 33.4]) { office(1.5, 1.85, x, y + 0.3); } });
      m.row(10, 4.07, (x, i) => { const e = i && i < 9 ? x : x + Math.sign(x) * 0.9; for (const [y, h] of [[SILL, 12.6], [28.9, 7.9]]) { pair(e, y, h); if (i === 0 || i === 9) bar(1.5, h, 0.12, x - Math.sign(x) * 0.1, y, 0, trim, { top: false }); } });
      for (const y of [27.8, 36.8]) { bar(40.4, 0.28, 0.75, 0, y, 0, trim, { under: true }); bar(40.4, 0.75, 0.4, 0, y + 0.28, 0, beige, { top: false }); bar(40.4, 0.3, 0.95, 0, y + 1.0, 0, trim, { under: true }); m.row(10, 4.07, (x) => m.at(x, y + 0.65, 0.4, 0, () => sheet(Array.from({ length: 10 }, (_, k) => [0.42 * cos((k * PI) / 5), 0.42 * sin((k * PI) / 5)]), 0, 0, 0.05, trim))); }
      bar(40.4, SILL - ARCH, 0.6, 0, ARCH, 0, trim);
      if (s < 0) m.row(9, 4.07, (x) => lancet(1.75, 5.1, 0.95, x, 6.25, 3, 6));
    });
    // Stair towers run through the block and end in a dome at each side.
    for (const t of [-1, 1]) {
      const x = t * 24, R = (z0, z1) => rect(x - 3.8, z0, x + 3.8, z1);
      sweep(R(26.3, 49.4), [[0, 36.4], [0, 43.3]], white); flat(R(26.3, 49.4), [], 43.3, roof);
      faces([[[t * 20.2, PLINTH, t > 0 ? 48.4 : 49.4], [t * 20.2, PLINTH, t > 0 ? 49.4 : 48.4], [t * 20.2, 38, t > 0 ? 49.4 : 48.4], [t * 20.2, 38, t > 0 ? 48.4 : 49.4]]], white);
      for (const [z0, z1, z] of [[41.6, 49.4, 45.5], [26.3, 34.1, 30.2]]) { const r = R(z0, z1); sweep(r, [[0, 43.1], [0, 44.3], [0.3, 44.4], [0.4, 44.7], [0.85, 45.1], [0.85, 45.35], [-0.4, 45.4]], white); flat(r, [], 45.38, white); r.forEach((p, i) => along(p, r[(i + 1) % 4], (l) => m.row(9, l / 9, (u) => bar(0.24, 0.45, 0.45, u, 44.6, 0.05, trim, { top: false, under: true })))); m.at(x, 0, z, 0, () => ribbed(3.35, 3.4, 45.4, { seg: 24, leaves: 16, tip: 2.2 })); }
    }
    // Courtyard front.
    m.at(0, 0, 26.3, PI, () => {
      for (const t of [-1, 1]) {
        faces([[[t * 19.8 - 8, PLINTH, 0], [t * 19.8 + 8, PLINTH, 0], [t * 19.8 + 8, 38.8, 0], [t * 19.8 - 8, 38.8, 0]]], white); quad(7.6, 6, t * 24, 38.8, 0.02, white);
        faces([t > 0 ? [[11.8, PLINTH, -3], [11.8, PLINTH, 0], [11.8, 36.4, 0], [11.8, 36.4, -3]] : [[-11.8, PLINTH, 0], [-11.8, PLINTH, -3], [-11.8, 36.4, -3], [-11.8, 36.4, 0]]], white);
        lancet(1.9, 5.2, 1.1, t * 22.9, 6.1, 3, 6); lancet(1.9, 5.2, 1.1, t * 15, 6.1, 3, 6); pane(1.7, 1.7, t * 22.9, 15.6, 2, 2); hooded(2.2, 5.6, t * 22.9, 21, 4, 8); pane(2.3, 3.6, t * 22.9, 36, 4, 5);
        for (let f = 0; f < 5; f++) pane(1.7, 1.6, t * 15, 15.6 + f * 4.35, 1, 1);
      }
      bar(24, 0.3, 0.45, 0, 36.1, -0.05, trim, { under: true }); quad(24, 2.4, 0, 36.4, 0, white); m.row(5, 3.7, (x) => pane(1.0, 1.0, x, 36.9, 1, 1)); faces([[[-11.8, 36.4, -3], [11.8, 36.4, -3], [11.8, 36.4, 0], [-11.8, 36.4, 0]]], inner);
      faces([[[-20.2, 38.8, 0], [20.2, 38.8, 0], [20.2, 38.8, -3.1], [-20.2, 38.8, -3.1]]], roof); for (const t of [-1, 1]) m.row(2, 4, (x) => rail(3, t * 16 + x, 38.8, -0.2)); bar(24, 1.1, 0.3, 0, 38.8, -0.3, white);
      veranda(7, 3.37, 0, { floors: [PLINTH, 9.35, SILL + 0.2, 19.5, 23.85, 28.2, 32.55], top: 36.4, columns: false, z: -0.6 });
      m.row(6, 3.8, (x) => { for (const e of [-0.42, 0.42]) shaft(0.3, 21, x + e, SILL + 0.2, -0.2); }); bar(23.6, 0.7, 1.1, 0, SILL - 0.6, -0.6, trim, { under: true });
      if (s > 0) {
        // Glazed hall over the drive.
        m.at(0, 0, 0, 0, () => { bar(22, 0.9, 5.4, 0, 5.4, -0.4, white, { under: true }); bar(21, 6.2, 4.9, 0, 6.3, -0.4, clear, { top: false }); m.row(8, 3, (x) => bar(0.14, 6.2, 0.1, x, 6.3, 4.5, trim, { top: false })); bar(22.4, 1.2, 5.6, 0, 12.5, -0.4, white, { under: true }); bar(21, 0.35, 0.5, 0, 13.7, 4.4, shrub); });
        quad(14, 4.2, 4.6, 0, 0.26, shade);
      } else { m.row(4, 7.6, (x) => shaft(0.42, 9.3, x, PLINTH, -0.2)); quad(6.6, 4.4, 8, 0, 0.26, door); }
    });
    // Tall upper storey on all four sides.
    const block = rect(-20.2, B, 20.2, F);
    sweep(block, [[0, 38.8], [0, 53.9]], beige);
    sweep(block, [[0, 53.0], [0.35, 53.1], [0.35, 53.6], [0.8, 53.9], [1.15, 54.3], [1.15, 54.7], [0, 55.0]], trim); flat(block, [], 54.95, roof);
    const face = (w, z, wide) => m.at(0, 0, 0, 0, () => {
      const H = 38.8, windows = (x) => { for (const y of [41.2, 47.6]) { pane(1.35, 4.0, x, y, 2, 6, 0.3); bar(2.5, 0.2, 0.35, x, y + 4.3, z, trim); bar(2.5, 0.25, 0.35, x, y - 0.55, z, trim); } };
      m.at(0, 0, z, 0, () => {
        if (!wide) { for (const x of [-5.6, 0, 5.6]) m.at(0, 0, 0, 0, () => { for (const y of [41.2, 47.6]) pane(1.35, 4.0, x, y, 2, 6, 0.3); }); for (const x of [-w / 2 + 0.7, -2.8, 2.8, w / 2 - 0.7]) pair(x, H, 14.3); return; }
        for (const t of [-1, 1]) {
          for (const x of [12.5, 16.7]) for (const y of [41.2, 47.6]) { pane(1.35, 4.0, t * x, y, 2, 6, 0.3); bar(2.5, 0.2, 0.35, t * x, y + 4.3, 0, trim); }
          for (const x of [10.4, 14.6, 19.3]) pair(t * x, H, 14.3);
          for (const y of [40.2, 43.6, 47.0, 50.4]) { quad(1.5, 1.5, t * 8.2, y, 0.05, shade); band(box4(1.5, 1.5), 0.2, 0.2, t * 8.2, y, 0, trim, true); m.at(t * 8.2, y + 0.75, 0.1, 0, () => { for (let k = 0; k < 4; k++) { const a = (k * PI) / 4, c = 0.09, r = k % 2 ? 1.0 : 0.75; faces([[[-r * cos(a) + c * sin(a), -r * sin(a) - c * cos(a), 0], [r * cos(a) + c * sin(a), r * sin(a) - c * cos(a), 0], [r * cos(a) - c * sin(a), r * sin(a) + c * cos(a), 0], [-r * cos(a) - c * sin(a), -r * sin(a) + c * cos(a), 0]]], trim); } }); }
          roundWindow(0.55, t * 4.6, 52.3, 0.3);
        }
        quad(12.2, 14.7, 0, H, 0.12, white);
        const a = arch(9.4, 9.4, 4.7, "round", 9); sheet(a, 0, H + 0.1, 0.2, blue); band(a, 0.42, 0.55, 0, H + 0.1, 0, trim);
        for (let i = 1; i < 8; i++) { const x = -4.7 + i * 1.175; quad(0.09, 9.4 + (i % 2 ? 0 : 4.7 * Math.sqrt(1 - (x / 4.7) ** 2)), x, H + 0.1, 0.26, trim); } for (let j = 1; j < 8; j++) quad(9.4, 0.08, 0, H + 0.1 + j * 1.34, 0.26, trim);
        m.at(0, H + 9.5, 0.28, 0, () => { for (const t of [-1, 1]) faces([[[-0.08, 0, 0], [0.08, 0, 0], [t * 3.3 + 0.08, 3.3, 0], [t * 3.3 - 0.08, 3.3, 0]]], trim); });
        bar(3.6, 0.35, 0.4, 0, 53.0, 0.1, trim); m.add(new ShapeGeometry(new Shape(Array.from({ length: 12 }, (_, k) => new Vector2(0.62 * cos((k * PI) / 6), 0.62 * sin((k * PI) / 6))))).translate(0, 53.55, 0.55), trim);
        rail(17.6, 0, 54.95, 0.4, 1.0);
      });
    });
    face(40.4, F, true); m.at(0, 0, C, PI, () => face(40.4, (F - B) / 2, true));
    for (const t of [-1, 1]) m.at(0, 0, C, (t * PI) / 2, () => face(19.1, 20.2, false));
    m.at(0, 0, C, 0, () => {
      // Corner pavilions.
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.at(a * 13.9, 0, b * 5.1, 0, () => {
        const r = rect(-4.4, -4.1, 4.4, 4.1); sweep(r, [[0, 54.9], [0, 59.6], [0.35, 59.7], [1.1, 60.5], [1.1, 60.75], [-0.6, 61.05]], white); flat(r, [], 60.95, white);
        r.forEach((p, i) => along(p, r[(i + 1) % 4], () => pane(2.1, 3.3, 0, 55.8, 3, 4)));
        ribbed(3.4, 4.1, 61.0, { seg: 24, leaves: 16, tip: 2.1 });
      });
      // Drum: tall windows between paired columns, a wide cornice, small lunettes, then the great dome.
      m.turn([[8.4, 54.9], [8.4, 61.0], [8.7, 61.1], [8.75, 61.6], [9.5, 62.0], [9.85, 62.6], [9.85, 63.5], [9.0, 64.0], [8.7, 64.1], [8.7, 66.0], [9.15, 66.2], [9.2, 66.6], [8.95, 66.8], [8.9, 69.0], [8.5, 69.2]], white, { seg: 48 });
      m.ring(8, () => { m.at(0, 0, 8.35, 0, () => { lancet(3.3, 4.2, 1.2, 0, 55.5, 4, 5, 0.25); }); m.at(0, 0, 8.55, 0, () => { const a = arch(1.6, 0.1, 0.75, "round", 5); sheet(a, 0, 64.9, 0.24, blue); band(a, 0.2, 0.4, 0, 64.9, 0, trim); }); }, 0);
      m.ring(8, () => { for (const x of [-0.5, 0.5]) shaft(0.27, 6.1, x, 55.0, 8.75); bar(2.0, 1.4, 0.35, 0, 64.5, 8.6, trim); bar(1.2, 2.2, 0.3, 0, 66.7, 8.8, trim); }, PI / 8);
      m.ring(40, () => bar(0.5, 0.75, 0.4, 0, 67.0, 8.8, trim, { under: true }));
      // The leaf crown that stands round the foot of the dome.
      const w = ((2 * PI * 8.9) / 40) * 0.92; m.ring(40, () => m.at(0, 68.3, 8.97, 0, () => faces([[[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 0.9, -0.02], [-w / 2, 0.9, -0.02]], [[-w / 2, 0.9, -0.02], [w / 2, 0.9, -0.02], [w * 0.16, 1.6, -0.12], [-w * 0.16, 1.6, -0.12]]], trim)));
      const n = 12, at = (t) => [8.55 * cos(t * PI * 0.5) ** 0.84, 69.0 + 9.75 * (0.95 * sin(t * PI * 0.5) + 0.05 * t ** 4)], line = Array.from({ length: n + 1 }, (_, i) => at((i / n) * 0.95));
      m.turn(line, white, { seg: 48 });
      m.ring(16, () => { const q = []; for (let i = 0; i < n; i++) { const [a, b] = line[i], [c, d] = line[i + 1], k = 0.2 * (1 - i / n) + 0.05, l = 0.2 * (1 - (i + 1) / n) + 0.05; q.push([[-k, b, a + 0.14], [k, b, a + 0.14], [l, d, c + 0.14], [-l, d, c + 0.14]], [[k, b, a + 0.14], [k, b, a - 0.05], [l, d, c - 0.05], [l, d, c + 0.14]], [[-k, b, a - 0.05], [-k, b, a + 0.14], [-l, d, c + 0.14], [-l, d, c - 0.05]]); } faces(q, trim); });
      m.at(0, 78.5, 0, 0, () => emblem(0), 1.12);
    });
  });
}

/* ---- East porch, steps and doors; smaller porch at the north end ---- */
function canopy(w, d, y, z, front, k = 1) {
  // Bell-cast edge: flat soffit, upright fascia, then a hollow curve up to the flat roof.
  const r = rect(-w / 2, z, w / 2, z + d);
  faces([[[-w / 2, y, z], [w / 2, y, z], [w / 2, y, z + d], [-w / 2, y, z + d]]], trim);
  sweep(r, [[0, y], [0, y + 0.35], [0.35, y + 0.4], [0.35, y + 1.5], [0.7, y + 1.6], [0.7, y + 1.9], [-0.2, y + 1.9 + 0.4 * k], [-0.9, y + 1.9 + 1.1 * k], [-1.3, y + 1.9 + 2 * k]], white, (i) => i === 2);
  flat(inset(r, 1.25), [], y + 1.85 + 2 * k, roof);
  if (front) {
    const p = Array.from({ length: 13 }, (_, i) => { const t = i / 6 - 1; return [t * 7.2, 3.1 * (0.5 + 0.5 * cos(t * PI)) ** 0.8]; });
    m.panel([[-7.2, -0.4], [7.2, -0.4], ...[...p].reverse()], [], 0.9, 0, y + 2.3, z + d - 0.75, white); band(p, 0.3, 1.05, 0, y + 2.3, z + d - 0.7, trim);
    for (const [q, k, mt] of [[1.15, 0.02, trim], [0.95, 0.06, gold]]) m.at(0, y + 3.7, z + d + 0.15 + k, 0, () => sheet(Array.from({ length: 24 }, (_, i) => [q * cos((i * PI) / 12), q * sin((i * PI) / 12)]), 0, 0, 0, mt));
    m.row(15, 1.7, (x) => abs(x) < 13 && bar(0.9, 0.55, 0.06, x, y + 0.75, z + d + 0.35, gold));
  }
}
function entrance() {
  const pillar = (x, z, h) => { m.box(2.0, 1.1, 2.0, x, 0, z, trim); m.turn([[0.95, 1.1], [0.82, 1.45], [0.78, h - 1.0], [0.72, h - 0.9], [1.0, h - 0.35], [1.0, h]], trim, { flutes: 10, depth: 0.09, x, z }); };
  m.at(0, 0, 0, PI / 2, () => {
    canopy(39.4, 21.4, 11.9, 48.6, true);
    for (const t of [-1, 1]) for (const x of [12.3, 15.4]) for (const z of [57.8, 67.6]) pillar(t * x, z, 11.9);
    // Flagstaff over the crest of the porch.
    m.cyl(0.09, 0.05, 6.4, 0, 15.7, 67.5, grey, 8); for (const [i, mt] of [[0, flagGreen], [1, trim], [2, flagOrange]]) m.box(1.9, 0.42, 0.03, 0.98, 20.7 + i * 0.42, 67.5, mt);
    m.at(0, 0, 48.4, 0, () => {
      for (const t of [-1, 1]) { bar(8.3, PLINTH, 7.4, t * 9.0, 0, 0, red); rail(8.3, t * 9, PLINTH, 7.2); m.at(t * 13.15, 0, 3.7, (t * PI) / 2, () => rail(7.4, 0, PLINTH, -0.2)); pane(2.6, 4.0, t * 8.6, 6.6, 3, 4, 0.3); m.at(t * 4.85, 0, 7.2, 0, () => { for (let k = 0; k < 8; k++) bar(0.35, 1.2, 1.05, 0, (PLINTH * (8 - k)) / 8 - 0.7, k * 1.05, trim); }); }
      bar(9.7, PLINTH, 7.4, 0, 0, 0, pave); for (let k = 0; k < 14; k++) bar(9.4, (PLINTH * (14 - k)) / 15, 0.62, 0, 0, 7.4 + k * 0.6, k % 2 ? pave : redTrim, { sides: false });
      quad(9.6, 5.2, 0, PLINTH, 0.08, door); m.row(4, 2.3, (x) => { for (const y of [6.2, 8.2]) sheet(Array.from({ length: 12 }, (_, i) => [0.55 * cos((i * PI) / 6), 0.55 * sin((i * PI) / 6)]), x, y + 0.6, 0.14, gold); band(box4(2.0, 4.6), 0.1, 0.12, x, PLINTH + 0.1, 0.06, gold, true); }); band(box4(9.6, 5.2), 0.5, 0.4, 0, PLINTH, 0, trim);
    });
  });
  // The same porch stands before both ends of the block, seen from the air on the south side.
  for (const t of [0, PI]) m.at(0, 0, 0, t, () => { canopy(16.8, 14.6, 8.6, 93.4, false, 0.35); for (const x of [-7.2, 7.2]) for (const z of [96, 106.6]) { m.box(1.4, 0.9, 1.4, x, 0, z, trim); m.turn([[0.6, 0.9], [0.55, 7.6], [0.5, 7.7], [0.75, 8.2], [0.75, 8.6]], trim, { flutes: 8, depth: 0.08, x, z }); } flat(rect(-8, 93.4, 8, 108), [], 0.12, pave); quad(4.6, 4.6, 0, 0, 93.62, door); });
  // Porch of the western front, seen beside the block in the aerial photographs of 2023.
  m.at(0, 0, -3, -PI / 2, () => { canopy(28, 8.4, 7.4, 48.4, false, 0.35); for (const x of [-12.6, -4.4, 4.4, 12.6]) { m.box(1.3, 0.9, 1.3, x, 0, 55, trim); m.turn([[0.55, 0.9], [0.5, 6.4], [0.46, 6.5], [0.7, 7], [0.7, 7.4]], trim, { flutes: 8, depth: 0.08, x, z: 55 }); } flat(rect(-13.8, 48.4, 13.8, 56.2), [], 0.12, pave); for (const x of [-8.4, 0, 8.4]) quad(4, 4.2, x, 0, 48.62, door); });
}
/* ---- Forecourt inside the levelled ground: drive and the two red stone fountains ---- */
function grounds() {
  flat(rect(50, -20, 71.5, 20), [], 0.12, pave);
  for (const [x, z] of [[94.9, 49], [93.5, -52.2]]) m.at(x, 0, z, 0, () => {
    m.turn([[8.1, 0], [8.1, 0.5], [7.75, 0.55], [7.45, 1.2], [7.6, 1.3], [7.6, 1.55], [6.9, 1.6], [6.9, 1.1]], redTrim, { seg: 40 }); m.cyl(6.95, 6.95, 0.02, 0, 1.2, 0, water, 40);
    m.turn([[1.5, 1.2], [1.2, 1.6], [0.6, 1.9], [0.55, 2.3], [0.9, 2.7], [3.0, 3.35], [3.15, 3.65], [3.0, 3.7], [2.7, 3.5], [0.6, 3.4], [0.5, 4.4], [0.8, 4.8], [1.35, 5.3], [1.45, 5.55], [1.3, 5.55], [0.5, 5.4], [0.5, 5.8], [0.4, 6.1], [0.02, 9.3]], red, { seg: 24 });
    m.ring(14, () => m.cyl(0.16, 0.03, 0.9, 0, 1.2, 5.9, foam, 6, true));
  });
}
await m.finish({ edge: 6, reach: 7, rays: 24 });
