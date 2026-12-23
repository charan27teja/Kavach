// Pieces shared by the Qutb Shahi and Asaf Jahi buildings.
import { PI, arch, cos, dome, gold, mat, max, sin } from "./kit.mjs";

/** Stacked bulbs and a spike. */
export function finial(m, x, y, z, h, material = gold) {
  const r = h * 0.11;
  m.turn([[r * 0.5, 0], [r * 1.5, h * 0.05], [r * 0.5, h * 0.12], [r * 1.25, h * 0.22], [r * 1.25, h * 0.28], [r * 0.35, h * 0.37], [r * 0.8, h * 0.45], [r * 0.8, h * 0.5], [r * 0.25, h * 0.58], [r * 0.45, h * 0.66], [r * 0.12, h * 0.74], [0.01, h]], material, { seg: 10, x, y, z });
}
/** Ring of upright leaves. */
export function crown(m, r, h, n, y, material, depth = 0.14, lean = 0) {
  const w = ((2 * PI * r) / n) * 0.86;
  m.ring(n, () => m.panel([[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.45], [w * 0.32, h * 0.72], [0, h], [-w * 0.32, h * 0.72], [-w / 2, h * 0.45]], [], depth, 0, y, r - depth + lean, material));
}
/** One arcaded storey around a tower. */
export function gallery(m, r, h, n, y, wall, back, { w = 0.62, spring = 0.42, rise = 0.32, core = r * 0.72, depth = 0.3, kind = "pointed", rail = 0.16 } = {}) {
  const bay = 2 * r * Math.tan(PI / n);
  m.ring(n, () => {
    m.panel([[-bay / 2, 0], [bay / 2, 0], [bay / 2, h], [-bay / 2, h]], [arch(bay * w, h * spring, h * rise, kind, 6).map(([a, b]) => [a, b + h * rail])], depth, 0, y, r - depth, wall);
    m.ribbon(arch(bay * w * 1.16, h * spring, h * rise * 1.12, kind, 5).map(([a, b]) => [a, b + h * rail]), 0.07, 0.06, 0, y, r, wall);
  });
  m.cyl(core, core, h, 0, y, 0, back, 20, true);
  m.turn([[core, 0.01], [r - 0.04, 0.01]], wall, { seg: n, y });
  m.turn([[r - 0.04, h - 0.02], [core * 0.4, h]], wall, { seg: n, y });
}
/** Projecting balcony floor on lotus petals and corbels. */
export function shelf(m, r0, r1, h, y, material, petals = 28) {
  const p = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; p.push([r0 + (r1 - r0) * (1 - cos((t * PI) / 2)), h * 0.72 * sin((t * PI) / 2)]); }
  m.turn(p, material, { flutes: petals, depth: 0.035, y });
  m.turn([[r1 - 0.12, h * 0.7], [r1 + 0.1, h * 0.74], [r1 + 0.16, h * 0.84], [r1 + 0.02, h * 0.88], [r1 + 0.06, h], [r0 * 0.8, h + 0.01]], material, { seg: 36, y });
  m.ring(petals, () => m.box(0.13, h * 0.1, 0.12, 0, y + h * 0.74, r1 + 0.13, material));
}
/** Bulbous dome rising from a collar of petals. */
export function onion(m, r, h, y, material, { flutes = 0, petals = 16, tip = r * 1.1, finish = gold, bulge = 1.14, depth = 0.05 } = {}) {
  m.turn([[r * 0.98, -0.12 * r], [r * 1.06, -0.04 * r], [r * 1.0, 0.02 * r]], material, { seg: 32, y });
  m.turn(dome(r, h, bulge, 20), material, { seg: 40, flutes, depth, y });
  if (petals) {
    const w = ((2 * PI * r) / petals) * 0.92, k = h * 0.17;
    m.ring(petals, () => m.panel([[-w / 2, 0], [w / 2, 0], [w * 0.5, k * 0.5], [w * 0.28, k * 0.85], [0, k * 1.1], [-w * 0.28, k * 0.85], [-w / 2, k * 0.5]], [], 0.1 + r * 0.035, 0, y - r * 0.02, r * 1.035, material));
  }
  if (tip) finial(m, 0, y + h * 0.985, 0, tip, finish);
}
/** Carved roundel. */
export function rosette(m, r, x, y, z, material, petals = 12) {
  m.at(x, y, z, 0, () => {
    const spin = (g) => g;
    m.add(spin(torus(r, r * 0.09)), material).add(torus(r * 0.62, r * 0.05), material);
    for (let i = 0; i < petals; i++) { const a = (i / petals) * 2 * PI; m.ball(r * 0.13, sin(a) * r * 0.8, cos(a) * r * 0.8, 0, material, 1, 6).ball(r * 0.12, sin(a) * r * 0.36, cos(a) * r * 0.36, 0, material, 1, 6); }
    m.ball(r * 0.17, 0, 0, 0, material, 1, 8);
  });
}
import { TorusGeometry } from "three";
const torus = (r, t) => new TorusGeometry(r, t, 6, 28);
/** Clock face with ticks and hands, facing +Z. */
export function clock(m, r, x, y, z, { face = mat(0xf3efe2, "smooth", 0, 0.5), ink = mat(0x1d1a17, "smooth", 0, 0.6), rim = ink, hour = 10.15 } = {}) {
  m.at(x, y, z, 0, () => {
    const disc = (R, d, k, q) => m.panel(Array.from({ length: 36 }, (_, i) => [R * cos((i * PI) / 18), R * sin((i * PI) / 18)]), [], d, 0, 0, k, q);
    disc(r * 1.12, 0.1, 0, rim); disc(r, 0.04, 0.1, face);
    for (let i = 0; i < 12; i++) { const a = (i * PI) / 6, w = r * (i % 3 ? 0.055 : 0.1), c = cos(a), s = sin(a), l0 = r * 0.72, l1 = r * 0.93; m.panel([[s * l0 - c * w, c * l0 + s * w], [s * l1 - c * w, c * l1 + s * w], [s * l1 + c * w, c * l1 - s * w], [s * l0 + c * w, c * l0 - s * w]], [], 0.03, 0, 0, 0.14, ink); }
    for (const [a, l, w] of [[(hour / 12) * 2 * PI, r * 0.5, r * 0.06], [(hour % 1) * 2 * PI, r * 0.78, r * 0.04]]) { const c = cos(a), s = sin(a); m.panel([[-s * r * 0.12 - c * w, -c * r * 0.12 + s * w], [s * l, c * l], [-s * r * 0.12 + c * w, -c * r * 0.12 - s * w]], [], 0.03, 0, 0, 0.18, ink); }
  });
}
/** Wall with a doorway open to the ground. */
export function portal(m, W, H, w, spring, rise, depth, x, y, z, material, { kind = "pointed", holes = [], n = 14 } = {}) {
  const a = arch(w, spring, rise, kind, n);
  return m.panel([[-W / 2, 0], ...a, [W / 2, 0], [W / 2, H], [-W / 2, H]], holes, depth, x, y, z, material);
}
/** Domed kiosk on slender columns. */
export function chhatri(m, r, h, body, roof, { n = 8, flutes = 0, tip = r * 0.9, base = 0.3, finish = gold } = {}) {
  m.cyl(r * 1.15, r * 1.15, base, 0, 0, 0, body, n);
  m.ring(n, () => m.cyl(r * 0.1, r * 0.08, h, 0, base, r * 0.9, body, 8), PI / n);
  m.ring(n, () => m.panel(((w) => { const a = arch(w * 0.78, h * 0.12, h * 0.16, "pointed", 5); return [[-w / 2, 0], ...a, [w / 2, 0], [w / 2, h * 0.36], [-w / 2, h * 0.36]]; })(2 * r * 0.9 * Math.tan(PI / n)), [], 0.14, 0, base + h * 0.66, r * 0.84, body));
  m.turn([[r * 0.8, 0], [r * 1.38, 0.04], [r * 1.42, 0.12], [r, 0.32], [r * 0.94, 0.42]], body, { seg: 24, y: base + h });
  m.turn(dome(r * 0.95, r * 1.12, 1.12, 10), roof, { seg: 24, flutes, y: base + h + 0.42 });
  if (tip) finial(m, 0, base + h + 0.4 + r * 1.1, 0, tip, finish);
}
/** Classical column with base and capital. */
export function column(m, r, h, x, y, z, material, seg = 14) {
  m.box(r * 2.7, h * 0.03, r * 2.7, x, y, z, material);
  m.turn([[r * 1.3, h * 0.03], [r * 1.3, h * 0.05], [r, h * 0.075], [r, h * 0.1], [r * 1.02, h * 0.4], [r * 0.86, h * 0.9], [r * 0.98, h * 0.91], [r * 0.9, h * 0.93], [r * 1.25, h * 0.965]], material, { seg, x, y, z });
  m.box(r * 2.7, h * 0.035, r * 2.7, x, y + h * 0.965, z, material);
}
