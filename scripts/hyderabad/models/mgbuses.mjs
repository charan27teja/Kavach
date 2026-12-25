// Example buses at the bays of Mahatma Gandhi Bus Station. A model of its own, so that streets and buildings do not make way for them.
import { Model, PI, mat, seeded } from "./kit.mjs";
import { RANGES, along, bays } from "./parts/busbays.mjs";
import { steel } from "./parts/civic.mjs";
import * as T from "three";
const m = new Model("mgbuses"), side = (fn) => [-1, 1].forEach(fn), black = mat(0x26262a, "smooth", 0.1, 0.8), tyre = mat(0x1c1c1e, "smooth", 0, 0.9), glassy = mat(0x2d3a42, "smooth", 0, 0.15, 0.4);

/** Bus with its nose toward -Z: [body, skirt, flash, roof rack]. */
const paint = (c) => mat(c, "smooth", 0.06, 0.32, 0.1);
const fleet = [[0xf2f1ec, 0x2f6fb5, 0x7fb2dc, 1], [0xf2f1ec, 0x2f8a48, 0xd8d8cf, 1], [0x2a9bd0, 0x1f6fa8, 0xe8f0f4, 0], [0x8cc63f, 0x5a9a2a, 0xeef3e2, 0], [0xf0eee8, 0xb8322c, 0xe0a030, 0], [0xc23034, 0x8e1f24, 0xf0e8dc, 0]].map(([a, b, c, r]) => [paint(a), paint(b), paint(c), r]);
function bus(k) {
  const [body, skirt, flash, rack] = fleet[k], L = 10.9, W = 2.5;
  m.box(W, 1.0, L, 0, 0.42, 0, skirt).box(W - 0.02, 1.62, L - 0.04, 0, 1.42, 0, body).box(W - 0.3, 0.12, L - 0.5, 0, 3.04, 0, body).box(W + 0.03, 0.82, L - 1.5, 0, 1.82, 0.25, glassy).box(W + 0.02, 0.14, L - 0.2, 0, 1.36, 0, flash);
  m.box(W - 0.3, 1.25, 0.06, 0, 1.52, -L / 2, glassy).box(W - 0.5, 0.75, 0.05, 0, 1.95, L / 2, glassy).box(W - 0.6, 0.26, 0.05, 0, 2.76, -L / 2, black).box(W, 0.22, 0.14, 0, 0.44, -L / 2, black).box(W, 0.22, 0.14, 0, 0.44, L / 2, black);
  for (let i = 1; i < 7; i++) m.box(W + 0.05, 0.84, 0.09, 0, 1.81, -L / 2 + 1 + i * 1.42, body);
  for (const z of [-3.3, 2.7]) m.add(new T.CylinderGeometry(0.5, 0.5, W + 0.04, 14).rotateZ(PI / 2).translate(0, 0.5, z), tyre);
  if (rack) { side((s) => m.box(0.04, 0.04, 7, s * 0.95, 3.4, 0.9, steel)); for (let i = 0; i < 6; i++) m.box(1.94, 0.04, 0.04, 0, 3.4, -2.6 + i * 1.4, steel).box(0.04, 0.26, 0.04, -0.95, 3.14, -2.6 + i * 1.4, steel).box(0.04, 0.26, 0.04, 0.95, 3.14, -2.6 + i * 1.4, steel); }
}

for (const [x0, z0, x1, z1, , , { seed, full = 0.62 }] of RANGES) along(m, x0, z0, x1, z1, (l) => {
  const { n, b, t } = bays(l);
  for (let i = 0; i < n - 1; i++) if (seeded(seed * 77 + i * 3) < full) {
    // The nose stands in the notch, beside the tooth on its right.
    const vx = -l / 2 + (i + 1) * b, vz = -t / 2 - 1.15, q = Math.SQRT1_2, off = 1.5, go = 1.65 + 5.45;
    m.at(vx + q * go - q * off, 0, vz + q * go + q * off, PI / 4, () => bus(Math.floor(seeded(seed * 13 + i * 7) * fleet.length)));
  }
});
await m.finish({ edge: 4, reach: 5, rays: 16 });
