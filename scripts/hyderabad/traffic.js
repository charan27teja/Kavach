// Parked vehicles in true size, in metres: the front looks to +Z and the wheels stand on y = 0. They are scenery
// only. The body is white and takes the colour of its copy; glass, tyres and lamps keep their own dark colours.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const WHITE = 0xffffff,
  GLASS = 0x141a20,
  RUBBER = 0x17181a,
  // The colour of a copy also falls on its lamps and rims, so these stay dark enough to hide it.
  STEEL = 0x5a5e62,
  TRIM = 0x26282b,
  LAMP = 0x6f767b,
  TAIL = 0x5e0d0c,
  UNDER = 0x0b0b0c;

function maker() {
  const parts = [];
  const push = (g, colour) => {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute("uv");
    const c = new T.Color(colour),
      rgb = new Float32Array(3 * g.attributes.position.count);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    parts.push(g.setAttribute("color", new T.BufferAttribute(rgb, 3)));
  };
  /** Faces with one normal each, or soft ones where neighbours meet at less than about 40 degrees. */
  const surface = (quads, colour, soft = 0.76) => {
    const tris = [];
    for (const q of quads) for (const t of q.length === 4 ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [q]) {
      const [a, b, c] = t.map((p) => new T.Vector3(...p)),
        n = b.clone().sub(a).cross(c.clone().sub(a));
      if (n.length() > 1e-7) tris.push({ p: [a, b, c], n: n.clone().normalize(), big: n });
    }
    const key = (v) => v.toArray().map((x) => Math.round(x * 500)).join(),
      meet = new Map();
    for (const t of tris) for (const p of t.p) (meet.get(key(p)) ?? meet.set(key(p), []).get(key(p))).push(t);
    const at = [], nor = [];
    for (const t of tris) for (const p of t.p) {
      const n = new T.Vector3();
      for (const o of new Set(meet.get(key(p)))) if (o.n.dot(t.n) > soft) n.add(o.big);
      at.push(p.x, p.y, p.z);
      nor.push(...n.normalize());
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
    push(g, colour);
  };
  const m = {
    /**
     * A shell through cross-sections from the back to the front. Each is [z, half width, bottom, top, crown]:
     * the side stands from the bottom to the shoulder and is drawn in by `crown` at the top edge.
     */
    shell(cuts, colour, { ends = true, round = 0.07, tuck = 0.05, pick } = {}) {
      const ring = ([z, w, lo, hi, draw = 0.05]) => {
        const h = hi - lo, r = Math.min(round, h * 0.3);
        const half = [[w - tuck, lo], [w, lo + h * 0.38], [w - draw * 0.35, hi - r], [w - draw - r, hi], [0, hi + 0.012]];
        return [...half.map(([x, y]) => [x, y, z]), ...half.slice(0, 4).reverse().map(([x, y]) => [-x, y, z])];
      };
      const rings = cuts.map(ring), by = new Map();
      const add = (c, q) => (by.get(c) ?? by.set(c, []).get(c)).push(q);
      for (let i = 0; i + 1 < rings.length; i++)
        for (let k = 0; k < 8; k++) add(pick?.(i, k < 4 ? k : 7 - k) ?? colour, [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]]);
      if (ends)
        for (const [r, back] of [[rings[0], true], [rings.at(-1), false]])
          for (const q of [[r[0], r[1], r[7], r[8]], [r[1], r[2], r[6], r[7]], [r[2], r[3], r[5], r[6]], [r[3], r[4], r[5]]]) add(colour, back ? q.reverse() : q);
      for (const [c, q] of by) surface(q, c);
      return m;
    },
    quads(list, colour, both) {
      surface(list, colour);
      if (both) surface(list.map((q) => q.map(([x, y, z]) => [-x, y, z]).reverse()), colour);
      return m;
    },
    box(w, h, d, x, y, z, colour, lean = 0) {
      push(new T.BoxGeometry(w, h, d).rotateX(lean).translate(x, y, z), colour);
      return m;
    },
    pair(w, h, d, x, y, z, colour, lean) {
      return m.box(w, h, d, x, y, z, colour, lean).box(w, h, d, -x, y, z, colour, lean);
    },
    /** A tyre with a rim on its outer side. `side` 0 gives one rim on each side. */
    wheel(x, z, r, w, side, rim = STEEL, seg = 10) {
      push(new T.CylinderGeometry(r, r, w, seg, 1, true).rotateZ(Math.PI / 2).translate(x, r, z), RUBBER);
      for (const s of side ? [side] : [-1, 1]) {
        push(new T.CircleGeometry(r, seg).rotateY((s * Math.PI) / 2).translate(x + (s * w) / 2, r, z), RUBBER);
        push(new T.CircleGeometry(r * 0.62, 7).rotateY((s * Math.PI) / 2).translate(x + s * (w / 2 + 0.012), r, z), rim);
      }
      return m;
    },
    wheels(track, front, back, r, w, rim) {
      for (const s of [-1, 1]) for (const z of [front, back]) m.wheel((s * track) / 2, z, r, w, s, rim);
      return m;
    },
    /** Dark openings over the wheels, on the flanks. */
    arches(half, zs, r) {
      for (const z of zs) for (const s of [-1, 1]) push(new T.CircleGeometry(r * 1.17, 9, -0.25, Math.PI + 0.5).rotateY((s * Math.PI) / 2).translate(s * half, r, z), UNDER);
      return m;
    },
    rod(a, b, r, colour, sides = 4) {
      const p = new T.Vector3(...a), q = new T.Vector3(...b), d = q.clone().sub(p);
      push(new T.CylinderGeometry(r, r, d.length(), sides, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())).translate(...p.lerp(q, 0.5)), colour);
      return m;
    },
    /** The dark ground under a low vehicle, where no daylight reaches. */
    shade(w, l, z = 0) {
      push(new T.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2).rotateY(Math.PI / 12).scale(w * 0.98, 1, l * 0.95).translate(0, 0.025, z), UNDER);
      return m;
    },
    done: () => mergeGeometries(parts),
  };
  return m;
}

/**
 * A car: a body in cross-sections, a cabin of glass under a cambered roof, wheels, lamps and mirrors.
 * `cabin` holds back foot, back of the roof, front of the roof, front foot and the roof's height.
 */
function car({ long, wide, belt, nose, tail, cabin, r, front, back, sill = 0.24, roofIn = 0.2, clad, rails }) {
  const m = maker(),
    L = long / 2,
    W = wide / 2,
    [b0, b1, f1, f0, top] = cabin,
    P = (x, y, z) => [x, y, z],
    mirror = ([x, y, z]) => [-x, y, z];
  // The bonnet falls away in a curve, the boot nearly level. Lamps wrap round the four corners.
  const line = (z) => (z < b0 ? tail + ((belt - tail) * (z + L)) / (b0 + L) : z > f0 ? belt - (belt - nose) * ((z - f0) / (L - f0)) ** 1.7 : belt);
  const cut = (z, w, lo, drop = 0) => [z, w, lo, line(z) - drop, 0.07];
  const bonnet = (f0 + L) / 2;
  m.shell([
    cut(-L, W - 0.24, 0.44, 0.16), cut(-L + 0.07, W - 0.11, 0.34, 0.05), cut(-L + 0.3, W - 0.02, sill + 0.03), cut(b0 + 0.1, W, sill), cut(f0, W, sill),
    cut(bonnet, W - 0.01, sill), cut(L - 0.24, W - 0.05, sill + 0.02), cut(L - 0.07, W - 0.16, 0.28, 0.05), cut(L, W - 0.32, 0.34, 0.17),
  ], WHITE, { round: 0.09, pick: (i, k) => (k !== 1 ? undefined : i > 5 ? LAMP : i < 2 ? TAIL : undefined) });
  const lower = W - 0.09, upper = W - roofIn, e = belt - 0.02, len = f1 - b1;
  // The roof line: height and half width along the car.
  const rail = [[b1, 0.085, 0.07], [b1 + len * 0.16, 0.035, 0.015], [b1 + len * 0.52, 0, 0], [f1 - len * 0.16, 0.03, 0.01], [f1, 0.08, 0.05]].map(([z, drop, draw]) => P(upper - draw, top - 0.055 - drop, z));
  const b = P(lower, e, b0), f = P(lower, e, f0);
  const mid = (b0 + f0) / 2 - 0.1, foot = P(lower + 0.004, e, mid);
  m.quads([[b, rail[0], rail[1]], [b, rail[1], rail[2], foot], [foot, rail[2], rail[3]], [foot, rail[3], rail[4], f]], GLASS, true);
  // Both screens bulge a little.
  const screen = (low, high, out) => {
    const l = P(0, low[1], low[2] + out), h = P(0, high[1] + 0.045, high[2] + out * 0.5);
    const q = [[low, high, h, l], [l, h, mirror(high), mirror(low)]];
    m.quads(out > 0 ? q : q.map((x) => [...x].reverse()), GLASS);
  };
  screen(f, rail[4], 0.09);
  screen(b, rail[0], -0.07);
  const roof = rail.map((p) => [p, P(p[0] - 0.13, p[1] + 0.042, p[2]), P(0, p[1] + 0.056, p[2]), P(0.13 - p[0], p[1] + 0.042, p[2]), mirror(p)]),
    skin = [];
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) skin.push([roof[i][k], roof[i][k + 1], roof[i + 1][k + 1], roof[i + 1][k]]);
  m.quads(skin, WHITE);
  // Pillars lie a finger's width over the glass.
  const post = (p, q, w, c = WHITE) => {
    const o = 0.012;
    m.quads([[P(p[0] + o, p[1], p[2] - w), P(q[0] + o, q[1], q[2] - w * 0.7), P(q[0] + o, q[1], q[2] + w * 0.7), P(p[0] + o, p[1], p[2] + w)]], c, true);
  };
  post(P(b[0], e, b0 + 0.13), P(rail[0][0], rail[0][1], b1 + 0.09), 0.12);
  post(foot, P(rail[2][0], rail[2][1], mid + 0.03), 0.04, TRIM);
  post(P(f[0], e, f0 - 0.05), P(rail[4][0], rail[4][1], f1 - 0.03), 0.045);
  m.arches(W + 0.004, [front, back], r).wheels(wide - 0.2, front, back, r, 0.2);
  m.box(wide * 0.5, 0.12, 0.05, 0, nose - 0.24, L - 0.005, TRIM).box(wide * 0.56, 0.12, 0.05, 0, 0.42, L - 0.005, TRIM).box(wide * 0.6, 0.12, 0.05, 0, 0.45, -L + 0.012, TRIM);
  m.pair(0.17, 0.12, 0.09, W + 0.05, belt + 0.03, f0 - 0.34, WHITE);
  if (clad) m.quads([[P(W - 0.03, sill, back + r * 1.2), P(W + 0.008, sill + 0.15, back + r * 1.2), P(W + 0.008, sill + 0.15, front - r * 1.2), P(W - 0.03, sill, front - r * 1.2)]], TRIM, true);
  if (rails) m.pair(0.045, 0.05, len * 0.62, upper - 0.1, top - 0.008, (f1 + b1) / 2, TRIM);
  return m.shade(wide, long).done();
}

const YELLOW = 0xd9a21b,
  GREEN = 0x1f5c3a,
  HOOD = 0x1a1b1c;

export const parked = {
  hatchback: () => car({ long: 3.7, wide: 1.66, belt: 0.92, nose: 0.76, tail: 0.96, cabin: [-1.72, -1.24, 0.2, 1.12, 1.51], r: 0.28, front: 1.14, back: -1.22 }),
  saloon: () => car({ long: 4.25, wide: 1.7, belt: 0.9, nose: 0.73, tail: 0.95, cabin: [-1.56, -0.72, 0.24, 1.2, 1.47], r: 0.29, front: 1.34, back: -1.26 }),
  suv: () => car({ long: 4.35, wide: 1.82, belt: 1.07, nose: 0.95, tail: 1.08, cabin: [-2.04, -1.7, 0.3, 1.1, 1.72], r: 0.35, front: 1.38, back: -1.28, sill: 0.32, clad: true, rails: true }),
  /** Auto-rickshaw: a yellow tub, black hood and open sides. Its own colours stay, so its copies are left white. */
  auto: () => {
    const m = maker();
    m.shell([[-1.3, 0.56, 0.42, 0.95, 0.04], [-1.18, 0.64, 0.3, 1.02, 0.03], [-0.5, 0.65, 0.26, 1.0, 0.03], [-0.46, 0.65, 0.26, 0.52, 0.03], [0.42, 0.62, 0.26, 0.5, 0.03], [0.48, 0.6, 0.28, 0.98, 0.05], [0.88, 0.44, 0.34, 0.95, 0.08], [1.16, 0.2, 0.42, 0.78, 0.06]], YELLOW, { pick: (i, k) => (k === 0 ? GREEN : i === 3 || (i === 3 && k > 2) ? TRIM : undefined) });
    m.shell([[-1.24, 0.55, 1.0, 1.52, 0.1], [-1.02, 0.63, 1.0, 1.72, 0.12], [-0.42, 0.65, 1.42, 1.78, 0.14], [0.42, 0.62, 1.46, 1.74, 0.13], [0.66, 0.56, 1.46, 1.62, 0.1]], HOOD, { tuck: 0.02 });
    // Windscreen, posts, benches and the driver's bar.
    m.quads([[[0.5, 0.96, 0.72], [-0.5, 0.96, 0.72], [-0.54, 1.5, 0.58], [0.54, 1.5, 0.58]].reverse()], GLASS)
      .quads([[[0.5, 0.96, 0.71], [-0.5, 0.96, 0.71], [-0.54, 1.5, 0.57], [0.54, 1.5, 0.57]]], GLASS);
    for (const s of [-1, 1]) m.rod([s * 0.58, 0.95, 0.6], [s * 0.6, 1.5, 0.5], 0.022, TRIM).rod([s * 0.62, 0.5, -0.38], [s * 0.63, 1.46, -0.4], 0.022, TRIM);
    m.box(1.1, 0.14, 0.45, 0, 0.72, -0.72, TRIM).box(1.1, 0.5, 0.1, 0, 0.98, -0.98, TRIM).box(0.5, 0.12, 0.34, 0, 0.72, 0.1, TRIM);
    m.wheel(0, 0.98, 0.2, 0.1, 0).wheel(-0.54, -0.82, 0.21, 0.12, -1).wheel(0.54, -0.82, 0.21, 0.12, 1);
    m.pair(0.13, 0.13, 0.06, 0.26, 0.76, 1.03, LAMP).pair(0.12, 0.12, 0.04, 0.44, 0.72, -1.27, TAIL);
    return m.shade(1.25, 2.55, -0.08).done();
  },
  /** Commuter motorbike on its side stand. */
  motorbike: () => {
    const m = maker();
    m.wheel(0, 0.64, 0.3, 0.09, 0, STEEL, 12).wheel(0, -0.62, 0.3, 0.1, 0, STEEL, 12);
    m.shell([[-0.1, 0.09, 0.72, 0.86, 0.03], [0.05, 0.14, 0.7, 0.96, 0.05], [0.3, 0.13, 0.72, 0.98, 0.05], [0.42, 0.06, 0.78, 0.92, 0.02]], WHITE, { round: 0.05, tuck: 0.03 });
    m.shell([[-0.82, 0.07, 0.72, 0.82, 0.02], [-0.6, 0.12, 0.7, 0.84, 0.03], [-0.05, 0.11, 0.7, 0.82, 0.03]], TRIM, { round: 0.03, tuck: 0.02 });
    m.shell([[-0.86, 0.05, 0.6, 0.72, 0.02], [-0.3, 0.1, 0.5, 0.71, 0.02], [-0.1, 0.09, 0.55, 0.7, 0.02]], WHITE, { round: 0.03, tuck: 0.02 });
    m.box(0.26, 0.32, 0.36, 0, 0.42, 0.06, STEEL).box(0.14, 0.12, 0.7, 0.13, 0.32, -0.4, STEEL).box(0.12, 0.03, 0.5, 0, 0.63, 0.66, WHITE);
    m.rod([0.07, 0.3, 0.64], [0.07, 0.98, 0.42], 0.025, STEEL).rod([-0.07, 0.3, 0.64], [-0.07, 0.98, 0.42], 0.025, STEEL).rod([-0.36, 1.04, 0.3], [0.36, 1.04, 0.3], 0.02, TRIM);
    m.box(0.2, 0.18, 0.12, 0, 0.9, 0.52, TRIM).box(0.14, 0.12, 0.03, 0, 0.9, 0.59, LAMP).box(0.12, 0.07, 0.04, 0, 0.74, -0.87, TAIL).pair(0.09, 0.07, 0.03, 0.3, 1.18, 0.3, TRIM);
    return m.done();
  },
  scooter: () => {
    const m = maker();
    m.wheel(0, 0.6, 0.22, 0.1, 0, STEEL, 11).wheel(0, -0.58, 0.22, 0.11, 0, STEEL, 11);
    m.shell([[-0.88, 0.08, 0.56, 0.74, 0.03], [-0.68, 0.17, 0.38, 0.76, 0.04], [-0.28, 0.18, 0.32, 0.74, 0.04], [-0.12, 0.13, 0.28, 0.68, 0.04]], WHITE);
    m.shell([[-0.8, 0.1, 0.74, 0.82, 0.02], [-0.5, 0.14, 0.73, 0.84, 0.03], [-0.04, 0.12, 0.7, 0.79, 0.03]], TRIM, { round: 0.03, tuck: 0.02 });
    m.box(0.3, 0.06, 0.5, 0, 0.28, 0.1, TRIM);
    m.shell([[0.3, 0.17, 0.28, 0.92, 0.04], [0.42, 0.18, 0.3, 0.94, 0.05], [0.5, 0.08, 0.42, 0.84, 0.03]], WHITE);
    m.shell([[0.4, 0.07, 0.42, 0.5, 0.02], [0.62, 0.08, 0.44, 0.52, 0.02], [0.82, 0.05, 0.34, 0.42, 0.02]], WHITE, { round: 0.02, tuck: 0.01 });
    m.shell([[0.24, 0.1, 0.9, 1.04, 0.03], [0.42, 0.11, 0.9, 1.06, 0.04], [0.5, 0.06, 0.92, 1.02, 0.02]], WHITE, { round: 0.03, tuck: 0.02 });
    m.rod([-0.34, 1.0, 0.27], [0.34, 1.0, 0.27], 0.022, TRIM).box(0.12, 0.08, 0.03, 0, 0.97, 0.5, LAMP).box(0.16, 0.08, 0.04, 0, 0.64, -0.87, TAIL).pair(0.09, 0.07, 0.03, 0.27, 1.16, 0.27, TRIM);
    return m.done();
  },
  /** Small goods carrier with an open load bed. */
  van: () => {
    const m = maker();
    m.shell([[0.5, 0.74, 0.42, 1.66, 0.12], [0.62, 0.75, 0.4, 1.78, 0.13], [1.12, 0.75, 0.36, 1.78, 0.13], [1.55, 0.75, 0.36, 1.08, 0.06], [1.86, 0.7, 0.38, 0.92, 0.08], [1.92, 0.6, 0.44, 0.82, 0.08]], WHITE, { pick: (i, k) => (i === 2 && k === 3 ? GLASS : undefined) });
    m.quads([[[0.756, 1.02, 0.72], [0.70, 1.58, 0.74], [0.70, 1.58, 1.1], [0.756, 1.02, 1.42]]], GLASS, true);
    m.quads([[[-0.55, 1.05, 0.488], [0.55, 1.05, 0.488], [0.52, 1.5, 0.488], [-0.52, 1.5, 0.488]].reverse()], GLASS);
    m.box(1.4, 0.12, 3.6, 0, 0.5, -0.05, TRIM).box(1.5, 0.06, 2.3, 0, 0.72, -0.74, STEEL);
    m.pair(0.04, 0.36, 2.3, 0.74, 0.92, -0.74, WHITE).box(1.5, 0.36, 0.04, 0, 0.92, -1.88, WHITE).box(1.5, 0.36, 0.04, 0, 0.92, 0.4, WHITE);
    for (const z of [-1.3, -0.74, -0.18]) m.pair(0.03, 0.36, 0.05, 0.77, 0.92, z, TRIM);
    m.arches(0.757, [1.22], 0.27).wheels(1.32, 1.22, -1.15, 0.28, 0.17);
    m.pair(0.26, 0.15, 0.06, 0.48, 0.76, 1.87, LAMP).box(1.2, 0.12, 0.06, 0, 0.5, 1.9, TRIM).pair(0.16, 0.1, 0.05, 0.6, 0.6, -1.89, TAIL).pair(0.1, 0.2, 0.08, 0.84, 1.18, 1.36, TRIM);
    return m.shade(1.5, 3.8).done();
  },
};

/** What Indian cars are painted, as [share, colour]. Shares add up to 1. */
export const paints = [
  [0.42, 0xe9eaea], [0.16, 0xa9adb0], [0.15, 0x5b6064], [0.1, 0x17181a], [0.07, 0x6e1518], [0.06, 0x1c2f52], [0.04, 0x5a4636],
];
/** The usual mix at the kerb: kind and share. Half of what stands there has two wheels. */
export const mix = [["motorbike", 0.3], ["scooter", 0.22], ["hatchback", 0.19], ["saloon", 0.09], ["suv", 0.09], ["auto", 0.07], ["van", 0.04]];
