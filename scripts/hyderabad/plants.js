// Street trees. Each crown is a handful of cards holding sprays of modelled leaves (plants/leaves.py), set in
// clumps around a dark core, so light falls on every clump by itself and the gaps between them stay dark.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const rand = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// Where each picture lies in the sheet: left, bottom, width, height.
const NEEM = [0.008, 0.508, 0.484, 0.484],
  MANGO = [0.508, 0.508, 0.484, 0.484],
  SMALL = [0.008, 0.008, 0.484, 0.484],
  MAST = [0.504, 0.004, 0.18, 0.488],
  FROND = [0.692, 0.002, 0.179, 0.494],
  BARK = [0.88, 0, 0.115, 0.5];

/** The leaf sheet. Until it has arrived it is clear, so the trees come into view together with their leaves. */
export function foliageTexture(ready) {
  const t = new T.Texture();
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  t.flipY = false;
  t.onUpdate = () => t.image?.close?.();
  fetch(new URL("./tex/leaves.webp", import.meta.url))
    .then((r) => (r.ok ? r.blob() : Promise.reject(Error("leaves.webp " + r.status))))
    .then((b) => createImageBitmap(b, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }))
    .then((image) => {
      t.image = image;
      t.needsUpdate = true;
      ready?.();
    })
    .catch((e) => console.warn("Leaves unavailable", e.message));
  return t;
}

/** The one material all plants share. */
export function leafMaterial(map) {
  const m = new T.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.42, side: T.DoubleSide, roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      // Both sides of a card belong to the same clump and share its normal.
      .replace("#include <normal_fragment_begin>", "float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;")
      // A crown has no sheen of its own. The mirrored sky would turn it grey.
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.specularColor*=.25; material.specularColorBlended*=.25; material.specularF90=.2;")
      // Sunlight passing through the leaves. The shade of the clump is in the vertex colour already.
      .replace("#include <aomap_fragment>", "reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.95,1.,.4)*.1;");
  };
  return m;
}

const V = (x, y, z) => new T.Vector3(x, y, z);

function plant() {
  const parts = [];
  /** Shade is one number or a function of the point, tone a colour that suits the kind of tree. */
  const push = (g, shade, tone = [1, 1, 1]) => {
    g = g.index ? g.toNonIndexed() : g;
    const p = g.attributes.position,
      c = new Float32Array(3 * p.count),
      v = V();
    for (let i = 0; i < p.count; i++) {
      const s = typeof shade === "function" ? shade(v.fromBufferAttribute(p, i)) : shade;
      for (let k = 0; k < 3; k++) c[3 * i + k] = s * tone[k];
    }
    g.setAttribute("color", new T.BufferAttribute(c, 3));
    parts.push(g);
  };
  const remap = (g, [u, v, w, h]) => {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u + uv.getX(i) * w, v + uv.getY(i) * h);
    return g;
  };
  return {
    limb(a, b, r0, r1, shade = 0.8, sides = 4) {
      const p = V(...a),
        q = V(...b),
        d = q.clone().sub(p),
        g = r1 ? new T.CylinderGeometry(r1, r0, d.length(), sides, 1, true) : new T.ConeGeometry(r0, d.length(), sides, 1, true);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(...p.lerp(q, 0.5));
      push(remap(g, BARK), shade);
    },
    /** The unlit inside of the crown, seen between the clumps. */
    core(centre, size, cell, shade = 0.16, fine = true) {
      let g = fine ? new T.IcosahedronGeometry(1, 0) : new T.OctahedronGeometry(1, 0);
      remap(g, [cell[0] + cell[2] * 0.36, cell[1] + cell[3] * 0.36, cell[2] * 0.28, cell[3] * 0.28]);
      g.scale(...size).translate(...centre);
      const { position: p, normal: n } = g.attributes,
        v = V(),
        c = V(...centre);
      for (let i = 0; i < p.count; i++) n.setXYZ(i, ...v.fromBufferAttribute(p, i).sub(c).normalize());
      push(g, shade);
    },
    /**
     * One spray of leaves, folded along its diagonal and facing `out`. Its normals open like a small dome.
     * `heart` is the middle of the clump, `lean` tips the card away from the surface, for a ragged outline.
     */
    spray(cell, centre, size, out, heart, lean, seed, shade, tone) {
      const g = new T.PlaneGeometry(size, size),
        p = g.attributes.position,
        n = g.attributes.normal,
        c = V(...centre),
        face = V(...out).normalize(),
        v = V();
      remap(g, cell);
      const fold = size * 0.17;
      for (const i of [0, 3]) p.setZ(i, -fold);
      for (const i of [1, 2]) p.setZ(i, fold * 0.5);
      const spin = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), rand(seed) * 6.283),
        tip = new T.Quaternion().setFromAxisAngle(V(rand(seed + 1) - 0.5, rand(seed + 2) - 0.5, rand(seed + 3) - 0.5).normalize(), lean * (0.4 + 0.6 * rand(seed + 4))),
        turn = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), face);
      g.applyQuaternion(tip.multiply(turn).multiply(spin)).translate(...centre);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).sub(c).multiplyScalar(0.62 / size);
        v.addScaledVector(face, 0.75);
        if (heart) v.add(V().fromBufferAttribute(p, i).sub(heart).normalize().multiplyScalar(0.35));
        v.y += 0.12;
        v.normalize();
        n.setXYZ(i, v.x, v.y, v.z);
      }
      push(g, shade, tone);
    },
    /**
     * A crown: `count` sprays over a ball that swells into `lobes` clumps. The hollows between them lie deeper and
     * darker, and every clump has its own tone, as on a real tree seen from the air.
     */
    crown(cell, heart, [rx, ry, rz], count, size, { lobes = 8, swell = 0.24, floor = -0.4, lean = 0.5, low = 0.34, seed = 0, tone = [1, 1, 1] }) {
      const knots = Array.from({ length: lobes }, (_, i) => {
        const y = 0.97 - ((0.97 - floor * 0.6) * i) / (lobes - 1),
          a = i * 2.39996 + rand(seed + i) * 0.9;
        return V(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
      });
      const spread = 2.1 / Math.sqrt(lobes),
        c = V(...heart);
      for (let i = 0; i < count; i++) {
        const y = 1 - ((1 - floor) * (i + 0.5)) / count,
          a = i * 2.39996 + rand(seed + 9) * 6.28,
          d = V(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)),
          near = knots.map((k, j) => [k.distanceTo(d), j]).sort((p, q) => p[0] - q[0])[0],
          bump = Math.exp(-((near[0] / spread) ** 2) * 2.2),
          k = 1 - swell + swell * 1.35 * bump + 0.1 * (rand(seed + i * 3.1) - 0.5),
          out = d.clone().multiplyScalar(0.5).add(d.clone().sub(knots[near[1]]).multiplyScalar(1.05)),
          point = [heart[0] + d.x * k * rx, heart[1] + d.y * k * ry, heart[2] + d.z * k * rz],
          kind = (0.6 + 0.48 * bump) * (0.86 + 0.28 * rand(seed + near[1] * 7.7)) * (0.93 + 0.14 * rand(seed + i * 1.7));
        out.x /= rx, out.y /= ry, out.z /= rz;
        const shade = (v) => {
          const e = Math.min(1.1, Math.hypot((v.x - c.x) / rx, (v.y - c.y) / ry, (v.z - c.z) / rz)),
            up = Math.max(-1, Math.min(1, (v.y - c.y) / ry));
          return low + (1 - low) * e * e * (0.68 + 0.32 * up);
        };
        this.spray(cell, point, size * (0.88 + 0.24 * rand(seed + i * 5.7)), [out.x, out.y, out.z], c, lean, seed * 13 + i * 7, shade, tone.map((v) => v * kind));
      }
    },
    /** A hanging or standing strip, bent once, with its top at `top`. */
    strip(cell, top, turn, wide, long, swell, shade, tone, steps = 1) {
      const g = new T.PlaneGeometry(wide, long, 1, steps);
      remap(g, cell);
      g.translate(0, -long / 2, 0);
      const { position: p, normal: n } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        const s = Math.min(1, Math.max(0, -p.getY(i) / long)),
          x = p.getX(i);
        p.setZ(i, swell * (1 - (1 - s) ** 1.7));
        const v = V((1.1 * x) / wide, 0.35, 0.8).normalize();
        n.setXYZ(i, v.x, v.y, v.z);
      }
      g.rotateY(turn).translate(...top);
      push(g, shade, tone);
    },
    frond(turn, lift, length, y, steps, shade, wide = 2) {
      const g = new T.PlaneGeometry(length * 0.31, length, wide, steps);
      g.translate(0, length / 2, 0);
      const { position: p, normal: n } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        const s = p.getY(i) / length,
          // Fronds stand out from the stem and only their tips bend down.
          a = lift - s * s * 0.95,
          x = p.getX(i);
        p.setXYZ(i, x, Math.sin(a) * s * length - Math.abs(x) * 0.34, Math.cos(a) * s * length);
        const v = V((x / length) * 2.2, Math.cos(a - s), 0.35 - Math.sin(a - s) * 0.6).normalize();
        n.setXYZ(i, v.x, v.y, v.z);
      }
      remap(g, FROND);
      g.rotateY(turn).translate(...y);
      push(g, shade);
    },
    done: () => mergeGeometries(parts),
  };
}

/** Height in metres of each kind at scale 1, in the order of `species`. */
export const HEIGHTS = [8.8, 10.6, 11, 8.4, 11];

const RAIN = { lobes: 11, seed: 3, swell: 0.34 },
  OAK = { lobes: 9, seed: 21, floor: -0.85, swell: 0.36, tone: [1, 1, 0.94] },
  FIG = { lobes: 14, seed: 40, swell: 0.24, floor: -0.55, tone: [0.96, 1, 1] },
  hanging = (v) => 0.5 + 0.5 * Math.min(1, Math.max(0, (v.y - 1) / 8));

export const species = [
  // Rain tree or neem: broad, and falling apart into clumps.
  () => {
    const t = plant();
    t.limb([0, -0.6, 0], [0.12, 3.1, 0], 0.3, 0.2);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.4;
      t.limb([0.1, 2.7, 0], [Math.cos(a) * 2, 5 + (i % 2) * 0.6, Math.sin(a) * 2], 0.14, 0.05, 0.6, 3);
    }
    t.core([0, 5.3, 0], [2.8, 1.7, 2.8], NEEM);
    t.crown(NEEM, [0, 5.1, 0], [3.55, 2.9, 3.55], 62, 2.05, RAIN);
    return t.done();
  },
  // Taller and lighter: silver oak, peepal and their like.
  () => {
    const t = plant();
    t.limb([0, -0.6, 0], [0, 5, 0], 0.22, 0.12);
    t.core([0, 6.2, 0], [1.35, 3, 1.35], SMALL, 0.15, false);
    t.crown(SMALL, [0, 6.3, 0], [1.9, 3.7, 1.9], 37, 2, OAK);
    return t.done();
  },
  // Coconut palm.
  () => {
    const t = plant();
    let last = [0, -0.6, 0];
    for (let i = 1; i <= 4; i++) {
      const next = [0.05 * i * i, i * 2.32, 0.015 * i * i];
      t.limb(last, next, 0.21 - i * 0.02, 0.19 - i * 0.02, 1, 5);
      last = next;
    }
    for (let i = 0; i < 23; i++) {
      const s = i / 22;
      t.frond(i * 2.39996, 1.38 - s * 1.5, 3.2 + rand(i) * 0.7, last, 5, 1.05 - 0.5 * s);
    }
    return t.done();
  },
  // Mango or fig: a dense, dark dome.
  () => {
    const t = plant();
    t.limb([0, -0.6, 0], [0, 3, 0], 0.3, 0.24, 0.6);
    t.core([0, 4.6, 0], [2.5, 2.3, 2.5], MANGO, 0.15);
    t.crown(MANGO, [0, 4.5, 0], [3, 3.2, 3], 72, 1.95, FIG);
    return t.done();
  },
  // Mast tree: a narrow column of hanging leaves, planted in rows along compound walls.
  () => {
    const t = plant();
    t.limb([0, -0.6, 0], [0, 4, 0], 0.13, 0.09, 0.7, 3);
    [[11, 0.5, 3.4, 4, 0.75], [9, 1.05, 3.5, 7, 0.85], [6.6, 1.3, 3.4, 8, 0.85], [4.3, 1.4, 3.3, 8, 0.75]].forEach(([y, wide, long, count, swell], k) => {
      for (let i = 0; i < count; i++) t.strip(MAST, [0, y - 0.5 * rand(k * 9 + i), 0], ((i + 0.5 * (k % 2)) / count) * 6.283, wide * 1.15, long, swell * (0.85 + 0.3 * rand(k * 5 + i)), (v) => hanging(v) * (0.85 + 0.3 * rand(k * 7 + i)));
    });
    return t.done();
  },
];

/** The same five from afar, with a sixth of the faces. */
export const distant = [
  () => {
    const t = plant();
    t.limb([0, -0.6, 0], [0.1, 5, 0], 0.32, 0, 0.7, 3);
    t.crown(NEEM, [0, 5.1, 0], [2.9, 2.3, 2.9], 13, 3.6, { ...RAIN, low: 0.5, lean: 0.3, floor: -0.15 });
    return t.done();
  },
  () => {
    const t = plant();
    t.limb([0, -0.6, 0], [0, 5, 0], 0.24, 0, 0.7, 3);
    t.crown(SMALL, [0, 6.3, 0], [1.4, 3, 1.4], 9, 3, { ...OAK, low: 0.5, lean: 0.3 });
    return t.done();
  },
  () => {
    const t = plant(),
      top = [0.8, 9.28, 0.24];
    t.limb([0, -0.6, 0], top, 0.22, 0, 1, 3);
    for (let i = 0; i < 15; i++) t.frond(i * 2.39996, 1.3 - (i / 14) * 1.4, 3.4 + rand(i) * 0.5, top, 2, 1 - (0.45 * i) / 15, 1);
    return t.done();
  },
  () => {
    const t = plant();
    t.limb([0, -0.6, 0], [0, 4, 0], 0.32, 0, 0.6, 3);
    t.crown(MANGO, [0, 4.4, 0], [2.4, 2.6, 2.4], 13, 3.4, { ...FIG, low: 0.5, lean: 0.3, floor: -0.35 });
    return t.done();
  },
  () => {
    const t = plant();
    for (let i = 0; i < 4; i++) t.strip(MAST, [0, 11, 0], i * 1.571, 1.5, 6, 0.8, hanging);
    for (let i = 0; i < 4; i++) t.strip(MAST, [0, 6.6, 0], i * 1.571 + 0.78, 1.9, 5.4, 0.75, hanging);
    return t.done();
  },
];

/** Hedge plants and scrub. */
export const shrub = () => {
  const t = plant();
  t.crown(SMALL, [0, 0.2, 0], [0.62, 0.55, 0.62], 13, 0.9, { lobes: 4, floor: 0, low: 0.45, seed: 5, tone: [0.96, 1, 0.92] });
  return t.done();
};
