// Paigah Tombs: the long screened gallery on the street, with three gates between ten pierced arches. Faces +Z (south).
import { Model, arch, cos, dark, mat, max, sin, PI } from "./kit.mjs";
const wall = mat(0xecdcb0, "stucco", 0.18), trim = mat(0xf0e4c2, "stucco", 0.12), lace = mat(0xe9d9ae, "smooth", 0, 0.75), roof = mat(0x8e8577, "concrete", 0.6), old = mat(0x8a8172, "stucco", 0.7), grille = mat(0x5a4532, "smooth", 0, 0.6, 0.2), green = mat(0x1f6a4c, "smooth", 0, 0.6), sign = mat(0x27396e, "smooth", 0, 0.5);
const m = new Model("paigah-gallery"), N = 13, S = 2.34, L = N * S, D = 6.4, F = D / 2, H = 3.55;
const inside = (x, y, w, sp, r) => Math.abs(x) < w / 2 - 0.1 && y > 0.1 && y < sp + r * (1 - (2 * Math.abs(x)) / w) ** 0.55 - 0.1;
/** Pierced arch: six-sided holes in a slab cut to the arch. */
const jali = (x, y, z, w, sp, r) => {
  const holes = [], p = 0.27;
  for (let j = 0; j * p * 0.866 < sp + r; j++) for (let i = -5; i <= 5; i++) { const u = (i + (j % 2) / 2) * p, v = 0.2 + j * p * 0.866; if (inside(u - 0.09, v, w, sp, r) && inside(u + 0.09, v + 0.09, w, sp, r)) holes.push(Array.from({ length: 6 }, (_, k) => [u + 0.105 * sin((k * PI) / 3), v + 0.105 * cos((k * PI) / 3)])); }
  m.panel(arch(w, sp, r, "pointed", 8), holes, 0.07, x, y, z, lace);
};
const holes = [];
m.row(N, S, (x, i) => {
  const gate = i >= 5 && i <= 7, w = gate ? 1.55 : 1.72, sp = 1.75, r = 1.05;
  holes.push(arch(w, sp, r, "pointed", 9).map(([a, b]) => [a + x, max(b, gate ? 0.02 : 0.22)]));
  m.ribbon(arch(w * 1.1, sp, r * 1.1, "pointed", 8).map(([a, b]) => [a + x, max(b, 0.05)]), gate && i === 6 ? 0.16 : 0.12, 0.07, 0, 0, F, gate && i === 6 ? green : trim);
  if (gate) { jali(x, 1.72, F - 0.25, w, 0.04, r); m.box(w, 0.1, 0.12, x, 1.66, F - 0.22, trim); m.box(w, 1.64, 0.03, x, 0.02, F - 0.32, dark).jali(w, 1.62, x, 0.02, F - 0.24, grille, 0.17, 0.035, 0.03); }
  else jali(x, 0.2, F - 0.25, w, sp - 0.2, r);
});
m.panel([[-L / 2, 0], [L / 2, 0], [L / 2, H], [-L / 2, H]], holes, 0.4, 0, 0, F - 0.4, wall);
for (let i = 0; i <= N; i++) { const x = -L / 2 + i * S; m.box(0.36, H - 0.25, 0.1, x, 0, F + 0.05, wall).box(0.3, 0.55, 0.3, x, H + 0.28, F - 0.05, wall); const b = i % 2 ? 0.2 : 0.27; m.turn([[b * 0.8, 0], [b * 0.55, 0.12], [b, 0.3], [b * 1.05, 0.42], [b * 0.7, 0.6], [0.03, 0.7]], trim, { seg: 10, x, y: H + 0.82, z: F - 0.05 }); }
m.box(L, 0.1, 0.06, 0, H - 0.3, F + 0.02, trim).cornice(L, D, [[0, -0.1], [0.75, -0.2], [0.78, -0.1], [0, 0.2]], wall, 0, H, 0);
m.row(Math.round(L / 0.33), L / Math.round(L / 0.33), (x) => m.panel([[-0.13, 0], [0.13, 0], [0.13, 0.42], [0.08, 0.53], [0, 0.58], [-0.08, 0.53], [-0.13, 0.42]], [], 0.14, x, H + 0.18, F - 0.12, trim));
m.box(L, 0.25, D, 0, H, 0, roof).box(L, H, 0.35, 0, 0, -F + 0.17, old).box(0.35, H, D - 0.3, -L / 2 + 0.17, 0, -0.1, wall).box(0.35, H, D - 0.3, L / 2 - 0.17, 0, -0.1, wall).box(L, 0.18, D + 0.3, 0, 0, 0.05, old).box(L - 0.6, 0.1, D - 0.6, 0, 0.12, 0, old).box(L, 0.7, 0.2, 0, H + 0.2, -F + 0.1, old);
// Notice boards, left blank.
for (const s of [-1, 1]) m.box(0.85, 1.25, 0.06, s * 1.17, 2.1, F + 0.22, sign); m.box(0.5, 0.75, 0.05, 0, 1.85, F - 0.12, sign);
m.panel([[-0.55, 0], [0.55, 0], [0.55, 0.32], [-0.55, 0.32]], [], 0.05, 0, 3.05, F + 0.08, green);
await m.finish({ edge: 2, reach: 4 });
