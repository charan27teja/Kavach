// The white ranges round Chowmahalla's northern court: verandahs of three cusped arches between pairs of pavilions with
// kiosks, the same on both sides, short wings at the north end and the north gate between them. Places are read from
// satellite pictures, heights from a photograph across the pool with a fitted camera (Commons, 5613292785). Origin on the axis of the court,
// 121 m north of the Khilwat hall; x east and z south on the palace's grid.
import { Model, PI, dark, mat } from "./kit.mjs";
import { base, crown, flat, inner, kiosk, lampPost, lime, pavilion, slab, verandah, weathered, wood } from "./parts/chowmahalla.mjs";
import { parch, wall } from "./parts/oldcity.mjs";
const m = new Model("chowmahalla-court"), tin = mat(0x9a9184, "concrete", 0.9), stone = mat(0xc9bba0, "stucco", 0.7);
const Y = 0.85, LOW = 4.9, HIGH = 6.6, D = 9.6, Z = 284, posts = [-316, -306, -291, -281.3, -266, -256.3, -242.4, -232].map((v) => v + Z);

for (const [t, front] of [[PI / 2, -28.8], [-PI / 2, 26.2]]) m.at(front, 0, 0, t, () => {
  const X = (v) => (t > 0 ? -v : v);
  /** Rooms behind an open verandah, set back from the pavilions. */
  const bay = (a, b, n, stairs) => m.at(X((a + b) / 2), 0, -0.9, 0, () => { const l = b - a; m.box(l, 6.2, D - 4.7, 0, 0, -D / 2 - 1.45, lime).box(l, 0.2, D - 4.9, 0, 6.2, -D / 2 - 1.45, flat); m.at(0, 0, -3.8, 0, () => crown(m, l, 6.2, 0, 0, 0.9)); verandah(m, l, n, Y, LOW, { stairs, deep: 3.8, w: n > 1 ? 0.78 : 0.42 }); });
  for (const v of posts) m.at(X(v), 0, 0, 0, () => pavilion(m, 5.7, D, Y, HIGH));
  for (let i = 0; i < 7; i++) i % 2 ? bay(posts[i] + 2.85, posts[i + 1] - 2.85, 3, [1]) : bay(posts[i] + 2.85, posts[i + 1] - 2.85, 1, []);
  bay(-43.4, posts[0] - 2.85, 3, [1]);
});
// The two corners and the wings beside the north gate.
for (const [x0, x1, z0, corner] of [[-29.7, -14.7, -53.4, -38.4], [11.8, 27.1, -51, 35.6]]) {
  const l = x1 - x0, x = (x0 + x1) / 2, c = (corner + (corner < 0 ? x0 : x1)) / 2, w = Math.abs(corner - (corner < 0 ? x0 : x1));
  m.box(w, LOW + 0.2, -43.4 - z0, c, 0, (z0 - 43.4) / 2, lime).box(w - 0.3, 0.2, -43.6 - z0, c, LOW + 0.2, (z0 - 43.4) / 2, flat);
  m.box(l, LOW + 0.9, -46.4 - z0, x, 0, (z0 - 46.4) / 2, lime).box(l - 0.4, 0.2, -46.8 - z0, x, LOW + 0.9, (z0 - 46.4) / 2, flat);
  m.at(x, 0, -43.6, 0, () => { verandah(m, l, 5, Y, LOW, { stairs: [2] }); m.at(0, 0, -2.8, 0, () => crown(m, l, LOW + 0.9, 0)); });
  for (const k of [x0 + 0.6, x1 - 0.6]) kiosk(m, k, LOW + 1.5, -47);
  m.at(x, 0, z0, PI, () => { crown(m, l, LOW + 0.9, 0); m.row(4, 3.4, (u) => m.panel(parch(1.2, 1.7, 0.5, true), [], 0.06, u, 1.2, 0, wood)); });
}
// North gate: one tall arch, a pierced parapet and a kiosk on every corner. Low walls and two cabins join it to the wings.
m.at(0, 0, -53, 0, () => {
  const H = 7.8; m.box(1.2, 0.2, 6.6, -3, 0, 0, base);
  for (const t of [0, PI]) m.at(0, 0, 0, t, () => {
    wall(m, -5.1, 5.1, H, [parch(3.8, 3.9, 1.8, true)], [], 1.4, 0, 0, 1.8, lime); m.ribbon(parch(4.3, 3.9, 2.1, true), 0.22, 0.12, 0, 0, 3.2, lime);
    for (const s of [-1, 1]) m.panel(parch(1, 2, 0.6, true), [], 0.06, s * 3.6, 1, 3.2, inner).box(0.3, H - 0.5, 0.14, s * 4.95, 0, 3.2, lime); crown(m, 10.2, H, 3.2, 0, 1.3);
  });
  for (const s of [-1, 1]) { m.box(3.1, H, 3.8, s * 3.55, 0, 0, lime); m.at(0, 0, 0, (s * PI) / 2, () => crown(m, 6.4, H, 5.1, 0, 1.3)); for (const k of [-2.6, 2.6]) kiosk(m, s * 4.5, H + 0.8, k, 1.15); }
  m.box(10, 0.3, 6.2, 0, H - 0.1, 0, tin).box(3.8, 5.6, 0.14, 0, 0, -1.6, wood);
});
m.box(8, 3.4, 0.45, -9.1, 0, -54.1, stone).box(6.6, 3.4, 0.45, 8.5, 0, -54.1, stone).box(2.8, 3.5, 2.6, -11.5, 0, -54.4, stone).box(3.2, 0.2, 3, -11.5, 3.5, -54.4, tin).box(1, 2, 0.1, -11.5, 0, -53.1, dark);
// South ends. East: a deeper block and the plain addition behind it. West: the annex that turns towards the clock tower.
m.box(13.2, 5.6, 8.4, 36.8, 0, 60.2, lime).box(12.8, 0.2, 8, 36.8, 5.6, 60.2, flat); m.at(36.8, 0, 64.4, 0, () => { crown(m, 13.2, 5.6, 0); m.row(4, 3.1, (x) => m.panel(parch(1.7, 2, 0.8, true), [], 0.06, x, 0.6, 0, inner).ribbon(parch(1.9, 2, 0.9, true), 0.14, 0.1, x, 0.6, 0, lime)); for (const s of [-1, 1]) kiosk(m, s * 6.1, 6.2, -0.5); }); m.at(30.2, 0, 60.2, -PI / 2, () => crown(m, 8.4, 5.6, 0));
m.box(7.2, 4.6, 45.8, 39.2, 0, 33.8, stone).box(6.8, 0.2, 45.4, 39.2, 4.6, 33.8, tin); for (const z of [24, 30, 41, 48]) m.box(1.4, 0.5, 1.4, 40.6, 4.7, z, tin);
m.box(20.6, 5, 5.6, -40.6, 0, 57.4, lime).box(20.8, 0.2, 9.4, -40.6, 5, 59.4, tin); m.at(-40.6, 0, 64.2, 0, () => verandah(m, 20.6, 7, 0.5, 5, { deep: 4, parapet: 0, stairs: [3] })); m.at(-40.6, 0, 64.2, 0, () => m.box(21, 0.18, 1.2, 0, 5, 0.3, weathered));
m.box(8.2, 5, 9.4, -52.5, 0, 69.3, lime).box(8.6, 0.2, 13.8, -52.5, 5, 67.2, tin); m.at(-48.4, 0, 69.3, PI / 2, () => m.row(3, 3, (x) => m.panel(parch(1.4, 1.9, 0.6, true), [], 0.06, x, 0.5, 0, wood)));
// Lamps and the old guns on the lawn.
for (const [x, z] of [[-18.5, -31], [16, -31], [-18.5, 58], [16, 58]]) lampPost(m, x, z);
const bronze = mat(0x3f4a44, "smooth", 0, 0.5, 0.6);
for (const s of [-1, 1]) m.at(s * 11.5 - 1, 0, 61.5, 0, () => m.box(0.9, 0.5, 1.8, 0, 0, 0, slab).rod([0, 0.75, -1.5], [0, 0.85, 1.5], 0.24, bronze, 12, 0.17));
await m.finish({ edge: 3.6, reach: 6, rays: 24 });
