// Chowmahalla's southern court on its mapped outlines: Afzal Mahal north of the pool, Tahniyat Mahal south of it, and the
// long side ranges with Aftab and Mahtab Mahal at their middles. Origin is 163 m south of the Khilwat hall.
import { Model, PI, dark, mat } from "./kit.mjs";
import { column } from "./deccan.mjs";
import { parch, rect, urn } from "./parts/oldcity.mjs";
const yellow = mat(0xe6cf95, "stucco", 0.5), white = mat(0xefebdf, "stucco", 0.4), stone = mat(0xb9b0a0, "ashlar", 0.6), roof = mat(0xa9a194, "concrete", 0.7), screen = mat(0x6f7370, "smooth", 0, 0.6), shut = mat(0x6d4a35, "smooth", 0, 0.7), water = mat(0x3a5d52, "smooth", 0, 0.08, 0.15), paving = mat(0xb7ab97, "paving", 0.4);
const m = new Model("chowmahalla-south");

const cornice = (l, y, z, x = 0, h = 1.05) => m.box(l + 0.5, 0.35, 0.5, x, y - 0.6, z, white).corbels(l, 0.8, 0.35, 0.55, x, y - 0.35, z, white, 0.3).box(l + 1.5, 0.22, 1.5, x, y, z + 0.3, white).rail(l, h, x, y + 0.22, z - 0.1, white, 0.46, 3.4);
/** Tall window with a moulded frame and a small pediment. */
const window = (x, y, z, w = 1.5, h = 2.9) => { m.box(w + 0.5, h + 0.3, 0.14, x, y, z, white).box(w, h, 0.08, x, y + 0.1, z + 0.08, shut).box(0.07, h, 0.05, x, y + 0.1, z + 0.14, white).box(w + 0.9, 0.18, 0.4, x, y + h + 0.3, z + 0.1, white); m.panel([[-w / 2 - 0.45, 0], [w / 2 + 0.45, 0], [0, 0.6]], [], 0.3, x, y + h + 0.48, z, white); };
/** Colonnade of n bays between x0 and x1, glazed behind the columns. */
const colonnade = (x0, x1, n, y, h, z, deep, glazed = true) => {
  const b = (x1 - x0) / n, x = (x0 + x1) / 2;
  for (let i = 0; i <= n; i++) column(m, h * 0.062, h, x0 + i * b, y, z - 0.45, white, 14);
  m.box(x1 - x0 + 0.8, 0.9, 0.9, x, y + h, z - 0.45, white);
  if (glazed) m.row(n, b, (u) => { m.box(b - 0.7, h, 0.06, x + u, y, z - 0.8, screen); for (const k of [-0.25, 0, 0.25]) m.box(0.07, h, 0.08, x + u + k * b, y, z - 0.76, white); for (const k of [0.3, 0.62]) m.box(b - 0.7, 0.08, 0.08, x + u, y + h * k, z - 0.76, white); });
  else { m.box(x1 - x0, h + 0.9, 0.3, x, y, z - deep, yellow); m.row(n, b, (u, i) => { if (i % 2) window(x + u, y + 0.2, z - deep + 0.16, 1.2, 2.3); }); }
};
const turret = (x, z, y, w = 5) => m.at(x, y, z, 0, () => { m.box(w, 2.3, w, 0, 0, 0, yellow); m.ring(4, () => { m.box(w * 0.5, 1.1, 0.1, 0, 0.7, w / 2, white); cornice(w, 2.4, w / 2, 0, 0.7); }); for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(0.5, 1.2, 0.5, (a * w) / 2, 2.5, (b * w) / 2, white); });
/** Palace block W × D with y0 plinth: colonnaded centre between two solid ends on each listed front. */
const palace = (W, D, y0, H, mid, bays, fronts) => {
  m.box(W + 1, y0, D + 1, 0, 0, 0, stone).box(W, H, D - 3.4, 0, y0, 0, yellow).box(W - 0.4, 0.25, D - 0.4, 0, y0 + H - 0.05, 0, roof);
  for (const t of [0, PI]) m.at(0, 0, 0, t, () => {
    const z = D / 2, open = fronts.includes(t), e = (W - mid) / 2;
    for (const s of [-1, 1]) { const x = s * (mid / 2 + e / 2); m.box(e, H, 2.4, x, y0, z - 1.2, yellow); window(x, y0 + 0.9, z, 1.7, 3); for (const k of [-1, 1]) m.box(0.7, H - 0.6, 0.16, x + k * (e / 2 - 0.35), y0, z, white); }
    if (open) { colonnade(-mid / 2 + 0.5, mid / 2 - 0.5, bays, y0, H - 1.5, z, 3); } else { m.box(mid, H, 2, 0, y0, z - 1.2, yellow); m.row(bays, mid / bays, (x) => window(x, y0 + 0.9, z - 0.2)); }
    cornice(W, y0 + H, z);
  });
  for (const t of [PI / 2, -PI / 2]) m.at(0, 0, 0, t, () => { const n = Math.round(D / 5.4); m.row(n, D / n, (x) => window(x, y0 + 0.9, W / 2, 1.5, 2.9)); cornice(D, y0 + H, W / 2); });
};

// Afzal Mahal: raised on an arched podium with paired stairs to the pool, lower wings and a set-back upper storey.
m.at(-0.1, 0, -62.5, 0, () => {
  palace(34, 26.8, 2.2, 8, 17, 5, [0, PI]);
  for (const x of [-1, 1]) m.at(x * 22.7, 0, -5.8, 0, () => { m.box(11.4, 7.2, 15, 0, 0, 0, yellow).box(11.8, 0.25, 15.4, 0, 7.2, 0, white); for (const t of [0, PI]) m.at(0, 0, 0, t, () => { m.row(2, 5, (u) => window(u, 2.6, 7.5, 1.4, 2.5)); cornice(11.4, 7.2, 7.5, 0, 0.9); }); });
  for (const x of [-1, 1]) { turret(x * 13.4, 9.8, 10.4); turret(x * 13.4, -9.8, 10.4); }
  m.box(20, 3, 9, 0, 10.2, 0, yellow); for (const t of [0, PI]) m.at(0, 0, 0, t, () => { m.row(5, 3.8, (x) => window(x, 10.7, 4.5, 1.2, 1.6)); cornice(20, 13.2, 4.5, 0, 0.8); });
  m.box(24, 2.2, 4.6, 0, 0, 15.8, stone); m.at(0, 0, 18.1, 0, () => { m.row(7, 3.2, (x) => m.panel(parch(1.9, 0.6, 0.6), [], 0.05, x, 0.2, 0, dark)); m.rail(23.6, 1, 0, 2.2, -0.2, white, 0.4, 3.9); for (const x of [-11.8, -4, 4, 11.8]) urn(m, 0.75, x, 2.2, -0.2, white); });
  for (const s of [-1, 1]) m.at(s * 12, 0, 15.8, (s * PI) / 2, () => m.steps(4.2, 12, 2.2 / 12, 0.36, 0, 0, 0, stone));
});
// Tahniyat Mahal, facing the pool from the south.
m.at(0.4, 0, 65, 0, () => {
  palace(42.3, 26.3, 1.3, 7.8, 19.5, 5, [PI]); for (const x of [-1, 1]) { turret(x * 17.6, -9.6, 9.3); turret(x * 17.6, 9.6, 9.3); }
  m.at(0, 0, -13.2, PI, () => m.steps(19, 7, 1.3 / 7, 0.36, 0, 0, 0.5, stone));
});
// Side ranges: open colonnades with a glazed palace front at the middle of each.
for (const s of [-1, 1]) m.at(s * 46.4, 0, 7.4, (-s * PI) / 2, () => {
  const flip = -s;
  for (const [a, b] of [[-59.5, -15.5], [15.5, 59.5]]) { const x = (flip * (a + b)) / 2; m.box(44, 0.7, 10.4, x, 0, -3.8, stone).box(44, 5.2, 7, x, 0.7, -5.5, yellow).box(44.4, 0.3, 10.8, x, 5.8, -3.8, roof); colonnade(x - 21.6, x + 21.6, 14, 0.7, 4.2, 1.4, 3.3, false); cornice(44, 5.8, 1.2, x, 0.9); }
  m.at(0, 0, 0, 0, () => {
    m.box(31.4, 1.1, 17.6, 0, 0, -0.4, stone).box(30.6, 7.8, 13.6, 0, 1.1, -2.2, yellow).box(30.4, 0.25, 16.6, 0, 8.8, -0.5, roof);
    for (const k of [-1, 1]) { m.box(5, 7.8, 3.4, k * 12.8, 1.1, 6.3, yellow); window(k * 12.8, 1.9, 8, 1.5, 3); for (const j of [-1, 1]) m.box(0.6, 7.2, 0.14, k * 12.8 + j * 2.2, 1.1, 8, white); }
    colonnade(-10, 10, 6, 1.1, 6.2, 8, 3); cornice(30.6, 8.9, 8); for (const t of [PI / 2, -PI / 2]) m.at(0, 0, -0.4, t, () => { m.row(3, 5, (x) => window(x, 1.9, 15.3, 1.4, 2.8)); cornice(16.8, 8.9, 15.3); });
    turret(-12.6, 5.2, 9.1); turret(12.6, 5.2, 9.1); m.steps(6, 5, 0.22, 0.34, 0, 0, 8.3, stone);
  });
});
// The pool: 18.6 × 44.8 m, a stone rim with urns and three fountains.
m.at(-1.1, 0, -1.8, 0, () => {
  m.box(23.5, 0.35, 49.8, 0, 0, 0, paving).box(18.6, 0.1, 44.8, 0, 0.36, 0, water).cornice(18.6, 44.8, [[0, 0.3], [0, 0.85], [0.65, 0.85], [0.65, 0.3]], white);
  m.row(3, 13, (z) => m.at(0, 0.3, z, 0, () => m.cyl(0.8, 0.6, 0.5, 0, 0, 0, white, 16).turn([[0.14, 0.5], [0.12, 1.4], [0.75, 1.65], [0.8, 1.75], [0.1, 1.75], [0.08, 2.3], [0.01, 2.4]], white, { seg: 18 })));
  for (const x of [-9.7, 9.7]) for (const z of [-22, -11, 0, 11, 22]) urn(m, 0.55, x, 0.8, z, white);
});
void rect; await m.finish({ edge: 3.6, reach: 7, rays: 28 });
