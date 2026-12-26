// The clock tower gate of Chowmahalla Palace on the road side of the northern court, with its walls and end pavilions,
// and the arcaded range south of it. +Z looks east into the court, x runs north. Widths come from satellite pictures,
// heights from a photograph of 2023 with a fitted camera (Commons, Chowmahalla Palace - Clock Tower).
import { Model, PI, dark, mat } from "./kit.mjs";
import { clock, column, finial } from "./deccan.mjs";
import { base, crown, flat, inner, iron, kiosk, lime, pavilion, verandah, weathered, whitewash, wood } from "./parts/chowmahalla.mjs";
import { frame, parch, rect, wall } from "./parts/oldcity.mjs";
const m = new Model("chowmahalla-clock"), tile = mat(0x55575a, "smooth", 0, 0.4), door = mat(0x6a2f20, "smooth", 0, 0.65), tin = mat(0xb8b1a4, "concrete", 0.85);
const W = 21, D = 6, H = 8.8;
whitewash();

/** Bracketed balcony with a small roof and paired windows. */
const balcony = (x, y, z, w, h) => {
  m.corbels(w, w / 3, 0.7, 0.7, x, y - 0.9, z, lime, 0.2).box(w + 0.2, 0.16, 0.9, x, y - 0.22, z + 0.4, lime).box(w, 0.6, 0.08, x, y, z + 0.75, lime);
  for (const s of [-1, 1]) m.box(0.1, h, 0.1, x + s * (w / 2 - 0.06), y, z + 0.72, wood).box(0.08, 0.6, 0.7, x + s * (w / 2 - 0.05), y, z + 0.4, lime);
  m.box(w + 0.5, 0.12, 1.15, x, y + h, z + 0.5, wood).box(w * 0.8, h - 0.2, 0.06, x, y, z, lime); for (const s of [-1, 1]) m.panel(parch(w * 0.32, h * 0.55, 0.35, true), [], 0.05, x + s * w * 0.2, y + 0.3, z + 0.05, dark);
};
for (const t of [0, PI]) m.at(0, 0, 0, t, () => {
  const z = D / 2;
  wall(m, -W / 2, W / 2, H, [parch(4.9, 4.9, 2.2, true)], [], 1.2, 0, 0, z - 1.2, lime); m.ribbon(parch(5.5, 4.9, 2.5, true), 0.26, 0.16, 0, 0, z, lime).box(W + 0.4, 0.6, 0.3, 0, 0, z, base);
  frame(m, 7.8, 7.8, 0, 0.3, z, 0.22, 0.14, lime);
  for (const s of [-1, 1]) {
    m.panel([[-2.55, 0], ...parch(1.9, 2.1, 0.9, true), [2.55, 0], [2.55, H - 0.7], [-2.55, H - 0.7]], [], 0.32, s * 7.9, 0, z, lime).panel(parch(1.8, 2.05, 0.85, true), [], 0.06, s * 7.9, 0.1, z - 0.02, inner);
    for (const k of [-2.35, 2.35]) m.box(0.3, H - 0.7, 0.14, s * 7.9 + k, 0, z + 0.3, lime); balcony(s * 7.9, 5.3, z + 0.32, 1.9, 2.1);
    m.box(0.3, 4.8, 0.9, s * 2.3, 0, z - 0.6, tile);
  }
  crown(m, W, H, z + 0.3, 0, 1.4, 2.6); for (const x of [-9.8, -5.6, 5.6, 9.8]) kiosk(m, x, H + 0.8, z - 0.3);
  // Second stage with three balconies, and the clock stage above it.
  balcony(-2.7, 10.6, z - 0.35, 1.7, 2); balcony(2.7, 10.6, z - 0.35, 1.7, 2); balcony(0, 10.7, z - 0.2, 2, 2.4); crown(m, 8.8, 13.8, z - 0.4, 0, 1.25, 2.2); m.panel([[-1.4, 0], [1.4, 0], [1, 0.5], [0, 0.95], [-1, 0.5]], [], 0.2, 0, 13.9, z - 0.2, lime);
  for (const s of [-1, 1]) kiosk(m, s * 3.95, 14.6, z - 0.9, 0.95);
});
for (const s of [-1, 1]) { m.box(8.05, H - 0.1, D - 2.4, s * 6.48, 0, 0, lime); m.at(0, 0, 0, (s * PI) / 2, () => { m.box(D, H, 0.3, 0, 0, W / 2 - 0.3, lime); crown(m, D, H, W / 2, 0, 1.4, 2.6); }); }
m.box(4.9, 0.4, D - 2, 0, 7.1, 0, lime).box(4.2, 5.9, 0.2, 0, 0, 0.6, door); for (let i = 0; i < 5; i++) for (const x of [-1.5, -0.75, 0.75, 1.5]) m.box(0.5, 0.75, 0.08, x, 0.6 + i * 1.05, 0.7, wood); m.box(0.14, 5.7, 0.1, 0, 0, 0.72, dark);
m.box(W - 0.3, 0.25, D - 0.3, 0, H - 0.05, 0, flat).box(8.6, 5, D - 0.8, 0, H, 0, lime).box(8.4, 0.2, D - 1, 0, 13.8, 0, flat);
m.ring(4, (i) => { if (i % 2) crown(m, D - 0.8, 13.8, 4.4, 0, 1.25, 2.2); });
m.box(3.5, 5.1, 3.5, 0, 13.8, 0, lime);
m.ring(4, () => {
  clock(m, 0.68, 0, 17.75, 1.75, { hour: 10.6 }); frame(m, 2, 2.1, 0, 16.7, 1.75, 0.14, 0.12, lime); for (const s of [-1, 1]) m.box(0.3, 4.6, 0.16, s * 1.6, 14.2, 1.75, lime);
  m.box(2.1, 0.12, 0.6, 0, 15.5, 2, lime).box(2, 0.7, 0.06, 0, 15.6, 2.25, lime); m.corbels(3.5, 0.45, 0.4, 0.4, 0, 18.5, 1.75, lime, 0.14); m.turn([[0.14, 0], [0.24, 0.15], [0.1, 0.45], [0.01, 0.6]], weathered, { seg: 8, x: 1.75, y: 19.25, z: 1.75 });
});
m.cornice(3.5, 3.5, [[0, 18.9], [0.45, 18.95], [0.5, 19.08], [0.1, 19.25]], weathered).box(3.6, 0.2, 3.6, 0, 19.05, 0, lime);
m.turn([[1.6, 19.2], [1.62, 20.1], [1.82, 20.25], [1.86, 20.7], [1.7, 21.4], [1.2, 22.15], [0.6, 22.6], [0.25, 22.8], [0.01, 22.85]], weathered, { flutes: 20, depth: 0.05 }); finial(m, 0, 22.7, 0, 3, weathered);

// Walls with a blind arch, and the end pavilions with four kiosks each.
for (const s of [-1, 1]) {
  m.box(4.5, 4.4, 1.4, s * 12.7, 0, 0, lime).box(4.5, 0.6, 1.6, s * 12.7, 0, 0, base); for (const t of [0, PI]) m.at(0, 0, 0, t, () => { m.panel(parch(2, 2.2, 1, true), [], 0.06, s * 12.7, 0.6, 0.7, inner).ribbon(parch(2.3, 2.2, 1.15, true), 0.16, 0.1, s * 12.7, 0.6, 0.7, lime); crown(m, 4.4, 4.4, 0.7, s * 12.7, 0.9, 2.2); });
  m.at(s * 17.2, 0, 2.3, 0, () => pavilion(m, 4.6, 4.6, 0.5, 5.9, { back: true, stairs: false, tops: 0.72 }));
}
// The arcaded range south of the gate, 26 m long: verandahs, two pavilions, and a ribbed roof behind the parapet.
whitewash(false);
m.at(-34.5, 0, 13, 0, () => {
  m.box(26, 6.4, 7, 0, 0, -7.4, lime).box(11.4, 1.1, 7.6, -2, 6.3, -6.8, tin);
  for (const [x, w] of [[-9.6, 5], [8.6, 5]]) m.at(x, 0, 0, 0, () => pavilion(m, w, 9.6, 0.85, 6.7));
  m.at(-0.5, 0, -0.9, 0, () => verandah(m, 13.2, 4, 0.85, 5, { stairs: [1] })); for (const [x, w] of [[-12.55, 0.9], [12.05, 1.9]]) m.box(w, 5.6, 8, x, 0, -4.9, lime).box(w, 0.2, 8.2, x, 5.6, -4.9, flat);
  m.at(0, 0, -10.9, PI, () => { m.row(7, 3.6, (x) => m.panel(parch(1.2, 1.8, 0.5, true), [], 0.05, x, 1.2, 0, wood)); crown(m, 26, 6.4, 0); });
});
void column; void rect; await m.finish({ edge: 3.4, reach: 6, rays: 26 });
