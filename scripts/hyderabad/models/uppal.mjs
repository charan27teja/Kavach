// Rajiv Gandhi International Cricket Stadium, Uppal, as it stands since the last roofs were added after the 2023 World Cup.
// Two tall stands north and south with two levels of boxes, two low stands east and west, every one under fabric vaults
// hung from lattice masts. The ring, its gaps and the ends of the stands follow the mapped outlines and the 4 m height map.
// Rim, roof and floodlight heights were measured in an aerial photograph whose camera was fitted to that plan: rims 25 and
// 15 m, roof peaks 37 m, lights 48 m. Rows, boxes and window sizes are counted or estimated. The colours of the outside
// walls are those before the repainting of 2025.
// Angles are compass bearings from the middle of the ring. Not turned: +Z is south.
import { Model, PI, mat, sin, cos } from "./kit.mjs";
import { letters } from "./hitec/parts.mjs";
import * as T from "three";

const m = new Model("uppal"), SQUEEZE = 0.966, rad = (a) => (a * PI) / 180;
const raw = mat(0xb9b2a6, "concrete", 0.5), step = mat(0xa9a49a, "concrete", 0.5), pink = mat(0xd9bcab, "plaster", 0.4), sand = mat(0xc7a488, "plaster", 0.4), cream = mat(0xeadfae, "plaster", 0.35), white = mat(0xe9e8e4, "plaster", 0.3),
  paint = mat(0xc64a28, "plaster", 0.25), shade = mat(0x4a4641, "concrete", 0.4), pane = mat(0x39434b, "smooth", 0, 0.2, 0.3), blue = mat(0x2f6f9a, "smooth", 0, 0.15, 0.35), steel = mat(0xd3d6d6, "smooth", 0.1, 0.45, 0.3), grey = mat(0x8d9496, "smooth", 0.1, 0.45, 0.4),
  cloth = mat(0xf0ece0, "smooth", 0.12, 0.6), seat = [mat(0xe2551f, "smooth", 0.06, 0.5), mat(0xd44a1d, "smooth", 0.06, 0.5), mat(0x5b3a33, "smooth", 0.06, 0.6)], turf = [mat(0x5f8a3c, "grass", 0.3), mat(0x6d9845, "grass", 0.3)], clay = mat(0xb59a6c, "dirt", 0.3), line = mat(0xf4f4f0, "smooth", 0, 0.7),
  lamp = mat(0xf7f6ee, "smooth", 0, 0.3), black = mat(0x202326, "smooth", 0, 0.4), pave = mat(0xb4aa9c, "paving", 0.4), sign = mat(0x274a86, "smooth", 0.05, 0.4), green = mat(0x4f7c64, "smooth", 0.05, 0.25, 0.2);

const at = (a, r, y) => [r * sin(rad(a)), y, -r * cos(rad(a))];
const tri = (list, mt) => { const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(list.flat(), 3)); g.computeVertexNormals(); m.add(g, mt); };
/** Carry a section [[radius, height], …] round the ring. A section going outward faces up, one going up faces the field. */
function sweep(section, a0, a1, mt, pitch = 2) {
  const n = Math.max(1, Math.round((a1 - a0) / pitch)), out = [];
  for (let i = 0; i < n; i++) { const p = a0 + ((a1 - a0) * i) / n, q = a0 + ((a1 - a0) * (i + 1)) / n;
    for (let k = 1; k < section.length; k++) { const A = at(p, ...section[k - 1]), B = at(q, ...section[k - 1]), C = at(p, ...section[k]), D = at(q, ...section[k]); out.push(A, B, C, C, B, D); } }
  tri(out, mt);
}
/** Closed beam round the ring, with ends. */
function beam(r0, r1, y0, y1, a0, a1, mt, pitch = 2) { sweep([[r0, y0], [r0, y1], [r1, y1], [r1, y0], [r0, y0]], a0, a1, mt, pitch); end([[r0, y0], [r1, y0], [r1, y1], [r0, y1]], a0, mt); end([[r0, y0], [r1, y0], [r1, y1], [r0, y1]], a1, mt); }
/** Flat wall across the ring at one bearing, seen from both sides. */
function end(poly, a, mt) { const f = T.ShapeUtils.triangulateShape(poly.map((p) => new T.Vector2(...p)), []), v = f.flatMap((t) => t.map((i) => at(a, ...poly[i]))); tri(v, mt); tri(f.flatMap((t) => [t[0], t[2], t[1]].map((i) => at(a, ...poly[i]))), mt); }
/** Frame on the ring: +Z looks outward, X runs along the wall. */
const face = (a, r, fn, y = 0) => m.at(r * sin(rad(a)), y, -r * cos(rad(a)), PI - rad(a), fn);
const rod = (a, b, r, mt, seg = 5) => m.rod(at(...a), at(...b), r, mt, seg);
const noise = (n) => { const v = sin(n * 91.7 + 13.1) * 9631.7; return v - Math.floor(v); };

/** Rows of seats between two bearings, cut by aisles. */
function rows(n, r, y, run, rise, a0, a1, seed) {
  const blocks = Math.max(1, Math.round((a1 - a0) / 7.6)), w = (a1 - a0) / blocks, gap = 0.36;
  const steps = []; for (let i = 0; i < n; i++) steps.push([r + i * run, y + i * rise], [r + (i + 1) * run, y + i * rise]); sweep([[r, y - 0.2], ...steps], a0, a1, step);
  for (let b = 0; b < blocks; b++) { const p = a0 + b * w + gap, q = a0 + (b + 1) * w - gap, k = noise(seed + b * 3.3), c = seat[k > 0.95 ? 2 : k > 0.45 ? 0 : 1];
    for (let i = 0; i < n; i++) { const R = r + i * run + run * 0.42, Y = y + i * rise; sweep([[R, Y + 0.1], [R, Y + 0.42], [R + run * 0.36, Y + 0.44], [R + run * 0.42, Y + 0.84], [R + run * 0.5, Y + 0.84], [R + run * 0.52, Y + 0.1]], p, q, c, 2.6); } }
}
/** Fabric vaults between arched radial trusses, hung by lattice girders from a row of masts. */
function roof(a0, a1, n, { front, crest, back, peak, foot, rim, vault }) {
  const w = (a1 - a0) / n, high = (t) => { const [r0, y0] = back, [r1, y1] = crest, [r2, y2] = front; const u = r0 + (r2 - r0) * t; return [u, (y0 * (u - r1) * (u - r2)) / ((r0 - r1) * (r0 - r2)) + (y1 * (u - r0) * (u - r2)) / ((r1 - r0) * (r1 - r2)) + (y2 * (u - r0) * (u - r1)) / ((r2 - r0) * (r2 - r1))]; };
  const S = 7, K = 8, spot = (a, i, k, drop = 0) => { const [r, y] = high(k / K); return at(a + (w * i) / S, r, y + vault * sin((PI * i) / S) - drop); };
  for (let b = 0; b < n; b++) { const a = a0 + b * w, up = [], down = [];
    for (let k = 0; k < K; k++) for (let i = 0; i < S; i++) { const q = [spot(a, i, k), spot(a, i + 1, k), spot(a, i, k + 1), spot(a, i + 1, k + 1)], l = [spot(a, i, k, 0.05), spot(a, i + 1, k, 0.05), spot(a, i, k + 1, 0.05), spot(a, i + 1, k + 1, 0.05)]; up.push(q[0], q[2], q[1], q[1], q[2], q[3]); down.push(l[0], l[1], l[2], l[2], l[1], l[3]); }
    const smooth = (list, s) => { const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(list.flat(), 3)); g.computeVertexNormals(); m.add(g, s); }; smooth(up, cloth); smooth(down, cloth);
    // Purlins arch from truss to truss under the cloth, the front one stronger.
    for (const k of [2, 4, 6, 8]) for (let i = 0; i < S; i++) m.rod(spot(a, i, k, 0.14), spot(a, i + 1, k, 0.14), k === 8 ? 0.13 : 0.08, grey, 4); }
  for (let j = 0; j <= n; j++) { const a = a0 + j * w, inside = (s) => a + s * w >= a0 - 0.01 && a + s * w <= a1 + 0.01;
    // Arched radial truss: two chords and a zigzag.
    for (let k = 0; k < K; k++) { const [r, y] = high(k / K), [s, z] = high((k + 1) / K), d = (i) => 0.35 + 1.05 * sin((PI * i) / K); rod([a, r, y], [a, s, z], 0.12, grey); rod([a, r, y - d(k)], [a, s, z - d(k + 1)], 0.12, grey); rod(k % 2 ? [a, r, y] : [a, r, y - d(k)], k % 2 ? [a, s, z - d(k + 1)] : [a, s, z], 0.07, grey, 4); }
    // Mast, its legs to the rim and the lattice girder that carries the vaults.
    rod([a, foot[0], foot[1]], [a, peak[0], peak[1]], 0.2, steel, 6); rod([a, foot[0] + 0.9, foot[1] + 1], [a, peak[0], peak[1]], 0.11, steel, 4);
    for (const s of [-0.5, 0.5]) if (inside(s)) { rod([a + s * w, ...rim], [a, ...peak], 0.13, steel); rod([a, ...foot], [a + s * w, ...rim], 0.15, steel); }
    const [r1, y1] = high(0.72), L = 9, g = (t, side, up) => { const r = peak[0] + (r1 - peak[0]) * t, y = peak[1] + (y1 - peak[1]) * t; return [a + side * 0.24 * (1 - t * 0.4), r, y + up]; };
    for (let i = 0; i < L; i++) { const t = i / L, u = (i + 1) / L; for (const s of [-1, 1]) { rod(g(t, s, 0), g(u, s, 0), 0.08, steel, 4); rod(g(t, s, 0), g(u, 0, 0.75 * (1 - u) + 0.1), 0.045, steel, 3); } rod(g(t, 0, 0.75 * (1 - t) + 0.1), g(u, 0, 0.75 * (1 - u) + 0.1), 0.08, steel, 4); rod(g(t, -1, 0), g(u, 1, 0), 0.04, steel, 3); }
    if (j < n) { rod([a, ...rim], [a + w / 2, ...rim], 0.13, steel); rod([a + w / 2, ...rim], [a + w, ...rim], 0.13, steel); rod([a, rim[0] - 0.4, rim[1] - 3], [a + w, rim[0] - 0.4, rim[1] - 3], 0.1, steel); }
    if (j < n) for (const s of [0.25, 0.75]) { const [r, y] = high(1); face(a + s * w, r + 0.2, () => m.box(0.9, 0.5, 0.35, 0, y + vault * 0.72 + 0.1, 0, lamp)); } }
}

m.at(0, 0, 0, 0, () => {
  // Outfield mown in lanes, boundary, 30-yard ring and the square.
  const R = 71.5, lanes = 20, w = (2 * R) / lanes;
  for (let i = 0; i < lanes; i++) { const x0 = -R + i * w, x1 = x0 + w, h = (x) => Math.sqrt(Math.max(0, R * R - x * x)), n = 4, top = [], low = []; for (let k = 0; k <= n; k++) { const x = x0 + (w * k) / n; top.push([x, -h(x)]); low.push([x, h(x)]); } m.slab([...top, ...low.reverse()], [], 0.02, 0.1, turf[i % 2]); }
  sweep([[66, 0.16], [66.35, 0.16]], 0, 360, line, 3); sweep([[68.2, 0.1], [68.2, 1.0], [68.45, 1.0], [68.45, 0.1]], 0, 360, blue, 3);
  m.box(27, 0.03, 24, 0, 0.12, 0, turf[1]); for (let i = -4; i <= 4; i++) m.box(2.9, 0.03, 20.1, i * 3.05, 0.14 + (i === 0 ? 0.01 : 0), 0, i === 0 ? mat(0xcdb98c, "dirt", 0.2) : i % 2 ? clay : turf[0]);
  for (const s of [-1, 1]) { m.box(2.64, 0.02, 0.07, 0, 0.18, s * 10.06, line).box(3.6, 0.02, 0.07, 0, 0.18, s * 8.84, line); for (const x of [-0.11, 0, 0.11]) m.cyl(0.025, 0.025, 0.72, x, 0.17, s * 10.06, line, 6);
    const arc = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * PI; arc.push([27.4 * cos(a), s * (10.06 + 27.4 * sin(a))]); } for (let i = 0; i < 24; i++) m.rod([arc[i][0], 0.17, arc[i][1]], [arc[i + 1][0], 0.17, arc[i + 1][1]], 0.06, line, 3); m.box(0.12, 0.05, 20.2, s * 27.4, 0.15, 0, line); }

  const NORTH = [336, 389], SOUTH = [130.5, 240], EAST = [389, 488], WEST = [245.5, 336];
  // Lower tier: one ring at the edge of the field, open at the two ends of the south stand.
  for (const [a, b] of [[245.5, 488], [130.5, 240]]) { sweep([[72, 0], [72, 1.5], [73.1, 1.5]], a, b, white); rows(11, 73.1, 1.35, 0.98, 0.34, a, b, a); end([[72, 0], [72, 1.6], [84, 5.6], [84, 0]], a, paint); end([[72, 0], [72, 1.6], [84, 5.6], [84, 0]], b, paint); }

  // Low stands.
  for (const [a, b] of [EAST, WEST]) {
    sweep([[83.9, 4.7], [85.6, 4.7], [85.6, 6.1]], a, b, step); sweep([[85.6, 6.1], [85.6, 7.0], [85.8, 7.0], [85.8, 6.0]], a, b, white); rows(27, 86.2, 6.1, 0.98, 0.31, a, b, a + 7);
    sweep([[112.6, 14.2], [115.6, 14.2], [115.6, 15.3]], a, b, step); sweep([[115.6, 15.3], [116.6, 15.3], [116.6, 13.1], [115.4, 13.1], [115.4, 13.6], [86, 5.4]], a, b, sand);
    // Open frame outside: piers, raking beams, two floors behind.
    const n = Math.round((b - a) / 3.6); for (let i = 0; i <= n; i++) { const p = a + ((b - a) * i) / n; face(p, 115.9, () => m.box(1.35, 13.4, 1.5, 0, 0, 0, sand)); for (const s of [-0.28, 0.28]) end([[92, 5.6], [115.4, 12.9], [115.4, 13.7], [92, 7.0]], p + s, raw); }
    beam(104, 114.6, 4.1, 4.6, a, b, white); beam(104, 114.6, 8.4, 8.8, a, b, raw); beam(114.4, 114.7, 4.6, 5.6, a, b, white); sweep([[104, 11], [104, 0]], a, b, shade); for (let i = 0; i < n; i += 3) face(a + ((b - a) * (i + 0.5)) / n, 108, () => m.box(5.4, 3.9, 6, 0, 0, 0, i % 2 ? white : cream));
    // Entrances cut into the tier.
    const k = 6; for (let i = 0; i < k; i++) face(a + ((b - a) * (i + 0.5)) / k, 97.5, () => m.box(3.3, 1.9, 3.4, 0, 9.0, 0, white).box(2.5, 1.7, 0.1, 0, 9.05, -1.72, shade));
    end([[84, 0], [84, 5.4], [86, 7.0], [115.6, 15.3], [115.6, 0]], a, paint); end([[84, 0], [84, 5.4], [86, 7.0], [115.6, 15.3], [115.6, 0]], b, paint);
  }
  roof(390.5, 486.5, 14, { back: [117, 17.2], crest: [105, 20.6], front: [91, 20.4], peak: [119.5, 25.2], foot: [116.8, 14.2], rim: [118.4, 17.6], vault: 1.5 });
  roof(247, 334.5, 13, { back: [117, 17.2], crest: [105, 20.6], front: [91, 20.4], peak: [119.5, 25.2], foot: [116.8, 14.2], rim: [118.4, 17.6], vault: 1.5 });
  // Big screen below the east roof.
  face(436, 113.6, () => { m.box(12.4, 5.2, 0.7, 0, 14.6, 0, grey).box(11.4, 4.3, 0.1, 0, 15.1, -0.42, black); });

  // Tall stands.
  for (const [a, b, bays] of [[...NORTH, 8], [...SOUTH, 17]]) {
    // Two levels of boxes.
    sweep([[83.9, 4.7], [87.6, 4.7], [87.6, 12.2]], a, b, pane); beam(85.0, 88, 7.9, 9.0, a, b, white); beam(84.6, 88, 11.3, 12.7, a, b, white); sweep([[84.6, 11.28], [88, 11.28]].reverse(), a, b, shade); beam(85.3, 85.5, 4.7, 5.6, a, b, white); beam(85.2, 85.4, 9.0, 9.7, a, b, white);
    const n = Math.round((b - a) / 3.25); for (let i = 0; i <= n; i++) face(a + ((b - a) * i) / n, 87.3, () => m.box(0.45, 7, 1.1, 0, 4.7, 0, i % 4 ? white : paint)); for (let i = 0; i < n; i++) for (const y of [4.75, 9.05]) face(a + ((b - a) * (i + 0.5)) / n, 86.3, () => m.box(4.4, 0.75, 0.5, 0, y, 0, seat[1]));
    rows(28, 86.8, 12.75, 0.97, 0.405, a, b, a + 21); sweep([[113.9, 23.7], [116.6, 23.7], [116.6, 25.1], [117.6, 25.1], [117.6, 23.1], [88, 11.9]], a, b, raw);
    const k = Math.round((b - a) / 13); for (let i = 0; i < k; i++) face(a + ((b - a) * (i + 0.5)) / k, 98.5, () => m.box(3.4, 2.0, 3.6, 0, 16.6, 0, white).box(2.6, 1.8, 0.1, 0, 16.7, -1.82, shade));
    for (const e of [a, b]) { end([[84, 0], [84, 12.8], [86.5, 13.6], [116.6, 25.2], [116.6, 14.7], [116.6, 0]], e, white); }
    // Block below: piers, cream panels and strip windows. Open frames, a band and hoardings above.
    sweep([[116.7, 14.7], [116.7, 0]], a, b, cream); sweep([[104, 14.72], [118.1, 14.72]], a, b, step); sweep([[104, 18.4], [104, 14.7]], a, b, shade); beam(116.5, 118.2, 13.1, 14.8, a, b, pink); beam(116.5, 118, 0, 1.5, a, b, sand); beam(116.2, 117.9, 17.0, 18.2, a, b, sand);
    for (let i = 0; i < n; i++) { const p = a + ((b - a) * i) / n, c = p + (b - a) / n / 2, front = a > 100 && a < 200 && c > 181 && c < 197, side = a > 100 && a < 200 && c > 213 && c < 219;
      face(p, 117.2, () => m.box(1.9, 13.2, 1.7, 0, 0, 0, pink)); if (i === n - 1) face(b, 117.2, () => m.box(1.9, 13.2, 1.7, 0, 0, 0, pink));
      face(p, 116.6, () => m.box(0.95, 8.4, 1.4, 0, 14.7, 0, white)); for (const s of [-0.18, 0.18]) end([[93, 12.6], [116.4, 21.4], [116.4, 23.2], [93, 13.9]], p + s, raw);
      if (!front) face(c, 116.75, () => { for (const y of side ? [7.4, 10.9] : [3.5, 7.2, 10.9]) { m.box(4.5, 1.55, 0.14, 0, y, 0, pane).box(4.7, 0.12, 0.4, 0, y - 0.1, 0.05, white); for (const x of [-1.1, 0, 1.1]) m.box(0.07, 1.5, 0.2, x, y, 0, white); } });
      face(c, 118.9, () => m.box((118 * rad(b - a)) / n - 0.95, 2.7, 0.14, 0, 22.7, 0, white)); face(p, 118.1, () => m.box(0.6, 2.4, 1.3, 0, 22.4, 0, raw)); }
    roof(a + 0.6, b - 0.6, bays, { back: [118, 27], crest: [103, 31], front: [85, 30.2], peak: [118.6, 36.9], foot: [118.8, 14.9], rim: [121.2, 26.4], vault: 2.0 });
    // Sight screen in the lower tier.
    face((a + b) / 2, 77.6, () => m.box(17, 6.2, 0.5, 0, 0.6, 0, line).box(17.4, 0.25, 8, 0, 6.7, 3.6, white));
  }
  // Main entrance in the middle of the south stand: glass between piers, a green canopy on white struts, round steps.
  for (let i = 0; i < 5; i++) face(182.4 + i * 3.3, 117.5, () => m.box(3.6, 11.6, 0.2, 0, 1.6, 0, blue)); for (let i = 0; i < 6; i++) face(180.75 + i * 3.3, 118.1, () => m.box(2.0, 14.9, 2.4, 0, 0, 0, pink));
  sweep([[118, 6.9], [128, 6.3], [128.1, 5.8], [118, 6.3]], 180.6, 197.4, green, 1.6); sweep([[128.1, 6.45], [128.3, 6.45], [128.3, 5.7]], 180.6, 197.4, white, 1.6); for (let i = 0; i < 6; i++) { const a = 180.75 + i * 3.3; for (const s of [-1.5, 0, 1.5]) if (a + s > 180.6 && a + s < 197.4) rod([a, 119.3, 14.2], [a + s, 127.2, 6.5], 0.11, steel); if (i % 5 === 0 || i === 2 || i === 3) m.cyl(0.32, 0.32, 5.9, ...[at(a, 126.4, 0)].flatMap(([x, , z]) => [x, 0, z]), white, 10); }
  for (let i = 0; i < 9; i++) sweep([[118, 1.55 - i * 0.17], [120 + i * 0.75, 1.55 - i * 0.17], [120 + i * 0.75, 1.38 - i * 0.17]], 181.4 - i * 0.12, 196.6 + i * 0.12, i % 2 ? step : raw, 1.6);
  [["CRICKET STADIUM", 184.2], ["INTERNATIONAL", 189.2], ["RAJIV GANDHI", 193.8]].forEach(([word, a]) => face(a, 119.5, () => { m.box(9.4, 1.35, 0.16, 0, 14.75, -0.12, sign); letters(m, word, 0.72, 0, 15.05, 0, line, { bold: 0.2, depth: 0.06 }); }));
  // Side entrance with a flat porch.
  sweep([[118, 4.9], [122.5, 4.9], [122.5, 4.5], [118, 4.5]], 212.6, 219.4, grey, 1.7); for (let i = 0; i < 6; i++) sweep([[118, 1.5 - i * 0.25], [121 + i * 0.6, 1.5 - i * 0.25], [121 + i * 0.6, 1.25 - i * 0.25]], 213.4, 218.6, step, 1.7);

  // Floodlights.
  for (const a of [39, 89, 128.5, 221, 268, 333]) { const [x, , z] = at(a, 126, 0); m.cyl(0.95, 0.42, 39.5, x, 0, z, grey, 14).cyl(1.5, 1.5, 0.6, x, 0, z, raw, 14);
    m.at(x, 39, z, -rad(a), () => { m.box(8.6, 0.3, 1.5, 0, -0.3, 0, grey); m.at(0, 0, 0, 0, () => { for (const u of [-3.6, -1.2, 1.2, 3.6]) m.rod([u, 0, 0], [u, 9.2, 1.5], 0.1, grey, 4); for (let r = 0; r < 6; r++) { m.box(8.4, 0.12, 0.18, 0, 0.9 + r * 1.55, 0.15 + r * 0.25, grey); for (let c = 0; c < 9; c++) m.box(0.66, 0.66, 0.4, -3.7 + c * 0.925, 1.1 + r * 1.55, 0.38 + r * 0.25, grey).box(0.56, 0.56, 0.05, -3.7 + c * 0.925, 1.15 + r * 1.55, 0.61 + r * 0.25, lamp); } }); }); }
  // Paved ring round the outside.
  sweep([[104, 0.07], [122.5, 0.07]], 0, 360, pave, 3);
});
for (const c of m.chunks) for (let i = 0; i < c.p.length; i += 3) c.p[i] *= SQUEEZE;
await m.finish({ edge: 9, reach: 9, rays: 24 });
