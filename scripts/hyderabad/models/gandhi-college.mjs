// Gandhi Medical College, beside the hospital, inaugurated 2003. Four storeys round narrow light courts.
// Plan: the mapped outline, 145 x 59 m, satellite height 21 m. The north front follows the college's own photo: salmon curved bay with a
// tall window and a small dome over a two-storey portico, cream piers, and a salmon band with arches over the second floor.
import * as T from "three";
import { Model, PI, mat, cos, sin } from "./kit.mjs";
import { body, bow, frame, pane, plant, storeys } from "./civic.mjs";
const cream = mat(0xeadfc8, "plaster", 0.35), salmon = mat(0xdf9f7d, "plaster", 0.3), white = mat(0xf0eadc, "plaster", 0.2), stone = mat(0xbfa996, "plaster", 0.4), green = mat(0x2d6a4a, "smooth", 0, 0.55), pale = mat(0xe9ecdf, "smooth", 0, 0.6), paving = mat(0xb7afa2, "paving", 0.35), step = mat(0xb8b0a2, "concrete", 0.3);
const m = new Model("gandhi-college"), FH = 4.55, BASE = 1.1, TOP = BASE + 4 * FH + 0.4;
const ring = [[-67.5, -19.9], [-67.2, -22.3], [-72.3, -22.2], [-72.3, 22.6], [-56.9, 22.4], [-56.6, 28.7], [-46.9, 28.6], [-45.3, 22.6], [-45.3, 0.8], [-41.2, 0.8], [-41.3, 22.7], [-35.4, 23.6], [-35.3, 29.4], [-18, 29.5], [-17.6, 23.7], [-11.8, 24.1], [-11.9, 1.1], [-8.4, 1.2], [-8.4, 23.6], [18.5, 23.6], [18.5, 1.2], [22.6, 1.3], [22.6, 23.7], [72, 24.2], [72.3, -18.3], [40.1, -18.8], [39.9, -7.3], [37.5, -7.5], [37.1, -19.6], [22.8, -19.4], [22.5, -3.9], [19, -4], [18.8, -19.5], [-6.4, -19.5], [-6.4, -25.6], [-35, -25.6], [-35.3, -20], [-41, -19.9], [-40.9, -5.5], [-45.5, -5.5], [-45.6, -19.9]];
body(m, ring, [], TOP, cream, white, { parapet: 1.9, lip: 0.85, plinth: 1.1, base: stone });
storeys(m, ring, [], { floors: 4, height: FH, first: BASE, bay: 3.15, wide: 1.95, tall: 2.3, up: 0.9, wall: cream, shade: 0, bars: 3,
  skip: (side, i, k, n) => side === 34 && Math.abs(i - (n - 1) / 2) < 2.6,
  each: (w, side, n, a) => {
    if (w < 3) return;
    const y = BASE + 2 * FH;
    m.box(w, 1.05, 0.3, 0, y - 0.55, 0.15, salmon);
    if (n) for (let i = 0; i <= n; i++) if (side !== 34 || Math.abs(-w / 2 + i * a) > 8) for (const o of i === 0 ? [0.25] : i === n ? [-0.25] : [-0.3, 0.3]) m.box(0.3, TOP - 0.3, 0.55, -w / 2 + i * a + o, 0, 0.27, cream);
    for (let i = 0; i < n; i++) if (side !== 34 || Math.abs(i - (n - 1) / 2) > 2.6) { const x = -w / 2 + (i + 0.5) * a; m.panel([[-1.1, 0], [1.1, 0], ...bow(2.2, 0, 0.75, 8).reverse()], [], 0.16, x, y - 1.3, 0.02, salmon); m.box(2, 0.55, 0.14, x, BASE + 0.2, 0.07, salmon); }
  } });
// Entrance bay on the north front.
m.at(-20.7, 0, -25.6, PI, () => {
  const R = 11, half = 0.62, N = 12, Y0 = BASE + 2 * FH - 0.6, H = TOP + 2.6;
  const at = (a, r = R) => [sin(a) * r, cos(a) * r - R * cos(half)];
  // Salmon curved wall above the portico, higher in the middle.
  for (let i = 0; i < N; i++) {
    const a = -half + (2 * half * (i + 0.5)) / N, [x, z] = at(a), w = (2 * half * R) / N + 0.03, up = H + 1.5 * cos((a / half) * (PI / 2)) - Y0, glass = Math.abs(a) < half * 0.52;
    m.at(x, 0, z, a, () => {
      m.box(w, up, 0.4, 0, Y0, 0, salmon);
      if (glass) { m.box(w, 8.2, 0.08, 0, Y0 + 2.6, 0.22, pane[i % 3]); m.box(0.09, 8.2, 0.14, -w / 2, Y0 + 2.6, 0.26, white); for (let y = 0; y <= 8.2; y += 1.17) m.box(w, 0.09, 0.14, 0, Y0 + 2.6 + y, 0.26, white); }
      m.box(w, 0.35, 0.7, 0, Y0 + up, 0, white);
    });
  }
  m.slab([...Array.from({ length: N + 1 }, (_, i) => at(-half + (2 * half * i) / N)), [6, -3], [-6, -3]], [], H - 0.4, 0.3, white);
  for (const s of [-1, 1]) { m.box(0.7, 9, 0.5, s * 3.55, Y0 + 2.2, 2.05, white); for (const k of [2, 3]) m.box(4.4, 1.15, 1.7, s * 9.2, BASE + k * FH - 0.35, 0.85, salmon); m.box(3.6, FH * 2 - 1.8, 0.1, s * 9.2, BASE + 2 * FH + 1, 0.08, pane[1]); }
  // Small dome with its lantern.
  m.at(0, H - 0.4, -2.6, 0, () => { m.turn([[3.5, 0], [3.5, 0.9], [3.2, 1], [3.05, 1.7], [2.5, 2.6], [1.5, 3.25], [0.9, 3.45]], salmon, { seg: 32 }); m.turn([[0.9, 3.4], [0.75, 3.6], [0.75, 4.5], [1.05, 4.6], [0.7, 5.1], [0.1, 5.6], [0, 6]], white, { seg: 20 }); });
  // Portico: a flat slab two storeys up on paired columns, sign board, wide steps, doors in the shade.
  m.box(16.4, 1.1, 7.4, 0, Y0 - 1.1, 3.7, salmon); m.box(16.8, 0.3, 7.8, 0, Y0, 3.7, white); m.box(9, 1.15, 0.16, 0, Y0 - 1.05, 7.5, green); m.box(7.6, 0.4, 0.06, 0, Y0 - 0.68, 7.62, pale);
  for (const x of [-7.3, -2.9, 2.9, 7.3]) for (const o of [-0.45, 0.45]) m.cyl(0.36, 0.33, Y0 - 1.1, x + o, 0, 6.5, white, 16);
  m.box(11, Y0 - 2.4, 0.1, 0, 0.9, 0.1, pane[1]); for (let x = -5.5; x <= 5.5; x += 1.83) m.box(0.14, Y0 - 2.4, 0.2, x, 0.9, 0.14, frame); m.box(11, 0.4, 0.3, 0, 5, 0.18, cream);
  for (let i = 0; i < 6; i++) m.box(17 - i * 0.2, 0.16, 7.2 + (6 - i) * 0.38, 0, i * 0.16, (7.2 + (6 - i) * 0.38) / 2, step);
});
plant(m, [[-58, 4, 7, 6, 3], [-27, 8, 8, 6, 3.2], [5, 6, 7, 6, 3], [55, 4, 9, 6, 3]], TOP, cream);
m.slab([[-78, -40], [78, -40], [78, 34], [-78, 34]], [], -0.5, 0.54, paving);
void T;
await m.finish({ edge: 6, reach: 10 });
