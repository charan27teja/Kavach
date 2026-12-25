// Qutb Shahi royal necropolis. Plans follow the mapped outlines; heights, arch counts and dome profiles were
// fitted to photographs from several sides. Heights in each block are metres above its own platform.
import * as T from "three";
import { Model, PI, arch, cos, dark, dome, hypot, mat, max, min, mix, seeded, sin, sqrt } from "./kit.mjs";
import { rosette } from "./deccan.mjs";

const cream = mat(0xdccdb0, "stucco", 0.35), white = mat(0xddd6c6, "stucco", 0.55), ochre = mat(0xc4a77e, "stucco", 0.9), lace = mat(0xb39d7c, "stucco", 0.5), grey = mat(0x8d8172, "stucco", 0.8),
  granite = mat(0xb59c86, "ashlar", 0.4), brown = mat(0xa98b70, "ashlar", 0.6), sooty = mat(0x8a7a69, "stucco", 0.9), rubble = mat(0x8f7660, "rubble", 0.6), pavement = mat(0xc3b5a1, "ashlar", 0.4), basalt = mat(0x3a3835, "smooth", 0, 0.55),
  floor = mat(0xaca296, "paving", 0.3), iron = mat(0x2f2c28, "smooth", 0, 0.5), plaster = mat(0xd8cbb2, "plaster", 0.7), tile = mat(0x4a7f9c, "smooth", 0, 0.35), turf = mat(0x7c8450, "grass", 0.2);
/** Shades from clean lime to algae black. A dome picks between them, so staining follows a pattern. */
const SHADES = 11, weather = (a, b) => Array.from({ length: SHADES }, (_, i) => mat(new T.Color(a).lerp(new T.Color(b), i / (SHADES - 1)), "stucco", 0.4));
const stained = weather(0xd2c3a4, 0x3f3a33), clean = weather(0xe0d2b4, 0xcdbd9c), pale = weather(0xc9c4b8, 0x8b867b), black = weather(0x6d6456, 0x2f2b26);

const value = (x, y, z) => {
  const [i, j, k] = [x, y, z].map(Math.floor), f = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t)), h = (a, b, c) => seeded((i + a) * 3.1 + (j + b) * 57.7 + (k + c) * 113.9);
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), f[0]), mix(h(0, 1, 0), h(1, 1, 0), f[0]), f[1]), mix(mix(h(0, 0, 1), h(1, 0, 1), f[0]), mix(h(0, 1, 1), h(1, 1, 1), f[0]), f[1]), f[2]);
};
const mottle = (x, y, z) => 0.62 * value(x, y, z) + 0.38 * value(x * 2.3 + 5, y * 2.3, z * 2.3);
const sides = (m, fn) => m.ring(4, fn);
const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Bulbous dome from its collar (r0 at y0) through its widest ring (R at yw) to the apex (ya). */
function bulb(m, { R, y0, r0 = R * 0.86, yw, ya, tip, shades = clean, stain = 0.5, seed = 1, ribs = 0, seg = 88 }) {
  const k = (yw - y0) / sqrt(1 - (r0 / R) ** 2);
  const radius = (y) => R * sqrt(max(0, 1 - (y < yw ? ((yw - y) / k) ** 2 : ((y - yw) / (ya - yw)) ** 2.12)));
  const rows = [...Array.from({ length: 8 }, (_, i) => mix(y0, yw, i / 8)), ...Array.from({ length: 23 }, (_, i) => yw + (ya - yw) * sin((i / 22.4) * PI * 0.5))];
  const n = ribs ? ribs * 4 : seg, pos = [], idx = [];
  for (const y of rows) for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * PI, r = max(R * 0.05, radius(y)), g = ribs ? 1 + 0.032 * (Math.abs(cos((a * ribs) / 2)) ** 0.7 - 0.7) * min(1, (r / R) * 2) : 1;
    pos.push(sin(a) * r * g, y, cos(a) * r * g);
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  let g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal;
  for (let j = 0; j < rows.length; j++) { const a = j * (n + 1), b = a + n, v = new T.Vector3().fromBufferAttribute(N, a).add(new T.Vector3().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  g = g.toNonIndexed();
  const lots = shades.map(() => ({ p: [], n: [] })), P = g.attributes.position.array, Q = g.attributes.normal.array;
  for (let i = 0; i < P.length; i += 9) {
    const x = (P[i] + P[i + 3] + P[i + 6]) / 3, y = (P[i + 1] + P[i + 4] + P[i + 7]) / 3, z = (P[i + 2] + P[i + 5] + P[i + 8]) / 3;
    const v = (mottle((x / R) * 1.7 + seed * 7, ((y - yw) / R) * 1.3, (z / R) * 1.7) - 0.5) * 1.5 + stain + 0.16 * max(0, (y - yw) / (ya - yw)), s = lots[max(0, min(SHADES - 1, Math.floor(v * SHADES)))];
    s.p.push(...P.slice(i, i + 9)); s.n.push(...Q.slice(i, i + 9));
  }
  lots.forEach((s, i) => s.p.length && m.add(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(s.p, 3)).setAttribute("normal", new T.Float32BufferAttribute(s.n, 3)), shades[i]));
  const c = R * 0.05;
  m.turn([[c * 3.4, -c * 0.5], [c * 3, c * 0.5], [c * 1.7, c * 0.7], [c * 1.5, c * 1.4]], shades[5], { seg: 20, y: ya - c * 0.45 });
  finial(m, ya + c * 0.6, tip - ya - c * 0.6, iron);
  return radius;
}
/** Stacked bulbs and a spike, slimmer than the shared finial. */
function finial(m, y, h, material) {
  const r = h * 0.075;
  m.turn([[r * 1.5, 0], [r * 1.15, h * 0.06], [r * 0.5, h * 0.1], [r * 1.2, h * 0.17], [r * 1.15, h * 0.22], [r * 0.45, h * 0.28], [r * 0.95, h * 0.34], [r * 0.9, h * 0.38], [r * 0.4, h * 0.44], [r * 0.72, h * 0.5], [r * 0.35, h * 0.57], [r * 0.5, h * 0.64], [r * 0.25, h * 0.72], [0.012, h]], material, { seg: 8, y });
}
/** Ring of folded leaves that hug the dome between two heights. */
function petals(m, radius, n, y0, y1, out, material, { flare = 0.5, turn = 0, wide = 0.94, niche = false } = {}) {
  const d = (PI / n) * wide, pos = [], shape = niche ? [[0, 1, 1], [0.35, 1, 1], [0.68, 0.98, 1], [0.86, 0.68, 1 + flare], [1, 0.02, 1 + flare]] : [[0, 1, 0.75], [0.3, 1, 1], [0.52, 0.94, 1], [0.76, 0.52, 1 + flare * 0.5], [1, 0.02, 1 + flare]];
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + 0.5) * 2 * PI) / n;
    const at = ([t, w, o], s) => { const y = mix(y0, y1, t), r = radius(y) + out * o * (s ? 0.35 : 1); return [sin(a + s * d * w) * r, y, cos(a + s * d * w) * r]; };
    for (let j = 0; j < 4; j++) for (const s of [0, 1]) { const A = at(shape[j], s - 1), B = at(shape[j], s), C = at(shape[j + 1], s - 1), D = at(shape[j + 1], s); pos.push(...A, ...B, ...C, ...C, ...B, ...D); }
  }
  const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  m.add(g, material);
}
/** One storey on four sides: arches cut through a wall, with moulded edges. */
function storey(m, { half, y = 0, h, n, aw, spring, rise, margin = 0.6, foot = 0, wall, back = wall, trim = lace, depth = 0.4, open = false, roundels = false, band = 0, deep = depth }) {
  const w = 2 * half, bay = (w - 2 * margin) / n;
  sides(m, () => {
    const holes = [], outline = arch(aw, spring, rise, "pointed", 8);
    m.row(n, bay, (u) => holes.push(outline.map(([a, b]) => [a + u, b + max(foot, 0.012)])));
    m.panel([[-half, 0], [half, 0], [half, h], [-half, h]], holes, depth, 0, y, half - depth, wall);
    if (!open) m.box(w - 2 * deep, h * 0.98, 0.06, 0, y, half - deep - 0.05, back);
    m.row(n, bay, (u) => {
      m.ribbon(arch(aw * 1.09, spring, rise * 1.08, "pointed", 7).map(([a, b]) => [a + u, b + foot]), aw * 0.07, 0.07, 0, y, half, trim);
      for (const s of [-1, 1]) {
        if (!open) m.box(aw * 0.13, spring * 0.09, 0.14, u + s * aw * 0.55, y + foot + spring * 0.86, half + 0.05, trim);
        if (roundels) rosette(m, aw * 0.12, u + s * aw * 0.36, y + foot + spring + rise * 0.98, half + 0.02, trim, 6);
      }
    });
    if (band) for (const s of [-1, 1]) m.box(band, h, 0.1, s * (half - band / 2), y, half + 0.02, trim);
  });
}
/** Sloping stone eave on brackets. */
function eave(m, half, y, out, material, { step = 1.6, drop = out * 0.28, thick = 0.16, bracket = 0.8 } = {}) {
  m.cornice(2 * half, 2 * half, [[0, -thick], [out, -drop - thick], [out + 0.03, -drop], [0, 0.1], [-0.3, 0.12]], material, 0, y);
  if (step) sides(m, () => m.corbels(2 * half - 0.5, step, bracket, out * 0.72, 0, y - bracket - drop * 0.45, half, material, 0.24));
}
/** Moulded string course. */
const course = (m, half, y, out, h, material) => m.cornice(2 * half, 2 * half, [[0, 0], [out * 0.5, h * 0.25], [out, h * 0.6], [out, h * 0.85], [0, h]], material, 0, y);
/** Blind arcade, pierced screen or plain wall below leaf battlements. */
function parapet(m, half, y, { kind = "gallery", h = 0.9, crest = 0.8, step = 0.85, wall = cream, back = grey, top = wall, posts = 0 }) {
  sides(m, () => {
    const w = 2 * half;
    if (kind === "gallery") { const n = Math.round(w / (h * 0.72)), b = w / n; m.arcade(n, b, h, 0.2, 0, y, half - 0.2, wall, { w: b * 0.62, spring: h * 0.42, rise: h * 0.3, foot: h * 0.14, back }); }
    else if (kind === "jali") { m.jali(w, h, 0, y, half - 0.12, wall, 0.42, 0.11, 0.12); if (posts) for (let i = 0; i <= posts; i++) m.box(0.42, h, 0.3, (i / posts - 0.5) * w, y, half - 0.12, wall); }
    else if (kind === "plain") m.box(w, h, 0.4, 0, y, half - 0.2, wall);
    if (crest) m.box(w, 0.13, 0.42, 0, y + h, half - 0.16, wall).merlons(w, step, crest, 0, y + h + 0.13, half - 0.14, top, 0.2);
  });
  m.slab([[-half + 0.1, -half + 0.1], [half - 0.1, -half + 0.1], [half - 0.1, half - 0.1], [-half + 0.1, half - 0.1]], [], y - 0.05, 0.05, floor);
}
/** Corner or parapet turret: shaft, collar, small dome. */
function turret(m, x, y, z, { r = 0.35, h = 1.6, bulge = 1.35, body = cream, cap = body, tip = r * 2.2, rings = 1, gallery = false } = {}) {
  m.at(x, y, z, 0, () => {
    m.cyl(r * 1.05, r * 0.92, h, 0, 0, 0, body, 8);
    for (let i = 1; i <= rings; i++) m.turn([[r * 0.9, 0], [r * 1.42, r * 0.35], [r * 1.42, r * 0.6], [r * 0.95, r * 0.9]], body, { seg: 10, y: (h * i) / (rings + 1) });
    if (gallery) {
      const g = h * 0.34;
      m.turn([[r * 0.9, -g * 0.45], [r * 1.5, -g * 0.08], [r * 1.62, 0]], body, { seg: 12, y: h * 0.34 }).cyl(r * 0.8, r * 0.8, g, 0, h * 0.34, 0, dark, 8);
      m.ring(8, () => m.box(r * 0.42, g, r * 0.22, 0, h * 0.34, r * 1.36, body), PI / 8);
      m.turn([[r * 1.3, 0], [r * 1.7, r * 0.12], [r * 1.7, r * 0.3], [r * 0.9, r * 0.55]], body, { seg: 12, y: h * 0.68 });
    }
    m.turn([[r * 0.95, -r * 0.1], [r * 1.25, r * 0.15], [r * 1.05, r * 0.32]], body, { seg: 10, y: h });
    m.turn(dome(r * bulge, r * bulge * 1.75, 1.2, 7), cap, { seg: 12, y: h + r * 0.25 });
    if (tip) finial(m, h + r * (0.2 + bulge * 1.72), tip, cap);
  });
}
/** Raised platform. Its foot runs below grade so it never floats on a slope. */
function platform(m, w, d, h, { x = 0, z = 0, stairs = [], wide = 4.4, stone = granite, top = floor, coping = stone } = {}) {
  m.box(w, h + 2.2, d, x, -h - 2.2, z, stone).cornice(w, d, [[0, -0.3], [0.14, -0.26], [0.14, 0], [-0.55, 0.012]], coping, x, 0, z);
  m.box(w - 1, 0.03, d - 1, x, 0, z, top);
  const n = max(2, Math.round(h / 0.24));
  for (const i of stairs) m.at(x, -h, z, (i * PI) / 2, () => m.steps(wide, n, h / n, 0.36, 0, 0, (i % 2 ? w : d) / 2, coping));
}
/** Stepped tombstone of polished basalt. */
const cenotaph = (m, x, z, turn = 0, k = 1, y = 0) => m.at(x, y, z, turn, () => { for (let i = 0; i < 4; i++) m.box((2.7 - i * 0.42) * k, 0.24 * k, (1.5 - i * 0.32) * k, 0, i * 0.24 * k, 0, basalt); });
const doorway = (m, half, y, w, h, material = granite, z = 0.12) => m.box(w * 1.5, h * 1.16, 0.14, 0, y, half - 0.42 + z, material).box(w, h, 0.05, 0, y, half - 0.33 + z, dark);

/** A single square chamber under a dome: the family tombs. `y` values run from plinth to finial tip. */
function chamber(m, { half, plinth = 1, wall, n = 3, aw = (2 * half) / n * 0.68, spring, rise, storeys = 1, eaves = 0, crest, y0, yw, ya, tip, R, r0, leaves = 24, leaf = [0, 0.42], out = 0.28, body = cream, lines = lace, stone = granite, shades = clean, stain = 0.4, seed = 1, ribs = 0, spires = 1, spire = { r: 0.32, h: 1.4 }, doors = [0], doorH = 2.1, drum = body, roundels = true, tiles = false }) {
  m.box(2 * half + 0.35, plinth + 0.4, 2 * half + 0.35, 0, -0.4, 0, stone).cornice(2 * half + 0.35, 2 * half + 0.35, [[0, -0.22], [0.1, -0.16], [0.1, 0], [-0.4, 0.02]], stone, 0, plinth);
  m.box(2 * half - 1, wall, 2 * half - 1, 0, 0, 0, body);
  const H = (wall - plinth) / storeys;
  for (let i = 0; i < storeys; i++) {
    storey(m, { half, y: plinth + i * H, h: H, n, aw, spring, rise, margin: half * 0.07, foot: storeys > 1 ? H * 0.12 : 0.05, wall: body, trim: lines, roundels: roundels && storeys === 1 });
    if (storeys > 1) sides(m, () => { const b = (2 * half * 0.93) / n; m.row(n + 1, b, (u) => m.box(0.22, H, 0.08, u, plinth + i * H, half + 0.01, body)); m.box(2 * half, 0.24, 0.1, 0, plinth + i * H, half + 0.02, body);
      if (tiles) m.row(n, b, (u) => { for (const s of [-1, 1]) m.box(0.09, H * 0.86, 0.03, u + s * b * 0.4, plinth + i * H + H * 0.08, half, tiles); m.box(b * 0.8, 0.09, 0.03, u, plinth + i * H + H * 0.92, half, tiles); }); });
  }
  for (const i of doors) m.at(0, 0, 0, (i * PI) / 2, () => { doorway(m, half, 0.1, 1.15, doorH + plinth * 0.6, stone, 0.2); if (plinth > 0.5) m.steps(2, Math.round(plinth / 0.25), 0.25, 0.3, 0, 0, half, stone); });
  for (const [a, b] of corners) m.cyl(0.24, 0.22, wall - plinth, a * half, plinth, b * half, eaves ? stone : body, 8);
  if (eaves) eave(m, half, wall + 0.35, eaves, lines, { step: 1.35, bracket: 0.6 });
  else { course(m, half, wall - 0.5, 0.28, 0.34, lines); course(m, half, wall, 0.42, 0.4, lines); }
  const roof = wall + 0.36, edge = half + (eaves ? 0.05 : 0.25);
  parapet(m, edge, roof, { wall: lines === lace ? body : lines, back: grey, ...crest });
  const rise1 = crest.h + 0.1;
  sides(m, () => { for (let i = 0; i < spires; i++) { const q = i / spires, big = i === 0; turret(m, (0.5 - q) * 2 * (edge - 0.1), roof, edge - 0.1, { ...spire, h: spire.h * (big ? 1 : 0.72) + rise1, r: spire.r * (big ? 1 : 0.78), body: spire.body ?? body }); } });
  m.cyl(r0 ? r0 * 1.02 : R * 0.88, r0 ?? R * 0.86, y0 - roof, 0, roof, 0, drum, 40);
  for (const t of [0.35, 0.75]) m.turn([[R * 0.86, 0], [R * 0.93, 0.08], [R * 0.93, 0.24], [R * 0.86, 0.32]], lines, { seg: 40, y: mix(roof, y0, t) });
  const radius = bulb(m, { R, y0, r0, yw, ya, tip, shades, stain, seed, ribs });
  const span = yw - y0;
  if (leaves) petals(m, radius, leaves, y0 + leaf[0] * span, y0 + (leaf[0] + leaf[1] * 1.4) * span, out, lines);
  if (leaves) petals(m, radius, leaves, y0 + (leaf[0] + leaf[1] * 0.35) * span, y0 + (leaf[0] + leaf[1] * 2) * span, out * 0.72, body, { turn: PI / leaves });
}
const done = (m, o = {}) => m.finish({ edge: 2.6, reach: 7, ground: null, ...o });
const lift = (m, h, fn) => m.at(0, h, 0, 0, fn);

/** The three great tombs: an open arcade all round, then a narrower domed block. */
async function royal(id, o) {
  const m = new Model("tomb-" + id), { low, up, base } = o;
  lift(m, base.h, () => {
    platform(m, base.w, base.d, base.h, { x: base.x, z: base.z, stairs: base.stairs, wide: 6, top: base.top });
    const wide = 2 * low.half, bay = (wide - 2 * low.margin) / 7;
    // Arcade, its vaulted aisle and the inner wall with a doorway on every side.
    storey(m, { ...low, y: 0, h: low.top, n: 7, wall: low.wall, trim: low.trim, open: true, depth: 1 });
    m.slab([[-low.half + 0.5, -low.half + 0.5], [low.half - 0.5, -low.half + 0.5], [low.half - 0.5, low.half - 0.5], [-low.half + 0.5, low.half - 0.5]], [], low.top - 0.3, 0.3, floor);
    m.box(2 * up.half + 0.5, low.top - 0.2, 2 * up.half + 0.5, 0, 0, 0, low.inner);
    sides(m, () => {
      m.row(8, bay, (u) => { m.box(bay - low.aw - 0.02, low.spring * 0.82, 1.1, u, 0, low.half - 0.52, Math.abs(u) > low.half - bay ? low.wall : low.pier); m.box(bay - low.aw + 0.16, 0.22, 1.2, u, low.spring * 0.84, low.half - 0.5, low.wall); });
      m.row(7, bay, (u) => m.panel(arch(low.aw * 0.86, low.spring, low.rise * 0.9, "pointed", 7), [], 0.05, u, 0.2, up.half + 0.25, low.pier));
      doorway(m, up.half + 0.7, 0.1, 1.5, 2.7, brown);
    });
    for (const [a, b] of corners) m.cyl(0.42, 0.4, low.top, a * low.half, 0, b * low.half, low.pier, 10);
    if (low.eave) { eave(m, low.half, low.top + 0.1, low.eave, low.wall, { step: 1.5, bracket: 0.95 }); parapet(m, low.half + 0.1, low.top + 0.25, { kind: "plain", h: 0.25, crest: 0.95, step: 1, wall: low.crest }); }
    else { course(m, low.half, low.top - 0.55, 0.16, 0.35, low.wall); sides(m, () => m.box(wide, low.parapet - low.top, 0.55, 0, low.top, low.half - 0.27, low.wall)); }
    if (low.towers) for (const [a, b] of corners) m.at(a * (low.half - 0.5), low.top + 0.4, b * (low.half - 0.5), 0, () => {
      m.box(2.2, 1, 2.2, 0, 0, 0, low.crest);
      turret(m, 0, 0.9, 0, { r: 0.6, h: 3.4, gallery: true, rings: 0, body: low.crest, cap: clean[3], bulge: 1.22, tip: 1.5 });
    });
    // Upper block.
    const y = low.top, H = up.eaveY - y;
    m.box(2 * up.half - 0.8, up.eaveY - 0.1, 2 * up.half - 0.8, 0, 0, 0, up.wall);
    storey(m, { half: up.half, y, h: H, n: 5, aw: up.aw, spring: up.spring - y, rise: up.rise, margin: up.half * 0.06, wall: up.wall, trim: up.trim, roundels: true, depth: 0.35 });
    for (const [a, b] of corners) m.cyl(0.34, 0.32, H, a * up.half, y, b * up.half, up.wall, 8);
    if (up.eave) eave(m, up.half, up.eaveY + 0.3, up.eave, up.dark, { step: 1.4, bracket: 0.9 });
    else { course(m, up.half, up.eaveY - 1.1, 0.35, 0.5, up.dark); course(m, up.half, up.eaveY, 0.55, 0.6, up.dark); }
    const roof = up.eaveY + (up.eave ? 0.45 : 0.6), edge = up.half + (up.eave ? 0.15 : 0.3), screen = up.screen;
    parapet(m, edge, roof, { ...screen, wall: up.crest });
    const tall = up.roof - roof;
    sides(m, () => { const k = up.spires; for (let i = 0; i < k; i++) { const q = i / k; turret(m, (0.5 - q) * 2 * (edge - 0.1), roof, edge - 0.1, i ? { r: 0.36, h: tall + 0.3, body: up.crest, cap: up.cap, tip: 0.8 } : { r: 0.52, h: tall + (up.eave ? 2.4 : 1.1), gallery: !!up.eave, rings: up.eave ? 0 : 1, body: up.crest, cap: up.cap, tip: 1.2 }); } });
    // Drum, collar of leaves, dome.
    const d = o.dome, r0 = d.R * 0.85;
    m.cyl(r0 * 1.03, r0, d.y0 - roof, 0, roof, 0, up.crest, 48);
    for (const t of [0.3, 0.62, 0.92]) m.turn([[r0, 0], [r0 * 1.08, 0.1], [r0 * 1.08, 0.36], [r0, 0.5]], up.trim, { seg: 48, y: mix(roof, d.y0, t) - 0.25 });
    const radius = bulb(m, { ...d, r0, seg: 84 }), s = d.yw - d.y0, k = d.leaves;
    petals(m, radius, k, d.y0 - 0.1, d.y0 + s * 0.42, 0.5, up.trim); petals(m, radius, k, d.y0 + s * 0.14, d.y0 + s * d.leafTop, 0.4, d.collar, { turn: PI / k });
    if (d.third) petals(m, radius, k, d.y0 + s * 0.4, d.y0 + s * d.third, 0.26, d.collar);
  });
  for (const [x, z, t] of o.graves ?? []) cenotaph(m, x, z, t, 1, base.h);
  await done(m, { edge: 3 });
}

/** Muhammad Quli: double terrace with an arcaded crypt wall, granite corner columns, a trabeate porch on each side. */
async function quli() {
  const m = new Model("tomb-quli"), T0 = 4.6, w = 61.3, d = 58.1, wall = mat(0xe6dac0, "stucco", 0.4), pink = mat(0xbda08d, "ashlar", 0.3), fret = mat(0xc4b7a2, "stucco", 0.6), pit = mat(0x231d18, "smooth", 0, 0.95);
  m.at(-1.6, 0, -3.8, 0.009, () => {
    m.box(w - 1.6, T0 + 1.6, d - 1.6, 0, -1.6, 0, wall).box(w - 1, 0.04, d - 1, 0, T0, 0, floor);
    // Open and blind arches alternate along the crypt wall.
    m.walls([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], (l) => {
      const n = 28, b = l / n, holes = [];
      m.row(n, b, (u) => holes.push(arch(b * 0.74, 2.3, 0.95, "pointed", 6).map(([p, q]) => [p + u, q + 0.35])));
      m.panel([[-l / 2, -1.6], [l / 2, -1.6], [l / 2, T0 - 0.7], [-l / 2, T0 - 0.7]], holes, 0.55, 0, 0, -0.55, wall);
      m.box(l, T0 - 0.8, 0.05, 0, 0, -0.62, wall);
      m.row(n, b, (u, i) => { if (i > 3 && i % 2 === 0 || i === 2) m.panel(arch(b * 0.7, 2.3, 0.92, "pointed", 6), [], 0.03, u, 0.35, -0.55, pit); if (i) m.box(0.16, T0 - 1, 0.1, u - b / 2, 0, 0, wall); });
      m.box(l + 0.3, 0.75, 0.5, 0, T0 - 0.72, -0.12, pink).box(l + 0.4, 0.14, 0.6, 0, T0 - 0.72, -0.1, pink);
    });
  });
  const half = 11.6, U = 1.05;
  lift(m, T0 + U, () => {
    platform(m, 38, 38, U, { stairs: [0, 1, 2, 3], wide: 5.5, stone: grey });
    m.box(2 * half - 6, 14, 2 * half - 6, 0, 0, 0, wall);
    const top = 6.3, y1 = 8.3;
    sides(m, () => {
      const z = half - 0.5, open = 9.4, side = (2 * half - open) / 2;
      // White wall with a granite-framed blind arch either side of the porch.
      for (const s of [-1, 1]) {
        const x = s * (open / 2 + side / 2);
        m.panel([[-side / 2, 0], [side / 2, 0], [side / 2, top], [-side / 2, top]], [arch(2.5, 3.6, 1.5, "pointed", 9).map(([p, q]) => [p - s * 0.6, q + 0.1])], 0.4, x, 0, z - 0.4, wall);
        m.panel([[-1.75, 0], ...arch(2.5, 3.6, 1.5, "pointed", 9), [1.75, 0], [1.75, 5.9], [-1.75, 5.9]], [], 0.12, x - s * 0.6, 0.08, z, pink);
        m.box(side, top, 0.1, x, 0, z - 0.5, wall).box(0.4, top, 3, s * (open / 2 + 0.1), 0, z - 1.6, wall);
        m.box(0.22, 0.35, 0.05, x - s * 0.6, 2.6, z - 0.42, dark);
      }
      // Porch: four slim granite columns, bracket capitals and a stone lintel, with a recessed wall behind.
      m.box(open, 7.6, 0.2, 0, 0, half - 3.4, wall).box(open, 0.1, 3, 0, 0.02, half - 2, floor).box(open, 0.3, 3, 0, 5.95, half - 2, pink);
      m.box(open + 0.8, 0.62, 0.7, 0, 5.72, z - 0.05, pink);
      for (const x of [-4.55, -1.6, 1.6, 4.55]) m.box(0.42, 4.7, 0.42, x, 0, z - 0.05, pink).box(0.7, 0.3, 0.7, x, 0, z - 0.05, pink).corbels(0.5, 1, 0.8, 0.8, x, 4.9, z + 0.2, pink, 0.34);
      for (const [a, b] of [[-4.55, -1.6], [-1.6, 1.6], [1.6, 4.55]]) for (const [x, s] of [[a, 1], [b, -1]]) m.panel([[0, 1], [0, 0], [s * 0.35, 0.12], [s * 0.5, 0.5], [s * 0.95, 0.62], [s * 1.15, 1]], [], 0.36, x, 4.74, z - 0.2, pink);
      m.box(3, 0.4, 0.4, 0, 3.7, half - 3.2, pink); doorway(m, half - 2.95, 0, 1.3, 2.8, basalt, 0.12);
      for (const s of [-1, 1]) m.panel(arch(1.9, 2.4, 0.9, "pointed", 8), [], 0.08, s * 3.1, 0.3, half - 3.3, cream);
      // Frieze, paired brackets and the three-band pierced balcony.
      m.box(2 * half, 0.5, 0.3, 0, top, z - 0.1, pink).box(2 * half - 1, y1 - top, 0.4, 0, top, z - 0.35, wall);
      for (const x of [-7.6, -6.5, -0.55, 0.55, 6.5, 7.6]) m.corbels(0.5, 1, 1.25, 0.95, x, y1 - 1.25, z + 0.02, pink, 0.32);
      m.box(2 * half + 1, 0.55, 1.5, 0, y1, half - 0.2, fret);
      m.jali(2 * half - 2.6, 1.15, 0, y1 + 0.62, half + 0.5, fret, 0.58, 0.17, 0.16);
      m.row(34, (2 * half - 2.6) / 34, (u) => m.cyl(0.2, 0.2, 0.1, u, y1 + 1.14, half + 0.52, fret, 6));
      m.box(2 * half - 2, 0.75, 0.4, 0, y1 + 1.8, half + 0.42, fret).box(2 * half - 2, 0.14, 0.6, 0, y1 + 2.5, half + 0.42, grey);
      m.box(2 * half, 0.1, 1.6, 0, y1 + 0.5, half - 0.4, floor);
      // Blind gallery and battlements above the balcony.
      m.arcade(16, (2 * half - 1.4) / 16, 2.5, 0.35, 0, y1 + 2.0, half - 1.05, wall, { w: 0.86, spring: 1.15, rise: 0.55, foot: 0.4, back: plaster });
      m.box(2 * half - 1.2, 0.5, 0.45, 0, y1 + 4.5, half - 0.9, lace).merlons(2 * half - 2, 1.12, 1.5, 0, y1 + 5, half - 0.85, wall, 0.24);
    });
    m.slab([[-half + 1, -half + 1], [half - 1, -half + 1], [half - 1, half - 1], [-half + 1, half - 1]], [], y1 + 4.7, 0.2, floor);
    for (const [a, b] of corners) m.at(a * (half - 0.35), 0, b * (half - 0.35), 0, () => {
      // Three-quarter column with a bracket capital, a boxed balcony corner and an octagonal minaret.
      m.cyl(1.02, 0.95, 6.6, 0, 0, 0, pink, 8).turn([[0.95, 0], [1.15, 0.12], [1.02, 0.35], [1.25, 0.5], [1.05, 0.75], [1.5, 1.4], [1.72, 1.7]], pink, { seg: 16, y: 6.55 });
      m.cyl(1.75, 1.75, 0.55, 0, y1, 0, fret, 8).cyl(1.45, 1.45, 1.25, 0, y1 + 0.55, 0, grey, 8).cyl(1.75, 1.75, 0.8, 0, y1 + 1.8, 0, fret, 8);
      m.ring(8, () => m.jali(1.15, 1, 0, y1 + 0.66, 1.52, fret, 0.4, 0.13, 0.08), PI / 8);
      m.cyl(0.88, 0.82, 5.2, 0, y1 + 2.6, 0, plaster, 8).turn([[0.8, 0], [1.05, 0.18], [0.92, 0.42], [1.12, 0.6], [1, 0.8]], lace, { seg: 16, y: y1 + 7.7 });
      m.ring(10, () => m.panel([[-0.28, 0], [0.28, 0], [0.2, 0.5], [0, 0.8], [-0.2, 0.5]], [], 0.1, 0, y1 + 8.4, 0.98, lace));
      m.turn(dome(1.12, 1.95, 1.18, 9), stained[4], { seg: 18, y: y1 + 8.6 }); finial(m, y1 + 10.5, 1.7, plaster);
    });
    const r0 = 8.15;
    m.cyl(r0 * 1.03, r0, 5, 0, y1 + 4.8, 0, wall, 48);
    for (const y of [14.6, 16.4, 17.4]) m.turn([[r0, 0], [r0 * 1.07, 0.12], [r0 * 1.07, 0.5], [r0, 0.62]], lace, { seg: 48, y });
    const radius = bulb(m, { R: 9.6, r0, y0: 18, yw: 25.8, ya: 34.6, tip: 38.2, shades: stained, stain: 0.62, seed: 4, seg: 84 });
    petals(m, radius, 34, 18.1, 21.7, 0.4, wall, { flare: 0.3, niche: true, wide: 0.9 }); petals(m, radius, 34, 18.7, 20.9, 0.52, lace, { wide: 0.56, flare: 0, niche: true });
  });
  for (const [x, z] of [[-15.5, 14], [-15.5, 9.5], [15.5, 13]]) cenotaph(m, x, z, 0, 1, T0 + U);
  await done(m, { edge: 3, rays: 28 });
}

async function kulsum() {
  const m = new Model("tomb-kulsum"), h = 1.5;
  lift(m, h, () => {
    platform(m, 28, 21, h, { x: 1.5, z: 1.5, stairs: [0, 1] });
    chamber(m, { half: 6.2, plinth: 1, wall: 9.4, aw: 2.75, spring: 4.6, rise: 1.9, crest: { kind: "gallery", h: 0.75, crest: 0.8, step: 0.72 }, spire: { r: 0.42, h: 1.3 }, R: 6.2, y0: 12.4, yw: 17.4, ya: 22.9, tip: 27.4, leaves: 26, leaf: [0, 0.34], stain: 0.62, shades: clean, seed: 2, doors: [0, 2] });
    for (const [x, z] of [[11.5, -4.5], [11.5, 0], [11.2, 5], [-9.6, 8.5]]) cenotaph(m, x, z, 0, 1.1);
  });
  await done(m);
}
/** Sultan Quli and Subhan share one terrace, with a small rubble pavilion at its corner. */
async function founder() {
  const m = new Model("tomb-founder"), h = 1.75;
  lift(m, h, () => {
    platform(m, 28, 30, h, { x: 3, z: 4.6, stairs: [1, 0], wide: 4 }); platform(m, 17, 20, h, { x: -19.4, z: 9.6 });
    chamber(m, { half: 6, plinth: 0.9, wall: 7.1, aw: 2.5, spring: 2.7, rise: 1.55, crest: { kind: "plain", h: 0.35, crest: 0.85, step: 0.75, wall: grey }, spires: 4, spire: { r: 0.3, h: 1.2, body: plaster }, R: 5.1, y0: 8.9, yw: 12.2, ya: 17, tip: 20.3, leaves: 26, leaf: [0, 0.4], body: white, lines: plaster, shades: black, stain: 0.66, seed: 3, doors: [1, 0], roundels: false });
    m.at(-20, 0, 8.1, 0.073, () => chamber(m, { half: 4.2, plinth: 0.55, wall: 4.7, aw: 1.75, spring: 1.75, rise: 1.05, eaves: 0.85, crest: { kind: "jali", h: 0.5, crest: 0.35, step: 0.5, wall: sooty }, spire: { r: 0.34, h: 1.35, body: sooty }, R: 3.95, y0: 7.2, yw: 10.2, ya: 13.7, tip: 16.9, ribs: 36, leaves: 24, leaf: [-0.05, 0.22], out: 0.16, body: cream, lines: sooty, shades: pale, stain: 0.34, seed: 5, doors: [0, 2], doorH: 1.7 }));
    [[-4, 11], [-0.5, 11.2], [3, 11], [6.5, 11.3], [-7, 14.5], [-3, 14.7], [1, 14.5], [10, 10.6], [11, 6], [11.2, -1], [10.8, -5.5], [-9.4, 12]].forEach(([x, z], i) => cenotaph(m, x, z, 0.02 * i, 0.9 + 0.2 * seeded(i)));
  });
  // Arched rubble pavilion beside the terrace, seen in the aerial photograph.
  m.at(12, 0, -14.6, 0.04, () => { m.box(6, 0.35, 6, 0, -0.35, 0, rubble); sides(m, () => m.panel([[-2.6, 0], [2.6, 0], [2.6, 4.6], [-2.6, 4.6]], [arch(1.7, 1.6, 0.95, "pointed", 8).map(([a, b]) => [a, b + 1])], 0.7, 0, 0, 1.9, rubble)); m.box(5.3, 0.3, 5.3, 0, 4.5, 0, rubble); });
  await done(m, { edge: 2.4 });
}
async function jamsheed() {
  const m = new Model("tomb-jamsheed"), h = 1.45, wash = mat(0xb9b0a0, "plaster", 1), n = 8, t = Math.tan(PI / 8);
  const ring = (fn) => m.ring(8, fn, PI / 8);
  lift(m, h, () => {
    platform(m, 41.5, 27, h, { x: 0.7, stairs: [0, 1], stone: wash, coping: wash, wide: 5 });
    m.cyl(9.2, 9.1, 1.2, 0, -0.3, 0, wash, n).cyl(8.9, 8.9, 0.04, 0, 0.9, 0, floor, n);
    const R = 5.8, bay = 2 * R * t;
    lift(m, 0.9, () => {
      for (const [y, H] of [[0, 4.6], [5.5, 4.6]]) {
        m.cyl((R - 0.6) / cos(PI / 8), (R - 0.6) / cos(PI / 8), H + 0.8, 0, y, 0, white, n);
        ring((i) => {
          m.panel([[-bay / 2, 0], [bay / 2, 0], [bay / 2, H], [-bay / 2, H]], [arch(2.3, 1.95, 1.25, "pointed", 9).map(([a, b]) => [a, b + 0.35])], 0.4, 0, y, R - 0.4, white);
          m.box(2.4, 3.4, 0.05, 0, y + 0.3, R - 0.44, white).ribbon(arch(2.6, 1.95, 1.4, "pointed", 8).map(([a, b]) => [a, b + 0.35]), 0.16, 0.08, 0, y, R, plaster);
          for (const s of [-1, 1]) m.box(0.12, H - 0.5, 0.08, s * bay * 0.4, y + 0.2, R, plaster).box(0.24, 0.16, 0.12, s * 1.28, y + 1.9, R, plaster);
          m.box(bay * 0.8, 0.12, 0.08, 0, y + H - 0.42, R, plaster).rod([bay / 2, y, R], [bay / 2, y + H, R], 0.17, white, 6);
          const top = y + H;
          m.corbels(bay, 0.6, 0.75, 0.75, 0, top - 0.05, R, white, 0.2).box(bay + 0.75, 0.2, 1.1, 0, top + 0.68, R + 0.35, plaster);
          m.jali(bay + 0.62, 0.72, 0, top + 0.88, R + 0.8, sooty, 0.36, 0.1, 0.1);
          if (y) m.merlons(bay + 0.62, 0.55, 0.5, 0, top + 1.6, R + 0.8, sooty, 0.12);
          if (y ? i % 2 === 0 : i % 2) m.panel(arch(0.75, y ? 1 : 1.7, 0.45, "pointed", 6), [], 0.05, 0, y + 0.38, R - 0.38, dark);
        });
      }
      ring(() => turret(m, (R + 0.8) * t, 10.9, R + 0.8, { r: 0.26, h: 1.5, body: sooty, tip: 0.7 }));
      const r0 = 4.95;
      m.cyl(r0 * 1.02, r0, 2.5, 0, 11, 0, plaster, 40).turn([[r0, 0], [r0 * 1.07, 0.1], [r0 * 1.07, 0.35], [r0, 0.45]], sooty, { seg: 40, y: 12.6 });
      const radius = bulb(m, { R: 5.75, r0, y0: 13.5, yw: 16.5, ya: 20.2, tip: 23.1, shades: stained, stain: 0.7, seed: 6 });
      petals(m, radius, 26, 13.4, 14.9, 0.3, plaster); petals(m, radius, 26, 13.7, 15.6, 0.24, white, { turn: PI / 26 });
    });
    m.steps(2.4, 4, 0.225, 0.32, 0, 0, 8.5, wash);
  });
  await done(m, { edge: 2.2, reach: 6 });
}
/** Ibrahim Quli's platform also carries Mohammed Ameen's small tomb, a walled grave and a stone canopy. */
async function ibrahim() {
  const m = new Model("tomb-ibrahim"), h = 1.6;
  lift(m, h, () => {
    platform(m, 38, 43.5, h, { x: 1, stairs: [1, 0], wide: 5.6 });
    chamber(m, { half: 8.15, plinth: 1.45, wall: 12.5, n: 5, storeys: 2, aw: 2.1, spring: 2.55, rise: 1.35, crest: { kind: "gallery", h: 0.7, crest: 1.15, step: 0.95 }, spire: { r: 0.46, h: 1.9, body: sooty }, R: 7.8, y0: 15.5, yw: 21.1, ya: 28.4, tip: 32.6, leaves: 34, leaf: [0, 0.36], body: white, lines: cream, shades: stained, stain: 0.6, seed: 8, doors: [1, 0], tiles: tile, out: 0.34 });
    m.at(8.8, 0, 17.3, 0, () => chamber(m, { half: 4.7, plinth: 0.45, wall: 5, aw: 1.9, spring: 2.1, rise: 1, crest: { kind: "gallery", h: 0.45, crest: 0.6, step: 0.62, wall: sooty }, spire: { r: 0.36, h: 1.1, body: iron }, R: 4.7, y0: 7.1, yw: 9.9, ya: 13.4, tip: 16.8, leaves: 24, leaf: [0, 0.36], body: plaster, lines: sooty, shades: stained, stain: 0.45, seed: 9, doors: [2], roundels: false, doorH: 1.8 }));
    // Walled grave with a gateway facing the tomb's path.
    m.at(14.7, 0, -15.1, 0, () => {
      m.walls([[-4, -3.1], [4, -3.1], [4, 3.1], [-4, 3.1]], (l, i) => { if (i !== 2) m.box(l + 0.4, 2, 0.4, 0, 0, 0, plaster).box(l + 0.6, 0.16, 0.6, 0, 2, 0, sooty); });
      for (const s of [-1, 1]) m.box(2.6, 2, 0.4, s * 2.8, 0, 3.1, plaster);
      m.panel([[-1.6, 0], ...arch(1.3, 1.8, 0.8, "pointed", 8), [1.6, 0], [1.6, 3.6], [-1.6, 3.6]], [], 0.9, 0, 0, 2.65, plaster).box(3.6, 0.2, 1.3, 0, 3.6, 3.1, sooty).merlons(2.6, 0.45, 0.55, 0, 3.8, 3.4, sooty, 0.14);
      for (const [x, z, y] of [[-1.5, 3.4, 3.8], [1.5, 3.4, 3.8], [-4, 3.1, 2.1], [4, 3.1, 2.1], [-4, -3.1, 2.1], [4, -3.1, 2.1]]) turret(m, x, y, z, { r: 0.22, h: 0.6, body: sooty, cap: iron, tip: 0.4 });
      cenotaph(m, 0, 0, PI / 2);
    });
    m.at(-14.2, 0, 0, 0, () => { m.box(3.4, 0.3, 4.2, 0, 0, 0, granite); for (const [a, b] of corners) m.cyl(0.2, 0.17, 2.5, a * 1.25, 0.3, b * 1.6, granite, 8); m.box(3.1, 0.3, 3.8, 0, 2.8, 0, granite).cornice(3.1, 3.8, [[0, 0], [0.75, -0.25], [0.75, -0.12], [-0.4, 0.2]], sooty, 0, 3.1); m.at(0, 0, 0, PI / 2, () => m.jali(3.6, 0.45, 0, 3.25, 1.4, sooty, 0.4, 0.1).jali(3.6, 0.45, 0, 3.25, -1.4, sooty, 0.4, 0.1)); cenotaph(m, 0, 0, PI / 2, 0.75, 0.3); });
    for (const [x, z] of [[-11.5, 14], [-11.5, 17], [-3, 18], [17, 17.5], [17, 13]]) cenotaph(m, x, z, PI / 2);
  });
  await done(m, { edge: 2.6 });
}
const small = (id, h, plat, o, extra) => async () => {
  const m = new Model("tomb-" + id);
  lift(m, h, () => { platform(m, plat[0], plat[1], h, { stairs: plat[2] ?? [0], wide: 3.4, stone: pavement }); chamber(m, o); extra?.(m); });
  await done(m, { edge: 2.2 });
};
/** Twin open pavilions of the royal physicians on one platform. */
async function hakims() {
  const m = new Model("tomb-hakims"), h = 1.2;
  lift(m, h, () => {
    platform(m, 26.5, 15.5, h, { stairs: [0, 2], wide: 3 });
    for (const s of [-1, 1]) m.at(s * 6.55, 0, 0, 0, () => {
      const half = 4.55, top = 5.6;
      storey(m, { half, h: top, n: 3, aw: 2.1, spring: 2.5, rise: 1.3, margin: 0.45, wall: brown, trim: cream, open: true, depth: 0.7, roundels: true });
      m.box(7.4, 0.12, 7.4, 0, 0, 0, floor).slab([[-4, -4], [4, -4], [4, 4], [-4, 4]], [], top - 0.35, 0.35, cream); cenotaph(m, 0, 0, PI / 2);
      for (const [a, b] of corners) m.cyl(0.34, 0.32, top, a * half, 0, b * half, granite, 8);
      eave(m, half, top + 0.35, 0.95, brown, { step: 1.2, bracket: 0.7 }); parapet(m, half + 0.1, top + 0.45, { kind: "jali", h: 0.8, crest: 0.6, step: 0.6, wall: sooty });
      sides(m, () => { for (let i = 0; i < 4; i++) turret(m, (0.5 - i / 4) * 2 * half, top + 0.45, half, i ? { r: 0.22, h: 1.3, body: sooty, tip: 0.5 } : { r: 0.36, h: 2.6, gallery: true, rings: 0, body: sooty, cap: clean[3], tip: 0.8 }); });
      m.cyl(3.55, 3.45, 1.6, 0, top + 0.45, 0, sooty, 32);
      const radius = bulb(m, { R: 4.05, r0: 3.45, y0: 7.6, yw: 10, ya: 13.5, tip: 16.6, shades: clean, stain: 0.6, ribs: 32, seed: 11 + s });
      petals(m, radius, 22, 7.5, 9, 0.22, sooty); petals(m, radius, 22, 7.8, 9.7, 0.18, plaster, { turn: PI / 22 });
    });
  });
  await done(m, { edge: 2.2 });
}
/** Mirza Nizamuddin Ahmed: bare rubble, its dome never closed. */
async function nizam() {
  const m = new Model("tomb-nizam"), raw = mat(0x8c6f58, "masonry", 0.8), worn = mat(0x9a8167, "rubble", 0.9), half = 6, out = 10.4;
  m.box(2 * out + 2, 1.7, 2 * out + 2, 0, -1.2, 0, rubble);
  lift(m, 0.5, () => {
    storey(m, { half: out, h: 5.3, n: 5, aw: 2.75, spring: 2.6, rise: 1.45, margin: 0.4, wall: worn, trim: worn, open: true, depth: 0.9 });
    m.slab([[-out, -out], [out, -out], [out, out], [-out, out]], [], 5, 0.45, raw); m.box(2 * half + 0.4, 5, 2 * half + 0.4, 0, 0, 0, raw);
    m.cornice(2 * out, 2 * out, [[0, 0], [0.8, -0.12], [0.8, 0.14], [0, 0.2]], sooty, 0, 5.4); sides(m, () => m.box(2 * out, 0.75, 0.45, 0, 5.5, out - 0.25, worn));
    storey(m, { half, y: 5.4, h: 5.7, n: 3, aw: 2.3, spring: 2.5, rise: 1.3, foot: 0.8, wall: raw, trim: worn, depth: 0.5 });
    course(m, half, 11, 0.3, 0.4, raw); m.box(2 * half - 0.4, 0.3, 2 * half - 0.4, 0, 11, 0, raw);
    // Drum, string course and the lower half of the shell, broken off above the widest ring.
    m.turn([[4.7, 0], [4.55, 2.2], [4.85, 2.35], [4.85, 2.6], [4.65, 2.75], [5.05, 4.1], [5.25, 5.6], [5.2, 7], [4.95, 7.9], [4.35, 7.8], [4.6, 5.6], [4.1, 2.8]], raw, { seg: 48, y: 11.3 });
    m.ring(17, (i) => m.box(1.5 * (0.6 + 0.6 * seeded(i)), 0.35 + 0.6 * seeded(i + 40), 0.55, 0, 19, 4.65, raw)); m.cyl(4.2, 4.2, 0.1, 0, 17, 0, dark, 24);
  });
  await done(m, { edge: 2.4 });
}
/** Mosque of Hayat Bakshi Begum: five arches to the east between two galleried minarets. */
async function mosque() {
  const m = new Model("tomb-mosque"), D = 17.5, W = 24.9, top = 7.6, L = W - 3.2, stone = mat(0xd8c7a4, "stucco", 0.6), carved = mat(0xb9a27c, "stucco", 0.7);
  m.box(D + 1.4, 2.2, W + 2, 0, -1.8, 0, granite);
  lift(m, 0.4, () => {
    // Plain side and back walls, one window each side.
    for (const s of [-1, 1]) m.box(D - 0.6, top, 0.9, -0.3, 0, s * (W / 2 - 0.85), stone).box(1.3, 0.1, 0.1, 1, 5.3, s * (W / 2 - 0.4), carved).panel(arch(1.1, 1.5, 0.7, "pointed", 7), [], 0.06, 1, 3.4, s > 0 ? W / 2 - 0.42 : -W / 2 + 0.36, dark);
    m.box(0.9, top, W - 1.6, -D / 2 + 0.45, 0, 0, stone).box(1.4, top * 0.86, 3.6, -D / 2 - 0.1, 0, 0, stone).box(D - 1.4, 0.4, W - 1.8, 0, top - 0.4, 0, stone);
    m.box(0.3, top - 0.6, L, 1.2, 0, 0, plaster);
    // East front.
    m.at(0, 0, 0, PI / 2, () => {
      const z = D / 2 - 0.2, bay = 3.75;
      m.arcade(5, bay, top, 1, 0, 0, z - 1, stone, { w: 2.55, spring: 3.5, rise: 1.75, foot: 0.02, trim: carved });
      for (const s of [-1, 1]) m.box((L - 5 * bay) / 2 + 0.4, top, 1, s * (5 * bay + (L - 5 * bay) / 2) / 2, 0, z - 0.5, stone);
      m.row(6, bay, (u) => m.box(1.1, 0.3, 1.2, u, 3.2, z - 0.5, carved)); m.row(5, bay, (u) => { for (const s of [-1, 1]) rosette(m, 0.42, u + s * 1.15, 5.75, z + 0.02, carved, 8); });
      m.box(L, 0.18, 0.12, 0, 6.7, z + 0.02, carved);
      m.panel([[-L / 2, 0], [L / 2, 0], [L / 2, 0.2], [-L / 2, 0.2]], [], 1.3, 0, top + 0.1, z - 0.2, carved); m.corbels(L, 1.9, 0.85, 1, 0, top - 0.75, z, stone, 0.3);
    });
    // Screen, battlements and turrets all round.
    const rim = [[-D / 2, -W / 2 + 0.4], [D / 2 - 0.3, -W / 2 + 0.4], [D / 2 - 0.3, W / 2 - 0.4], [-D / 2, W / 2 - 0.4]];
    m.walls(rim, (l) => {
      m.box(l, 0.35, 0.5, 0, top, -0.1, carved).jali(l, 0.95, 0, top + 0.35, -0.15, stone, 0.62, 0.2, 0.16).box(l, 0.14, 0.44, 0, top + 1.3, -0.15, carved).merlons(l, 0.8, 0.9, 0, top + 1.44, -0.14, carved, 0.2);
      m.row(l > 20 ? 6 : 4, l / (l > 20 ? 6 : 4), (u) => turret(m, u, top + 0.3, -0.15, { r: 0.3, h: 2.4, body: carved, cap: sooty, tip: 0.9 }));
    });
    m.box(D - 1, 0.1, W - 1.6, 0, top + 0.02, 0, floor);
    for (const s of [-1, 1]) m.at(D / 2 - 1.1, 0, s * (W / 2 - 0.35), 0, () => minar(m, stone, carved, s > 0 ? clean[3] : sooty));
  });
  await done(m, { edge: 2.6 });
}
function minar(m, body, carved, cap) {
  m.cyl(1.85, 1.8, 7.2, 0, 0, 0, body, 12).cyl(2.05, 1.9, 0.7, 0, 0, 0, body, 12);
  const deck = (y, r, h, n) => {
    m.turn([[r * 0.88, -r * 0.62], [r * 0.98, -r * 0.55], [r * 1.0, -r * 0.4], [r * 1.12, -r * 0.12], [r * 1.12, 0]], carved, { seg: 24, y });
    m.cyl(r * 0.62, r * 0.62, h, 0, y, 0, dark, 16); m.ring(n, () => m.arcade(1, 2 * r * Math.tan(PI / n), h, 0.3, 0, y, r - 0.3, body, { w: r * 0.34, spring: h * 0.42, rise: h * 0.28, foot: h * 0.12 }));
    m.turn([[r, 0], [r * 1.14, 0.12], [r * 1.14, 0.36], [r, 0.5]], carved, { seg: 24, y: y + h }); m.ring(n * 2, () => m.panel([[-0.24, 0], [0.24, 0], [0.18, 0.4], [0, 0.66], [-0.18, 0.4]], [], 0.12, 0, y + h + 0.4, r * 0.98, carved));
    m.turn([[r * 0.98, 0], [r * 0.5, 0.05]], body, { seg: 24, y: y + h + 0.45 });
  };
  deck(8.6, 1.95, 2.1, 12); m.turn([[1.45, 0], [1.35, 0.6], [1.5, 0.9], [1.35, 1.2], [1.35, 2.6]], body, { seg: 20, y: 11 });
  deck(14.3, 1.6, 1.7, 10); m.turn([[1.15, 0], [1.05, 0.5], [1.2, 0.8], [1.05, 1.1], [1.1, 2.1]], body, { seg: 20, y: 16.2 });
  m.ring(12, () => m.panel([[-0.3, 0], [0.3, 0], [0.26, 0.45], [0, 0.95], [-0.26, 0.45]], [], 0.12, 0, 18, 1.12, carved)); m.ring(12, () => m.panel([[-0.3, 0], [0.3, 0], [0.26, 0.45], [0, 0.9], [-0.26, 0.45]], [], 0.1, 0, 18.4, 1.25, carved), PI / 12);
  m.turn(dome(1.42, 2.7, 1.16, 10), cap, { seg: 24, y: 18.7 }); finial(m, 21.3, 1.8, carved);
}
/** Small funerary mosque: three arches between two turrets, plain on the other sides. */
const chapel = (id, W, D, top) => async () => {
  const m = new Model("tomb-" + id), body = plaster, bay = (W - 1.8) / 3;
  m.box(D + 0.8, 1.6, W + 0.8, 0, -1.3, 0, granite);
  lift(m, 0.3, () => {
    for (const s of [-1, 1]) m.box(D, top, 0.6, 0, 0, s * (W / 2 - 0.3), body); m.box(0.6, top, W, -D / 2 + 0.3, 0, 0, body).box(0.9, top * 0.94, W * 0.32, -D / 2 - 0.3, 0, 0, body).box(D, 0.3, W, 0, top - 0.3, 0, body);
    m.at(0, 0, 0, PI / 2, () => {
      const z = D / 2;
      m.arcade(3, bay, top, 0.7, 0, 0, z - 0.7, body, { w: bay * 0.74, spring: top * 0.44, rise: top * 0.2, foot: 0.02, trim: lace }); for (const s of [-1, 1]) m.box(0.95, top, 0.8, s * (W / 2 - 0.47), 0, z - 0.35, body);
      m.box(W, 0.14, 1.1, 0, top + 0.05, z + 0.2, sooty).corbels(W, 1.1, 0.55, 0.65, 0, top - 0.5, z, sooty, 0.2);
    });
    m.walls([[-D / 2, -W / 2], [D / 2, -W / 2], [D / 2, W / 2], [-D / 2, W / 2]], (l) => { m.arcade(Math.round(l / 0.85), l / Math.round(l / 0.85), 0.85, 0.22, 0, top + 0.15, -0.24, body, { w: 0.5, spring: 0.36, rise: 0.26, foot: 0.12, back: sooty }).merlons(l, 0.62, 0.65, 0, top + 1, -0.12, sooty, 0.16); m.row(2, l / 3, (u) => turret(m, u, top + 0.1, -0.12, { r: 0.2, h: 1.6, body: sooty, tip: 0.5 })); });
    for (const s of [-1, 1]) { turret(m, D / 2 - 0.1, top, s * (W / 2 - 0.25), { r: 0.42, h: 3.1, gallery: true, rings: 0, body, cap: sooty, tip: 0.9 }); turret(m, -D / 2 + 0.1, top, s * (W / 2 - 0.2), { r: 0.28, h: 1.7, body: sooty, tip: 0.6 }); }
  });
  await done(m, { edge: 2 });
};
/** Arcaded gallery facing Muhammad Quli's garden, with the hamam behind its eastern wing. */
async function hamam() {
  const m = new Model("tomb-hamam"), lime = mat(0xd9ccb0, "plaster", 0.75), f = 8.4;
  m.box(70, 1.5, 7, 0, -1.2, f - 3.2, granite);
  lift(m, 0.3, () => {
    for (const [x, W, H, n] of [[-24.4, 20.6, 5.3, 5], [-2, 23, 4.5, 6], [22.2, 24.6, 4.9, 10]]) m.at(x, 0, 0, 0, () => {
      const b = W / n;
      m.arcade(n, b, H, 0.8, 0, 0, f - 0.8, lime, { w: b * 0.72, spring: H * 0.44, rise: H * 0.24, foot: 0.02 }).box(W, H, 0.4, 0, 0, f - 5.6, lime).box(W, 0.35, 6, 0, H - 0.35, f - 3, lime).box(W + 0.3, 0.25, 0.7, 0, H, f - 0.2, grey);
      for (const s of [-1, 1]) m.box(0.5, H, 5.6, s * (W / 2 - 0.25), 0, f - 2.9, lime);
      m.row(n - 1, b, (u) => m.box(0.7, H * 0.9, 0.5, u, 0, f - 3.6, lime));
    });
    // Bath: a plain limewashed block with a low eight-sided lantern.
    m.at(22.6, 0, -2.6, 0, () => {
      m.box(23.6, 5.2, 10.4, 0, 0, 0, white).box(23.9, 0.2, 10.7, 0, 5.2, 0, plaster).cyl(3.9, 3.7, 1.1, 0, 5.3, 0, grey, 8).turn([[3.6, 0], [2.7, 0.45], [1.2, 0.7], [0.02, 0.8]], grey, { seg: 8, y: 6.4 });
      m.at(0, 0, 0, PI / 2, () => { m.panel(arch(2.6, 1.7, 1.2, "pointed", 8), [], 0.05, 2.6, 0.2, 11.8, dark).panel(arch(0.7, 2.4, 0.6, "pointed", 7), [], 0.05, -1.4, 0.2, 11.8, dark).box(0.8, 2, 0.06, -3.9, 0.1, 11.8, dark); });
    });
    // Stone-edged tank against the eastern wall.
    m.at(39.4, 0, -2.8, 0, () => { m.walls([[-4.4, -3.6], [4.4, -3.6], [4.4, 3.6], [-4.4, 3.6]], (l) => m.box(l + 0.8, 0.75, 0.8, 0, -0.6, 0, granite)); m.box(8.4, 0.1, 6.8, 0, -0.32, 0, floor).cyl(0.6, 0.5, 0.4, 1, -0.25, 0, plaster, 8).cyl(0.16, 0.14, 1.2, 1, 0.1, 0, plaster, 8).turn([[0.15, 0], [0.85, 0.18], [0.9, 0.3], [0.1, 0.32]], plaster, { seg: 14, x: 1, y: 1.2 }); });
  });
  await done(m, { edge: 3 });
}

const jobs = {
  abdullah: () => royal("abdullah", {
    base: { w: 76.3, d: 72.3, h: 1.8, x: 1, z: 0.1, stairs: [0, 1, 2, 3], top: turf },
    low: { half: 17, top: 7.4, margin: 1.7, aw: 3.3, spring: 2.65, rise: 2.35, wall: sooty, pier: white, inner: plaster, trim: grey, eave: 1.35, crest: lace, towers: true },
    up: { half: 11.3, eaveY: 16.8, aw: 3.15, spring: 12.4, rise: 1.75, wall: white, trim: lace, dark: sooty, eave: 1.15, crest: lace, cap: clean[5], roof: 20.9, screen: { kind: "jali", h: 1.35, crest: 1.25, step: 1.12, posts: 15 }, spires: 5 },
    dome: { R: 10.5, y0: 24.6, yw: 31.7, ya: 41.3, tip: 46.6, ribs: 46, leaves: 40, leafTop: 0.62, third: 0.8, collar: lace, shades: pale, stain: 0.42, seed: 1 },
  }),
  hayat: () => royal("hayat", {
    base: { w: 48, d: 48, h: 2, stairs: [0, 2] },
    low: { half: 15.8, top: 6.1, parapet: 6.8, margin: 1.2, aw: 3.1, spring: 2.5, rise: 1.9, wall: granite, pier: cream, inner: cream, trim: brown },
    up: { half: 10.5, eaveY: 13.4, aw: 2.8, spring: 9.2, rise: 1.6, wall: cream, trim: lace, dark: lace, crest: cream, cap: clean[3], roof: 16.5, screen: { kind: "gallery", h: 1.1, crest: 1.05, step: 0.95 }, spires: 5 },
    dome: { R: 9.9, y0: 20.8, yw: 28.4, ya: 37.1, tip: 42, leaves: 34, leafTop: 0.56, collar: cream, shades: clean, stain: 0.36, seed: 2 },
  }),
  sultan: () => royal("sultan", {
    base: { w: 53.6, d: 53.6, h: 2.06, stairs: [0, 2], top: turf },
    low: { half: 16.2, top: 6.9, parapet: 7.7, margin: 1.4, aw: 3.15, spring: 2.8, rise: 2, wall: mat(0xa88966, "stucco", 0.9), pier: mat(0xa88966, "stucco", 0.9), inner: mat(0xb39873, "stucco", 0.7), trim: brown },
    up: { half: 10.6, eaveY: 14, aw: 2.85, spring: 9.9, rise: 1.6, wall: ochre, trim: mat(0xa98f69, "stucco", 0.9), dark: sooty, crest: mat(0x9c8566, "stucco", 0.95), cap: stained[7], roof: 17.3, screen: { kind: "gallery", h: 1.1, crest: 1.15, step: 1 }, spires: 5 },
    dome: { R: 10, y0: 20.8, yw: 28.4, ya: 36.3, tip: 42.3, leaves: 34, leafTop: 0.6, collar: mat(0xb39a73, "stucco", 0.9), shades: stained, stain: 0.66, seed: 3 },
  }),
  quli, kulsum, founder, jamsheed, ibrahim, hakims, nizam, mosque, hamam,
  fatima: small("fatima", 1.4, [20, 20, [0, 2]], { half: 5.65, plinth: 0.95, wall: 7.1, aw: 2.5, spring: 3, rise: 1.5, crest: { kind: "gallery", h: 0.55, crest: 0.8, step: 0.72 }, spire: { r: 0.46, h: 2.3 }, R: 5.4, y0: 9.4, yw: 12.9, ya: 19.2, tip: 21.6, leaves: 26, leaf: [0, 0.5], body: white, lines: plaster, shades: black, stain: 0.6, seed: 12, doors: [0] }),
  premavati: small("premavati", 0.7, [19, 19, [0]], { half: 6.2, plinth: 1.05, wall: 6.6, aw: 2.6, spring: 2.6, rise: 1.4, eaves: 0.8, crest: { kind: "gallery", h: 0.6, crest: 0.5, step: 0.62 }, spire: { r: 0.4, h: 1.6 }, R: 6.3, y0: 9.8, yw: 15.4, ya: 21.2, tip: 25.2, leaves: 28, leaf: [0, 0.3], shades: clean, stain: 0.4, seed: 13, doors: [0, 1] }),
  taramati: small("taramati", 0.7, [17, 17, [0]], { half: 5.5, plinth: 1.05, wall: 6.8, aw: 2.3, spring: 2.7, rise: 1.35, eaves: 0.75, crest: { kind: "gallery", h: 0.6, crest: 0.5, step: 0.62 }, spire: { r: 0.38, h: 1.6 }, R: 5.5, y0: 9.7, yw: 14.6, ya: 19.2, tip: 23.3, leaves: 26, leaf: [0, 0.3], shades: clean, stain: 0.45, seed: 14, doors: [0, 1] }),
  commander: small("commander", 1.1, [18, 18, [0]], { half: 5.6, plinth: 0.35, wall: 6.4, aw: 2.45, spring: 3.3, rise: 1.45, crest: { kind: "gallery", h: 0.45, crest: 0.7, step: 0.7 }, spire: { r: 0.42, h: 1.9 }, R: 5.1, y0: 8.4, yw: 11.8, ya: 16.6, tip: 20.4, leaves: 26, leaf: [0, 0.46], body: white, lines: lace, shades: clean, stain: 0.35, seed: 15, doors: [0] }),
  // Two of the many smaller tombs by Ibrahim Quli's: one domed, the rest flat-roofed with three blind arches a side.
  lesser: async () => {
    const m = new Model("tomb-lesser");
    chamber(m, { half: 4.3, plinth: 0.5, wall: 5.2, aw: 1.75, spring: 2.1, rise: 1, crest: { kind: "gallery", h: 0.6, crest: 0.5, step: 0.55 }, spire: { r: 0.32, h: 1.6 }, R: 3.6, y0: 7, yw: 9, ya: 12, tip: 14.4, leaves: 20, leaf: [0, 0.4], body: white, lines: plaster, shades: pale, stain: 0.4, seed: 16, doors: [0], roundels: false, doorH: 1.8 });
    await done(m, { edge: 2 });
  },
  cell: async () => {
    const m = new Model("tomb-cell"), half = 3.4;
    m.box(7.4, 2.6, 7.4, 0, -2, 0, granite);
    lift(m, 0.6, () => {
      m.box(6, 4.2, 6, 0, 0, 0, plaster); storey(m, { half, h: 4.1, n: 3, aw: 1.3, spring: 1.75, rise: 0.85, margin: 0.5, foot: 0.35, wall: plaster, trim: lace, depth: 0.3 });
      for (const [a, b] of corners) m.cyl(0.28, 0.26, 4.1, a * half, 0, b * half, granite, 8);
      m.cornice(2 * half, 2 * half, [[0, -0.1], [0.55, 0.12], [0.55, 0.3], [0.2, 0.42], [0.2, 1], [-0.3, 1]], sooty, 0, 4.1); m.box(6.6, 0.1, 6.6, 0, 4.6, 0, grey); doorway(m, half, 0, 0.95, 1.9);
    });
    await done(m, { edge: 2 });
  },
  chapel: chapel("chapel", 10.8, 6.4, 5.4),
  oratory: chapel("oratory", 7.4, 5.8, 4.6),
};
const only = process.env.TOMBS?.split(",");
// Two at a time, because each one already bakes on several threads.
const queue = Object.keys(jobs).filter((k) => !only || only.includes(k));
await Promise.all([0, 1].map(async () => { for (let k; (k = queue.shift()); ) await jobs[k](); }));
void hypot;
