// The four Char Kaman gateways, 1592. Charminar Kaman and Machli Kaman are mapped at 23.1 × 8.7 m; heights and openings
// are measured from square-on photographs at that width, which puts the top at 18.4 m.
import { Model, PI, dark } from "../kit.mjs";
import { rosette } from "../deccan.mjs";
import { barrel, frame, parch, rect, shift, wall } from "./oldcity.mjs";

const W = 23.1, D = 8.7, H = 18.4, P = 1.46, TOP = H - P;
/** `n` openings in each long parapet; `gate` narrows the passage behind the front arch; `eave` adds the bracketed ledge. */
export async function kaman(id, { body, pier = body, stain, inner, screen = stain, n = 23, gate = null, eave = false, blind = true, buds = false }) {
  const m = new Model(id), T = gate ? 2.3 : 1.5, up = [-8.5, 8.5], w = 10.6;
  const big = (y, h) => parch(2.45, h * 0.64, h * 0.36, true).map(([a, b]) => [a, b + y]);
  const LEVELS = [[5.4, 4.0], [10.9, 4.3]];
  for (const turn of [0, PI]) m.at(0, 0, 0, turn, () => {
    // Front wall with the great arch and two open recesses in each pier.
    const cut = LEVELS.flatMap(([y, h]) => up.map((x) => shift(big(y, h), x, 0)));
    const z = D / 2 - T, side = (s) => cut.filter((p) => p[0][0] * s > 0);
    wall(m, -6.9, 6.9, TOP, [parch(w, 8.9, 6.1, true)], [], T, 0, 0, z, body);
    for (const s of [-1, 1]) m.panel(rect(Math.min(s * 6.9, (s * W) / 2), 0, Math.max(s * 6.9, (s * W) / 2), TOP), side(s), T, 0, 0, z, pier);
    m.ribbon(parch(w + 0.35, 8.9, 6.3, true), 0.2, 0.1, 0, 0, D / 2, body).ribbon(parch(w - 0.3, 8.9, 5.93, true), 0.22, 0.25, 0, 0, D / 2 - 0.45, body);
    // Raised frames round the centre and the two piers.
    m.ribbon([[-6.78, 0], [-6.78, TOP - 0.97], [6.78, TOP - 0.97], [6.78, 0]], 0.14, 0.07, 0, 0, D / 2, body);
    for (const x of up) {
      frame(m, 3.0, 4.9, x, 5.15, D / 2, 0.09, 0.05, pier).box(3.0, 0.12, 0.05, x, 10.4, D / 2, pier); frame(m, 3.0, 5.1, x, 10.75, D / 2, 0.09, 0.05, pier);
      for (const [y, h] of LEVELS) {
        m.box(2.7, 0.16, 0.16, x, y - 0.17, D / 2, stain);
        // Back of the recess, itself pierced by a smaller arch that looks into the hollow pier.
        const a = parch(1.5, 1.75, 0.85, true).map(([p, q]) => [p + 0.1 * Math.sign(x), q + 0.95]);
        m.panel(rect(-1.5, 0, 1.5, h + 0.2), [a], 0.35, x, y, z - 0.3, inner);
        if (buds) { rosette(m, 0.16, x - 0.95, y + h + 0.1, D / 2, pier, 6); rosette(m, 0.16, x + 0.95, y + h + 0.1, D / 2, pier, 6); }
      }
      if (blind) { m.ribbon(parch(2.5, 2.0, 1.15, true), 0.12, 0.07, x, 0.9, D / 2, pier); frame(m, 3.0, 3.6, x, 0.7, D / 2, 0.09, 0.05, pier); }
    }
    if (buds) for (const s of [-1, 1]) rosette(m, 0.42, s * 4.4, 14.1, D / 2, body, 8);
    if (gate) wall(m, -w / 2 - 0.6, w / 2 + 0.6, TOP, [parch(gate[0], gate[1], gate[2], true)], [], 0.6, 0, 0, z - 0.55, inner);
    // Cornice and the parapet pierced by small arches.
    m.box(W + 0.3, 0.16, 0.34, 0, TOP - 0.16, D / 2, stain).box(W + 0.1, 0.12, 0.2, 0, TOP - 0.42, D / 2, body);
    if (eave) { m.corbels(W, 0.92, 0.7, 0.8, 0, TOP - 0.75, D / 2, stain, 0.24); m.box(W + 1.6, 0.14, 1.15, 0, TOP - 0.05, D / 2 + 0.38, stain); }
    const step = (W - 0.6) / n, o = Math.min(0.42, step * 0.48) * (eave ? 1.9 : 1), holes = [];
    m.row(n, step, (x) => holes.push(shift(parch(o, 0.62, 0.32), x, 0.18)));
    m.panel(rect(-W / 2, 0, W / 2, P - 0.12), holes, 0.42, 0, TOP, D / 2 - 0.42, screen).box(W + 0.16, 0.12, 0.58, 0, H - 0.12, D / 2 - 0.21, stain);
  });
  // Ends: six openings above, two rows of three blind arches and one large one below.
  for (const s of [-1, 1]) m.at((s * W) / 2, 0, 0, (s * PI) / 2, () => {
    m.box(D - 0.02, TOP, 0.5, 0, 0, -0.51, pier).box(D + 0.3, 0.16, 0.3, 0, TOP - 0.16, 0, stain);
    const holes = []; m.row(eave ? 5 : 6, (D - 1) / (eave ? 5 : 6), (x) => holes.push(shift(parch(eave ? 0.8 : 0.42, 0.62, 0.32), x, 0.18)));
    m.panel(rect(-D / 2, 0, D / 2, P - 0.12), holes, 0.42, 0, TOP, -0.42, screen).box(D, 0.12, 0.56, 0, H - 0.12, -0.21, stain);
    for (const [y, h] of [[9.0, 2.6], [12.6, 2.9]]) m.row(3, 2.4, (x) => m.ribbon(parch(1.7, h * 0.62, h * 0.38, true), 0.13, 0.09, x, y, 0, pier));
    m.ribbon(parch(4.4, 4.4, 2.6, true), 0.18, 0.1, 0, 0.3, 0, pier);
  });
  // Passage: vault, side walls with a tall niche in a larger blind arch, and a shallow saucer at the crown.
  const L = D - 2 * T, bw = gate ? gate[0] + 0.5 : w + 0.3, bs = gate ? gate[1] : 8.9, br = gate ? gate[2] + 0.25 : 6.1;
  barrel(m, bw, bs, br, 0.4, L, 0, 0, -L / 2, inner);
  for (const s of [-1, 1]) m.at((s * bw) / 2, 0, 0, (-s * PI) / 2, () => {
    m.panel(rect(-L / 2, 0, L / 2, bs + 0.1), [shift(parch(1.7, 3.0, 1.3, true), 0, 3.6)], 0.5, 0, 0, -0.5, inner);
    m.box(1.9, 4.5, 0.05, 0, 3.5, -0.52, stain).ribbon(parch(Math.min(L - 0.4, 4.2), 5.6, 2.6, true), 0.14, 0.08, 0, 0.4, 0, inner).panel(parch(1.3, 1.7, 0.6), [], 0.04, 0, 0.05, 0, dark);
  });
  if (!gate) m.turn([[0.01, bs + br - 0.25], [1.7, bs + br - 0.42], [1.8, bs + br - 0.3], [1.8, bs + br]], inner, { seg: 28 });
  // Hollow piers with a floor at each level, and the roof.
  for (const s of [-1, 1]) { const x0 = bw / 2 + 0.5, x1 = W / 2 - 0.5; for (const y of [0, 5.2, 10.7]) m.box(x1 - x0, 0.2, L + 0.6, (s * (x0 + x1)) / 2, y, 0, inner); m.box(0.3, TOP - bs, L, s * (x0 - 0.15), bs, 0, inner); }
  m.box(W - 0.8, 0.3, D - 0.8, 0, TOP - 0.3, 0, stain);
  await m.finish({ edge: 1.8, reach: 7 });
}
