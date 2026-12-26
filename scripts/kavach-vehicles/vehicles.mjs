// The rescue vehicles, described in metres. The nose points to -Z, +X is the right-hand side, the wheels stand on y = 0.
// They follow the marker pictures in public/kavach/models: a ladder fire engine, a white and orange rescue truck,
// and a rescue pickup that tows an orange inflatable boat. No real maker, emblem or number plate is copied.
import * as T from "three";
import { Model, PI, cos, mat, sin } from "../hyderabad/models/kit.mjs";

// The first number of `look` tells the painter in public/fleet-layer.js what a surface does.
export const GLASS = 110, BEACON = [101, 102], HEAD = 103, TAIL = 104, BLINK = [105, 106];
const paint = (c, rough = 0.28) => mat(c, "smooth", 0, rough, 0.08), dull = (c, rough = 0.85) => mat(c, "smooth", 0, rough);
const lamp = (c, code) => ({ ...mat(c, "smooth", 0, 0.2), look: [code, 40, 0, 0] });
const glass = { ...mat(0x17222b, "smooth", 0, 0.06, 0.2), look: [GLASS, 18, 60, 0] };
const metal = mat(0xb9bfc3, "smooth", 0, 0.38, 0.75), chrome = mat(0xd9dee1, "smooth", 0, 0.16, 0.9), black = dull(0x1b1d20, 0.6), rubber = dull(0x222427, 0.92), grey = dull(0x4a4f55, 0.7), white = paint(0xf1f2f0), red = paint(0xc2161b), orange = paint(0xe2550b), navy = paint(0x1d3f77), hot = paint(0xdf500c, 0.42);
const both = (fn) => [-1, 1].forEach(fn);

/** Rounds the corners of an outline. */
function soft(pts, r = 0.12, n = 4) {
  const out = [];
  pts.forEach((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(p[2] ?? r, la * 0.45, lb * 0.45);
    const A = [p[0] + ((a[0] - p[0]) * k) / la, p[1] + ((a[1] - p[1]) * k) / la], B = [p[0] + ((b[0] - p[0]) * k) / lb, p[1] + ((b[1] - p[1]) * k) / lb];
    for (let j = 0; j <= n; j++) { const t = j / n; out.push([(1 - t) ** 2 * A[0] + 2 * t * (1 - t) * p[0] + t * t * B[0], (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * p[1] + t * t * B[1]]); }
  });
  return out;
}
class Vehicle extends Model {
  /** A body drawn from the side, [[z, y], …], as wide as w, with soft edges. */
  hull(pts, w, m, { x = 0, edge = 0.05, r = 0.12 } = {}) {
    const g = new T.ExtrudeGeometry(new T.Shape(soft(pts, r).map((p) => new T.Vector2(...p))), { depth: Math.max(0.001, w - 2 * edge), bevelEnabled: edge > 0, bevelSize: edge, bevelOffset: -edge, bevelThickness: edge, bevelSegments: 2 });
    return this.add(g.translate(0, 0, -w / 2 + edge).rotateY(-PI / 2).translate(x, 0, 0), m);
  }
  /** A thin plate on both flanks, for windows, stripes and doors. */
  flank(pts, w, m, { r = 0.06, out = 0.012 } = {}) { both((s) => this.hull(pts, 0.05, m, { x: s * (w / 2 - 0.025 + out), edge: 0.004, r })); return this; }
  /** A flat plate that leans, seen from the front or back. */
  plate(w, l, x, y, z, lean, m, thick = 0.03) { return this.add(new T.BoxGeometry(w, l, thick).rotateX(lean).translate(x, y, z), m); }
  brick(w, h, d, x, y, z, m, r = 0.03) { return this.hull([[z - d / 2, y], [z + d / 2, y], [z + d / 2, y + h], [z - d / 2, y + h]], w, m, { x, edge: Math.min(r, w * 0.3), r }); }
  drum(r, w, x, y, z, m, seg = 20) { return this.add(new T.CylinderGeometry(r, r, w, seg).rotateZ(PI / 2).translate(x, y, z), m); }
  /** Dark openings for the wheels, above the lower edge of the body. The wheels themselves turn, so they are a model of their own. */
  arches(list, w, r, low) {
    const R = r * 1.2, a = Math.asin(Math.max(-1, Math.min(1, (low - r) / R)));
    for (const z of list) { const pts = []; for (let i = 0; i <= 18; i++) { const t = a + ((PI - 2 * a) * i) / 18; pts.push([z + R * cos(t), r + R * sin(t)]); } this.flank(pts, w, black, { r: 0.001, out: 0.02 }); }
    return this;
  }
  /** A light bar across the roof: blue left, red right, as on Indian emergency vehicles. */
  beacons(w, y, z) {
    this.brick(w, 0.07, 0.3, 0, y, z, black).brick(0.24, 0.13, 0.26, 0, y + 0.06, z, metal);
    both((s) => this.brick(w / 2 - 0.15, 0.15, 0.27, s * (w / 4 + 0.05), y + 0.06, z, lamp(s < 0 ? 0x1d55ff : 0xff2418, BEACON[s < 0 ? 0 : 1]), 0.05));
    return this;
  }
  lamps(w, y, front, back, size = 0.26) {
    both((s) => {
      this.brick(size * 1.25, size * 0.8, 0.07, s * (w / 2 - size * 0.82), y, front, lamp(0xfdf6df, HEAD));
      this.brick(0.1, size * 0.7, 0.09, s * (w / 2 - 0.07), y, front + 0.02, lamp(0xff9a1c, BLINK[s < 0 ? 0 : 1]));
      if (back !== undefined) this.brick(0.16, 0.3, 0.05, s * (w / 2 - 0.14), y - 0.05, back, lamp(0xc4120f, TAIL)).brick(0.16, 0.12, 0.05, s * (w / 2 - 0.14), y + 0.27, back, lamp(0xff9a1c, BLINK[s < 0 ? 0 : 1]));
    });
    return this;
  }
  mirrors(w, y, z) { both((s) => this.rod([s * w / 2, y + 0.2, z], [s * (w / 2 + 0.2), y + 0.16, z - 0.1], 0.02, black).brick(0.07, 0.42, 0.18, s * (w / 2 + 0.22), y - 0.18, z - 0.12, black)); return this; }
}

const build = {
  /** Radius 1. The painter scales it to each axle, spins it and steers it. */
  wheel(m) {
    const w = 0.31, tyre = [[0.6, -w], [0.86, -w], [0.97, -w * 0.82], [1, -w * 0.5], [1, w * 0.5], [0.97, w * 0.82], [0.86, w], [0.6, w]];
    m.add(new T.LatheGeometry(tyre.map(([r, y]) => new T.Vector2(r, y)), 32).rotateZ(PI / 2), rubber);
    for (let i = 0; i < 28; i++) { const a = (i / 28) * 2 * PI; both((s) => m.add(new T.BoxGeometry(w * 0.8, 0.05, 0.1).translate(s * w * 0.42, 1, 0).rotateX(a + s * 0.056), dull(0x17181a))); }
    both((s) => {
      m.add(new T.LatheGeometry([[0.6, 0], [0.58, 0.03], [0.5, -0.07], [0.22, -0.1], [0.2, 0.02], [0.001, 0.03]].map(([r, y]) => new T.Vector2(r, y)), 28).rotateZ(-PI / 2 * s).translate(s * w * 0.92, 0, 0), metal);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI; m.add(new T.CylinderGeometry(0.055, 0.055, 0.1, 10).rotateZ(PI / 2).translate(s * w * 0.75, sin(a) * 0.4, cos(a) * 0.4), black); }
    });
    return { ground: null, edge: 1 };
  },
  /** Ladder fire engine: cab in front, lockers with roller shutters, the ladder resting over the cab. 8.4 m. */
  engine(m) {
    const W = 2.42;
    m.hull([[-4.2, 0.62], [-2.28, 0.62], [-2.28, 2.78], [-3.86, 2.78], [-4.2, 1.72]], W, red, { edge: 0.08, r: 0.2 }); // cab
    m.plate(W - 0.36, 1.02, 0, 2.2, -4.045, 0.31, glass).plate(W - 0.24, 0.08, 0, 1.68, -4.21, 0, black);
    m.flank([[-3.96, 1.78], [-3.28, 1.78], [-3.28, 2.56], [-3.76, 2.56]], W, glass).flank([[-3.16, 1.82], [-2.44, 1.82], [-2.44, 2.56], [-3.16, 2.56]], W, glass);
    m.flank([[-4.12, 1.36], [4.1, 1.36], [4.1, 1.56], [-4.12, 1.56]], W, white, { r: 0.01, out: 0.016 }).flank([[-4.12, 1.24], [4.1, 1.24], [4.1, 1.31], [-4.12, 1.31]], W, paint(0xf3c21b), { r: 0.01, out: 0.016 });
    m.brick(W - 0.1, 0.24, 0.04, 0, 1.36, -4.2, white, 0.01);
    m.brick(1.42, 0.44, 0.06, 0, 0.94, -4.2, black).brick(W + 0.02, 0.32, 0.26, 0, 0.44, -4.2, chrome, 0.06);
    for (let i = 0; i < 4; i++) m.brick(1.3, 0.035, 0.05, 0, 1.0 + i * 0.1, -4.235, chrome, 0.01);
    m.hull([[-2.16, 0.86], [4.2, 0.86], [4.2, 2.72], [-2.16, 2.72]], W, red, { edge: 0.05, r: 0.08 }); // body
    m.hull([[-2.3, 0.5], [4.12, 0.5], [4.12, 0.9], [-2.3, 0.9]], W - 0.5, black, { r: 0.03 });
    for (const [z, l] of [[-1.42, 1.18], [-0.08, 1.18], [3.3, 1.44]]) { // roller shutters
      m.flank([[z - l / 2, 1.62], [z + l / 2, 1.62], [z + l / 2, 2.56], [z - l / 2, 2.56]], W, metal, { r: 0.02, out: 0.014 });
      for (let i = 1; i < 8; i++) both((s) => m.box(0.012, 0.018, l - 0.04, s * (W / 2 + 0.018), 1.62 + i * 0.116, z, grey));
    }
    m.flank([[0.66, 1.62], [2.44, 1.62], [2.44, 2.56], [0.66, 2.56]], W, black, { r: 0.03 }); // open locker: hoses and couplings
    both((s) => { for (const [z, y] of [[1.02, 2.2], [1.02, 1.86], [1.42, 2.2], [1.42, 1.86]]) m.drum(0.15, 0.06, s * (W / 2 + 0.012), y, z, dull(0xb72a22), 16).drum(0.05, 0.08, s * (W / 2 + 0.014), y, z, metal, 10); for (const z of [1.85, 2.15]) m.brick(0.06, 0.62, 0.16, s * (W / 2), 1.72, z, paint(0xf3c21b)); });
    m.brick(W - 0.5, 1.5, 0.04, 0, 1.02, 4.2, metal).brick(W, 0.2, 0.2, 0, 0.56, 4.16, white); for (let i = 0; i < 7; i++) m.brick(0.2, 0.2, 0.02, -W / 2 + 0.24 + i * 0.32, 0.56, 4.27, i % 2 ? white : red, 0.005);
    both((s) => { m.rod([s * (W / 2 - 0.1), 2.98, -2.0], [s * (W / 2 - 0.1), 2.98, 4.05], 0.025, chrome); for (let i = 0; i < 6; i++) m.rod([s * (W / 2 - 0.1), 2.72, -2 + i * 1.2], [s * (W / 2 - 0.1), 2.98, -2 + i * 1.2], 0.02, chrome); });
    m.cyl(0.62, 0.56, 0.24, 0, 2.72, 3.0, grey, 24).brick(0.86, 0.36, 0.7, 0, 2.94, 3.05, red); // turntable
    const rail = (x0, y0, z0, z1, h, mt) => { both((s) => { m.rod([s * x0, y0, z0], [s * x0, y0, z1], 0.035, mt).rod([s * x0, y0 + h, z0], [s * x0, y0 + h, z1], 0.028, mt); const n = Math.round((z1 - z0) / 0.42); for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1)) / n; m.rod([s * x0, i % 2 ? y0 + h : y0, a], [s * x0, i % 2 ? y0 : y0 + h, b], 0.016, mt, 5); } }); const n = Math.round((z1 - z0) / 0.3); for (let i = 0; i <= n; i++) m.rod([-x0, y0, z0 + ((z1 - z0) * i) / n], [x0, y0, z0 + ((z1 - z0) * i) / n], 0.018, mt, 6); };
    rail(0.44, 3.12, -4.5, 3.5, 0.36, metal);
    rail(0.33, 3.2, -4.7, 2.4, 0.3, chrome);
    m.brick(1.1, 0.2, 0.5, 0, 3.0, -4.78, red); // rescue cage at the tip
    for (const [y, r] of [[3.36, 0.022], [3.58, 0.028]]) m.tube([[-0.52, y, -4.56], [-0.52, y, -5.0], [0.52, y, -5.0], [0.52, y, -4.56]], r, chrome, 6, 30);
    for (const [x, z] of [[-0.52, -4.58], [0.52, -4.58], [-0.5, -4.98], [0.5, -4.98], [0, -5.0]]) m.rod([x, 3.18, z], [x, 3.58, z], 0.022, chrome);
    m.beacons(1.7, 2.78, -2.72).lamps(W, 0.86, -4.22, 4.21).mirrors(W, 2.1, -4.0);
    m.arches([-3.25], W, 0.5, 0.64).arches([1.15, 2.35], W, 0.5, 0.88);
    return {};
  },
  /** Rescue truck with high wheels, open tool locker, stretcher and light mast. 6.7 m. */
  truck(m) {
    const W = 2.34;
    m.hull([[-3.3, 0.86], [-1.5, 0.86], [-1.5, 2.72], [-2.86, 2.72], [-3.14, 1.9], [-3.3, 1.84]], W, white, { edge: 0.08, r: 0.16 });
    m.plate(W - 0.34, 0.8, 0, 2.29, -3.025, 0.33, glass);
    m.flank([[-2.98, 1.9], [-1.72, 1.9], [-1.72, 2.52], [-2.78, 2.52]], W, glass);
    m.hull([[-1.4, 1.0], [3.3, 1.0], [3.3, 2.86], [-1.4, 2.86]], W, white, { edge: 0.05, r: 0.08 });
    m.flank([[-3.26, 1.42], [3.26, 1.42], [3.26, 1.72], [-3.26, 1.72]], W, orange, { r: 0.01, out: 0.016 }).brick(W - 0.14, 0.24, 0.04, 0, 1.46, -3.3, orange, 0.01);
    m.flank([[-1.36, 1.02], [3.26, 1.02], [3.26, 1.16], [-1.36, 1.16]], W, navy, { r: 0.01, out: 0.016 });
    m.hull([[-3.1, 0.62], [3.24, 0.62], [3.24, 1.02], [-3.1, 1.02]], W - 0.7, black, { r: 0.03 });
    m.flank([[-1.14, 1.8], [0.5, 1.8], [0.5, 2.66], [-1.14, 2.66]], W, dull(0x2a2e33), { r: 0.03 }); // open locker
    both((s) => {
      const x = s * (W / 2 + 0.012);
      m.box(0.05, 0.03, 1.6, x, 2.2, -0.32, metal);
      m.plate(0.5, 0.03, s * (W / 2 + 0.24), 2.74, -0.32, 0, white, 1.62);
      for (const [z, y, c, h, d] of [[-0.95, 2.24, 0xd8221c, 0.28, 0.2], [-0.62, 2.24, 0xf3c21b, 0.2, 0.3], [-0.2, 2.24, 0xef6a16, 0.24, 0.26], [0.2, 2.24, 0xf3c21b, 0.3, 0.22], [-0.9, 1.84, 0xf3c21b, 0.22, 0.34], [-0.42, 1.84, 0xd8221c, 0.26, 0.28], [0.12, 1.84, 0x2d6fc0, 0.22, 0.4]]) m.brick(0.07, h, d, x, y, z, paint(c, 0.5), 0.02);
    });
    m.flank([[0.72, 1.24], [1.86, 1.24], [1.86, 2.7], [0.72, 2.7]], W, paint(0xe6e8e6), { r: 0.03, out: 0.01 }).flank([[2.0, 1.24], [3.14, 1.24], [3.14, 2.7], [2.0, 2.7]], W, paint(0xe6e8e6), { r: 0.03, out: 0.01 });
    m.flank([[0.72, 1.42], [3.14, 1.42], [3.14, 1.72], [0.72, 1.72]], W, orange, { r: 0.01, out: 0.02 });
    m.brick(W - 0.24, 1.6, 0.04, 0, 1.14, 3.3, paint(0xe6e8e6)).brick(0.03, 1.6, 0.05, 0, 1.14, 3.31, grey);
    both((s) => { m.rod([s * 1.05, 3.12, -1.3], [s * 1.05, 3.12, 3.2], 0.03, black); for (let i = 0; i < 5; i++) m.rod([s * 1.05, 2.86, -1.3 + i * 1.12], [s * 1.05, 3.12, -1.3 + i * 1.12], 0.024, black); });
    for (const z of [-1.3, 3.2]) m.rod([-1.05, 3.12, z], [1.05, 3.12, z], 0.03, black);
    m.brick(0.56, 0.16, 1.95, -0.42, 2.9, 0.4, hot, 0.07).brick(0.42, 0.06, 1.75, -0.42, 3.04, 0.4, dull(0x9c3c0c)); // stretcher
    for (const x of [0.3, 0.62]) m.rod([x, 2.98, -1.1], [x, 2.98, 1.9], 0.035, metal); for (let i = 0; i < 9; i++) m.rod([0.3, 2.98, -1 + i * 0.34], [0.62, 2.98, -1 + i * 0.34], 0.02, metal);
    m.rod([0.1, 2.86, 2.7], [0.1, 3.42, 2.7], 0.05, metal); for (const x of [-0.16, 0.36]) m.brick(0.3, 0.24, 0.14, x, 3.38, 2.62, black).brick(0.24, 0.18, 0.03, x, 3.41, 2.54, lamp(0xfdf6df, HEAD)); // light mast
    m.brick(W - 0.1, 0.3, 0.3, 0, 0.66, -3.36, black, 0.05); both((s) => m.tube([[s * 0.42, 0.7, -3.54], [s * 0.42, 1.36, -3.56], [s * 0.5, 1.46, -3.44]], 0.035, black).tube([[s * 1.0, 0.76, -3.5], [s * 1.02, 1.3, -3.52], [s * 0.42, 1.36, -3.56]], 0.03, black)); m.rod([-0.42, 1.34, -3.56], [0.42, 1.34, -3.56], 0.035, black).drum(0.1, 0.4, 0, 0.82, -3.52, metal);
    m.brick(1.3, 0.34, 0.05, 0, 1.04, -3.3, black); for (let i = 0; i < 3; i++) m.brick(1.2, 0.03, 0.05, 0, 1.1 + i * 0.09, -3.33, grey, 0.01);
    m.beacons(1.5, 2.72, -2.3).lamps(W, 1.06, -3.32, 3.31).mirrors(W, 2.1, -2.95);
    m.arches([-2.35], W, 0.56, 0.88).arches([2.0], W, 0.56, 1.02);
    return {};
  },
  /** Rescue pickup with a crew cab. It tows the boat. 5.2 m. */
  pickup(m) {
    const W = 1.86;
    m.hull([[-2.6, 0.5], [2.5, 0.5], [2.5, 1.12], [0.62, 1.12], [-1.06, 1.14], [-2.46, 1.02], [-2.62, 0.86]], W, white, { edge: 0.08, r: 0.12 });
    m.hull([[-1.12, 1.08], [0.72, 1.08], [0.56, 1.8], [-0.52, 1.82]], W - 0.14, white, { edge: 0.09, r: 0.14 });
    m.plate(W - 0.42, 0.82, 0, 1.45, -0.815, 0.72, glass).plate(W - 0.46, 0.5, 0, 1.47, 0.655, -0.22, glass);
    m.flank([[-0.9, 1.17], [-0.22, 1.17], [-0.22, 1.7], [-0.5, 1.7]], W - 0.14, glass, { r: 0.05 }).flank([[-0.13, 1.17], [0.56, 1.17], [0.47, 1.7], [-0.13, 1.7]], W - 0.14, glass, { r: 0.05 });
    m.flank([[-2.5, 0.72], [2.46, 0.72], [2.46, 0.94], [-2.5, 0.94]], W, orange, { r: 0.01, out: 0.014 }).flank([[-2.5, 0.62], [2.46, 0.62], [2.46, 0.68], [-2.5, 0.68]], W, navy, { r: 0.01, out: 0.014 });
    m.box(W - 0.3, 0.04, 1.62, 0, 1.115, 1.6, black); both((s) => m.brick(0.08, 0.16, 1.8, s * (W / 2 - 0.08), 1.08, 1.6, white)); m.brick(W - 0.12, 0.16, 0.08, 0, 1.08, 2.44, white);
    m.tube([[-0.72, 1.1, 0.86], [-0.68, 1.8, 0.86], [0.68, 1.8, 0.86], [0.72, 1.1, 0.86]], 0.035, black, 8, 24); // roll bar and kit in the bed
    m.brick(0.5, 0.36, 0.7, -0.42, 1.12, 1.4, paint(0xf3c21b, 0.5)).brick(0.6, 0.28, 0.5, 0.36, 1.12, 1.3, paint(0x2d6fc0, 0.5)).brick(0.9, 0.2, 0.5, 0.1, 1.12, 2.02, hot, 0.08);
    m.brick(W + 0.02, 0.24, 0.24, 0, 0.42, -2.6, black, 0.05).brick(1.1, 0.26, 0.05, 0, 0.7, -2.6, black).brick(W, 0.18, 0.2, 0, 0.42, 2.5, black); for (let i = 0; i < 3; i++) m.brick(1.02, 0.025, 0.05, 0, 0.75 + i * 0.07, -2.63, chrome, 0.01);
    m.box(0.1, 0.08, 0.36, 0, 0.42, 2.7, black).ball(0.05, 0, 0.53, 2.82, metal);
    m.beacons(1.16, 1.81, -0.2).lamps(W, 0.74, -2.6, 2.51, 0.22);
    both((s) => m.brick(0.1, 0.15, 0.1, s * (W / 2 + 0.09), 1.14, -0.82, black));
    m.arches([-1.66, 1.5], W, 0.38, 0.52);
    return {};
  },
  /** Boat trailer. Its coupling is at z = 0 and the axle behind it. */
  trailer(m) {
    m.rod([0, 0.52, 0], [0, 0.5, 1.5], 0.045, metal); both((s) => { m.rod([0, 0.5, 1.2], [s * 0.72, 0.5, 2.1], 0.04, metal).rod([s * 0.72, 0.5, 2.1], [s * 0.72, 0.5, 5.4], 0.045, metal).hull([[2.98, 0.62], [3.82, 0.62], [3.82, 0.78], [2.98, 0.78]], 0.26, metal, { x: s * 0.98, r: 0.1 }).brick(0.16, 0.1, 0.05, s * 0.7, 0.44, 5.44, lamp(0xc4120f, TAIL)); m.rod([s * 0.5, 0.66, 2.3], [s * 0.5, 0.66, 5.3], 0.07, black); });
    for (const z of [2.2, 3.4, 5.3]) m.rod([-0.86, 0.5, z], [0.86, 0.5, z], 0.04, metal);
    m.brick(1.5, 0.12, 0.05, 0, 0.42, 5.46, white).rod([0, 0.5, 1.4], [0, 0.95, 1.3], 0.03, metal);
    return {};
  },
  /** Inflatable rescue boat with an outboard engine. The keel touches y = 0, the bow points to -Z. 4.6 m. */
  boat(m) {
    const tube = 0.25, y = 0.34, half = 0.72, side = [];
    for (let i = 0; i <= 26; i++) { const t = i / 26, a = t * PI; side.push(new T.Vector3(-cos(a) * half * (1 - 0.12 * sin(a)), y + 0.17 * sin(a) ** 2.2, t < 0.5 ? 2.1 - 3.35 * Math.min(1, t / 0.32) - 0.82 * Math.max(0, (t - 0.32) / 0.18) ** 0.62 : 2.1 - 3.35 * Math.min(1, (1 - t) / 0.32) - 0.82 * Math.max(0, (0.68 - t) / 0.18) ** 0.62)); }
    // Straight sides, then a round bow that lifts.
    const line = [[-half, y, 2.1], [-half, y, 1.1], [-half, y, 0], [-half * 0.98, y + 0.02, -0.9], [-half * 0.82, y + 0.1, -1.55], [-half * 0.45, y + 0.2, -2.0], [0, y + 0.24, -2.14], [half * 0.45, y + 0.2, -2.0], [half * 0.82, y + 0.1, -1.55], [half * 0.98, y + 0.02, -0.9], [half, y, 0], [half, y, 1.1], [half, y, 2.1]];
    void side;
    const path = new T.CatmullRomCurve3(line.map((p) => new T.Vector3(...p)));
    m.add(new T.TubeGeometry(path, 90, tube, 18, false), hot);
    both((s) => m.add(new T.ConeGeometry(tube, 0.42, 18).rotateX(PI / 2).translate(s * half, y, 2.3), hot));
    m.add(new T.TubeGeometry(new T.CatmullRomCurve3(line.map(([x, h, z]) => new T.Vector3(x * 1.35, h - 0.02, z < -1 ? z - 0.24 * Math.min(1, (-1 - z) / 0.9) : z))), 90, 0.045, 8, false), black); // rubbing strake
    m.slab([[-half, 2.0], [half, 2.0], [half, -0.9], [half * 0.7, -1.6], [0, -2.0], [-half * 0.7, -1.6], [-half, -0.9]], [], 0.1, 0.12, metal);
    for (let i = 0; i < 9; i++) m.box(half * 1.8, 0.012, 0.03, 0, 0.225, -1.1 + i * 0.36, grey);
    for (const z of [-0.55, 0.65]) m.add(new T.CylinderGeometry(0.17, 0.17, half * 2, 16).rotateZ(PI / 2).translate(0, y + 0.06, z), hot);
    m.brick(half * 2, 0.5, 0.07, 0, 0.2, 1.98, dull(0x8d9296, 0.6));
    m.hull([[2.02, 0.62], [2.5, 0.66], [2.56, 0.98], [2.4, 1.12], [2.06, 1.08]], 0.34, black, { r: 0.09 }).hull([[2.1, -0.02], [2.32, -0.02], [2.34, 0.7], [2.1, 0.7]], 0.12, grey, { r: 0.03 }).rod([0, 0.94, 2.05], [0.05, 0.9, 1.5], 0.025, black); // outboard
    both((s) => { const rope = []; for (let i = 0; i <= 24; i++) rope.push([s * (half + 0.2), y + 0.2 - 0.09 * Math.abs(sin((i / 24) * PI * 6)), 1.8 - (i / 24) * 2.7]); m.tube(rope, 0.016, black, 5, 60); });
    m.rod([0.3, 0.6, -0.9], [0.42, 0.62, 1.0], 0.022, dull(0xb98a4e)).brick(0.18, 0.03, 0.44, 0.44, 0.6, 1.2, dull(0xb98a4e));
    m.add(new T.TorusGeometry(0.27, 0.075, 10, 24).rotateX(PI / 2).translate(-0.22, 0.36, 0.05), paint(0xe02a22, 0.5)); for (let i = 0; i < 4; i++) m.add(new T.TorusGeometry(0.27, 0.079, 10, 4, 0.36).rotateX(PI / 2).rotateY((i * PI) / 2).translate(-0.22, 0.36, 0.05), white);
    return { ground: null };
  },
};

const id = process.argv[2], m = new Vehicle(id), wants = build[id](m);
await m.finish({ edge: 0.7, rays: 40, reach: 1.8, folder: "public/kavach/vehicles/", ...wants });
