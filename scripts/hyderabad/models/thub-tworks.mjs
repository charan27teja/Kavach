// T-Works beside T-Hub, opened 2023: a long shed behind pale translucent panels, with a glass hall at the end towards the
// car park and a black portal round its corner. Plan from the map, 72.5 x 38.3 m. The height of 15 m, the portal and the
// openings come from a frontal photograph of the glass end. X runs along the building towards the glass, Z to the road.
import * as T from "three";
import { Model, PI, mat } from "./kit.mjs";
import { curtain, letters } from "./hitec/parts.mjs";
const pale = mat(0xcfd3d3, "smooth", 0.06, 0.45, 0.1), rib = mat(0xb4babb, "smooth", 0.05, 0.5, 0.2), black = mat(0x1f2124, "smooth", 0.08, 0.5, 0.2), glass = mat(0x5a7278, "smooth", 0, 0.12, 0.38), bar = mat(0x2a2e31, "smooth", 0, 0.45, 0.4), base = mat(0xa49e92, "concrete", 0.4), roof = mat(0x5f6163, "concrete", 0.5), sky = mat(0xaebcc0, "smooth", 0, 0.2, 0.3), red = mat(0xd8372a, "smooth", 0, 0.5), plant = mat(0xc4c6c4, "smooth", 0.1, 0.5, 0.2), floor = mat(0x8d7a58, "smooth", 0, 0.6);
const m = new Model("thub-tworks"), A = 36.25, B = 19.15, H = 15;
// The body leaves the corner of the portal open.
m.slab([[-A + 0.4, -B + 0.4], [A - 0.4, -B + 0.4], [A - 0.4, B - 3.4], [A - 8.6, B - 3.4], [A - 8.6, B - 0.4], [-A + 0.4, B - 0.4]], [], 0, H - 0.5, base); m.box(2 * A - 1, 0.4, 2 * B - 1, 0, H - 0.5, 0, roof);
m.cornice(2 * A, 2 * B, [[-0.3, -0.45], [0, -0.4], [0, 0.35], [-0.6, 0.35], [-0.6, -0.4]], black, 0, H - 0.2, 0);
// Panels of a long side, seen from outside: from x0 to x1 above the ground floor.
const panels = (x0, x1, y0, y1) => { m.box(x1 - x0, y1 - y0, 0.45, (x0 + x1) / 2, y0, 0.05, pale); const n = Math.round((x1 - x0) / 1.2); m.row(n - 1, (x1 - x0) / n, (x) => m.box(0.04, y1 - y0, 0.06, x + (x0 + x1) / 2, y0, 0.29, rib)); };
for (const s of [1, -1]) m.at(0, 0, s * (B - 0.3), s > 0 ? 0 : PI, () => {
  // On the far side the drawing is mirrored, so the glass hall stays at the same end.
  const X = (x) => s * x, span = (a, b) => [Math.min(X(a), X(b)), Math.max(X(a), X(b))];
  panels(...span(-1.5, 26.8), 4, H - 0.5); panels(...span(-A, -11), 4, H - 0.5);
  const [w0, w1] = span(-11, -1.5); m.box(w1 - w0, H - 4.5, 0.3, (w0 + w1) / 2, 4, 0, black); m.at((w0 + w1) / 2, 0, 0.2, 0, () => curtain(m, 8.4, 6, { glass, frame: bar, floors: 2, bay: 2.1, y: 7.2 }));
  const [g0, g1] = span(1, 26.6); m.at((g0 + g1) / 2, 0, 0.1, 0, () => curtain(m, g1 - g0, 2.9, { glass, frame: bar, floors: 1, bay: 1.9, y: 1 }));
  for (const x of [-30, -20, -6]) m.box(4.4, 3.2, 0.2, X(x), 0, 0.12, x === -6 ? glass : black);
});
// Glass hall with its floors, stairs and columns behind the panes.
m.at(A - 0.3, 0, -4.2, PI / 2, () => { curtain(m, 29.8, H - 0.7, { glass, frame: bar, floors: 5, bay: 1.86, y: 0.1, z: 0.15 }); for (const y of [4.3, 8, 11.6]) m.box(29.6, 0.35, 0.1, 0, y, 0.26, floor); });
// Black portal round the corner: a blind wall with the name on the glass end, a deep recess on the road side.
m.box(0.7, H - 0.1, 8.5, A - 0.2, 0, B - 4.25, black); m.box(8.8, H - 0.1, 0.5, A - 4.4, 0, B - 3.2, black); m.box(8.8, 0.8, 3.2, A - 4.4, H - 0.9, B - 1.6, black); m.box(0.6, H - 0.1, 3.2, A - 8.7, 0, B - 1.6, black);
m.at(A - 4.6, 0, B - 2.9, 0, () => curtain(m, 6.6, H - 2, { glass, frame: bar, floors: 4, bay: 1.65, y: 0.2 }));

const word = "T-WORKS";
m.at(A + 0.16, 4.2, B - 2, PI / 2, () => [...word].forEach((c, i) => m.at(0, i * 1.18, 0, 0, () => side(c))));
function geometry(p, n) { return new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(p, 3)).setAttribute("normal", new T.BufferAttribute(n, 3)); }
/** A letter lying on its side, because the name runs upwards. */
function side(c) { const turned = new Model("t"); letters(turned, c, 1.25, 0, 0, 0, red, { bold: 0.22, depth: 0.14 }); for (const { p, n, m: w } of turned.chunks) { const q = p.slice(), k = n.slice(); for (let i = 0; i < p.length; i += 3) { q[i] = -p[i + 1]; q[i + 1] = p[i]; k[i] = -n[i + 1]; k[i + 1] = n[i]; } m.add(geometry(q, k), w); } }
// Roof: rows of roof lights, plant and a parapet.
for (let i = 0; i < 6; i++) m.box(2.2, 0.35, 30, -26 + i * 9.6, H - 0.15, 0, sky);
for (const [x, z, w, d, h] of [[-21, -8, 5, 4, 2.2], [-12, 8, 4, 6, 1.8], [16, -9, 6, 3.4, 2], [25, 6, 3, 3, 1.4]]) m.box(w, h, d, x, H - 0.1, z, plant);
// Stepped seats in front of the long side.
for (let i = 0; i < 6; i++) m.box(24, 0.16 * (i + 1), 0.9, 2, 0, B + 9 - i * 0.9, base);
await m.finish({ edge: 5, reach: 8 });
