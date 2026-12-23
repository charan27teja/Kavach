// Offline modelling kit. Landmarks are described in metres (+Y up, +X east, +Z south before turning),
// tessellated, given ray-traced ambient occlusion and packed for the browser.
import * as T from "three";
import { MeshBVH, acceleratedRaycast } from "three-mesh-bvh";
import { gzipSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
const DRAFT = !!process.env.DRAFT, THREADS = +(process.env.THREADS || 6);

/** Share of the sky each vertex sees, for vertices from..to. */
function occlusion({ P, N, I, rays, reach, ground, from, to, ao }) {
  const g = new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(P, 3));
  g.setIndex(new T.BufferAttribute(I.slice(), 1));
  const bvh = new MeshBVH(g, { targetLeafSize: 8 }), ray = new T.Ray(), dirs = [];
  for (let i = 0; i < rays; i++) { const r = Math.sqrt((i + 0.5) / rays), a = i * 2.399963; dirs.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]); }
  const t = new T.Vector3(), b = new T.Vector3(), nn = new T.Vector3();
  for (let i = from; i < to; i++) {
    nn.set(N[3 * i], N[3 * i + 1], N[3 * i + 2]);
    t.set(Math.abs(nn.y) > 0.9 ? 1 : 0, Math.abs(nn.y) > 0.9 ? 0 : 1, 0).cross(nn).normalize();
    b.crossVectors(nn, t);
    const v = Math.sin(i * 127.1 + 311.7) * 43758.5453, spin = (v - Math.floor(v)) * 6.283, cs = Math.cos(spin), sn = Math.sin(spin);
    ray.origin.set(P[3 * i] + nn.x * 0.12, P[3 * i + 1] + nn.y * 0.12, P[3 * i + 2] + nn.z * 0.12);
    let shade = 0;
    for (const [x0, y0, z] of dirs) {
      const x = x0 * cs - y0 * sn, y = x0 * sn + y0 * cs;
      ray.direction.set(t.x * x + b.x * y + nn.x * z, t.y * x + b.y * y + nn.y * z, t.z * x + b.z * y + nn.z * z);
      // Nothing beyond the reach matters, so the search stops there.
      const hit = bvh.raycastFirst(ray, T.DoubleSide, 0, reach);
      // Leaving through the back of a face means the vertex is buried under trim. That is not shade.
      let d = !hit || hit.face.normal.dot(ray.direction) > 0 ? Infinity : hit.distance;
      if (ground !== null && ray.direction.y < -0.02) d = Math.min(d, Math.max(0, (ray.origin.y - ground) / -ray.direction.y) * 1.6);
      if (d < reach) shade += (1 - d / reach) ** 1.35;
    }
    ao[i] = Math.round(255 * Math.max(0.06, 1 - shade / rays));
  }
}
if (!isMainThread) { occlusion(workerData); parentPort.postMessage(1); process.exit(0); }
void acceleratedRaycast;

const LAYER = { asphalt: 0, dirt: 1, grass: 2, paving: 3, concrete: 4, plaster: 5, stucco: 6, ashlar: 7, marble: 8, rubble: 9, rock: 10, masonry: 11, smooth: 12 };
/** A surface: average colour, scan, how weathered it looks (0–1), fixed roughness (0 uses the scan) and metalness. */
export const mat = (colour, scan = "stucco", age = 0.4, rough = 0, metal = 0) => {
  const c = new T.Color(colour);
  const [r, g, b] = c.getHex(T.SRGBColorSpace).toString(16).padStart(6, "0").match(/../g).map((v) => parseInt(v, 16));
  return { rgb: [r, g, b], look: [LAYER[scan], Math.round(rough * 255), Math.round(metal * 255), Math.round(age * 255)] };
};
export const dark = mat(0x2a211a, "smooth", 0, 0.95);
export const gold = mat(0xc9973d, "smooth", 0, 0.32, 0.85);
export const steel = mat(0x596066, "smooth", 0, 0.45, 0.6);
export const glass = mat(0x6b8496, "smooth", 0, 0.12, 0.4);
export const { PI, sin, cos, sqrt, abs, max, min, hypot } = Math;
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const seeded = (n) => { const v = sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/** Outline of an arch opening as points, from the left foot up and over to the right foot. */
export function arch(w, spring, rise, kind = "pointed", n = 9) {
  const pts = [[-w / 2, 0]], h = w / 2;
  const side = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let x, y;
    if (kind === "round") { x = -h * cos((t * PI) / 2); y = rise * sin((t * PI) / 2); }
    else if (kind === "flat") { x = mix(-h, 0, t); y = rise * (t < 0.12 ? t / 0.12 : 1); }
    else {
      // Four-centred Deccani profile: tight at the shoulder, almost straight to a slightly drawn-up point.
      const a = t < 0.42 ? t / 0.42 : 1, b = t < 0.42 ? 0 : (t - 0.42) / 0.58;
      x = -h * (1 - 0.23 * (1 - cos((a * PI) / 2)) - b * 0.77);
      y = rise * (0.52 * sin((a * PI) / 2) + 0.42 * b ** 0.92 + 0.06 * b ** 5);
    }
    side.push([x, spring + y]);
  }
  if (kind === "cusped") {
    const cusp = [];
    const lobes = 4;
    for (let k = 0; k < lobes; k++) {
      const p = side[Math.round((k * n) / lobes)], q = side[Math.round(((k + 1) * n) / lobes)];
      for (let i = 0; i < 5; i++) {
        const t = i / 5, bulge = 0.2 * hypot(q[0] - p[0], q[1] - p[1]) * sin(PI * t), l = hypot(q[0] - p[0], q[1] - p[1]) || 1;
        cusp.push([mix(p[0], q[0], t) - ((q[1] - p[1]) / l) * bulge, mix(p[1], q[1], t) + ((q[0] - p[0]) / l) * bulge]);
      }
    }
    cusp.push(side.at(-1));
    pts.push(...cusp);
  } else pts.push(...side);
  return [...pts, ...pts.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
}

export class Model {
  constructor(id) {
    this.id = id;
    this.chunks = [];
    this.stack = [new T.Matrix4()];
  }
  get top() { return this.stack.at(-1); }
  /** Run a function inside a moved and turned frame. */
  at(x, y, z, turn, fn, scale = 1) {
    const m = new T.Matrix4().makeRotationY(turn).setPosition(x, y, z);
    if (scale !== 1) m.scale(Array.isArray(scale) ? new T.Vector3(...scale) : new T.Vector3(scale, scale, scale));
    this.stack.push(this.top.clone().multiply(m));
    fn();
    this.stack.pop();
    return this;
  }
  ring(n, fn, start = 0) { for (let i = 0; i < n; i++) this.at(0, 0, 0, start + (i * 2 * PI) / n, () => fn(i)); return this; }
  row(n, step, fn) { for (let i = 0; i < n; i++) fn((i - (n - 1) / 2) * step, i); return this; }
  add(g, m) {
    if (!m) throw Error("Missing material in " + this.id);
    g = g.index ? g.toNonIndexed() : g.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(this.top);
    // A mirrored frame reverses winding.
    if (this.top.determinant() < 0) for (const a of [g.attributes.position, g.attributes.normal])
      for (let i = 0; i < a.count; i += 3) { const p = [a.getX(i), a.getY(i), a.getZ(i)]; a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)); a.setXYZ(i + 1, ...p); }
    this.chunks.push({ p: g.attributes.position.array, n: g.attributes.normal.array, m });
    return this;
  }
  /** Box standing on y. */
  box(w, h, d, x, y, z, m, turn = 0) { const g = new T.BoxGeometry(w, h, d); if (turn) g.rotateY(turn); return this.add(g.translate(x, y + h / 2, z), m); }
  /** Tapered prism or cylinder standing on y. */
  cyl(r0, r1, h, x, y, z, m, seg = 24, open = false) {
    const g = new T.CylinderGeometry(r1, r0, h, seg, 1, open);
    if (seg <= 8) { g.rotateY(PI / seg); return this.add(flat(g).translate(x, y + h / 2, z), m); }
    return this.add(g.translate(x, y + h / 2, z), m);
  }
  ball(r, x, y, z, m, sy = 1, seg = 20) { return this.add(new T.SphereGeometry(r, seg, Math.round(seg * 0.7)).scale(1, sy, 1).translate(x, y, z), m); }
  /** Turned profile [[radius, y], …]. `flutes` ripples the surface like a ribbed dome. */
  turn(profile, m, { seg = 36, x = 0, y = 0, z = 0, flutes = 0, depth = 0.05, crisp = false } = {}) {
    const n = flutes ? flutes * 6 : seg, pos = [], idx = [];
    for (const [r, h] of profile)
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * 2 * PI, k = flutes ? 1 + depth * (abs(cos((a * flutes) / 2)) - 0.6) : 1;
        pos.push(x + sin(a) * r * k, y + h, z + cos(a) * r * k);
      }
    for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    let g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    if (crisp || n <= 8) return this.add(flat(g), m);
    g.computeVertexNormals();
    // Close the seam.
    const N = g.attributes.normal;
    for (let j = 0; j < profile.length; j++) { const a = j * (n + 1), b = a + n, v = new T.Vector3().fromBufferAttribute(N, a).add(new T.Vector3().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
    return this.add(crease(g, 0.62), m);
  }
  /** Extrude a face drawn in X-Y toward +Z from z. `holes` are point lists. */
  panel(outline, holes, depth, x, y, z, m, reveal) {
    const shape = new T.Shape(outline.map((p) => new T.Vector2(...p)));
    shape.holes = holes.map((h) => new T.Path(h.map((p) => new T.Vector2(...p))));
    const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 }).translate(x, y, z);
    return this.add(g, m), reveal && 0, this;
  }
  /** A wall of n arched openings, centred on x, standing on y, with its face at z + depth. */
  arcade(n, bay, h, depth, x, y, z, m, { w = bay * 0.72, spring = h * 0.5, rise = h * 0.32, foot = 0, kind = "pointed", back = null, trim = null } = {}) {
    const W = n * bay, holes = [];
    this.row(n, bay, (u) => holes.push(arch(w, spring, rise, kind).map(([a, b]) => [a + u, b + max(foot, 0.012)])));
    this.panel([[-W / 2, 0], [W / 2, 0], [W / 2, h], [-W / 2, h]], holes, depth, x, y, z, m);
    if (back) this.box(W * 0.995, h * 0.99, 0.05, x, y, z - 0.03, back);
    if (trim) this.row(n, bay, (u) => this.ribbon(arch(w * 1.12, spring, rise * 1.1, kind).map(([a, b]) => [a + u, b + foot]), 0.09, 0.1, x, y, z + depth, trim));
    return this;
  }
  /** Raised band following a polyline on a face. */
  ribbon(pts, width, depth, x, y, z, m) {
    const outer = [], inner = [];
    pts.forEach((p, i) => {
      const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      outer.push([p[0] + (nx * width) / 2, p[1] + (ny * width) / 2]);
      inner.push([p[0] - (nx * width) / 2, p[1] - (ny * width) / 2]);
    });
    return this.panel([...outer, ...inner.reverse()], [], depth, x, y, z, m);
  }
  /** Sweep a moulding [[outset, y], …] around a w × d rectangle with mitred corners. */
  cornice(w, d, profile, m, x = 0, y = 0, z = 0) {
    const pos = [];
    const corner = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    for (let s = 0; s < 4; s++) {
      const [a, b] = [corner[s], corner[(s + 1) % 4]];
      for (let i = 0; i < profile.length - 1; i++) {
        const [o0, h0] = profile[i], [o1, h1] = profile[i + 1];
        const at = (c, o, h) => [x + c[0] * (w / 2 + o), y + h, z + c[1] * (d / 2 + o)];
        const A = at(a, o0, h0), B = at(b, o0, h0), C = at(a, o1, h1), D = at(b, o1, h1);
        pos.push(...A, ...B, ...C, ...C, ...B, ...D);
      }
    }
    const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return this.add(g, m);
  }
  /** Leaf-shaped battlements along X. */
  merlons(length, step, h, x, y, z, m, depth = 0.16, plain = false) {
    const n = max(1, Math.floor(length / step)), w = (length / n) * 0.84;
    const leaf = plain ? [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]
      : [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.42], [w * 0.36, h * 0.66], [w * 0.13, h * 0.82], [0, h], [-w * 0.13, h * 0.82], [-w * 0.36, h * 0.66], [-w / 2, h * 0.42]];
    return this.row(n, length / n, (u) => this.panel(leaf, [], depth, x + u, y, z - depth / 2, m));
  }
  /** Corbels under a balcony, along X, projecting to +Z. */
  corbels(length, step, h, out, x, y, z, m, width = step * 0.42) {
    const n = max(1, Math.round(length / step));
    const s = new T.Shape([[0, 0], [out * 0.22, h * 0.1], [out * 0.42, h * 0.46], [out * 0.82, h * 0.66], [out, h * 0.8], [out, h], [0, h]].map((p) => new T.Vector2(...p)));
    const g = new T.ExtrudeGeometry(s, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2).rotateY(-PI / 2);
    return this.row(n, length / n, (u) => this.add(g.clone().translate(x + u, y, z), m));
  }
  /** Pierced screen: a frame with a diagonal or square lattice. */
  jali(w, h, x, y, z, m, cell = 0.32, bar = 0.07, depth = 0.09) {
    this.box(w, bar * 1.6, depth * 1.3, x, y, z, m).box(w, bar * 1.6, depth * 1.3, x, y + h - bar * 1.6, z, m);
    const n = max(1, Math.round(w / cell)), k = max(1, Math.round(h / cell));
    for (let i = 0; i <= n; i++) this.box(bar, h, depth, x - w / 2 + (i * w) / n, y, z, m);
    for (let j = 1; j < k; j++) this.box(w, bar, depth, x, y + (j * h) / k - bar / 2, z, m);
    return this;
  }
  rod(a, b, r, m, seg = 6, r1 = r) {
    const p = new T.Vector3(...a), q = new T.Vector3(...b), d = q.clone().sub(p);
    const g = new T.CylinderGeometry(r1, r, d.length(), seg, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()));
    return this.add(g.translate(...p.lerp(q, 0.5).toArray()), m);
  }
  tube(pts, r, m, seg = 6, n = pts.length * 4) { return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), n, r, seg, false), m); }
  /** Balustrade along X with turned balusters. */
  rail(length, h, x, y, z, m, step = 0.42, post = 3.2) {
    this.box(length, h * 0.13, 0.26, x, y + h * 0.87, z, m).box(length, h * 0.12, 0.24, x, y, z, m);
    const n = Math.round(length / step);
    this.row(n, length / n, (u) => this.cyl(0.075, 0.05, h * 0.76, x + u, y + h * 0.12, z, m, 6));
    const k = max(1, Math.round(length / post));
    for (let i = 0; i <= k; i++) this.box(0.34, h * 1.12, 0.34, x - length / 2 + (i * length) / k, y, z, m);
    return this;
  }
  steps(w, n, rise, run, x, y, z, m) { for (let i = 0; i < n; i++) this.box(w, rise * (n - i), run + 0.01, x, y, z + (i + 0.5) * run, m); return this; }
  /** Stack a plan outline [[x, z], …] at changing scales: sections are [scale, y] or [sx, y, sz]. */
  loft(plan, sections, m, cap = true) {
    const pos = [], n = plan.length, at = ([a, y, b = a], i) => [plan[i % n][0] * a, y, plan[i % n][1] * b], area = plan.reduce((s, p, i) => s + p[0] * plan[(i + 1) % n][1] - plan[(i + 1) % n][0] * p[1], 0);
    for (let j = 0; j < sections.length - 1; j++) for (let i = 0; i < n; i++) {
      const [p, q] = area > 0 ? [i + 1, i] : [i, i + 1], A = at(sections[j], p), B = at(sections[j], q), C = at(sections[j + 1], p), D = at(sections[j + 1], q);
      pos.push(...A, ...B, ...C, ...C, ...B, ...D);
    }
    const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    this.add(g, m);
    if (cap) { const e = sections.at(-1); this.slab(plan.map(([x, z]) => [x * e[0], z * (e[2] ?? e[0])]), [], e[1] - 0.02, 0.02, m); }
    return this;
  }
  /** Horizontal slab from a plan ring, optionally with holes. */
  slab(ring, holes, y, h, m) {
    const s = new T.Shape(ring.map(([x, z]) => new T.Vector2(x, -z)));
    s.holes = holes.map((r) => new T.Path(r.map(([x, z]) => new T.Vector2(x, -z))));
    return this.add(new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-PI / 2).translate(0, y, 0), m);
  }
  /** Visit each wall of a plan ring with +Z facing outward. fn(length, index). */
  walls(ring, fn, inward = false) {
    const r = ring[0].join() === ring.at(-1).join() ? ring.slice(0, -1) : ring, n = r.length, area = r.reduce((s, p, i) => s + p[0] * r[(i + 1) % n][1] - r[(i + 1) % n][0] * p[1], 0), flip = area > 0 !== inward;
    for (let i = 0; i < n; i++) { const [a, b] = flip ? [r[(i + 1) % n], r[i]] : [r[i], r[(i + 1) % n]], l = hypot(b[0] - a[0], b[1] - a[1]); if (l > 0.3) this.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => fn(l, i)); }
    return this;
  }
  /** Sculpt from a signed distance function with surface nets, for figures and rock. */
  sculpt(f, lo, hi, step, m) {
    const N = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / step) + 1), [X, Y, Z] = N, v = new Float32Array(X * Y * Z);
    for (let k = 0, i = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let a = 0; a < X; a++) v[i++] = f(lo[0] + a * step, lo[1] + j * step, lo[2] + k * step);
    const id = new Int32Array(v.length).fill(-1), pos = [], idx = [], at = (a, j, k) => a + X * (j + Y * k);
    for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let a = 0; a < X - 1; a++) {
      const c = [0, 1, 2, 3, 4, 5, 6, 7].map((b) => v[at(a + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))]);
      let mask = 0; for (let b = 0; b < 8; b++) if (c[b] < 0) mask |= 1 << b;
      if (!mask || mask === 255) continue;
      let n = 0; const s = [0, 0, 0];
      for (const [p, q] of EDGES) if (c[p] < 0 !== c[q] < 0) { const t = c[p] / (c[p] - c[q]); for (let d = 0; d < 3; d++) s[d] += ((p >> d) & 1) * (1 - t) + ((q >> d) & 1) * t; n++; }
      id[at(a, j, k)] = pos.length / 3;
      pos.push(lo[0] + (a + s[0] / n) * step, lo[1] + (j + s[1] / n) * step, lo[2] + (k + s[2] / n) * step);
    }
    const S = [1, X, X * Y];
    for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let a = 1; a < X - 1; a++) {
      const o = at(a, j, k), inside = v[o] < 0;
      for (let d = 0; d < 3; d++) {
        if (inside === v[o + S[d]] < 0) continue;
        const u = S[(d + 1) % 3], w = S[(d + 2) % 3], q = [id[o], id[o - u], id[o - u - w], id[o - w]];
        if (q.some((i) => i < 0)) continue;
        if (inside) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      }
    }
    const g = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)), e = step * 0.5, nrm = [];
    g.setIndex(idx);
    for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], n = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = hypot(...n) || 1; nrm.push(n[0] / l, n[1] / l, n[2] / l); }
    g.setAttribute("normal", new T.Float32BufferAttribute(nrm, 3));
    return this.add(g, m);
  }

  /** Tessellate, bake occlusion and write public/atlas/models/<id>.bin. */
  async finish({ edge = 1.6, rays = 32, reach = 7, ground = 0 } = {}) {
    if (DRAFT) { rays = 8; edge *= 2; }
    const began = Date.now();
    const tris = [];
    for (const c of this.chunks) {
      for (let i = 0; i < c.p.length; i += 9) {
        const queue = [[0, 1, 2].map((k) => [...c.p.slice(i + 3 * k, i + 3 * k + 3), ...c.n.slice(i + 3 * k, i + 3 * k + 3)])];
        while (queue.length) {
          const t = queue.pop(), l = [0, 1, 2].map((k) => hypot(...[0, 1, 2].map((d) => t[k][d] - t[(k + 1) % 3][d]))), k = l.indexOf(max(...l));
          if (!(l[k] > edge)) { tris.push(t, c.m); continue; }
          const a = t[k], b = t[(k + 1) % 3], o = t[(k + 2) % 3], mid = a.map((v, d) => (v + b[d]) / 2);
          queue.push([a, mid, o], [mid, b, o]);
        }
      }
    }
    const lookup = new Map(), P = [], N = [], C = [], L = [], I = [];
    for (let i = 0; i < tris.length; i += 2) {
      const m = tris[i + 1], v = tris[i];
      const u = [0, 1, 2].map((d) => v[1][d] - v[0][d]), w = [0, 1, 2].map((d) => v[2][d] - v[0][d]);
      if (hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) < 1e-7) continue;
      for (const q of v) {
        const key = q.map((x, d) => Math.round(x * (d < 3 ? 500 : 40))).join() + m.rgb + m.look;
        let id = lookup.get(key);
        if (id === undefined) { lookup.set(key, (id = P.length / 3)); P.push(q[0], q[1], q[2]); const s = hypot(q[3], q[4], q[5]) || 1; N.push(q[3] / s, q[4] / s, q[5] / s); C.push(...m.rgb); L.push(...m.look); }
        I.push(id);
      }
    }
    const n = P.length / 3, share = (Type, a) => { const v = new Type(new SharedArrayBuffer(a.length * Type.BYTES_PER_ELEMENT)); v.set(a); return v; };
    const job = { P: share(Float32Array, P), N: share(Float32Array, N), I: share(Uint32Array, I), ao: new Uint8Array(new SharedArrayBuffer(n)), rays, reach, ground };
    await Promise.all(Array.from({ length: THREADS }, (_, k) => new Promise((done, fail) =>
      new Worker(fileURLToPath(import.meta.url), { workerData: { ...job, from: Math.floor((k * n) / THREADS), to: Math.floor(((k + 1) * n) / THREADS) } }).on("exit", done).on("error", fail))));
    const ao = job.ao;
    const lo = [0, 1, 2].map((d) => P.reduce((s, v, i) => (i % 3 === d ? min(s, v) : s), Infinity)), hi = [0, 1, 2].map((d) => P.reduce((s, v, i) => (i % 3 === d ? max(s, v) : s), -Infinity)), span = lo.map((v, d) => hi[d] - v);
    const head = Buffer.from(JSON.stringify({ vertices: n, indices: I.length, min: lo, span })), pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
    const size = Buffer.alloc(4); size.writeUInt32LE(head.length);
    const bytes = (a) => pad(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
    const pos = new Uint16Array(3 * n).map((_, i) => Math.round(((P[i] - lo[i % 3]) / (span[i % 3] || 1)) * 65535));
    // Neighbouring values are similar, so differences compress far better than the values themselves.
    const step = new Uint16Array(3 * n).map((_, i) => pos[i] - (i > 2 ? pos[i - 3] : 0));
    let seen = 0;
    const order = new Uint32Array(I.length).map((_, i) => { const d = seen - I[i]; if (!d) seen++; return d; });
    const nor = new Int8Array(4 * n), tint = new Uint8Array(4 * n);
    for (let i = 0; i < n; i++) { for (let d = 0; d < 3; d++) { nor[4 * i + d] = Math.round(N[3 * i + d] * 127); tint[4 * i + d] = C[3 * i + d]; } tint[4 * i + 3] = ao[i]; }
    const out = gzipSync(Buffer.concat([pad(Buffer.concat([size, head])), bytes(step), bytes(nor), bytes(tint), bytes(new Uint8Array(L)), bytes(order)]), { level: DRAFT ? 1 : 9 });
    mkdirSync("public/atlas/models", { recursive: true });
    writeFileSync("public/atlas/models/" + this.id + ".bin", out);
    console.log(this.id, Math.round(I.length / 3000) + "k triangles", Math.round(n / 1000) + "k vertices", Math.round(out.length / 1024) + " KB", ((Date.now() - began) / 1000).toFixed(1) + " s", "size", span.map((v) => v.toFixed(1)).join(" × "));
  }
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
function flat(g) { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; }
/** Split shared normals where a turned profile bends sharply, so mouldings stay crisp. */
function crease(g, limit) {
  const f = g.toNonIndexed(), p = f.attributes.position, n = f.attributes.normal, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), v = new T.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c).normalize();
    if (!b.lengthSq()) continue;
    for (let k = 0; k < 3; k++) if (v.fromBufferAttribute(n, i + k).dot(b) < 1 - limit * 0.35) n.setXYZ(i + k, b.x, b.y, b.z);
  }
  return f;
}
// Signed distance helpers.
export const sd = {
  ball: (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r,
  egg: (x, y, z, cx, cy, cz, a, b, c) => { const k = hypot((x - cx) / a, (y - cy) / b, (z - cz) / c), g = hypot((x - cx) / (a * a), (y - cy) / (b * b), (z - cz) / (c * c)); return g ? (k * (k - 1)) / g : -min(a, b, c); },
  limb: (x, y, z, a, b, r0, r1 = r0) => { const p = [x - a[0], y - a[1], z - a[2]], q = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = max(0, min(1, (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (q[0] ** 2 + q[1] ** 2 + q[2] ** 2))); return hypot(p[0] - q[0] * t, p[1] - q[1] * t, p[2] - q[2] * t) - mix(r0, r1, t); },
  box: (x, y, z, cx, cy, cz, a, b, c, r = 0) => { const p = abs(x - cx) - a + r, q = abs(y - cy) - b + r, s = abs(z - cz) - c + r; return hypot(max(p, 0), max(q, 0), max(s, 0)) + min(max(p, q, s), 0) - r; },
  join: (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - (h * h * k) / 4; },
  cut: (a, b, k) => { const h = max(k - abs(-b - a), 0) / k; return max(a, -b) + (h * h * k) / 4; },
};
/** Onion or bulbous dome profile with a drawn-up tip. */
export const dome = (r, h, bulge = 1.12, n = 18) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, a = t * PI * 0.5;
  const body = cos(a) ** 0.82 * (1 + (bulge - 1) * sin(min(1, t * 2.6) * PI));
  return [max(0.001, r * body), h * (sin(a) * 0.9 + 0.1 * t ** 4)];
});
