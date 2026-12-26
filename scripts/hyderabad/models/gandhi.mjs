// Gandhi Hospital, Musheerabad: the main block of 2003, ground floor and seven more. The state's largest public hospital.
// Plan: the mapped outline, 94 x 116 m with its light courts. Its west side is the long front with the arched glass strip over the
// entrance, as in the photo from the north-west; the strip closes a shallow recess that the outline shows there.
// Eight rows of windows, heights from the photo's proportions; the roof rooms bring it to the 43 m the satellites measured.
import * as T from "three";
import { Model, PI, mat, seeded } from "./kit.mjs";
import { body, bow, frame, pane, plant, porch, storeys } from "./civic.mjs";
const cream = mat(0xe8dcc6, "plaster", 0.35), salmon = mat(0xdba183, "plaster", 0.3), white = mat(0xefe9dc, "plaster", 0.2), stone = mat(0xb9a593, "plaster", 0.4), green = mat(0x2f6b45, "smooth", 0, 0.55), unit = mat(0xd9dad6, "smooth", 0.1, 0.6), paving = mat(0xb7afa2, "paving", 0.35);
const m = new Model("gandhi"), FLOORS = 8, FH = 4.35, BASE = 1, TOP = BASE + FLOORS * FH + 0.6;
const ring = [[8.9, -3.1], [12.3, -3.5], [11.8, -12.6], [8.9, -12.9], [9.1, -16.5], [21.7, -16.7], [21.3, -10.3], [39, -10.6], [38.6, -24.3], [47.2, -24.2], [46.9, -41.9], [38.8, -42.1], [38.7, -58.2], [-35.3, -58.2], [-35.2, -52], [-47, -51.9], [-47, 51.5], [-7.5, 53.3], [-7.5, 48.1], [-4.6, 48.3], [-4.8, 51.8], [4.4, 51.9], [4, 58.2], [16.5, 57.9], [16.6, 52.1], [38.2, 52], [38.1, 30.8], [47.2, 30.3], [46.9, 13.1], [37.8, 13.6], [38.1, 1.5], [9.5, 2.1]],
  holes = [[[22.1, 11.4], [22.2, 37.8], [16.7, 37.8], [16.9, 11.4]], [[4.2, -24.4], [4.5, -17], [0.5, -17.2], [0.2, -23.9]], [[-7.9, -24.1], [-7.6, -17.3], [-11, -16.9], [-11.3, -23.7]], [[-29.9, -16.4], [-14.9, -16.3], [-15.5, -10.6], [-17.7, -10.4], [-17.5, 2], [-30.1, 1.9]]];
body(m, ring, holes, TOP, cream, white, { parapet: 1.6, lip: 0.55, plinth: 1.1, base: stone });
const FRONT = 15; // the west wall
storeys(m, ring, holes, { floors: FLOORS, height: FH, first: BASE, bay: 3.3, wide: 1.75, tall: 1.6, up: 1.05, wall: cream, shade: 0.45,
  skip: (side, i, k, n) => side === FRONT && Math.abs(i - (n - 1) / 2) < 2.1,
  each: (w, side, n, a) => {
    if (side >= 100 || w < 6) return;
    // Salmon strips beside the corners, pale strips between groups of windows, and a few cooling units.
    for (const s of [-1, 1]) m.box(0.95, TOP - 0.3, 0.16, s * (w / 2 - 0.5), 0, 0.08, salmon);
    for (let i = 4; i < n - 1; i += 4) if (side !== FRONT || Math.abs(-w / 2 + i * a) > 7.5) m.box(0.8, TOP - 0.3, 0.2, -w / 2 + i * a, 0, 0.1, white);
    for (let i = 0; i < n; i++) for (let k = 0; k < FLOORS; k++) if (seeded(side * 3 + i * 5.3 + k * 11.9) > 0.86 && (side !== FRONT || Math.abs(i - (n - 1) / 2) > 3)) m.box(0.8, 0.55, 0.42, -w / 2 + (i + 0.5) * a + 1.25, BASE + k * FH + 0.5, 0.22, unit);
  } });
// The entrance axis on the west front.
m.at(-47, 0, 0, -PI / 2, () => {
  const W = 11.6, G = 5.4;
  m.panel([[-W / 2, 0], [W / 2, 0], ...bow(W, TOP + 1, 3).reverse()], [[[-G / 2, 9.6], [G / 2, 9.6], [G / 2, 15.4], [-G / 2, 15.4]], [[-G / 2, 17], [G / 2, 17], ...bow(G, TOP - 1.2, 2.2).reverse()]], 0.9, 0, 0, 0, white);
  m.panel([[-G / 2, 9.6], [G / 2, 9.6], ...bow(G, TOP - 1.2, 2.2).reverse()], [], 0.05, 0, 0, 0.2, pane[2]);
  for (let i = 1; i < 4; i++) m.box(0.1, TOP - 9.8, 0.12, -G / 2 + (i * G) / 4, 9.6, 0.32, frame); for (let y = 11; y < TOP; y += 1.45) m.box(G, 0.08, 0.12, 0, y, 0.32, frame);
  for (const s of [-1, 1]) m.box(0.5, TOP + 0.6, 0.35, s * (W / 2 - 0.3), 0, 1, salmon);
  m.at(0, 0, 0.9, 0, () => { porch(m, 15, 9.5, 6.2, white, green, { rise: 1.6, posts: 2, pair: 1.3 }); m.box(9, 4.4, 0.2, 0, 0.6, 0.1, pane[1]); for (const x of [-3, 0, 3]) m.box(0.14, 4.4, 0.24, x, 0.6, 0.14, frame); });
});
// Low arched porches of the emergency entrance along the north side.
m.at(-6, 0, -58.2, PI, () => {
  for (let i = 0; i < 4; i++) { const x = -21 + i * 11.2; m.box(11, 0.4, 8.6, x, 4.7, 4.9, white); m.panel([[-5.5, 3.5], [5.5, 3.5], [5.5, 5.3], [-5.5, 5.3]], [[[-4.8, 3.51], [4.8, 3.51], ...bow(9.6, 3.6, 1.05).reverse()]], 0.3, x, 0, 8.9, white); for (const s of [-1, 1]) m.box(0.5, 4.7, 0.5, x + s * 5.2, 0, 8.9, white); }
});
plant(m, [[-30, -40, 9, 7, 4.2], [20, -44, 8, 6, 3.6], [-34, 20, 7, 9, 4.2], [-4, 34, 10, 6, 3.4], [31, 40, 6, 8, 3.6], [0, -8, 7, 5, 4.4]], TOP, cream);
for (let i = 0; i < 26; i++) { const x = -40 + seeded(i * 7) * 74, z = 6 + seeded(i * 13) * 42; if (x > 14 && x < 25) continue; m.box(1.2 + seeded(i) * 1.6, 0.8, 1.1, x, TOP, z, unit); }
m.slab([[-64, -70], [52, -70], [52, 62], [-64, 62]], [], -0.5, 0.54, paving);
void T;
await m.finish({ edge: 6, reach: 11 });
