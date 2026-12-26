// Separate worker. Turns the local vector, terrain and satellite tiles around the camera into
// geometry the close-up renderer can draw at once. Footprints, streets, water, trees, bridges and the
// metro line come from the mapped data. Windows, balconies, tanks, kerbs, road markings, the build of
// the viaducts and stations, and wall colours are illustrative.
import { PMTiles } from "pmtiles";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { Earcut } from "three/src/extras/Earcut.js";
import { DRY, heights, rises } from "./heights.js";
// Grounds laid out by hand, campus/*.json. Inside their ring they replace the streets, houses and trees of the archives.
import SURVEYS from "surveys";

const archives = {};
const cache = new Map();
const canDraw = typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap !== "undefined";

async function read(name, z, x, y, decode) {
  const key = name + z + "/" + x + "/" + y;
  let result = cache.get(key);
  if (!result) {
    archives[name] ??= new PMTiles(new URL("/geo/" + name + ".pmtiles", location.href).href);
    result = archives[name].getZxy(z, x, y).then((tile) => {
      if (!tile) return null;
      const bytes = tile.data instanceof Uint8Array ? tile.data : new Uint8Array(tile.data);
      return decode(bytes);
    });
    result.catch(() => cache.delete(key));
  }
  cache.delete(key);
  cache.set(key, result);
  if (cache.size > 72) cache.delete(cache.keys().next().value);
  return result;
}
const vector = (bytes) => new VectorTile(new Pbf(bytes)).layers;
/** Bounds of every feature of a layer, four numbers each. Read once per tile, because each step of a drag asks again. */
function bounds(layer) {
  if (!layer.bounds) {
    layer.bounds = new Int16Array(4 * layer.length);
    for (let i = 0; i < layer.length; i++) layer.bounds.set(layer.feature(i).bbox(), 4 * i);
  }
  return layer.bounds;
}
const bitmap = (bytes) => createImageBitmap(new Blob([bytes]), { colorSpaceConversion: "none", premultiplyAlpha: "none" });

const sq = (x, y) => x * x + y * y;
function hash(x, y) {
  let h = Math.imul(x | 0, 0x1f123bb5) ^ Math.imul(y | 0, 0x5f356495);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const part = (seed, n) => (seed * (n * 57.31 + 11.7)) % 1;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;

/** A growing typed array, so tens of thousands of faces never become boxed numbers. */
class Bytes {
  constructor(Type, n) {
    this.a = new Type(n);
    this.n = 0;
  }
  push(...v) {
    if (this.n + v.length > this.a.length) {
      const next = new this.a.constructor(this.a.length * 2);
      next.set(this.a);
      this.a = next;
    }
    for (let i = 0; i < v.length; i++) this.a[this.n++] = v[i];
  }
  three(a, b, c) {
    if (this.n + 3 > this.a.length) return this.push(a, b, c);
    this.a[this.n++] = a;
    this.a[this.n++] = b;
    this.a[this.n++] = c;
  }
  done() {
    return this.a.slice(0, this.n);
  }
}
const PER = { position: 3, normal: 4, tint: 4, look: 4, bay: 4 };
class Shell {
  constructor() {
    this.size = 1 << 17;
    this.count = 0;
    this.position = new Float32Array(3 * this.size);
    this.normal = new Int8Array(4 * this.size);
    this.tint = new Uint8Array(4 * this.size);
    this.look = new Uint8Array(4 * this.size);
    this.bay = new Float32Array(4 * this.size);
    this.index = new Bytes(Uint32Array, 400000);
    this.posts = [];
  }
  vertex(x, y, z, nx, ny, nz, c, ao, look, u = 0, v = 0, w = 0, h = 0) {
    const i = this.count++;
    if (i === this.size) {
      this.size *= 2;
      for (const k in PER) {
        const next = new this[k].constructor(PER[k] * this.size);
        next.set(this[k]);
        this[k] = next;
      }
    }
    const p = 3 * i,
      q = 4 * i,
      { position, normal, tint, bay, look: kinds } = this;
    position[p] = x;
    position[p + 1] = y;
    position[p + 2] = z;
    normal[q] = nx * 127;
    normal[q + 1] = ny * 127;
    normal[q + 2] = nz * 127;
    tint[q] = c[0];
    tint[q + 1] = c[1];
    tint[q + 2] = c[2];
    tint[q + 3] = ao * 255;
    kinds[q] = look[0];
    kinds[q + 1] = look[1];
    kinds[q + 2] = look[2];
    kinds[q + 3] = look[3];
    bay[q] = u;
    bay[q + 1] = v;
    bay[q + 2] = w;
    bay[q + 3] = h;
    return i;
  }
  quad(a, b, c, d) {
    this.index.three(a, c, b);
    this.index.three(b, c, d);
  }
  /** Two triangles over a-b and c-d, turned to face along n. */
  join(a, b, c, d, n) {
    const p = this.position,
      [i, j, k] = [3 * a, 3 * b, 3 * c],
      ex = p[j] - p[i],
      ey = p[j + 1] - p[i + 1],
      ez = p[j + 2] - p[i + 2],
      fx = p[k] - p[i],
      fy = p[k + 1] - p[i + 1],
      fz = p[k + 2] - p[i + 2];
    if ((ey * fz - ez * fy) * n[0] + (ez * fx - ex * fz) * n[1] + (ex * fy - ey * fx) * n[2] > 0) this.index.three(a, b, c), this.index.three(b, d, c);
    else this.quad(a, b, c, d);
  }
  /** One flat face. a-b and c-d are opposite edges. Bays give a surface pattern its coordinates in metres. */
  sheet(a, b, c, d, n, tint, ao, look, bays) {
    const v = (p, k) => this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], tint, ao, look, ...(bays?.[k] ?? []));
    this.join(v(a, 0), v(b, 1), v(c, 2), v(d, 3), n);
  }
  /** A strip whose rows share corners. Each row is { a, b, n, u, v } with u a pair of pattern coordinates. */
  ribbon(rows, tint, ao, look, size = 0, code = 0) {
    let last;
    for (const { a, b, n, u, v } of rows) {
      const p = this.vertex(a[0], a[1], a[2], n[0], n[1], n[2], tint, ao, look, u?.[0] ?? 0, v ?? 0, size, code),
        q = this.vertex(b[0], b[1], b[2], n[0], n[1], n[2], tint, ao, look, u?.[1] ?? 0, v ?? 0, size, code);
      if (last) this.join(last[0], last[1], p, q, n);
      last = [p, q];
    }
  }
  /** A straight bar between two points, w across and h deep. */
  beam(p, q, w, h, tint, look = PLAIN, caps = false) {
    let d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const l = Math.hypot(...d);
    if (!l) return;
    d = d.map((v) => v / l);
    const flat = Math.hypot(d[0], d[2]),
      s = flat > 0.01 ? [-d[2] / flat, 0, d[0] / flat] : [1, 0, 0],
      t = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]],
      at = (o, a, b) => [0, 1, 2].map((k) => o[k] + (s[k] * a * w) / 2 + (t[k] * b * h) / 2);
    for (const [n, a, b] of [[s, [1, -1], [1, 1]], [s.map((v) => -v), [-1, -1], [-1, 1]], [t, [-1, 1], [1, 1]], [t.map((v) => -v), [-1, -1], [1, -1]]])
      this.sheet(at(p, ...a), at(p, ...b), at(q, ...a), at(q, ...b), n, tint, n[1] < -0.5 ? 0.6 : 0.92, look);
    if (caps) for (const [o, n] of [[p, d.map((v) => -v)], [q, d]]) this.sheet(at(o, -1, -1), at(o, 1, -1), at(o, -1, 1), at(o, 1, 1), n, tint, 0.9, look);
  }
  /** An upright block that may widen towards the top, seen from the sides only. */
  pier(x, z, y0, y1, along, ao, low, high, tint, lean = [0, 0]) {
    this.posts.push([x, z, y0, y1]);
    const [ux, uz] = along,
      at = (a, b, y) => [x + ux * a - uz * b + (y === y1 ? lean[0] : 0), y, z + uz * a + ux * b + (y === y1 ? lean[1] : 0)];
    for (const s of [-1, 1]) {
      this.sheet(at(s * low[0], -low[1], y0), at(s * low[0], low[1], y0), at(s * high[0], -high[1], y1), at(s * high[0], high[1], y1), [ux * s, 0, uz * s], tint, ao, PLAIN);
      this.sheet(at(-low[0], s * low[1], y0), at(low[0], s * low[1], y0), at(-high[0], s * high[1], y1), at(high[0], s * high[1], y1), [-uz * s, 0, ux * s], tint, ao, PLAIN);
    }
  }
  result() {
    const out = { index: this.index.done() };
    for (const k in PER) out[k] = this[k].slice(0, PER[k] * this.count);
    return out;
  }
}
// Surface looks: scan layer, pattern, seed, storeys. Patterns above 4 are drawn by the facade material.
// A pattern of 0 with no storeys is a roof, which collects damp stains.
const PLAIN = [4, 0, 90, 1],
  RIBBED = [12, 5, 0, 0],
  DECKING = [0, 6, 0, 0],
  TRACK = [4, 7, 0, 0],
  BALLAST = [9, 7, 1, 0],
  STRIPED = [4, 8, 0, 0],
  HALL = [5, 9, 0, 0],
  PANELS = [4, 10, 0, 0],
  STEEL = [12, 0, 90, 1],
  PAVED = [3, 0, 140, 1],
  SOIL = [1, 0, 60, 1],
  VERGE = [2, 0, 60, 1];

// Require an inset around the anchor, including courtyards. A vertex mean alone could put a
// stair head in the street or outside an L-shaped building.
function roofSpace(rings, x, y) {
  let inside = false,
    best = 0,
    angle = 0,
    clearance = 9;
  for (const ring of rings)
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length],
        u = b[0] - a[0],
        v = b[1] - a[1],
        len = sq(u, v);
      if (!len) continue;
      if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * u) / v) inside = !inside;
      const t = clamp(((x - a[0]) * u + (y - a[1]) * v) / len, 0, 1);
      clearance = Math.min(clearance, Math.hypot(x - a[0] - t * u, y - a[1] - t * v));
      if (len > best) {
        best = len;
        angle = Math.atan2(-v, u);
      }
    }
  return inside && clearance > 1.6 ? [angle, clearance] : null;
}
function contains(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i],
      [bx, by] = ring[j];
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
  }
  return inside;
}
const FOUR = [0, 1, 2, 0, 2, 3];
/** Whether a ring turns the same way at every corner, so that a fan of triangles fills it. */
const bulging = (ring) => {
  let way = 0;
  for (let i = 0; i < ring.length; i++) {
    const [a, b, c] = [ring[i], ring[(i + 1) % ring.length], ring[(i + 2) % ring.length]],
      turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (turn * way < 0) return false;
    way ||= turn;
  }
  return way !== 0;
};
const area = (ring) => {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
};

/** Line segments filed by position, so "what is near this spot" does not search the whole district. */
class Near {
  constructor(cell = 18) {
    this.cell = cell;
    this.map = new Map();
  }
  add(a, b, reach, more) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!len) return;
    const s = { ax: a[0], az: a[1], ux: (b[0] - a[0]) / len, uz: (b[1] - a[1]) / len, len, ...more },
      c = (v) => Math.floor(v / this.cell);
    for (let i = c(Math.min(a[0], b[0]) - reach); i <= c(Math.max(a[0], b[0]) + reach); i++)
      for (let j = c(Math.min(a[1], b[1]) - reach); j <= c(Math.max(a[1], b[1]) + reach); j++) {
        const key = i * 65536 + j,
          list = this.map.get(key);
        if (list) list.push(s);
        else this.map.set(key, [s]);
      }
  }
  at(x, z) {
    return this.map.get(Math.floor(x / this.cell) * 65536 + Math.floor(z / this.cell)) ?? [];
  }
}

// Paint seen on Hyderabad streets, as [share, colours]. Whitewash and cream lead, strong colours are the exception.
const PAINTS = {
  house: [
    [38, [243, 241, 235], [236, 232, 222], [247, 246, 243], [229, 226, 217]],
    [22, [234, 219, 186], [240, 228, 202], [226, 204, 164], [238, 222, 176]],
    [5, [222, 194, 132], [230, 210, 152], [212, 178, 112]],
    [7, [218, 176, 142], [226, 192, 164], [206, 158, 122]],
    [5, [208, 158, 150], [222, 182, 174], [188, 126, 120]],
    [3, [158, 98, 76], [142, 88, 72]],
    [5, [166, 190, 158], [142, 168, 146], [192, 204, 172]],
    [6, [160, 188, 206], [128, 160, 186], [186, 206, 216]],
    [1, [172, 160, 184]],
    [10, [160, 154, 143], [146, 141, 132], [172, 167, 156]],
  ],
  flats: [
    [42, [244, 242, 237], [238, 234, 225], [232, 230, 224]],
    [24, [234, 220, 190], [228, 208, 172], [240, 230, 208]],
    [8, [206, 176, 140], [190, 160, 128]],
    [8, [224, 178, 140], [212, 150, 116]],
    [6, [186, 200, 178], [164, 190, 186]],
    [5, [176, 196, 212]],
    [7, [176, 174, 168], [150, 149, 146]],
  ],
  shops: [
    [34, [240, 238, 232], [230, 227, 220]],
    [20, [232, 216, 184], [222, 200, 160]],
    [16, [168, 168, 166], [128, 130, 132], [98, 101, 106]],
    [8, [142, 106, 82], [120, 84, 64]],
    [6, [212, 168, 130], [196, 144, 106]],
    [4, [162, 88, 76], [138, 70, 64]],
    [6, [134, 164, 186], [104, 136, 164]],
  ],
  civic: [[50, [240, 233, 214], [234, 222, 190]], [25, [226, 198, 148], [214, 178, 124]], [15, [198, 116, 92], [178, 96, 76]], [10, [226, 228, 226]]],
};
// Sun and dust take a fifth of the colour out of every paint.
const faded = (c) => { const grey = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return c.map((v) => Math.round(grey + (v - grey) * 0.8)); };
for (const k in PAINTS) PAINTS[k] = PAINTS[k].flatMap(([share, ...tones]) => Array.from({ length: share }, (_, i) => faded(tones[i % tones.length])));
const CEMENT = [[160, 155, 146], [146, 141, 133], [172, 168, 160]];
// Roof decks: weathered cement, a white heat-reflecting coat, red oxide.
const ROOFS = [
  [166, 162, 153, 0], [148, 144, 136, 0], [180, 175, 164, 0], [134, 130, 123, 0], [158, 150, 138, 0], [172, 169, 163, 0], [142, 136, 126, 0],
  [166, 162, 153, 0], [152, 147, 138, 0], [177, 171, 160, 0], [138, 134, 126, 0], [160, 153, 142, 0], [170, 167, 160, 0],
  [226, 226, 221, 1], [214, 213, 206, 1], [220, 219, 213, 1], [150, 108, 90, 2],
];
/** The roof as the satellite sees it, six bits for each of red, green and blue. See roofs.py. */
const seenRoof = (c) => [c >> 12, (c >> 6) & 63, c & 63].map((v) => (v * 255) / 63);
const WALKS = ["footway", "path", "cycleway", "steps", "pedestrian"];
const MAJOR = ["motorway", "trunk", "primary", "secondary", "tertiary"];
const ARTERY = ["motorway", "trunk", "primary", "secondary"];
const CONCRETE = [176, 173, 165];
const CREAM = [226, 218, 200];
const METAL = [186, 192, 196];
// Metro stations whose footprint is missing from the building survey, from data/landmarks-hyderabad.json.
const STATIONS = [
  [78.38314, 17.44901], [78.38757, 17.44295], [78.40043, 17.43726], [78.40837, 17.43065], [78.50196, 17.42552],
  [78.49951, 17.41787], [78.4968, 17.40703], [78.4949, 17.40036], [78.48996, 17.39437], [78.48402, 17.38445],
];
// Miyapur and Uppal depots, west, south, east, north. Their sidings lie on the ground.
const DEPOTS = [[78.3685, 17.4985, 78.3742, 17.5046], [78.5512, 17.3862, 78.557, 17.3913]];

/** Surveyed surfaces that nothing grows on. */
const HARD = ["concrete", "setts", "brick", "asphalt"];

const linear = (v) => ((v /= 255) < 0.04045 ? v * 0.0773993808 : (v * 0.9478672986 + 0.0521327014) ** 2.4);
/** Trees per unit of budget. Beyond FULL of the radius a light crown of a sixth of the faces stands in for each. */
const WOODS = 2.5,
  FULL = 0.4;
/** How far a crown of each kind reaches from the trunk at scale 1, in metres. */
const REACH = [4, 2.3, 2.6, 3.4, 1.2];
const TANKS = [[30, 33, 36], [226, 227, 222], [44, 92, 150], [196, 166, 84]].map((c) => c.map(linear));
/**
 * Everything that is drawn many times, laid out as the graphics card wants it, so the page only passes it on.
 * One batch per ninth of the district, and whatever lies outside the view is skipped. Each entry says which
 * shape it repeats, with a matrix and a colour per copy and the space it takes up.
 */
function sow(radius, { boxes, tanks, lamps, cars, trees, shrubs, planted }) {
  const out = [],
    third = (v) => Math.max(0, Math.min(2, Math.floor((v / radius + 1) * 1.5)));
  const lay = (shape, list, stride, place, wanted) => {
    const bins = Array.from({ length: 9 }, () => []);
    for (let k = 0; k < list.length; k += stride) if (!wanted || wanted(k)) bins[third(list[k]) * 3 + third(list[k + 2])].push(k);
    for (const bin of bins) {
      if (!bin.length) continue;
      const matrix = new Float32Array(16 * bin.length),
        colour = new Float32Array(3 * bin.length).fill(1),
        lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      let grow = 0;
      bin.forEach((k, i) => {
        // Turned about the vertical axis, w wide, h high and d deep.
        const stand = (x, y, z, w, h, d, turn) => {
          const m = 16 * i,
            c = Math.cos(turn),
            s = Math.sin(turn);
          matrix[m] = w * c;
          matrix[m + 2] = -w * s;
          matrix[m + 5] = h;
          matrix[m + 8] = d * s;
          matrix[m + 10] = d * c;
          matrix[m + 12] = x;
          matrix[m + 13] = y;
          matrix[m + 14] = z;
          matrix[m + 15] = 1;
          lo[0] = Math.min(lo[0], x), lo[1] = Math.min(lo[1], y), lo[2] = Math.min(lo[2], z);
          hi[0] = Math.max(hi[0], x), hi[1] = Math.max(hi[1], y), hi[2] = Math.max(hi[2], z);
          grow = Math.max(grow, w, h, d);
        };
        place(k, stand, (r, g, b) => ((colour[3 * i] = r), (colour[3 * i + 1] = g), (colour[3 * i + 2] = b)));
      });
      const middle = lo.map((v, i) => (v + hi[i]) / 2);
      out.push({ shape, matrix, colour, middle, half: Math.hypot(...middle.map((v, i) => hi[i] - v)), grow });
    }
  };
  lay("box", boxes, 10, (k, stand, paint) => {
    stand(boxes[k], boxes[k + 1], boxes[k + 2], boxes[k + 3], boxes[k + 4], boxes[k + 5], boxes[k + 6]);
    paint(linear(boxes[k + 7]), linear(boxes[k + 8]), linear(boxes[k + 9]));
  });
  const tank = (k, stand, paint) => {
    const s = tanks[k + 3],
      v = tanks[k + 4];
    stand(tanks[k], tanks[k + 1], tanks[k + 2], s, s, s, 0);
    paint(...TANKS[v < 0.7 ? 0 : v < 0.86 ? 1 : v < 0.96 ? 2 : 3]);
  };
  // A tank has 232 faces, more than the house below it, so beyond a street or two a plain drum stands in.
  const here = (k) => sq(tanks[k], tanks[k + 2]) < 110 * 110;
  lay("tank", tanks, 5, tank, here);
  lay("drum", tanks, 5, tank, (k) => !here(k));
  lay("lamp", lamps, 4, (k, stand) => stand(lamps[k], lamps[k + 1], lamps[k + 2], 1, 1, 1, lamps[k + 3]));
  for (let kind = 0; kind < 7; kind++)
    lay("car" + kind, cars, 6, (k, stand, paint) => {
      stand(cars[k], cars[k + 1], cars[k + 2], 1, 1, 1, cars[k + 3]);
      const v = cars[k + 5];
      if (kind === 3) paint(1, 1, 1);
      else {
        // A red van could pass for a crew's vehicle, so vans are white or grey.
        const chart = kind === 4 || kind === 6 ? BIKES : kind === 5 ? CARS.slice(0, 13) : CARS;
        paint(...chart[Math.floor(part(v, 17) * chart.length)]);
      }
    }, (k) => cars[k + 4] === kind);
  // The whole part of a tree's fourth number is its height in metres, the rest its seed.
  const species = (k) => {
    const tall = Math.floor(trees[k + 3]),
      v = ((trees[k + 3] - tall) * 37.7) % 1;
    // 0 rain tree or neem, 1 silver oak, 2 coconut palm, 3 mango or fig, 4 mast tree
    return tall < 6 || tall > 16 ? (v < 0.5 ? 0 : 3) : v < 0.4 ? 0 : v < 0.7 ? 3 : v < 0.82 ? 1 : v < 0.93 ? 2 : 4;
  };
  const full = Math.max(200, radius * FULL) ** 2,
    afar = (k) => sq(trees[k], trees[k + 2]) > full;
  for (const [shape, kind, far] of [0, 1, 2, 3, 4].flatMap((k) => [["tree" + k, k], ["far" + k, k, true]]))
    lay(
      shape,
      trees,
      4,
      (k, stand, paint) => {
        const tall = Math.floor(trees[k + 3]),
          seed = trees[k + 3] - tall,
          r = (n) => (seed * n) % 1,
          size = (tall + r(91.7) - 0.3) / [8.8, 10.6, 11, 8.4, 11][kind],
          girth = size ** 0.85 * (0.88 + 0.24 * r(57));
        stand(trees[k], trees[k + 1] - 0.1, trees[k + 2], girth, size, girth, r(413) * 6.283);
        // Greens only, from fresh to dusty. A red crown would read as an alert on this map.
        paint(0.86 + 0.36 * r(29), 0.92 + 0.26 * r(83), 0.8 + 0.4 * r(149));
      },
      (k) => species(k) === kind && afar(k) === !!far,
    );
  // Surveyed trees: position, height, spread and kind are known one by one.
  for (const [shape, kind, far] of [0, 1, 2, 3, 4].flatMap((k) => [["tree" + k, k], ["far" + k, k, true]]))
    lay(
      shape,
      planted,
      7,
      (k, stand, paint) => {
        const seed = planted[k + 6],
          r = (n) => (seed * n) % 1,
          girth = planted[k + 4] / REACH[kind];
        stand(planted[k], planted[k + 1] - 0.1, planted[k + 2], girth, planted[k + 3] / [8.8, 10.6, 11, 8.4, 11][kind], girth, r(413) * 6.283);
        paint(0.86 + 0.3 * r(29), 0.92 + 0.22 * r(83), 0.8 + 0.36 * r(149));
      },
      (k) => planted[k + 5] === kind && sq(planted[k], planted[k + 2]) > (radius * 0.55) ** 2 === !!far,
    );
  lay("shrub", shrubs, 4, (k, stand, paint) => {
    const size = shrubs[k + 3],
      v = (size * 137.3) % 1;
    stand(shrubs[k], shrubs[k + 1] - 0.06, shrubs[k + 2], size * 1.15, size, size * 1.15, v * 6.283);
    paint(0.76 + 0.5 * v, 0.8 + 0.3 * ((v * 7.1) % 1), 0.7 + 0.36 * ((v * 3.7) % 1));
  });
  return out;
}

/** Keep the stretches of a line inside its own tile. The next tile repeats whatever lies in the margin. */
function inTile(line) {
  const out = [];
  let run = null;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      dx = line[i].x - a.x,
      dy = line[i].y - a.y;
    let t0 = 0,
      t1 = 1;
    for (const [p, q] of [[-dx, a.x], [dx, 4096 - a.x], [-dy, a.y], [dy, 4096 - a.y]])
      if (p) p < 0 ? (t0 = Math.max(t0, q / p)) : (t1 = Math.min(t1, q / p));
      else if (q < 0) t0 = 2;
    if (t0 >= t1) {
      run = null;
      continue;
    }
    if (!run || t0 > 0) out.push((run = [{ x: a.x + dx * t0, y: a.y + dy * t0 }]));
    run.push({ x: a.x + dx * t1, y: a.y + dy * t1 });
    if (t1 < 1) run = null;
  }
  return out;
}

/** Corners at least every `step` metres, each with its direction, mitre stretch and distance from the start. */
function spine(pts, step) {
  const out = [];
  let s = 0;
  const way = pts.slice(1).map((p, i) => {
    const l = Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]) || 1e-6;
    return [(p[0] - pts[i][0]) / l, (p[1] - pts[i][1]) / l, l];
  });
  for (let i = 0; i < pts.length; i++) {
    const a = way[Math.max(0, i - 1)],
      b = way[Math.min(way.length - 1, i)];
    let ux = a[0] + b[0],
      uz = a[1] + b[1];
    const l = Math.hypot(ux, uz);
    if (l > 0.05) (ux /= l), (uz /= l);
    else [ux, uz] = b;
    out.push({ x: pts[i][0], z: pts[i][1], ux, uz, k: Math.min(1.35, 1 / Math.max(0.6, ux * b[0] + uz * b[1])), s });
    if (i === way.length) break;
    const n = Math.ceil(b[2] / step);
    for (let j = 1; j < n; j++) out.push({ x: mix(pts[i][0], pts[i + 1][0], j / n), z: mix(pts[i][1], pts[i + 1][1], j / n), ux: b[0], uz: b[1], k: 1, s: s + (b[2] * j) / n });
    s += b[2];
  }
  return out;
}

/** What is left of a line outside the hand-made plans, cut where it crosses their edge. */
function outsideOf(line, own) {
  const on = line.map(own);
  if (!on.includes(true)) return [line];
  const out = [];
  let run = on[0] ? null : [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i];
    if (on[i] !== on[i - 1]) {
      let lo = 0,
        hi = 1;
      for (let k = 0; k < 10; k++) {
        const t = (lo + hi) / 2;
        own({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) === on[i - 1] ? (lo = t) : (hi = t);
      }
      const cut = { x: a.x + (b.x - a.x) * lo, y: a.y + (b.y - a.y) * lo };
      if (run) out.push([...run, cut]), (run = null);
      else run = [cut];
    }
    if (run) run.push(b);
  }
  if (run) out.push(run);
  return out.filter((l) => l.length > 1 && Math.hypot(l.at(-1).x - l[0].x, l.at(-1).y - l[0].y) > 4);
}

/** Streets on the ground, joined at shared corners, with a width that changes gently from one piece to the next. */
function streetGraph(near, segments, local, close, paved, own) {
  const nodes = new Map(),
    roads = [];
  const key = (x, y) => x * 1e8 + y;
  const meet = (x, y) => {
    const i = Math.round(x),
      j = Math.round(y);
    let node = nodes.get(key(i, j));
    if (!node && (i !== x || j !== y)) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) node ??= nodes.get(key(i + a, j + b));
    if (!node) nodes.set(key(i, j), (node = { arms: [] }));
    return node;
  };
  near.forEach((t, n) => {
    const layer = segments[n]?.segment;
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i),
        { bridge, w } = f.properties;
      let { kind } = f.properties;
      // Bridges are drawn as decks, not painted on the ground beneath them.
      if (!w || bridge || kind === "metro") continue;
      for (const raw of f.loadGeometry())
        for (const line of inTile(raw).flatMap((l) => (kind === "rail" ? [l] : outsideOf(l, (p) => own(local(t, [p])[0]))))) {
          const pts = local(t, line);
          if (pts.length < 2 || !close(pts, 60)) continue;
          // Drives inside a campus are pale concrete with no lane markings, like its paths.
          if (["service", "unknown", "residential"].includes(kind) ? pts.filter(paved).length * 2 > pts.length : kind === "tertiary" && pts.every(paved)) kind = "pedestrian";
          const r = { id: roads.length, pts, kind, half: w / 20, car: !WALKS.includes(kind) && kind !== "rail", major: MAJOR.includes(kind), artery: ARTERY.includes(kind), line: line.map((p) => key(t.x * 4096 + p.x, t.y * 4096 + p.y)) };
          roads.push(r);
          if (!r.car) continue;
          r.ends = [line[0], line.at(-1)].map((p, e) => {
            const node = meet(t.x * 4096 + p.x, t.y * 4096 + p.y),
              a = e ? pts.at(-1) : pts[0],
              b = e ? pts.at(-2) : pts[1],
              l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            node.x = a[0];
            node.z = a[1];
            node.arms.push({ road: r, end: e, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l });
            return node;
          });
        }
    }
  });
  for (const r of roads) {
    if (!r.car) continue;
    for (let i = 1; i < r.pts.length - 1; i++) {
      const node = nodes.get(r.line[i]);
      if (node) for (const j of [i - 1, i + 1]) {
        const l = Math.hypot(r.pts[j][0] - r.pts[i][0], r.pts[j][1] - r.pts[i][1]) || 1;
        node.arms.push({ road: r, ux: (r.pts[j][0] - r.pts[i][0]) / l, uz: (r.pts[j][1] - r.pts[i][1]) / l });
      }
    }
  }
  // Streets that carry straight on from either end. Their rounded ends overlap this one without crossing it.
  for (const r of roads) r.next = new Set();
  for (const { arms } of nodes.values())
    for (const a of arms) for (const b of arms) if (a !== b && a.ux * b.ux + a.uz * b.uz < -0.9) a.road.next.add(b.road);
  const index = new Near();
  for (const r of roads) {
    delete r.line;
    let s = 0;
    const at = r.pts.map((p, i) => (s += i ? Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1]) : 0));
    r.length = s;
    // Where one piece simply continues into the next, the wider one eases down to the narrower.
    const [a, b] = (r.ends ?? []).map(({ arms }) => (arms.length === 2 && arms.every((m) => m.end !== undefined) ? Math.min(arms[0].road.half, arms[1].road.half) : null)),
      ease = Math.min(9, s / 2);
    r.wide = (d) => {
      let h = r.half;
      if (a != null && d < ease) h += (a - r.half) * (1 - d / ease);
      if (b != null && s - d < ease) h += (b - r.half) * (1 - (s - d) / ease);
      return h;
    };
    r.eased = [a, b].map((h) => (h != null && Math.abs(h - r.half) > 0.12 ? ease : 0));
    if (r.car) for (let i = 1; i < r.pts.length; i++) index.add(r.pts[i - 1], r.pts[i], r.half + 3, { road: r, h0: r.wide(at[i - 1]), h1: r.wide(at[i]) });
  }
  /** The carriageway covering a spot, or undefined. `caps` counts the rounded ends too. Given a direction, streets running along it are ignored. */
  const on = (x, z, pad = 0, skip = null, caps = true, also = null, ux = 0, uz = 0) => {
    for (const g of index.at(x, z)) {
      if (g.road === skip || g.road === also || Math.abs(g.ux * ux + g.uz * uz) > 0.93) continue;
      const t = (x - g.ax) * g.ux + (z - g.az) * g.uz;
      if (!caps && (t < 0 || t > g.len)) continue;
      const c = clamp(t, 0, g.len),
        h = mix(g.h0, g.h1, c / g.len) + pad;
      if (sq(x - g.ax - g.ux * c, z - g.az - g.uz * c) < h * h) return g.road;
    }
  };
  /** Whether any street other than these two, and the ones that continue them, covers a spot. */
  const third = (x, z, r, mate, pad = 0, main = false) => {
    for (const g of index.at(x, z)) {
      const onward = r.next.has(g.road) || mate?.next.has(g.road);
      if (g.road === r || g.road === mate || (onward && !main)) continue;
      const t = (x - g.ax) * g.ux + (z - g.az) * g.uz,
        c = clamp(t, 0, g.len),
        h = mix(g.h0, g.h1, c / g.len) + pad - (onward ? 0.8 : 0);
      // Lane lines stop only for main streets, and run on past the rounded end of one that joins from the side.
      if (main && (t !== c || !(g.road.major || g.road.half > 2.9))) continue;
      if (sq(x - g.ax - g.ux * c, z - g.az - g.uz * c) < h * h) return true;
    }
    return false;
  };
  /** The nearest spot just outside every carriageway, for a wall corner that was surveyed a little into the street. */
  const aside = (x, z) => {
    let [u, v] = [x, z];
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const g of index.at(u, v)) {
        const c = clamp((u - g.ax) * g.ux + (v - g.az) * g.uz, 0, g.len),
          h = mix(g.h0, g.h1, c / g.len) + 0.1,
          dx = u - g.ax - g.ux * c,
          dz = v - g.az - g.uz * c,
          d = Math.hypot(dx, dz);
        if (d >= h || d < 0.05) continue;
        u += (dx * (h - d)) / d;
        v += (dz * (h - d)) / d;
        moved = true;
      }
      if (!moved) break;
    }
    return Math.hypot(u - x, v - z) < 3 ? [u, v] : [x, z];
  };
  /** An outline with its corners, and any long side, moved clear of the street. */
  const trim = (ring) => {
    const out = [];
    let changed = false;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        p = on(a[0], a[1], 0.05) ? aside(...a) : a;
      changed ||= p !== a;
      out.push(p);
      let worst = 0.3,
        spot;
      for (let s = 1.5; s < l - 1; s += 1.5) {
        const x = mix(a[0], b[0], s / l),
          z = mix(a[1], b[1], s / l);
        if (!on(x, z)) continue;
        const q = aside(x, z),
          d = Math.hypot(q[0] - x, q[1] - z);
        if (d > worst) (worst = d), (spot = q);
      }
      if (spot) out.push(spot), (changed = true);
    });
    return changed && area(out) > 0.6 * area(ring) ? out : ring;
  };
  /** Whether a spot meant to lie `d` metres off a street is nearer than that to another part of it, as inside a hairpin. */
  const pinched = (x, z, r, d) =>
    index.at(x, z).some((g) => {
      if (g.road !== r && !r.next.has(g.road)) return false;
      const c = clamp((x - g.ax) * g.ux + (z - g.az) * g.uz, 0, g.len);
      return sq(x - g.ax - g.ux * c, z - g.az - g.uz * c) < d * d;
    });
  return { roads, nodes: [...nodes.values()], on, third, trim, pinched };
}

/** Deck pieces rejoined into whole viaducts, flyovers and footbridges, with their neighbours measured. */
function raisedLines({ near, green, local, elevation, radius, depot }) {
  const nodes = new Map(),
    pieces = [];
  near.forEach((t, n) => {
    const layer = green[n]?.decks;
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i),
        { kind, a, b, w, pier } = f.properties,
        line = f.loadGeometry()[0],
        pts = local(t, line);
      if (pts.every(([x, z]) => Math.abs(x) > radius + 160 || Math.abs(z) > radius + 160)) continue;
      const type = kind === "rail" ? (w > 40 ? "metro" : "rail") : kind,
        piece = { type, half: w / 20, bank: pier === 2 };
      piece.ends = line.map((p, e) => {
        const key = (t.x * 4096 + p.x) * 1e8 + t.y * 4096 + p.y;
        let node = nodes.get(key);
        if (!node) nodes.set(key, (node = { x: pts[e][0], z: pts[e][1], rise: [], links: [] }));
        node.rise.push((e ? b : a) / 10);
        node.links.push(piece);
        return node;
      });
      pieces.push(piece);
    }
  });
  const away = (piece, node) => {
    const o = piece.ends[piece.ends[0] === node ? 1 : 0],
      l = Math.hypot(o.x - node.x, o.z - node.z) || 1;
    return [(o.x - node.x) / l, (o.z - node.z) / l];
  };
  // At a fork the straightest pair carries on and the others end there.
  const onward = (piece, node) => {
    const same = node.links.filter((p) => p.type === piece.type);
    if (same.length === 2) return same[same[0] === piece ? 1 : 0];
    if (same.length < 2) return;
    let best = -0.8,
      pair;
    for (let i = 0; i < same.length; i++)
      for (let j = 0; j < i; j++) {
        const u = away(same[i], node),
          v = away(same[j], node),
          d = u[0] * v[0] + u[1] * v[1] + 0.05 * Math.abs(same[i].half - same[j].half);
        if (d < best) (best = d), (pair = [same[i], same[j]]);
      }
    return pair?.includes(piece) ? pair[pair[0] === piece ? 1 : 0] : undefined;
  };
  // Height above the sea at every corner. A road deck bridges a dip in the ground instead of diving into it.
  for (const node of nodes.values()) node.y = elevation(node.x, node.z) + (node.rise.reduce((a, b) => a + b, 0) / node.rise.length) * depot(node.x, node.z);
  for (let pass = 0; pass < 8; pass++) {
    let moved = false;
    for (const { type, ends } of pass % 2 ? pieces.toReversed() : pieces) {
      if (type !== "road") continue;
      const drop = 0.09 * Math.hypot(ends[1].x - ends[0].x, ends[1].z - ends[0].z);
      for (const [a, b] of [ends, [ends[1], ends[0]]]) if (a.links.length > 1 && a.y < b.y - drop - 0.02) (a.y = b.y - drop), (moved = true);
    }
    if (!moved) break;
  }
  const chains = [];
  for (const piece of pieces) {
    if (piece.used) continue;
    // Back to the start, then forward to the end.
    let p = piece,
      node = p.ends[0],
      guard = 0;
    for (let q; (q = onward(p, node)) && q !== piece && guard++ < 4000; ) (node = q.ends[q.ends[0] === node ? 1 : 0]), (p = q);
    const v = [{ node, half: p.half }];
    for (; p && !p.used; p = onward(p, node)) {
      p.used = true;
      node = p.ends[p.ends[0] === node ? 1 : 0];
      v.at(-1).half = v.length > 1 ? (v.at(-1).half + p.half) / 2 : p.half;
      v.push({ node, half: p.half });
    }
    for (const q of v) {
      q.x = q.node.x;
      q.z = q.node.z;
    }
    // The tile grid moves every corner by up to a quarter of a metre, which shows on a straight parapet.
    for (let pass = 0; pass < 3; pass++) {
      let [px, pz] = [v[0].x, v[0].z];
      for (let i = 1; i + 1 < v.length; i++) {
        const { x, z } = v[i];
        v[i].x = (px + 2 * x + v[i + 1].x) / 4;
        v[i].z = (pz + 2 * z + v[i + 1].z) / 4;
        [px, pz] = [x, z];
      }
    }
    for (const q of v) q.y = q.node.y;
    chains.push({ id: chains.length, type: piece.type, bank: piece.bank, v });
  }
  const index = new Near(20);
  for (const c of chains) {
    const step = c.type === "road" ? 6 : 13,
      out = [],
      at = (i) => c.v[clamp(i, 0, c.v.length - 1)];
    for (let i = 0; i + 1 < c.v.length; i++) {
      const [a, b, e, f] = [at(i - 1), at(i), at(i + 1), at(i + 2)],
        l = Math.hypot(e.x - b.x, e.z - b.z) || 1e-6,
        bend = Math.abs(Math.sin(Math.atan2(e.z - b.z, e.x - b.x) - Math.atan2(f.z - a.z, f.x - a.x))),
        n = Math.max(1, Math.ceil(l / step), bend > 0.05 ? Math.min(4, Math.ceil(l / 4)) : 1),
        tangent = (p, q) => {
          const d = Math.hypot(q.x - p.x, q.z - p.z) || 1;
          return [((q.x - p.x) / d) * l, ((q.z - p.z) / d) * l];
        },
        [t0, t1] = [tangent(a, e), tangent(b, f)];
      for (let j = 0; j < n; j++) {
        const s = j / n,
          s2 = s * s,
          s3 = s2 * s,
          [h0, h1, h2, h3] = [2 * s3 - 3 * s2 + 1, s3 - 2 * s2 + s, 3 * s2 - 2 * s3, s3 - s2];
        out.push({ x: h0 * b.x + h1 * t0[0] + h2 * e.x + h3 * t1[0], z: h0 * b.z + h1 * t0[1] + h2 * e.z + h3 * t1[1], y: mix(b.y, e.y, s), h: mix(b.half, e.half, s) });
      }
    }
    const last = c.v.at(-1);
    out.push({ x: last.x, z: last.z, y: last.y, h: last.half });
    const line = spine(out.map((p) => [p.x, p.z]), 1e9);
    c.v = out.map((p, i) => Object.assign(p, { ux: line[i].ux, uz: line[i].uz, k: line[i].k, s: line[i].s, ground: elevation(p.x, p.z), edge: [p.h, p.h], mate: [null, null], level: [p.y, p.y] }));
    for (let i = 1; i < c.v.length; i++) index.add([c.v[i - 1].x, c.v[i - 1].z], [c.v[i].x, c.v[i].z], 14, { chain: c, a: c.v[i - 1], b: c.v[i] });
  }
  // Two decks side by side are one structure: they share a seam instead of each having its own wall.
  for (const c of chains) {
    if (c.type !== "road" && c.type !== "metro") continue;
    const reach = c.type === "metro" ? 3 : 4;
    for (const p of c.v)
      for (const g of index.at(p.x, p.z)) {
        if (g.chain.type !== c.type || (g.chain === c && Math.abs(g.a.s - p.s) < 50)) continue;
        const t = (p.x - g.ax) * g.ux + (p.z - g.az) * g.uz,
          dot = p.ux * g.ux + p.uz * g.uz;
        if (t < -1.5 || t > g.len + 1.5 || Math.abs(dot) < 0.9) continue;
        const f = clamp(t / g.len, 0, 1),
          across = (g.ax + g.ux * t - p.x) * -p.uz + (g.az + g.uz * t - p.z) * p.ux,
          gap = Math.abs(across),
          h = mix(g.a.h, g.b.h, f),
          y = mix(g.a.y, g.b.y, f);
        if (Math.abs(y - p.y) > 1.7 || gap > p.h + h + reach) continue;
        // One deck wholly inside another: the wider, or the earlier of equals, is the one that shows.
        if (gap + p.h <= h + 0.3 && (p.h < h - 0.2 || c.id > g.chain.id)) {
          p.hidden = true;
          continue;
        }
        if (gap + h <= p.h + 0.3) continue;
        const side = across > 0 ? 1 : 0;
        if (p.mate[side] && p.mate[side].gap <= gap) continue;
        p.mate[side] = { gap, other: g.chain, facing: dot < 0 };
        p.edge[side] = p.h + (gap - p.h - h) / 2;
        p.level[side] = (p.y + y) / 2;
      }
    // Seams run fair, and ease back to the deck's own edge where the two part.
    for (const e of [0, 1])
      for (let pass = 0; pass < 6; pass++) {
        let last = c.v[0].edge[e];
        for (let i = 1; i + 1 < c.v.length; i++) {
          const now = c.v[i].edge[e];
          c.v[i].edge[e] = (last + 2 * now + c.v[i + 1].edge[e]) / 4;
          last = now;
        }
      }
  }
  return { chains, index };
}

/** Which ground is taken, one byte per cell. Small, exact and the same in every browser. */
const HOUSE = 1,
  LANE = 2,
  WET = 4,
  DECK = 8,
  RAMP = 16,
  WALK = 32,
  TARMAC = 64;
class Ground {
  constructor(radius, size = 2048) {
    this.radius = radius;
    this.size = size;
    this.scale = size / (2 * radius);
    this.cells = new Uint8Array(size * size);
  }
  row(j, x0, x1, bit) {
    const a = Math.max(0, Math.round(x0)),
      b = Math.min(this.size, Math.round(x1)),
      base = j * this.size;
    for (let i = base + a; i < base + b; i++) this.cells[i] |= bit;
  }
  polygon(rings, bit) {
    const { scale: k, radius: r, size } = this;
    let lo = 1e9,
      hi = -1e9;
    for (const p of rings[0]) (lo = Math.min(lo, p[1])), (hi = Math.max(hi, p[1]));
    const cut = [];
    for (let j = Math.max(0, Math.floor((lo + r) * k)); j <= Math.min(size - 1, Math.floor((hi + r) * k)); j++) {
      const z = (j + 0.5) / k - r;
      cut.length = 0;
      for (const ring of rings)
        for (let i = 0, m = ring.length - 1; i < ring.length; m = i++) {
          const a = ring[i],
            b = ring[m];
          if (a[1] > z !== b[1] > z) cut.push((a[0] + ((z - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) + r) * k);
        }
      cut.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cut.length; i += 2) this.row(j, cut[i], cut[i + 1], bit);
    }
  }
  /** A round-ended stroke. */
  line(a, b, half, bit) {
    const { scale: k, radius: r, size } = this,
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dx, dz) || 1,
      nx = (-dz / l) * half,
      nz = (dx / l) * half,
      ring = [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]];
    for (let j = Math.max(0, Math.floor((Math.min(a[1], b[1]) - half + r) * k)); j <= Math.min(size - 1, Math.floor((Math.max(a[1], b[1]) + half + r) * k)); j++) {
      const z = (j + 0.5) / k - r;
      let x0 = 1e9,
        x1 = -1e9;
      for (const p of [a, b]) {
        const w = half * half - sq(z - p[1], 0);
        if (w > 0) (x0 = Math.min(x0, p[0] - Math.sqrt(w))), (x1 = Math.max(x1, p[0] + Math.sqrt(w)));
      }
      for (let i = 0; i < 4; i++) {
        const p = ring[i],
          q = ring[(i + 1) % 4];
        if (p[1] > z !== q[1] > z) {
          const x = p[0] + ((z - p[1]) * (q[0] - p[0])) / (q[1] - p[1]);
          (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x));
        }
      }
      if (x1 > x0) this.row(j, (x0 + r) * k, (x1 + r) * k, bit);
    }
  }
  /** Marks at a spot. Outside the view everything counts as taken. */
  at(x, z) {
    const i = Math.floor((x + this.radius) * this.scale),
      j = Math.floor((z + this.radius) * this.scale);
    return i < 0 || j < 0 || i >= this.size || j >= this.size ? 255 : this.cells[j * this.size + i];
  }
}

/** Decks, walls, piers and tracks for everything raised above the street. */
function drawDecks({ shell, chains, spans, streets, ground, reserved, radius, stations }) {
  const piers = new Near(12);
  const point = (p, off, dy) => [p.x - p.uz * p.k * off, p.y + dy, p.z + p.ux * p.k * off];
  const across = (p, side) => [-p.uz * side, 0, p.ux * side];
  const gone = (p) => Math.hypot(p.x, p.z) > radius * 0.98 || reserved(p.x, p.z);
  const between = (a, b, f) => {
    if (!f || f === 1) return f ? b : a;
    const m = (k) => mix(a[k], b[k], f);
    return { x: m("x"), z: m("z"), y: m("y"), ux: mix(a.ux * a.k, b.ux * b.k, f), uz: mix(a.uz * a.k, b.uz * b.k, f), k: 1, ground: m("ground"), edge: a.edge.map((v, i) => mix(v, b.edge[i], f)), level: a.level.map((v, i) => mix(v, b.level[i], f)) };
  };
  /** Whether a parapet here would stand in the traffic of a joining deck, or of the street a ramp runs down to. */
  const open = (c, p, side, e, mate) => {
    const [x, , z] = point(p, side * p.edge[e], 0);
    if (p.y - p.ground < 1 && streets.on(x, z, -0.5)) return true;
    return spans.at(x, z).some((g) => {
      if (g.chain === c || g.chain === mate || g.chain.type !== c.type) return false;
      const t = (x - g.ax) * g.ux + (z - g.az) * g.uz;
      if (t < 0 || t > g.len) return false;
      const f = t / g.len;
      return Math.hypot(x - g.ax - g.ux * t, z - g.az - g.uz * t) < mix(g.a.h, g.b.h, f) - 0.4 && Math.abs(mix(g.a.y, g.b.y, f) - p.y) < 1.2;
    });
  };
  /** The stretches of a deck edge that carry a parapet: all of it, or what is left beside a junction. */
  const guarded = (c, a, b, side, e, mate) => {
    const n = Math.max(1, Math.ceil((b.s - a.s) / 1.5)),
      ends = Array.from({ length: n + 1 }, (_, i) => between(a, b, i / n)),
      shut = ends.map((p) => !open(c, p, side, e, mate)),
      out = [];
    for (let i = 0, from = -1; i <= n; i++) {
      if (shut[i] && from < 0) from = i;
      if (from >= 0 && (!shut[i] || i === n)) {
        const to = shut[i] ? i : i - 1;
        if (to > from) out.push([ends[from], ends[to]]);
        from = -1;
      }
    }
    return out;
  };
  /** How an embankment ends on either side: a grass slope down to the first street, or a median to the other carriageway. */
  const shoulders = (c) => {
    for (const p of c.v)
      p.bank = [-1, 1].map((side, e) => {
        const want = clamp((p.y - p.ground) * 1.75, 0.5, 24);
        for (let d = 1; d < 24; d++) {
          const [x, , z] = point(p, side * (p.edge[e] + d), 0),
            g = spans.at(x, z).find((g) => {
              const t = (x - g.ax) * g.ux + (z - g.az) * g.uz;
              return g.chain !== c && g.chain.bank && t >= 0 && t <= g.len && Math.hypot(x - g.ax - g.ux * t, z - g.az - g.uz * t) < mix(g.a.h, g.b.h, t / g.len);
            });
          if (g) return { run: d, to: mix(g.a.y, g.b.y, 0.5) - p.y - 0.06, mate: g.chain.id };
          if (d < want && streets.on(x, z, 0.8)) return { run: Math.max(0.4, d - 1), to: p.ground - p.y - 0.3 };
        }
        return { run: want, to: p.ground - p.y - 0.3 };
      });
  };
  for (const c of chains) if (c.bank && c.type === "road") shoulders(c);
  for (const c of chains) {
    const { v, type } = c,
      road = type === "road",
      metro = type === "metro",
      deep = road ? 1.6 : metro ? 2.1 : 0.45,
      wall = road ? 0.85 : metro ? 0.9 : type === "walk" ? 1.1 : 0.7,
      thick = type === "walk" ? 0.08 : 0.24,
      twoWay = road && v.filter((p) => p.mate[1]?.facing).length < v.length * 0.3 && v[0].h > 5.9;
    for (const p of v) {
      p.clear = p.y - deep - p.ground;
      p.out = gone(p);
      p.hall = metro && stations.some((s) => s.holds(p));
    }
    const wet = (p) => ground.at(p.x, p.z) & WET;
    // An embankment opens for a railway too.
    const passes = (p) => [-0.7, 0, 0.7].some((f) => {
      const x = p.x - p.uz * p.h * f,
        z = p.z + p.ux * p.h * f;
      return streets.on(x, z, 0.2) || (c.bank && ground.at(x, z) & LANE);
    });
    for (let i = 0; i + 1 < v.length; i++) {
      const a = v[i],
        b = v[i + 1];
      if (a.out && b.out) continue;
      if (a.hidden && b.hidden) continue;
      if (reserved((a.x + b.x) / 2, (a.z + b.z) / 2)) continue;
      const clear = Math.max(a.clear, b.clear),
        // Approaches are earth held between concrete walls, unless something passes beneath.
        solid = (road || type === "rail") && !wet(a) && !wet(b) && (clear < 2.1 || ((c.bank || clear < 3.7) && !passes(a) && !passes(b)));
      const strip = (side, o0, h0, o1, h1, n, tint, ao, look, bays, p = a, q = b) =>
        shell.sheet(point(p, side * o0(p), h0(p)), point(p, side * o1(p), h1(p)), point(q, side * o0(q), h0(q)), point(q, side * o1(q), h1(q)), n, tint, ao, look, bays);
      const E = [0, 1].map((e) => (p, inset = 0) => p.edge[e] - Math.min(inset, inset * Math.max(0.15, p.edge[e] / 3.4)));
      // Running surface.
      const tops = [-1, 1].map((side, e) => {
        // Joined decks overlap a little, one just under the other, so no daylight shows along the seam.
        const seam = a.mate[e] && b.mate[e] ? 0.3 : 0,
          under = seam && c.id > a.mate[e].other.id ? 0.03 : 0;
        return [a, b].map((p) => [point(p, side * (p.edge[e] + seam), p.level[e] - p.y - under), side * (p.edge[e] + seam)]);
      });
      const surface = road ? DECKING : metro ? TRACK : type === "rail" ? BALLAST : PAVED;
      shell.sheet(tops[0][0][0], tops[1][0][0], tops[0][1][0], tops[1][1][0], [0, 1, 0], road ? [84, 83, 84] : type === "rail" ? [120, 112, 104] : [172, 168, 160], 1, surface,
        [[tops[0][0][1], a.s, a.h, twoWay ? 2 : 1], [tops[1][0][1], a.s, a.h, twoWay ? 2 : 1], [tops[0][1][1], b.s, b.h, twoWay ? 2 : 1], [tops[1][1][1], b.s, b.h, twoWay ? 2 : 1]]);
      for (const [e, side] of [[0, -1], [1, 1]]) {
        const n = across(a, side),
          back = across(a, -side),
          inner = a.mate[e] && b.mate[e],
          edge = (p) => E[e](p),
          foot = (p) => Math.min(-0.45, p.ground - p.y - 0.7);
        if (inner) {
          // A dual flyover has a low crash barrier between the two directions.
          if (road && a.mate[e].facing && c.id < a.mate[e].other.id) {
            const low = (p) => Math.min(p.level[e], p.y) - p.y,
              rim = (p) => low(p) + 0.8;
            for (const [p0, p1] of guarded(c, a, b, side, e, a.mate[e].other)) {
              strip(side, (p) => edge(p) - 0.2, low, (p) => edge(p) - 0.1, rim, back, CONCRETE, 0.85, PLAIN, undefined, p0, p1);
              strip(side, (p) => edge(p) + 0.2, low, (p) => edge(p) + 0.1, rim, n, CONCRETE, 0.85, PLAIN, undefined, p0, p1);
              strip(side, (p) => edge(p) - 0.1, rim, (p) => edge(p) + 0.1, rim, [0, 1, 0], CONCRETE, 1, PLAIN, undefined, p0, p1);
            }
          }
        } else {
          const lip = (p) => (a.hall && b.hall ? 0.05 : road && p.y - p.ground < 0.3 ? 0.3 : wall);
          const tint = type === "walk" ? [96, 112, 124] : CONCRETE,
            look = type === "walk" ? STEEL : PLAIN;
          const banked = solid && a.bank && b.bank;
          if (banked) {
            // Steel rail on posts instead of a parapet, then the slope or the median.
            const rail = (p) => edge(p) - 0.12;
            for (const n0 of [n, back]) strip(side, rail, () => 0.42, rail, () => 0.74, n0, [160, 164, 162], 0.95, STEEL);
            for (let s = 0, l = b.s - a.s; s < l && Math.hypot(a.x, a.z) < radius * 0.6; s += 4) {
              const p = between(a, b, s / l),
                foot = point(p, side * (mix(edge(a), edge(b), s / l) - 0.04), -0.1);
              shell.beam(foot, [foot[0], foot[1] + 0.86, foot[2]], 0.1, 0.12, [136, 140, 138], STEEL);
            }
            const flat = a.bank[e].mate !== undefined && b.bank[e].mate !== undefined;
            if (!flat || c.id < a.bank[e].mate) {
              const tall = Math.max(0.1, a.y - a.ground),
                k = flat ? 1 : tall / Math.hypot(tall, a.bank[e].run);
              strip(side, edge, () => -0.05, (p) => edge(p) + p.bank[e].run, (p) => p.bank[e].to, flat ? [0, 1, 0] : [n[0] * k, Math.sqrt(1 - k * k), n[2] * k], [90, 97, 62], 0.95, VERGE);
            }
          } else for (const [p0, p1] of road || type === "walk" ? guarded(c, a, b, side, e) : [[a, b]]) {
            strip(side, (p) => edge(p) - thick, () => 0, (p) => edge(p) - thick, lip, back, tint, 0.8, look, undefined, p0, p1);
            strip(side, (p) => edge(p) - thick, lip, edge, lip, [0, 1, 0], tint, 1, look, undefined, p0, p1);
            strip(side, edge, lip, edge, () => 0, n, tint, 0.95, look, undefined, p0, p1);
          }
          strip(side, edge, () => 0, edge, () => -0.45, n, tint, 0.95, look);
          if (solid && !banked) strip(side, edge, () => -0.45, edge, foot, n, CONCRETE, 0.85, PANELS, [[a.s, a.y - 0.45, 1, 1], [a.s, a.ground - 0.7, 1, 1], [b.s, b.y - 0.45, 1, 1], [b.s, b.ground - 0.7, 1, 1]]);
        }
        if (solid) continue;
        if (deep < 0.5) strip(side, () => 0, () => -deep, edge, () => -deep, [0, -1, 0], CONCRETE, 0.5, PLAIN);
        else {
          // Box girder: thin wings, sloping webs and a flat soffit.
          const [w1, w2] = metro ? [1.45, 2.2] : [1.5, 2.1],
            in1 = (p) => (inner ? edge(p) : E[e](p, w1)),
            in2 = (p) => (inner ? edge(p) : E[e](p, w2));
          if (!inner) {
            strip(side, edge, () => -0.45, in1, () => -0.75, [0, -1, 0], CONCRETE, 0.55, PLAIN);
            const slope = [n[0] * 0.92, -0.39, n[2] * 0.92];
            strip(side, in1, () => -0.75, in2, () => -deep, slope, CONCRETE, 0.62, PLAIN);
          }
          strip(side, () => 0, () => -deep, in2, () => -deep, [0, -1, 0], CONCRETE, 0.48, PLAIN);
        }
      }
      // Close the box wherever earth gives way to open air, and at both ends of the deck.
      const face = (p, dir) => {
        if (p.clear < 0.15 && p.y - p.ground < 0.35) return;
        const low = p.ground - p.y - 0.7;
        // Wing walls hold the slopes beside a bridge.
        p.bank?.forEach(({ run, to, mate }, e) => {
          const side = e ? 1 : -1,
            [i, o] = [side * p.edge[e], side * (p.edge[e] + run)],
            size = (off, dy) => [off, p.y + dy, 1, 1];
          if (mate === undefined || c.id < mate) shell.sheet(point(p, i, low), point(p, o, low), point(p, i, -0.05), point(p, o, to), [p.ux * dir, 0, p.uz * dir], CONCRETE, 0.75, PANELS, [size(i, low), size(o, low), size(i, 0), size(o, to)]);
        });
        shell.sheet(point(p, -p.edge[0], low), point(p, p.edge[1], low), point(p, -p.edge[0], 0), point(p, p.edge[1], 0), [p.ux * dir, 0, p.uz * dir], CONCRETE, 0.7, PANELS, [[-p.edge[0], p.ground, 1, 1], [p.edge[1], p.ground, 1, 1], [-p.edge[0], p.y, 1, 1], [p.edge[1], p.y, 1, 1]]);
      };
      if (road || type === "rail") {
        if (solid !== c.last && i) face(a, solid ? -1 : 1);
        if (!i && !solid) face(a, 1), face(a, -1);
        if (i + 2 === v.length && !solid) face(b, 1), face(b, -1);
      } else if (metro && (!i || i + 2 === v.length)) {
        const p = i ? b : a;
        shell.sheet(point(p, -p.edge[0], -deep), point(p, p.edge[1], -deep), point(p, -p.edge[0], 0), point(p, p.edge[1], 0), [p.ux * (i ? 1 : -1), 0, p.uz * (i ? 1 : -1)], CONCRETE, 0.8, PLAIN);
      }
      c.last = solid;
      if (solid || (road && clear < 3.7)) ground.line([a.x, a.z], [b.x, b.z], Math.max(a.h, b.h) + (solid && a.bank ? Math.max(...a.bank.map((s) => s.run)) : 0.6), RAMP);
    }
    stand(c, { deep, road, metro, wet, piers });
  }

  /** Columns. They look for a median or open ground first, and use a portal over the street if there is none. */
  function stand(c, { deep, road, metro, wet, piers }) {
    const { v, type } = c;
    if (type === "rail" || c.bank || v.length < 2) return;
    const total = v.at(-1).s,
      gap = type === "walk" ? 13 : metro ? 26 : 28;
    let i = 0;
    const place = (s) => {
      while (i + 2 < v.length && v[i + 1].s < s) i++;
      while (i && v[i].s > s) i--;
      const a = v[i],
        b = v[i + 1],
        f = clamp((s - a.s) / (b.s - a.s || 1), 0, 1),
        // The middle of the whole structure, not of one of its two halves.
        off = mix((a.edge[1] - a.edge[0]) / 2, (b.edge[1] - b.edge[0]) / 2, f),
        twin = a.mate[0] || a.mate[1],
        side = a.mate[1] ? 1 : -1,
        reach = a.mate[1] ? a.edge[1] : a.mate[0] ? -a.edge[0] : off;
      return { x: mix(a.x, b.x, f) - a.uz * reach, z: mix(a.z, b.z, f) + a.ux * reach, y: mix(a.y, b.y, f), ux: a.ux, uz: a.uz, half: twin ? a.edge[side > 0 ? 0 : 1] : a.h, twin, a, b, ground: mix(a.ground, b.ground, f), clear: Math.min(a.clear, b.clear) };
    };
    const free = (x, z, pad) => !streets.on(x, z, pad) && !(ground.at(x, z) & (HOUSE | RAMP));
    const bodies = (x, z, u) => piers.at(x, z).some((g) => sq(g.ax - x, g.az - z) < 12 * 12 && Math.abs(g.level - u) < 4);
    const file = (x, z, level) => piers.add([x, z], [x + 0.1, z], 12, { level });
    for (let s = Math.min(gap / 2, total / 2); s < total; s += wet(place(s)) ? 15 : gap) {
      let done = false;
      for (const shift of [0, 3, -3, 6, -6, 9, -9]) {
        if (s + shift < 1 || s + shift > total - 1) continue;
        const m = place(s + shift);
        if (m.clear < (type === "walk" ? 1.6 : 1.9) || m.a.out || m.a.hidden || m.a.hall) continue;
        if (bodies(m.x, m.z, m.y)) {
          done = true;
          break;
        }
        const top = m.y - deep,
          along = [m.ux, m.uz];
        if (type === "walk") {
          if (!free(m.x, m.z, 0.5)) continue;
          shell.pier(m.x, m.z, m.ground - 0.5, top + 0.1, along, 0.8, [0.25, 0.25], [0.25, 0.25], [110, 122, 130]);
        } else if (wet({ x: m.x, z: m.z })) {
          const w = m.half * 0.8;
          shell.pier(m.x, m.z, m.ground - 2, top + 0.1, along, 0.75, [0.6, w], [0.6, w], CONCRETE);
        } else {
          let spot = free(m.x, m.z, 1) ? [m.x, m.z] : streets.middle(m.x, m.z, along);
          if (!spot) {
            if (shift !== -9) continue;
            // A portal straddles the carriageway.
            const legs = [-1, 1].map((side) => {
              for (let o = m.half; o < m.half + 11; o += 0.8) {
                const x = m.x - m.uz * o * side,
                  z = m.z + m.ux * o * side;
                if (free(x, z, 0.9) && !(ground.at(x, z) & HOUSE)) return [x, z, o];
              }
            });
            if (!legs[0] || !legs[1]) continue;
            for (const [x, z] of legs) shell.pier(x, z, m.ground - 0.8, top, along, 0.8, [0.8, 0.7], [0.8, 0.7], CONCRETE);
            shell.beam([legs[0][0], top - 0.75, legs[0][1]], [legs[1][0], top - 0.75, legs[1][1]], 1.7, 1.5, CONCRETE, PLAIN, true);
            file(m.x, m.z, m.y);
            done = true;
            break;
          }
          const head = Math.min(2.2, m.clear * 0.4),
            wide = metro ? 2.05 : Math.max(1.6, m.half * (m.twin ? 0.62 : 0.62)),
            leg = metro ? [0.95, 0.85] : [0.8, Math.min(1.1, wide * 0.6)];
          // The street and the line were surveyed apart, so the column may stand a little off centre. Its head leans back.
          shell.pier(spot[0], spot[1], m.ground - 0.8, top - head, along, 0.85, leg, leg, CONCRETE);
          shell.pier(spot[0], spot[1], top - head, top + 0.05, along, 0.7, leg, [leg[0] * 1.15, wide], CONCRETE, [(m.x - spot[0]) * 0.75, (m.z - spot[1]) * 0.75]);
        }
        file(m.x, m.z, m.y);
        done = true;
        break;
      }
    }
    if (!metro) return;
    // Masts for the overhead line stand on the parapet, outside each track.
    for (let s = 8; s < total; s += 27) {
      const m = place(s);
      if (m.a.out || m.a.hall || m.a.hidden || m.clear < 2) continue;
      const e = m.a.mate[1] ? 0 : 1,
        side = e ? 1 : -1,
        o = side * (m.a.edge[e] - 0.12),
        f = clamp((s - m.a.s) / (m.b.s - m.a.s || 1), 0, 1),
        x = mix(m.a.x, m.b.x, f) - m.uz * o,
        z = mix(m.a.z, m.b.z, f) + m.ux * o,
        inward = [m.uz * side, -m.ux * side];
      shell.beam([x, m.y, z], [x, m.y + 6.4, z], 0.2, 0.2, [142, 150, 154], STEEL);
      shell.beam([x, m.y + 5.7, z], [x + inward[0] * 2.5, m.y + 5.5, z + inward[1] * 2.5], 0.08, 0.08, [142, 150, 154], STEEL);
    }
  }
}

/** Pair each carriageway with the one running the other way. Lines are mapped in the direction of travel. */
function pairStreets(streets) {
  const index = new Near(24);
  for (const r of streets.roads)
    if (r.major) {
      let s = 0;
      for (let i = 1; i < r.pts.length; i++) {
        index.add(r.pts[i - 1], r.pts[i], 26, { road: r, s });
        s += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
      }
    }
  /** The opposite carriageway to the right of a spot, with the clear gap between the two. */
  streets.opposite = (r, x, z, ux, uz, h) => {
    let best;
    for (const g of index.at(x, z)) {
      if (g.road === r || ux * g.ux + uz * g.uz > -0.86) continue;
      const t = (x - g.ax) * g.ux + (z - g.az) * g.uz;
      if (t < -0.5 || t > g.len + 0.5) continue;
      const D = (g.ax + g.ux * t - x) * -uz + (g.az + g.uz * t - z) * ux;
      if (D < 2 || (best && D > best.D)) continue;
      const half = g.road.wide(g.s + clamp(t, 0, g.len)),
        gap = D - h - half;
      if (gap < 13) best = { D, gap, half, road: g.road, ux: g.ux, uz: g.uz };
    }
    return best;
  };
  streets.islands = [];
  /** A median or the centre line of a wide street within reach of a column. */
  streets.middle = (x, z, along) => {
    let best;
    for (const g of index.at(x, z)) {
      if (Math.abs(g.ux * along[0] + g.uz * along[1]) < 0.86) continue;
      const t = (x - g.ax) * g.ux + (z - g.az) * g.uz;
      if (t < 0 || t > g.len) continue;
      const fx = g.ax + g.ux * t,
        fz = g.az + g.uz * t,
        h = g.road.wide(g.s + t),
        m = streets.opposite(g.road, fx, fz, g.ux, g.uz, h);
      if (!m && h < 4.4) continue;
      const o = m ? h + m.gap / 2 : 0,
        px = fx - g.uz * o,
        pz = fz + g.ux * o,
        d = Math.hypot(px - x, pz - z);
      if (d > (m ? 4.4 : 2.6) || (best && d > best.d)) continue;
      if (streets.third(px, pz, g.road, m?.road, 0.4)) continue;
      best = { d, spot: [px, pz], bare: !m || m.gap < 1.7, ux: g.ux, uz: g.uz };
    }
    // Where the gap is narrower than the column, a kerbed island keeps traffic off it.
    if (best?.bare) streets.islands.push(best);
    return best?.spot;
  };
}

/** Kerbs, footpaths, medians, lamps and the marks painted on the road. */
function dressStreets({ shell, streets, ground, surface, reserved, radius, lamps, cars, shrubs }) {
  const { roads, nodes, on } = streets,
    white = [],
    yellow = [],
    solid = [],
    bars = [],
    edge = radius * 0.97;
  const out = (x, z) => sq(x, z) > edge * edge || reserved(x, z);
  const PAVING = [196, 184, 166],
    KERB = [198, 194, 184];
  const spot = (p, o, dy) => {
    const x = p.x - p.uz * p.k * o,
      z = p.z + p.ux * p.k * o;
    return [x, surface(x, z) + dy, z];
  };
  /** Emit a raised strip between two offsets, with a kerb along its street edge. */
  function raise(run, side, near, far, height, top, look, painted) {
    const n = (p) => [-p.uz * -side, 0, p.ux * -side],
      rows = (f) => run.map(f),
      lip = 0.22;
    shell.ribbon(rows((p) => ({ a: spot(p, side * near(p), -0.1), b: spot(p, side * near(p), height), n: n(p), u: [p.s, p.s] })), KERB, 0.9, painted ? STRIPED : PLAIN, 1);
    shell.ribbon(rows((p) => ({ a: spot(p, side * near(p), height), b: spot(p, side * (near(p) + lip), height), n: [0, 1, 0], u: [p.s, p.s] })), KERB, 1, painted ? STRIPED : PLAIN, 1);
    if (top) shell.ribbon(rows((p) => ({ a: spot(p, side * (near(p) + lip), height - 0.01), b: spot(p, side * far(p), height - 0.01), n: [0, 1, 0] })), top, 0.95, look);
    if (painted !== "median") shell.ribbon(rows((p) => ({ a: spot(p, side * far(p), height - 0.01), b: spot(p, side * far(p), -0.15), n: n(p).map((v) => -v) })), KERB, 0.85, PLAIN);
    for (const [p, d] of [[run[0], -1], [run.at(-1), 1]])
      shell.sheet(spot(p, side * near(p), -0.1), spot(p, side * far(p), -0.1), spot(p, side * near(p), height), spot(p, side * far(p), height), [p.ux * d, 0, p.uz * d], KERB, 0.85, PLAIN);
  }
  const runs = (list, ok, least) => {
    const all = [];
    let run = [];
    for (const p of list) {
      if (ok(p)) run.push(p);
      else {
        if (run.length >= least) all.push(run);
        run = [];
      }
    }
    if (run.length >= least) all.push(run);
    return all;
  };
  // Footpaths already laid. Where two streets meet at a sharp corner, the second one gives way to the first.
  const paved = new Near(12);
  const laidOn = (r, x, z) =>
    paved.at(x, z).some((g) => {
      if (g.road === r || r.next?.has(g.road)) return false;
      const c = clamp((x - g.ax) * g.ux + (z - g.az) * g.uz, 0, g.len);
      return sq(x - g.ax - g.ux * c, z - g.az - g.uz * c) < g.half * g.half;
    });
  for (const r of roads) {
    if (r.kind === "rail") {
      // Open track: ballast with two rails.
      for (const run of runs(spine(r.pts, 7), (p) => !out(p.x, p.z), 2))
        shell.ribbon(run.map((p) => ({ a: spot(p, -1.75, 0.12), b: spot(p, 1.75, 0.12), n: [0, 1, 0], u: [-1.75, 1.75], v: p.s })), [126, 116, 106], 1, BALLAST, 1.7, 1);
      continue;
    }
    if (!r.car || !r.major || r.half < 2.4 || r.length < 3) continue;
    const list = spine(r.pts, 4);
    let paired = 0;
    for (const p of list) {
      p.h = r.wide(p.s);
      p.off = out(p.x, p.z);
      p.mate = p.off ? null : streets.opposite(r, p.x, p.z, p.ux, p.uz, p.h);
      if (p.mate) {
        paired++;
        const m = p.h + p.mate.gap / 2,
          [x, , z] = spot(p, m, 0),
          mark = ground.at(x, z),
          least = mark & DECK ? 1.15 : 0.28;
        p.far = m;
        p.near = Math.min(p.h, m - least);
        const clash = (q) => streets.third(q[0], q[2], r, p.mate.road, 0.35);
        p.median = !(mark & (HOUSE | RAMP | WET)) && !clash([x, 0, z]) && !clash(spot(p, p.near + 0.2, 0)) && !out(x, z);
      }
      for (const side of [-1, 1]) {
        p[side] = 0;
        if (p.off || (side > 0 && p.mate) || p.h < 2.6) continue;
        for (const w of [2.4, 1.6, 1]) {
          const [x0, , z0] = spot(p, side * (p.h + 0.5), 0),
            [x1, , z1] = spot(p, side * (p.h + w), 0),
            taken = ground.at(x1, z1) | ground.at(x0, z0);
          if (taken & (HOUSE | WET | RAMP) || out(x1, z1) || on(x0, z0, 0.15, r) || on(x1, z1, 0.15, r) || laidOn(r, x0, z0) || laidOn(r, x1, z1) || streets.pinched(x1, z1, r, p.h + w - 0.5)) continue;
          p[side] = w - 0.15;
          break;
        }
      }
    }
    r.dual = paired > list.length / 2;
    r.list = list;
    for (const side of [-1, 1])
      for (const run of runs(list, (p) => p[side], 2)) {
        // One width along each stretch looks laid rather than fitted to every wall.
        for (let i = 0; i < run.length; i++) run[i].w = Math.min(run[Math.max(0, i - 1)][side], run[i][side], run[Math.min(run.length - 1, i + 1)][side]);
        raise(run, side, (p) => p.h, (p) => p.h + p.w, 0.15, PAVING, PAVED, r.artery);
        for (let i = 1; i < run.length; i++) {
          const [a, b] = [run[i - 1], run[i]].map((p) => spot(p, side * (p.h + p.w / 2), 0));
          paved.add([a[0], a[2]], [b[0], b[2]], 3, { road: r, half: run[i].w / 2 + 0.2 });
        }
      }
    for (const run of runs(list, (p) => p.median, 2)) {
      const wide = run.reduce((s, p) => s + p.far - p.near, 0) / run.length,
        green = wide > 0.75;
      // Broad gaps keep their own ground inside the kerb.
      raise(run, 1, (p) => p.near, (p) => (wide > 1.8 ? p.near + 0.24 : p.far), 0.24, wide > 1.8 ? null : green ? [152, 128, 96] : [190, 186, 176], green ? SOIL : PLAIN, "median");
      if (!green || r.id > run[0].mate.road.id) continue;
      for (let i = 1; i < run.length; i++)
        for (const f of [0.25, 0.75]) {
          const o = mix(run[i - 1].far, run[i].far, f),
            x = mix(run[i - 1].x, run[i].x, f) - run[i].uz * o,
            z = mix(run[i - 1].z, run[i].z, f) + run[i].ux * o,
            seed = hash(x * 10, z * 10);
          if (seed < 0.72 && shrubs.length < 900) shrubs.push([x, z, 0.5 + 0.35 * part(seed, 3), Math.hypot(x, z), surface(x, z) + 0.16]);
        }
    }
    // Lamps: back to back on a median, otherwise along the left footpath.
    if (r.artery)
      for (let s = 14; s < r.length; s += 32) {
        const i = list.findIndex((p) => p.s >= s),
          p = list[i];
        if (!p || p.off || Math.hypot(p.x, p.z) > radius * 0.75 || lamps.n > 1200) continue;
        const middle = p.median && p.far - p.near > 0.27;
        if (middle && r.id > p.mate.road.id) continue;
        for (const o of middle ? [p.far] : [-(p.h + 0.45), p.h + 0.45]) {
          const [x, y, z] = spot(p, o, 0),
            taken = ground.at(x, z);
          if (taken & (HOUSE | WET | RAMP | DECK) || out(x, z) || (!middle && on(x, z, 0.25))) continue;
          for (const d of middle ? [1, -1] : [Math.sign(-o)]) lamps.push(x, y + 0.1, z, Math.atan2(-p.uz * d, p.ux * d));
          break;
        }
      }
    // Parked at the kerb, on one side of a narrow street and never at a crossing. Scenery, so always out of the lane.
    if (cars && !r.link) {
      const reach = Math.min(radius * 0.72, 340);
      for (const side of [-1, 1]) {
        if (r.half < 4.4 && side !== (hash(r.id, 5) < 0.5 ? 1 : -1)) continue;
        for (let s = 9 + 5 * hash(r.id, side + 7), i = 1; s < r.length - 9 && cars.n < 6 * 800; ) {
          while (i < list.length - 1 && list[i].s < s) i++;
          const a = list[i - 1],
            b = list[i],
            f = clamp((s - a.s) / (b.s - a.s || 1), 0, 1),
            half = Math.min(a.h, b.h),
            seed = hash(r.id * 131 + side, Math.round(s * 10)),
            narrow = half < 3,
            // Motorbikes everywhere, cars where there is room, more autos and vans on the main roads.
            v = part(seed, 3),
            kind = narrow || v < 0.34 ? 4 : v < 0.54 ? 0 : v < 0.68 ? 1 : v < 0.82 ? 2 : v < 0.94 ? 3 : 5,
            o = side * (half - (kind === 4 ? 0.75 : 1.05)),
            x = mix(a.x, b.x, f) - b.uz * o,
            z = mix(a.z, b.z, f) + b.ux * o,
            free = part(seed, 9) < (kind === 4 ? 0.5 : r.artery ? 0.3 : 0.42) && half > 1.9 && !a.off && !b.off && !(side > 0 && b.mate);
          s += kind === 4 ? 1.1 + (part(seed, 11) < 0.25 ? 9 : 0) : 5.4;
          if (!free || Math.hypot(x, z) > reach || out(x, z) || ground.at(x, z) & (HOUSE | WET | RAMP | DECK) || streets.third(x, z, r, null, 3)) continue;
          // Nobody parks on an open road: a house must stand within reach.
          if (![3, 8, 14, 22].some((d) => [side, -side].some((k) => ground.at(mix(a.x, b.x, f) - b.uz * k * (half + d), mix(a.z, b.z, f) + b.ux * k * (half + d)) & HOUSE))) continue;
          // A bike stands across the kerb, everything else along it.
          const turn = Math.atan2(b.ux, b.uz) + (kind === 4 ? 1.15 + 0.4 * part(seed, 13) : (side > 0 ? 0 : Math.PI) + 0.05 * (part(seed, 13) - 0.5));
          cars.push(x, surface(x, z) + 0.02, z, turn, kind === 4 && part(seed, 15) < 0.55 ? 6 : kind, seed);
        }
      }
    }
    // Markings. They stop wherever another street crosses.
    const crossed = (a, b) => [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]].some(([x, z]) => streets.third(x, z, r, null, -0.1, true));
    const stretch = (o, s) => {
      const i = Math.max(1, list.findIndex((p) => p.s >= s)),
        a = list[i - 1],
        b = list[i],
        f = clamp((s - a.s) / (b.s - a.s || 1), 0, 1);
      return [mix(a.x, b.x, f) - b.uz * o, mix(a.z, b.z, f) + b.ux * o];
    };
    const dashes = (o, long, gap, into) => {
      const n = Math.floor((r.length + gap) / (long + gap)),
        lead = (r.length - n * (long + gap) + gap) / 2;
      for (let k = 0; k < n; k++) {
        const s = lead + k * (long + gap),
          a = stretch(o, s),
          b = stretch(o, s + long);
        if (!crossed(a, b)) into.push([a, b]);
      }
    };
    if (2 * r.half >= 5.6) {
      const width = 2 * r.half,
        both = !r.dual && width > 9.6;
      if (both) for (const o of [-0.16, 0.16]) dashes(o, 6, 0, width > 12 ? yellow : white);
      else if (!r.dual || width > 5.9) dashes(0, 3, r.dual ? 6 : 4.5, white);
      if (width > 12) for (const o of [-width / 4, width / 4]) dashes(o, 3, 6, white);
      if (r.artery && width >= 6.4)
        for (const o of [-1, 1])
          for (let i = 1; i < list.length; i++) {
            const a = spot(list[i - 1], o * (list[i - 1].h - 0.45), 0),
              b = spot(list[i], o * (list[i].h - 0.45), 0);
            if ([a, b].some((p, k) => streets.pinched(p[0], p[2], r, list[i - 1 + k].h - 0.95))) continue;
            if (!on(a[0], a[2], 0.3, r, false) && !on(b[0], b[2], 0.3, r, false) && !crossed([a[0], a[2]], [b[0], b[2]])) solid.push([[a[0], a[2]], [b[0], b[2]]]);
          }
    }
  }
  for (const { spot: [x, z], ux, uz } of streets.islands) {
    if (out(x, z)) continue;
    const y = surface(x, z);
    shell.beam([x - ux * 2.4, y, z - uz * 2.4], [x + ux * 2.4, y, z + uz * 2.4], 2.3, 0.6, KERB, PLAIN, true);
  }
  // Zebra crossings and stop lines. Each lies square across a straight, undisturbed stretch just behind the
  // junction. A dual carriageway gets one line over both halves.
  const laid = [];
  const along = (r, s) => {
    let from = 0;
    for (let i = 1; ; i++) {
      const [ax, az] = r.pts[i - 1],
        [bx, bz] = r.pts[i],
        l = Math.hypot(bx - ax, bz - az) || 1e-6;
      if (s <= from + l || i === r.pts.length - 1) return [ax + ((bx - ax) * (s - from)) / l, az + ((bz - az) * (s - from)) / l];
      from += l;
    }
  };
  /** How far a crossing street reaches into this one from the junction at its end. */
  const mouth = (node, arm) => {
    let back = 0;
    for (const m of node.arms) {
      const turn = Math.abs(m.ux * arm.uz - m.uz * arm.ux);
      if (m.road !== arm.road && m.road.major && turn > 0.5 && (arm.road.artery || m.road.artery)) back = Math.max(back, m.road.half / turn);
    }
    return back;
  };
  const clash = (a, b) => {
    const dx = a.x - b.x,
      dz = a.z - b.z,
      dot = Math.abs(a.ux * b.ux + a.uz * b.uz);
    if (dot > 0.9) return Math.abs(dx * a.ux + dz * a.uz) < 16 && Math.abs(dz * a.ux - dx * a.uz) < a.half + b.half + 0.8;
    const span = (c, x, z) => 1.5 * Math.abs(c.ux * x + c.uz * z) + c.half * Math.abs(c.ux * z - c.uz * x);
    return ![[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]].some(([x, z]) => Math.abs(dx * x + dz * z) > span(a, x, z) + span(b, x, z) + 1.6);
  };
  for (const node of nodes) {
    if (node.arms.length < 3 || node.x === undefined || sq(node.x, node.z) > edge * edge) continue;
    for (const arm of node.arms) {
      const r = arm.road;
      if (arm.end === undefined || !r.major || r.half < 2.9) continue;
      const back = mouth(node, arm);
      if (!back || laid.some((c) => c.roads.includes(r) && Math.hypot(c.x - node.x, c.z - node.z) < 30)) continue;
      const other = r.ends[1 - arm.end],
        beyond = other.arms.length > 2 ? mouth(other, other.arms.find((m) => m.road === r && m.end === 1 - arm.end)) : 0;
      for (let d = back + 3.1; d < back + 17 && d + beyond + 4.6 < r.length; d++) {
        const place = (e) => along(r, arm.end ? r.length - e : e),
          [p, [x, z], q] = [place(Math.max(0, d - 4)), place(d), place(Math.min(r.length, d + 4.5))],
          l0 = Math.hypot(x - p[0], z - p[1]) || 1,
          l1 = Math.hypot(q[0] - x, q[1] - z) || 1,
          l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
          ux = (q[0] - p[0]) / l,
          uz = (q[1] - p[1]) / l;
        if (((x - p[0]) * (q[0] - x) + (z - p[1]) * (q[1] - z)) / l0 / l1 < 0.997) continue;
        const way = arm.end ? -1 : 1,
          h = r.wide(arm.end ? r.length - d : d),
          mate = streets.opposite(r, x, z, ux * way, uz * way, h);
        const level = (m) => m && m.ux * ux * way + m.uz * uz * way < -0.985 && Math.abs(m.D - mate.D) < 0.7;
        if (mate ? ![0, -2.4, 3].every((k) => level(streets.opposite(r, x + ux * k, z + uz * k, ux * way, uz * way, h))) : r.dual) continue;
        // Offsets count to the right of someone looking away from the junction.
        const halves = [[-h, h]];
        if (mate) {
          const middle = h + mate.gap / 2,
            mark = ground.at(x - uz * way * middle, z + ux * way * middle),
            kerb = Math.max(mate.gap / 2, mark & DECK ? 1.15 : 0.28);
          halves[0] = [-h, middle - kerb];
          halves.push([middle + kerb, mate.D + mate.half]);
          if (way < 0) for (const half of halves) half.reverse(), (half[0] *= -1), (half[1] *= -1);
        }
        if (halves.some(([a, b]) => b - a < 2.6)) continue;
        const lo = Math.min(...halves.map((v) => v[0])),
          hi = Math.max(...halves.map((v) => v[1])),
          at = (k, o) => [x + ux * k - uz * o, z + uz * k + ux * o];
        let ok = true;
        for (const [a, b] of halves)
          for (const f of [0.05, 0.35, 0.65, 0.95])
            for (const k of [-1.7, 0, 1.7, 2.8]) {
              const [px, pz] = at(k, mix(a, b, f));
              ok &&= !out(px, pz) && !(ground.at(px, pz) & RAMP) && !streets.third(px, pz, r, mate?.road);
            }
        const [cx, cz] = at(0, (lo + hi) / 2),
          crossing = { x: cx, z: cz, ux, uz, half: (hi - lo) / 2, roads: [r, mate?.road] };
        if (!ok || laid.some((c) => clash(c, crossing))) continue;
        laid.push(crossing);
        for (const [a, b] of halves) {
          const n = Math.floor((b - a - 0.7) / 0.95);
          for (let i = 0; i <= n; i++) bars.push([at(-1.5, (a + b) / 2 + (i - n / 2) * 0.95), at(1.5, (a + b) / 2 + (i - n / 2) * 0.95)]);
        }
        // Drivers keep left, so those arriving are on the right. A lone narrow artery runs one way.
        const [a, b] = halves.reduce((m, v) => (v[1] > m[1] ? v : m)),
          one = !mate && r.half < 4.8 && r.artery;
        if (mate || !one || arm.end) solid.push([at(2.6, mate || one ? a + 0.2 : 0), at(2.6, b - 0.3)]);
        break;
      }
    }
  }
  // Lane lines stop short of a crossing.
  const under = (x, z) => laid.some((c) => Math.abs((x - c.x) * c.ux + (z - c.z) * c.uz) < 2.2 && Math.abs((z - c.z) * c.ux - (x - c.x) * c.uz) < c.half + 0.3);
  const spared = (list) => list.filter(([a, b]) => !under(...a) && !under(...b) && !under((a[0] + b[0]) / 2, (a[1] + b[1]) / 2));
  return { white: spared(white), yellow: spared(yellow), solid: spared(solid), bars, laid: laid.map(({ x, z, ux, uz, half }) => [x, z, ux, uz, half]) };
}

/** An elevated station: concourse box over the street, open platforms and a ribbed vault with a slot along the tracks. */
class Station {
  constructor(axis, middle, u0, u1, v0, v1, level, track) {
    Object.assign(this, { ux: axis[0], uz: axis[1], x: middle[0], z: middle[1], u0, u1, v0, v1, level, track });
  }
  at(u, v, y) {
    return [this.x + this.ux * u - this.uz * v, y, this.z + this.uz * u + this.ux * v];
  }
  holds(p, pad = 0) {
    const u = (p.x - this.x) * this.ux + (p.z - this.z) * this.uz,
      v = (p.z - this.z) * this.ux - (p.x - this.x) * this.uz;
    return u > this.u0 - pad && u < this.u1 + pad && v > this.v0 - pad && v < this.v1 + pad;
  }
  get ring() {
    return [[this.u0, this.v0], [this.u1, this.v0], [this.u1, this.v1], [this.u0, this.v1]].map(([u, v]) => {
      const p = this.at(u, v, 0);
      return [p[0], p[2]];
    });
  }
}
/** Match mapped station outlines, and the few stations without one, to the line that runs through them. */
function findStations({ outlines, points, chains, elevation }) {
  const stations = [],
    left = [];
  const track = (inside) => {
    // Several lines may meet here. The one with the most track inside gives the direction.
    const groups = [];
    for (const c of chains) {
      if (c.type !== "metro") continue;
      for (let i = 1; i < c.v.length; i++) {
        const a = c.v[i - 1],
          b = c.v[i],
          x = (a.x + b.x) / 2,
          z = (a.z + b.z) / 2;
        if (!inside(x, z)) continue;
        const l = b.s - a.s;
        let g = groups.find((g) => Math.abs(g.ux * a.ux + g.uz * a.uz) > 0.93);
        if (!g) groups.push((g = { ux: a.ux, uz: a.uz, sx: 0, sz: 0, l: 0, spots: [] }));
        const s = Math.sign(g.ux * a.ux + g.uz * a.uz);
        g.sx += a.ux * l * s;
        g.sz += a.uz * l * s;
        g.l += l;
        g.spots.push([x, z, (a.y + b.y) / 2, l]);
      }
    }
    const g = groups.sort((a, b) => b.l - a.l)[0];
    if (!g || g.l < 25) return;
    const n = Math.hypot(g.sx, g.sz),
      axis = [g.sx / n, g.sz / n],
      sum = (f) => g.spots.reduce((s, p) => s + f(p) * p[3], 0) / g.l,
      middle = [sum((p) => p[0]), sum((p) => p[1])],
      lateral = g.spots.map(([x, z]) => (z - middle[1]) * axis[0] - (x - middle[0]) * axis[1]);
    return { axis, middle, level: sum((p) => p[2]), spread: Math.max(...lateral.map(Math.abs)) };
  };
  for (const rings of outlines) {
    const ring = rings[0],
      t = track((x, z) => contains(ring, x, z));
    if (!t || area(ring) < 700) {
      left.push(rings);
      continue;
    }
    const { axis, middle } = t,
      flat = ring.map(([x, z]) => [(x - middle[0]) * axis[0] + (z - middle[1]) * axis[1], (z - middle[1]) * axis[0] - (x - middle[0]) * axis[1]]),
      us = flat.map((p) => p[0]),
      u0 = Math.min(...us),
      u1 = Math.max(...us);
    // Half widths come from slices across the outline, so annexes at one end do not widen the hall.
    const sides = [[], []];
    for (let k = 1; k < 12; k++) {
      const u = mix(u0, u1, k / 12),
        cut = [];
      for (let i = 0, j = flat.length - 1; i < flat.length; j = i++)
        if (flat[i][0] > u !== flat[j][0] > u) cut.push(flat[i][1] + ((u - flat[i][0]) * (flat[j][1] - flat[i][1])) / (flat[j][0] - flat[i][0]));
      cut.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cut.length; i += 2) if (cut[i] < 3 && cut[i + 1] > -3) sides[0].push(cut[i]), sides[1].push(cut[i + 1]);
    }
    const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0,
      s = new Station(axis, middle, u0, u1, Math.min(-6.5, mid(sides[0])), Math.max(6.5, mid(sides[1])), t.level, t.spread);
    s.rings = rings;
    const twin = stations.find((o) => Math.abs(o.ux * s.ux + o.uz * s.uz) > 0.95 && Math.abs((o.z - s.z) * s.ux - (o.x - s.x) * s.uz) < 9 && Math.abs((o.x - s.x) * s.ux + (o.z - s.z) * s.uz) < (o.u1 - o.u0 + s.u1 - s.u0) / 2);
    if (!twin) {
      stations.push(s);
      continue;
    }
    // Two outlines of one station.
    const shift = (s.x - twin.x) * twin.ux + (s.z - twin.z) * twin.uz,
      turn = Math.sign(twin.ux * s.ux + twin.uz * s.uz),
      ends = [s.u0, s.u1].map((u) => shift + u * turn);
    twin.u0 = Math.min(twin.u0, ...ends);
    twin.u1 = Math.max(twin.u1, ...ends);
  }
  for (const [x, z] of points) {
    if (stations.some((s) => s.holds({ x, z }, 20))) continue;
    const t = track((a, b) => sq(a - x, b - z) < 45 * 45);
    if (!t) continue;
    const shift = (x - t.middle[0]) * t.axis[0] + (z - t.middle[1]) * t.axis[1];
    stations.push(new Station(t.axis, [t.middle[0] + t.axis[0] * shift, t.middle[1] + t.axis[1] * shift], -69, 69, -10.5, 10.5, t.level, Math.min(t.spread, 3.2)));
  }
  for (const s of stations) s.ground = elevation(s.x, s.z);
  return { stations, left };
}

function drawStation(s, { shell, streets, ground, elevation, reserved }) {
  const { u0, u1, v0, v1, level } = s,
    length = u1 - u0,
    big = v1 - v0 > 34,
    base = Math.max(s.ground + 5.2, level - 5.6),
    deck = level + 1.05,
    rail = Math.min(3.4, Math.max(1.9, s.track)),
    gate = rail + 1.62,
    n = (u, v) => [s.ux * u - s.uz * v, 0, s.uz * u + s.ux * v],
    at = (u, v, y) => s.at(u, v, y);
  const wall = (p, q, y0, y1, dir, look = HALL, tint = CREAM) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    shell.sheet(at(...p, y0), at(...q, y0), at(...p, y1), at(...q, y1), n(...dir), tint, 0.95, look, [[0, 0, l, y1 - y0], [l, 0, l, y1 - y0], [0, y1 - y0, l, y1 - y0], [l, y1 - y0, l, y1 - y0]]);
  };
  // Concourse.
  wall([u0, v0], [u1, v0], base, deck, [0, -1]);
  wall([u0, v1], [u1, v1], base, deck, [0, 1]);
  for (const [u, d] of [[u0, -1], [u1, 1]]) wall([u, v0], [u, v1], base, deck - 1.0, [d, 0]);
  shell.sheet(at(u0, v0, base), at(u1, v0, base), at(u0, v1, base), at(u1, v1, base), [0, -1, 0], [150, 148, 142], 0.45, PLAIN);
  // Platforms on both sides of the tracks, with end walls up to platform level.
  for (const side of [-1, 1]) {
    const o = side < 0 ? v0 : v1,
      i = side * gate;
    shell.sheet(at(u0, i, deck), at(u1, i, deck), at(u0, o, deck), at(u1, o, deck), [0, 1, 0], [188, 184, 178], 0.8, PAVED);
    shell.sheet(at(u0, i, level - 0.1), at(u1, i, level - 0.1), at(u0, i, deck), at(u1, i, deck), n(0, -side), [196, 192, 184], 0.6, PLAIN);
    shell.sheet(at(u0, i - side * 0.02, deck + 0.01), at(u1, i - side * 0.02, deck + 0.01), at(u0, i + side * 0.35, deck + 0.01), at(u1, i + side * 0.35, deck + 0.01), [0, 1, 0], [214, 172, 48], 0.9, STEEL);
    for (const [u, d] of [[u0, -1], [u1, 1]]) wall([u, i], [u, o], deck - 1.0, deck, [d, 0], PLAIN);
    // Railing above the wall.
    shell.beam(at(u0, o - side * 0.15, deck + 0.6), at(u1, o - side * 0.15, deck + 0.6), 0.07, 0.95, [120, 134, 146], STEEL);
    for (const u of [u0 + 0.1, u1 - 0.1]) shell.beam(at(u, i, deck + 0.6), at(u, o, deck + 0.6), 0.07, 0.95, [120, 134, 146], STEEL);
    // Ledge along the foot of the wall.
    shell.beam(at(u0, o + side * 0.22, base + 0.35), at(u1, o + side * 0.22, base + 0.35), 0.45, 0.3, [196, 192, 184], PLAIN);
  }
  // Vault: two ribbed shells that stop short of each other above the tracks.
  const half = Math.max(-v0, v1) + 1.3,
    eave = deck + (big ? 6 : 4.1),
    crown = deck + (big ? 12.5 : 8.3),
    slot = big ? 2.4 : 1.7,
    steps = 7,
    r0 = u0 + 3,
    r1 = u1 - 3;
  const arc = (side, k) => {
    const f = k / steps,
      reach = side < 0 ? v0 - 1.3 : v1 + 1.3,
      v = side * mix(Math.abs(reach), slot, Math.sin((f * Math.PI) / 2) * 0.55 + f * 0.45),
      y = mix(eave, crown, Math.sin((Math.pow(f, 0.86) * Math.PI) / 2));
    return [v, y];
  };
  for (const side of [-1, 1])
    for (let k = 0; k < steps; k++) {
      const [a, ya] = arc(side, k),
        [b, yb] = arc(side, k + 1),
        l = Math.hypot(b - a, yb - ya),
        up = [((yb - ya) / l) * -Math.sign(b - a), Math.abs(b - a) / l],
        normal = [-s.uz * up[0], up[1], s.ux * up[0]],
        bays = (y) => [[0, k, 1, 1], [length, k, 1, 1], [0, k + 1, 1, 1], [length, k + 1, 1, 1]];
      shell.sheet(at(r0, a, ya), at(r1, a, ya), at(r0, b, yb), at(r1, b, yb), normal, METAL, 1, RIBBED, bays());
      shell.sheet(at(r0, a, ya - 0.14), at(r1, a, ya - 0.14), at(r0, b, yb - 0.14), at(r1, b, yb - 0.14), normal.map((v) => -v), [150, 154, 156], 0.5, RIBBED, bays());
    }
  for (const side of [-1, 1]) {
    const [v, y] = arc(side, 0);
    shell.beam(at(r0, v, y - 0.1), at(r1, v, y - 0.1), 0.18, 0.4, [132, 142, 148], STEEL);
    const [w, h] = arc(side, steps);
    shell.beam(at(r0, w, h), at(r1, w, h), 0.16, 0.34, [132, 142, 148], STEEL);
  }
  // Steel frames.
  const frames = Math.max(4, Math.round(length / 11));
  for (let i = 0; i <= frames; i++) {
    const u = mix(r0 + 0.3, r1 - 0.3, i / frames);
    for (const side of [-1, 1]) {
      const o = (side < 0 ? v0 : v1) - side * 1.7,
        [a, ya] = arc(side, 1),
        [b, yb] = arc(side, 4),
        [c, yc] = arc(side, steps);
      shell.beam(at(u, o, deck), at(u, o, ya - 0.7), 0.32, 0.32, [150, 160, 166], STEEL);
      shell.beam(at(u, o, ya - 1), at(u, a, ya - 0.2), 0.24, 0.24, [150, 160, 166], STEEL);
      shell.beam(at(u, o, ya - 1), at(u, b, yb - 0.25), 0.24, 0.24, [150, 160, 166], STEEL);
      shell.beam(at(u, b, yb - 0.25), at(u, c, yc - 0.15), 0.2, 0.26, [150, 160, 166], STEEL);
      if (side > 0) shell.beam(at(u, -c, yc - 0.05), at(u, c, yc - 0.05), 0.16, 0.2, [150, 160, 166], STEEL);
    }
  }
  // Columns in the median, each carrying a cross-beam.
  const along = [s.ux, s.uz];
  for (let u = u0 + 9; u < u1 - 4; u += 21) {
    for (const shift of [0, 4, -4, 8, -8]) {
      const [x, , z] = at(u + shift, 0, 0);
      if (reserved(x, z)) break;
      const free = !streets.on(x, z, 1) && !(ground.at(x, z) & HOUSE),
        spot = free ? [x, z] : streets.middle(x, z, along);
      if (!spot) continue;
      shell.pier(spot[0], spot[1], elevation(...spot) - 0.8, base - 1.2, along, 0.85, [1.1, 0.85], [1.1, 0.85], CONCRETE);
      shell.beam(at(u + shift, v0 + 1.2, base - 0.65), at(u + shift, v1 - 1.2, base - 0.65), 2, 1.3, CONCRETE, PLAIN, true);
      break;
    }
  }
  // Covered stairs and a lift tower land on each footpath where there is room for them.
  for (const side of [-1, 1]) {
    const o = side < 0 ? v0 : v1;
    let built = 0;
    for (const start of [u1 - 34, u0 + 34, u1 - 60, u0 + 60, u1 - 12, u0 + 12]) {
      if (built > 1) break;
      const way = start > (u0 + u1) / 2 ? 1 : -1;
      for (let gap = 1.2; gap < 15; gap += 0.9) {
        const v = o + side * gap,
          test = (u, w) => {
            const [x, , z] = at(u, w, 0);
            return !reserved(x, z) && !(ground.at(x, z) & (HOUSE | WET | RAMP)) && !streets.on(x, z, 0.35);
          };
        let ok = true;
        for (let k = -3.6; ok && k <= 17.5; k += 2.1) for (const w of [-1.6, 0, 1.6]) ok &&= test(start + way * k, v + side * (w + 1.6));
        if (!ok) continue;
        const c = v + side * 1.6,
          low = elevation(at(start + way * 17, c, 0)[0], at(start + way * 17, c, 0)[2]),
          high = base + 0.4;
        // Flight, side walls and a curved canopy.
        shell.beam(at(start, c, high - 0.2), at(start + way * 15.5, c, low + 0.1), 2.5, 0.35, [186, 182, 174], PLAIN);
        for (const w of [-1.25, 1.25]) shell.beam(at(start, c + w, high + 0.75), at(start + way * 15.5, c + w, low + 1.05), 0.09, 1.1, [128, 140, 150], STEEL);
        for (let k = 0; k < 4; k++) {
          const [a, b] = [k, k + 1].map((i) => [-1.75 + (3.5 * i) / 4, 0.75 * Math.sin((Math.PI * i) / 4)]),
            l = Math.hypot(b[0] - a[0], b[1] - a[1]),
            up = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l],
            normal = [-s.uz * up[0], up[1], s.ux * up[0]];
          const q = [at(start - way * 0.4, c + a[0], high + 2.9 + a[1]), at(start - way * 0.4, c + b[0], high + 2.9 + b[1]), at(start + way * 16, c + a[0], low + 2.9 + a[1]), at(start + way * 16, c + b[0], low + 2.9 + b[1])];
          shell.sheet(...q, normal, [206, 212, 214], 1, RIBBED, [[0, 0, 1, 1], [0, 1, 1, 1], [16, 0, 1, 1], [16, 1, 1, 1]]);
          shell.sheet(...q.map(([x, y, z]) => [x, y - 0.06, z]), normal.map((v) => -v), [150, 154, 156], 0.6, STEEL);
        }
        for (const [k, w] of [[0.2, -1.5], [0.2, 1.5], [7.7, -1.5], [7.7, 1.5], [15.3, -1.5], [15.3, 1.5]]) {
          const f = k / 15.5,
            foot = elevation(at(start + way * k, c + w, 0)[0], at(start + way * k, c + w, 0)[2]);
          shell.beam(at(start + way * k, c + w, foot - 0.3), at(start + way * k, c + w, mix(high, low, f) + 3), 0.16, 0.16, [128, 140, 150], STEEL);
        }
        // Landing and the bridge back to the concourse.
        const t0 = start - way * 3.4,
          [lx, , lz] = at(start - way * 1.7, c, 0),
          tower = elevation(lx, lz);
        for (const [p, q, d] of [[[t0, c - 1.6], [start, c - 1.6], [0, -1]], [[t0, c + 1.6], [start, c + 1.6], [0, 1]], [[t0, c - 1.6], [t0, c + 1.6], [-way, 0]], [[start, c - 1.6], [start, c + 1.6], [way, 0]]]) wall(p, q, tower - 0.4, deck + 1.6, d, PLAIN);
        shell.sheet(at(t0, c - 1.6, deck + 1.6), at(start, c - 1.6, deck + 1.6), at(t0, c + 1.6, deck + 1.6), at(start, c + 1.6, deck + 1.6), [0, 1, 0], [196, 192, 184], 1, PLAIN);
        if (gap > 0.5) {
          const m = start - way * 1.7;
          shell.beam(at(m, o, base + 0.25), at(m, v, base + 0.25), 3, 0.35, [190, 186, 178], PLAIN);
          for (const k of [-1.5, 1.5]) shell.beam(at(m + k, o, base + 1.7), at(m + k, v, base + 1.7), 0.1, 2.5, [168, 178, 184], STEEL);
          shell.beam(at(m, o, base + 3), at(m, v, base + 3), 3.3, 0.14, METAL, RIBBED);
        }
        built++;
        break;
      }
    }
  }
}

const CIVIC = /school|college|university|hospital|library|government|public|dormitory|civic|post_office|fire_station/;
const WORKS = /industrial|warehouse|shed|hangar|garage|greenhouse|storage_tank|cowshed|stadium|sports/;
const CANOPY = /^(roof|shelter|parking)$/;
// Profiled sheet: bright blue on every second roof, the rest galvanised, white, red or green.
const SHEETS = [[66, 134, 186], [150, 156, 160], [84, 150, 198], [186, 190, 190], [58, 118, 168], [138, 138, 134], [150, 84, 68], [92, 128, 110], [122, 116, 108]];
const BLUE_SHEETS = [0, 2, 4].map((i) => SHEETS[i]), GREY_SHEETS = [1, 3, 5, 8].map((i) => SHEETS[i]);
// Wall pictures, in the order of the table in facade().
const ROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
const HOUSE_WALL = 20, FLATS = 21, VILLA = 22, SHOPS = 23, CIVIL = 24, RAW = 25, TOWER = 26, BLANK = 27, OFFICES = 28;

/** Cut an outline in two along a line. Nothing if the line would leave more than two pieces. */
function cleave(ring, nx, nz, d) {
  const side = ring.map((p) => p[0] * nx + p[1] * nz - d),
    a = [],
    b = [];
  let cuts = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      s = side[i],
      t = side[(i + 1) % ring.length];
    (s >= 0 ? a : b).push(p);
    if (s >= 0 !== t >= 0) {
      const m = [mix(p[0], q[0], s / (s - t)), mix(p[1], q[1], s / (s - t))];
      m.cut = true;
      cuts++;
      a.push(m), b.push(m);
    }
  });
  return cuts === 2 && a.length > 2 && b.length > 2 ? [a, b] : null;
}

/** The best spot for a stair head: the middle if it is roomy, otherwise the roomiest of a coarse grid. */
function anchor(rings, x, z) {
  let best = roofSpace(rings, x, z),
    at = [x, z];
  if (best && best[1] > 3) return [...at, ...best];
  let [x0, z0, x1, z1] = [1e9, 1e9, -1e9, -1e9];
  for (const p of rings[0]) (x0 = Math.min(x0, p[0])), (x1 = Math.max(x1, p[0])), (z0 = Math.min(z0, p[1])), (z1 = Math.max(z1, p[1]));
  for (let i = 1; i < 6; i++)
    for (let j = 1; j < 6; j++) {
      const p = [mix(x0, x1, i / 6), mix(z0, z1, j / 6)],
        room = roofSpace(rings, ...p);
      if (room && room[1] > (best?.[1] ?? 0) + 0.3) (best = room), (at = p);
    }
  return best && [...at, ...best];
}

async function neighbourhood({ id, mx, my, scale, radius, budget, detail, sites = [], terrain, masks = 0, audit = false }) {
  const metres = (n) => scale / n; // width of one tile when the world is n tiles across
  // Terrain first: everything else stands on it. Match MapLibre's bilinear lookup exactly.
  const sampler = async (name, decode, fallback) => {
    const px = 8192 * 256,
      loaded = new Map(),
      jobs = [];
    const lo = [Math.floor((mx - radius / scale) * 8192), Math.floor((my - radius / scale) * 8192)],
      hi = [Math.floor((mx + radius / scale) * 8192 + 0.01), Math.floor((my + radius / scale) * 8192 + 0.01)];
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++) jobs.push(read(name, 13, x, y, decode).then((h) => loaded.set(x * 8192 + y, h)));
    await Promise.all(jobs);
    const at = (i, j) => loaded.get((i >> 8) * 8192 + (j >> 8))?.[(j & 255) * 256 + (i & 255)];
    return (x, z) => {
      const u = (mx + x / scale) * px,
        v = (my + z / scale) * px,
        i = Math.floor(u),
        j = Math.floor(v),
        s = u - i,
        t = v - j;
      const a = at(i, j) ?? fallback,
        b = at(i + 1, j) ?? a,
        c = at(i, j + 1) ?? a,
        d = at(i + 1, j + 1) ?? c;
      return (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t;
    };
  };
  const [elevation, rising] = await Promise.all([terrain ? sampler("relief", heights, 0) : () => 0, sampler("rise", rises, DRY).catch(() => null)]);
  // Ground grid. Triangles stay below 10 m so the surface follows the 18 m terrain samples.
  const cells = Math.min(180, Math.ceil((2 * radius) / 9)),
    side = cells + 1,
    step = (2 * radius) / cells,
    field = new Float32Array(side * side);
  const land = { position: new Float32Array(3 * side * side), normal: new Float32Array(3 * side * side), index: new Uint32Array(6 * cells * cells) };
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) field[j * side + i] = elevation(i * step - radius, j * step - radius);
  for (let j = 0, k = 0; j < side; j++)
    for (let i = 0; i < side; i++, k++) {
      const gx = (field[j * side + Math.min(cells, i + 1)] - field[j * side + Math.max(0, i - 1)]) / (2 * step),
        gz = (field[Math.min(cells, j + 1) * side + i] - field[Math.max(0, j - 1) * side + i]) / (2 * step),
        l = Math.hypot(gx, 1, gz);
      land.position.set([i * step - radius, field[k], j * step - radius], 3 * k);
      land.normal.set([-gx / l, 1 / l, -gz / l], 3 * k);
      if (i < cells && j < cells) land.index.set([k, k + side, k + 1, k + 1, k + side, k + side + 1], 6 * (j * cells + i));
    }
  // How far the river has to rise before it stands on each corner of the ground. Far from a river there is nothing to draw.
  let rise = null;
  if (rising) {
    rise = new Float32Array(side * side);
    let least = DRY;
    for (let j = 0, k = 0; j < side; j++) for (let i = 0; i < side; i++, k++) least = Math.min(least, (rise[k] = rising(i * step - radius, j * step - radius)));
    if (least > 10) rise = null;
  }
  /** Height of the drawn ground, so kerbs lie on its triangles and never sink into or float above them. */
  const surface = (x, z) => {
    const u = clamp((x + radius) / step, 0, cells - 1e-4),
      v = clamp((z + radius) / step, 0, cells - 1e-4),
      i = Math.floor(u),
      j = Math.floor(v),
      s = u - i,
      t = v - j,
      k = j * side + i;
    return s + t < 1 ? field[k] + (field[k + 1] - field[k]) * s + (field[k + side] - field[k]) * t : field[k + side + 1] + (field[k + side] - field[k + side + 1]) * (1 - s) + (field[k + 1] - field[k + side + 1]) * (1 - t);
  };

  const pads = sites
    .map((s) => ({ x: (s.x - mx) * scale, z: (s.y - my) * scale, clear: s.clear }))
    .filter((s) => Math.hypot(s.x, s.z) < radius + 700)
    .map((s) => s.clear.map((ring) => ring.map(([x, z]) => [x + s.x, z + s.z])));
  const campuses = sites.flatMap((s) => (s.grounds ?? []).map((ring) => ring.map(([x, z]) => [x + (s.x - mx) * scale, z + (s.y - my) * scale])));
  const fenced = pads.flat().map((ring) => ({ ring, x0: Math.min(...ring.map((p) => p[0])), x1: Math.max(...ring.map((p) => p[0])), z0: Math.min(...ring.map((p) => p[1])), z1: Math.max(...ring.map((p) => p[1])) }));
  const reserved = (x, z) => fenced.some((p) => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1 && contains(p.ring, x, z));
  const place = (lng, lat) => [((lng + 180) / 360 - mx) * scale, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2 - my) * scale];

  const surveys = SURVEYS.map((s) => {
    const [x, z] = place(...s.at),
      put = (ring) => ring.map((p) => [p[0] + x, p[1] + z, ...p.slice(2)]),
      rings = [s.ring, ...(s.estates ?? [])].map(put),
      side = (k, f) => f(...rings.flat().map((p) => p[k]));
    return { ...s, x, z, put, rings, box: [side(0, Math.min), side(1, Math.min), side(0, Math.max), side(1, Math.max)] };
  }).filter(({ box: [x0, z0, x1, z1] }) => x0 < radius && x1 > -radius && z0 < radius && z1 > -radius);
  const own = ([x, z]) => surveys.some(({ rings, box }) => x > box[0] && x < box[2] && z > box[1] && z < box[3] && rings.some((ring) => contains(ring, x, z)));

  const tiles = (z) => {
    const n = 2 ** z,
      out = [];
    for (let x = Math.floor((mx - radius / scale) * n); x <= Math.floor((mx + radius / scale) * n); x++)
      for (let y = Math.floor((my - radius / scale) * n); y <= Math.floor((my + radius / scale) * n); y++)
        out.push({ x, y, dx: (x / n - mx) * scale, dz: (y / n - my) * scale, unit: metres(n) / 4096 });
    return out;
  };
  const near = tiles(14),
    wide = tiles(13);
  const [plots, green, segments, context] = await Promise.all([
    Promise.all(near.map((t) => read("hyderabad", 14, t.x, t.y, vector))),
    Promise.all(near.map((t) => read("scenery", 14, t.x, t.y, vector))),
    Promise.all(near.map((t) => read("transportation", 14, t.x, t.y, vector))),
    Promise.all(wide.map((t) => read("base", 13, t.x, t.y, vector))),
  ]);
  const local = (t, ring) => ring.map((p) => [t.dx + p.x * t.unit, t.dz + p.y * t.unit]);
  const close = (ring, pad = 0) => ring.some(([x, z]) => Math.abs(x) < radius + pad && Math.abs(z) < radius + pad);
  const ground = new Ground(radius);
  const shell = new Shell();

  // Streets and everything that crosses above them.
  const streets = streetGraph(near, segments, local, close, ([x, z]) => campuses.some((ring) => contains(ring, x, z)), own);
  pairStreets(streets);
  const { roads } = streets;
  for (const r of roads) for (let i = 1; i < r.pts.length; i++) ground.line(r.pts[i - 1], r.pts[i], r.half + 0.3, r.car || r.kind === "rail" ? LANE : WALK);
  for (const s of surveys) for (const { kind, ring } of s.grounds) if (HARD.includes(kind)) ground.polygon([s.put(ring)], WALK);
  // Runways, taxiways and aprons. Nothing grows or is parked there by chance.
  const airfield = { apron: [], taxiway: [], runway: [], lines: [] };
  near.forEach((t, n) => {
    const layer = green[n]?.airfield;
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i),
        rings = f.loadGeometry().map((ring) => local(t, ring));
      if (f.type === 2) airfield.lines.push(...rings.map((pts) => ({ pts, runway: f.properties.kind === "runway" })));
      else {
        ground.polygon(rings, TARMAC);
        airfield[f.properties.kind]?.push(rings);
      }
    }
  });
  const yards = DEPOTS.map(([w, s, e, n]) => [...place(w, n), ...place(e, s)]);
  // Depot sidings lie on the ground. The line climbs to the viaduct just outside.
  const depot = (x, z) => {
    let f = 1;
    for (const [x0, z0, x1, z1] of yards) f = Math.min(f, clamp(Math.max(x0 - x, x - x1, z0 - z, z - z1) / 90 + 1, 0, 1));
    return f;
  };
  const { chains, index: spans } = raisedLines({ near, green, local, elevation, radius, depot });
  for (const c of chains)
    for (let i = 1; i < c.v.length; i++) {
      const a = c.v[i - 1],
        b = c.v[i],
        low = Math.max(a.y - a.ground, b.y - b.ground) < 1;
      ground.line([a.x, a.z], [b.x, b.z], Math.max(a.h, b.h) + 0.4, low ? RAMP : DECK);
    }

  // Lakes, tanks and channels.
  const lakes = { position: new Bytes(Float32Array, 4096), index: new Bytes(Uint32Array, 4096) };
  let wet = 0;
  wide.forEach((t, n) => {
    const layer = context[n]?.water;
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i);
      if (f.type !== 3) continue;
      const river = /river|stream|canal|drain/.test(f.properties.kind ?? "");
      let outer = null;
      const groups = [];
      for (const raw of f.loadGeometry()) {
        const ring = local(t, raw.slice(0, -1));
        if (ring.length < 3) continue;
        if (area(ring) > 0) groups.push((outer = [ring]));
        else outer?.push(ring);
      }
      for (const polygon of groups) {
        const xs = polygon[0].map((p) => p[0]),
          zs = polygon[0].map((p) => p[1]);
        if (Math.min(...xs) > radius || Math.max(...xs) < -radius || Math.min(...zs) > radius || Math.max(...zs) < -radius) continue;
        const levels = polygon[0].filter(([x, z]) => Math.abs(x) < radius && Math.abs(z) < radius).map(([x, z]) => elevation(x, z)).sort((a, b) => a - b);
        const inner = levels.length ? levels[Math.floor(levels.length * 0.3)] : elevation(clamp(xs[0], -radius, radius), clamp(zs[0], -radius, radius));
        ground.polygon(polygon, WET);
        const points = [],
          holes = [];
        for (const ring of polygon) {
          if (points.length) holes.push(points.length / 2);
          for (const p of ring) points.push(p[0], p[1]);
        }
        const base = lakes.position.n / 3;
        // A river's outline often runs along the top of its bank, so its level is the lowest ground close by.
        const low = (x, z) => {
          let y = 1e9;
          for (const r of [0, 14, 28]) for (let i = 0; i < (r ? 8 : 1); i++) y = Math.min(y, elevation(clamp(x + r * Math.cos((i * Math.PI) / 4), -radius, radius), clamp(z + r * Math.sin((i * Math.PI) / 4), -radius, radius)));
          return y;
        };
        const faces = Earcut.triangulate(points, holes, 2);
        if (river) {
          // Small triangles, so the water follows its bed instead of bridging from bank to bank.
          const spots = new Map(),
            corner = (x, z) => {
              const key = Math.round(x * 4) * 1e6 + Math.round(z * 4);
              let i = spots.get(key);
              if (i === undefined) spots.set(key, (i = lakes.position.n / 3)), lakes.position.push(x, low(x, z) + 0.35, z);
              return i;
            };
          const lay = (a, b, c) => {
            if (Math.min(a[0], b[0], c[0]) > radius || Math.max(a[0], b[0], c[0]) < -radius || Math.min(a[1], b[1], c[1]) > radius || Math.max(a[1], b[1], c[1]) < -radius) return;
            const [ab, bc, ca] = [sq(a[0] - b[0], a[1] - b[1]), sq(b[0] - c[0], b[1] - c[1]), sq(c[0] - a[0], c[1] - a[1])],
              most = Math.max(ab, bc, ca);
            if (most < 22 * 22) return lakes.index.push(corner(...a), corner(...c), corner(...b));
            // Turn the longest side to the front once. Equal sides must not keep turning.
            if (most !== ab) return most === bc ? lay(b, c, a) : lay(c, a, b);
            const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            lay(a, m, c);
            lay(m, b, c);
          };
          for (let k = 0; k < faces.length; k += 3) lay(...[0, 1, 2].map((j) => [points[2 * faces[k + j]], points[2 * faces[k + j] + 1]]));
        } else {
          for (let k = 0; k < points.length; k += 2) lakes.position.push(points[k], inner + 0.25, points[k + 1]);
          for (let k = 0; k < faces.length; k += 3) lakes.index.push(base + faces[k], base + faces[k + 2], base + faces[k + 1]);
        }
        wet++;
      }
    }
  });

  // Footprints. Read every outline first, so fittings can keep clear of the neighbours and the street.
  const blocks = [],
    footprints = [],
    raised = [],
    seen = new Set();
  near.forEach((t, n) => {
    const layer = plots[n]?.structures,
      boxed = layer && bounds(layer);
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const [a, b, c, d] = [boxed[4 * i], boxed[4 * i + 1], boxed[4 * i + 2], boxed[4 * i + 3]],
        cx = t.dx + ((a + c) / 2) * t.unit,
        cz = t.dz + ((b + d) / 2) * t.unit,
        dist = Math.hypot(cx, cz);
      if (dist > radius * 1.15 || Math.max(c - a, d - b) * t.unit < 1.6) continue;
      const f = layer.feature(i),
        lifted = f.properties.b;
      if (dist > radius * 1.02 && !lifted) continue;
      const key = Math.round(t.x * 4096 + (a + c) / 2) + ":" + Math.round(t.y * 4096 + (b + d) / 2) + ":" + (c - a);
      if (seen.has(key) || reserved(cx, cz) || own([cx, cz])) continue;
      seen.add(key);
      const rings = [];
      // Outer rings are clockwise on screen, so a positive area starts a new footprint.
      for (const raw of f.loadGeometry()) {
        const ring = local(t, raw.slice(0, -1));
        if (ring.length < 3) continue;
        if (area(ring) > 0) rings.push([lifted ? ring : streets.trim(ring)]);
        else rings.at(-1)?.push(ring);
      }
      if (lifted && depot(cx, cz) > 0.5) raised.push(...rings);
      else {
        for (const polygon of rings) ground.polygon(polygon, HOUSE);
        blocks.push({ p: lifted ? { h: 9, kind: "shed" } : f.properties, cx, cz, dist, rings, seed: hash(t.x * 4096 + a, t.y * 4096 + b) });
      }
    }
  });
  // A small house in the path of a raised deck is kept below it. Larger blocks beside a line stay as surveyed.
  for (const c of chains)
    for (const p of c.v) {
      const rise = p.y - p.ground - (c.type === "walk" ? 0.9 : 2.4);
      if (rise < 0.5) continue;
      for (const f of [-1, -0.5, 0, 0.5, 1]) {
        const x = p.x - p.uz * p.h * f,
          z = p.z + p.ux * p.h * f;
        if (!(ground.at(x, z) & HOUSE) || Math.hypot(x, z) > radius * 1.1) continue;
        for (const b of blocks) if (Math.abs(b.cx - x) < 30 && Math.abs(b.cz - z) < 30 && b.rings.some((r) => area(r[0]) < 500 && contains(r[0], x, z))) b.p = { ...b.p, h: Math.min(b.p.h, Math.max(2.6, rise)) };
      }
    }
  blocks.sort((a, b) => a.dist - b.dist);
  const { stations, left } = findStations({ outlines: raised, points: STATIONS.map((p) => place(...p)).filter(([x, z]) => Math.hypot(x, z) < radius * 1.15), chains, elevation });
  for (const s of stations) {
    if (s.rings) continue;
    // No outline is mapped, so the hall is as wide as the buildings beside it allow.
    const hits = (v) => {
      let n = 0;
      for (let u = s.u0; u <= s.u1; u += 6) {
        const [x, , z] = s.at(u, v, 0);
        n += ground.at(x, z) & HOUSE ? 1 : 0;
      }
      return n;
    };
    while (s.v1 > 6.5 && hits(s.v1) > 1) s.v1 -= 0.5;
    while (s.v0 < -6.5 && hits(s.v0) > 1) s.v0 += 0.5;
  }
  const lamps = new Bytes(Float32Array, 2048),
    // Not on small devices: a car is as detailed as the house behind it.
    cars = detail > 10000 ? new Bytes(Float32Array, 4096) : null,
    beds = [];
  drawDecks({ shell, chains, spans, streets, ground, reserved, radius, stations });
  for (const s of stations) ground.polygon([s.ring], DECK);
  for (const s of stations) if (!reserved(s.x, s.z) && Math.hypot(s.x, s.z) < radius) drawStation(s, { shell, streets, ground, elevation, reserved });
  const paint0 = dressStreets({ shell, streets, ground, surface, reserved, radius, lamps, cars, shrubs: beds });

  const drawn = shell.count;

  const frontage = new Set();
  for (const r of roads) {
    if (!r.major) continue;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1],
        [bx, bz] = r.pts[i],
        len = Math.hypot(bx - ax, bz - az);
      for (let d = 0; d < len; d += 8) frontage.add(Math.round((ax + ((bx - ax) * d) / len) / 14) * 65536 + Math.round((az + ((bz - az) * d) / len) / 14));
    }
  }
  const onFrontage = (x, z) => {
    const i = Math.round(x / 14),
      j = Math.round(z / 14);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (frontage.has((i + a) * 65536 + j + b)) return true;
    return false;
  };

  // Detached houses usually stand inside a low compound wall.
  const homes = [],
    boxes = new Bytes(Float32Array, 65536),
    tanks = new Bytes(Float32Array, 8192);
  const box = (x, y, z, w, h, d, turn, c) => {
    if (boxes.n < detail * 10) boxes.push(x, y, z, w, h, d, turn, c[0], c[1], c[2]);
  };
  const full = () => boxes.n >= detail * 10;
  const open = (x, z) => !(ground.at(x, z) & (HOUSE | LANE | DECK | RAMP));
  // Market stalls where photographs show them. They come first, because the houses can use up all the small boxes.
  for (const s of surveys)
    for (const [x, z, turn, w, d, hue, kind] of s.put(s.stalls ?? [])) {
      const dist = Math.hypot(x, z);
      if (dist < radius * 0.8 && !full()) stall({ shell, box, x, z, y: surface(x, z), turn, w, d, hue, kind, fine: dist < radius * 0.5 });
    }
  /** A horizontal lid over an outline, with holes, facing up or down. */
  const lid = (polygon, y, ny, tint, ao, look, bays) => {
    const flat = [],
      holes = [];
    for (const ring of polygon) {
      if (flat.length) holes.push(flat.length / 2);
      for (const p of ring) flat.push(p[0], p[1]);
    }
    const faces = flat.length === 8 && bulging(polygon[0]) ? FOUR : Earcut.triangulate(flat, holes, 2),
      start = shell.count;
    for (let k = 0; k < flat.length; k += 2) {
      if (bays) shell.vertex(flat[k], y, flat[k + 1], 0, ny, 0, tint, ao, look, ...bays(flat[k], flat[k + 1]));
      else shell.vertex(flat[k], y, flat[k + 1], 0, ny, 0, tint, ao, look);
    }
    for (let k = 0; k < faces.length; k += 3) {
      const [a, b, c] = [2 * faces[k], 2 * faces[k + 1], 2 * faces[k + 2]],
        up = (flat[b + 1] - flat[a + 1]) * (flat[c] - flat[a]) - (flat[b] - flat[a]) * (flat[c + 1] - flat[a + 1]) > 0;
      shell.index.three(start + faces[k], start + faces[k + (up === ny > 0 ? 1 : 2)], start + faces[k + (up === ny > 0 ? 2 : 1)]);
    }
  };
  /** A sheet roof on four thin posts. */
  const awning = (x, y, z, w, d, turn, tone) => {
    box(x, y + 2.45, z, w, 0.08, d, turn, tone);
    const cos = Math.cos(turn),
      sin = Math.sin(turn);
    for (const u of [-1, 1]) for (const v of [-1, 1]) {
      const [p, q] = [u * (w / 2 - 0.2), v * (d / 2 - 0.2)];
      box(x + p * cos + q * sin, y + 1.2, z - p * sin + q * cos, 0.09, 2.4, 0.09, turn, [120, 124, 128]);
    }
  };
  /** A hipped roof over four corners, with eaves that overhang the wall. */
  const hip = (ring, y, tint) => {
    const [mx, mz] = [0, 1].map((k) => ring.reduce((s, p) => s + p[k] / 4, 0)),
      wide = ring.map((p) => {
        const l = Math.hypot(p[0] - mx, p[1] - mz);
        return [mx + (p[0] - mx) * (1 + 0.55 / l), mz + (p[1] - mz) * (1 + 0.55 / l)];
      }),
      gap = (i, j) => Math.hypot(wide[i][0] - wide[j][0], wide[i][1] - wide[j][1]),
      [a, b, c, d] = gap(0, 1) + gap(2, 3) >= gap(1, 2) + gap(3, 0) ? wide : [wide[1], wide[2], wide[3], wide[0]],
      half = Math.min(Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(a[0] - d[0], a[1] - d[1])) / 2,
      long = Math.hypot(a[0] - b[0], a[1] - b[1]),
      e = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2],
      f = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2],
      k = Math.min(0.5, half / long),
      top = y + half * 0.52,
      r = [mix(e[0], f[0], k), top, mix(e[1], f[1], k)],
      s = [mix(f[0], e[0], k), top, mix(f[1], e[1], k)];
    for (const [p, q, u, v] of [[a, b, r, s], [c, d, s, r], [b, c, s, s], [d, a, r, r]]) {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
        [ex, ez] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l],
        out = [ez, -ex],
        turned = (p[0] - mx) * out[0] + (p[1] - mz) * out[1] < 0 ? -1 : 1,
        slope = Math.hypot(half, half * 0.52),
        n = [(out[0] * turned * 0.52 * half) / slope, half / slope, (out[1] * turned * 0.52 * half) / slope],
        along = (w) => (w[0] - p[0]) * ex + (w[2] - p[1]) * ez,
        tile = [4, 12, 90, 1];
      shell.join(
        shell.vertex(p[0], y, p[1], ...n, tint, 0.95, tile, 0, 0, 1, 1),
        shell.vertex(q[0], y, q[1], ...n, tint, 0.95, tile, l, 0, 1, 1),
        shell.vertex(...u, ...n, tint, 1, tile, along(u), slope, 1, 1),
        shell.vertex(...v, ...n, tint, 1, tile, along(v), slope, 1, 1),
        n,
      );
      shell.join(
        shell.vertex(p[0], y - 0.14, p[1], out[0] * turned, 0, out[1] * turned, [120, 110, 100], 0.7, PLAIN),
        shell.vertex(q[0], y - 0.14, q[1], out[0] * turned, 0, out[1] * turned, [120, 110, 100], 0.7, PLAIN),
        shell.vertex(p[0], y, p[1], out[0] * turned, 0, out[1] * turned, [120, 110, 100], 0.9, PLAIN),
        shell.vertex(q[0], y, q[1], out[0] * turned, 0, out[1] * turned, [120, 110, 100], 0.9, PLAIN),
        [out[0] * turned, 0, out[1] * turned],
      );
    }
  };
  const longest = (ring) => {
    let best = 0,
      way = [1, 0];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > best) (best = l), (way = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]);
    });
    return way;
  };
  const [westEdge] = place(78.412, 17.44);
  const plotted = [];
  for (const polygon of left) {
    // A raised hall with no track through it: draw the shell over the street and nothing more.
    const level = elevation(...polygon[0][0]);
    for (const ring of polygon)
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l > 0.12) shell.sheet([a[0], level + 6, a[1]], [b[0], level + 6, b[1]], [a[0], level + 15, a[1]], [b[0], level + 15, b[1]], [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l], CREAM, 0.95, HALL, [[0, 0, l, 9], [l, 0, l, 9], [0, 9, l, 9], [l, 9, l, 9]]);
      });
    lid(polygon, level + 15, 1, METAL, 1, PLAIN);
    lid(polygon, level + 6, -1, [150, 148, 142], 0.5, PLAIN);
    footprints.push(polygon);
  }
  for (const s of stations) footprints.push(s.rings ?? [s.ring]);
  for (const { p, cx, cz, dist, seed, rings } of blocks) {
    const { h: listed, kind = "" } = p;
    if (stations.some((s) => !s.rings && s.holds({ x: cx, z: cz }))) continue;
    for (const polygon of rings) {
      const size = area(polygon[0]);
      if (size < 5) continue;
      footprints.push(polygon);
      let mxx = 0,
        mzz = 0,
        lo = 1e9,
        hi = -1e9;
      for (const p of polygon[0]) {
        mxx += p[0] / polygon[0].length;
        mzz += p[1] / polygon[0].length;
        const e = elevation(p[0], p[1]);
        lo = Math.min(lo, e);
        hi = Math.max(hi, e);
      }
      const h = Math.max(2.6, listed),
        rich = dist < radius * 0.62,
        // The ground floor stands clear of the uphill side, on a plinth that reaches the lowest corner.
        level = mix(lo, hi, 0.75) + (h > 5 ? 0.25 : 0),
        top = level + h,
        foot = lo - 1;
      if (audit) plotted.push([polygon, top]);
      const canopy = CANOPY.test(kind) && size > 20,
        works = WORKS.test(kind) || (size > 900 && h < 10 && !kind && part(seed, 9) < 0.5),
        shed = canopy || works || h < 3.6 || size < 16,
        // Small houses and those far from the view are plain blocks: walls and a flat roof at the surveyed size.
        block = !shed && (!rich || (size < 40 && dist > radius * 0.3)),
        street = !shed && onFrontage(cx, cz);
      if (canopy) {
        // Open on every side: a sheet roof on posts.
        const [ux, uz] = longest(polygon[0]),
          tint = SHEETS[Math.floor(part(seed, 10) * 3)];
        lid(polygon, top, 1, tint, 1, RIBBED, (x, z) => [x * ux + z * uz, 0, 1, 1]);
        lid(polygon, top - 0.35, -1, [150, 152, 152], 0.6, STEEL);
        polygon[0].forEach((a, i) => {
          const b = polygon[0][(i + 1) % polygon[0].length],
            l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (l < 0.12) return;
          const n = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l];
          shell.sheet([a[0], top - 0.35, a[1]], [b[0], top - 0.35, b[1]], [a[0], top, a[1]], [b[0], top, b[1]], n, tint, 0.9, STEEL);
          for (let s = 0.6; s < l; s += 8) {
            const x = mix(a[0], b[0], s / l) - n[0] * 0.5,
              z = mix(a[1], b[1], s / l) - n[2] * 0.5;
            if (rich && !(ground.at(x, z) & LANE)) shell.beam([x, surface(x, z) - 0.3, z], [x, top - 0.3, z], 0.24, 0.24, [150, 156, 160], STEEL);
          }
        });
        continue;
      }
      if (!shed && !CIVIC.test(kind) && h < 13 && size > 45 && size < 620) homes.push({ ring: polygon[0], seed, dist });
      const office = /office|commercial|retail|hotel|supermarket/.test(kind),
        corridor = cx < westEdge,
        civic = CIVIC.test(kind),
        glazed = !shed && !civic && ((h >= 24 && size > 350 && (office || part(seed, 3) < (corridor ? 0.55 : 0.12))) || (h >= 13 && h < 24 && !office && !street && part(seed, 3) > (corridor ? 0.9 : 0.975))),
        trade = !shed && !civic && !glazed && (office || (street && (h < 13 || (h < 24 && part(seed, 3) < 0.45))) || (h >= 13 && h < 24 && office)),
        // Bungalows with stone, wood and large panes stand in the western hills, and here and there elsewhere.
        villa = !shed && !civic && !trade && !glazed && h < 13 && size > 90 && size < 520 && part(seed, 23) < (corridor ? 0.45 : 0.1),
        raw = !shed && !civic && !glazed && !trade && h < 20 && part(seed, 24) < 0.045,
        style = shed ? (!works && size > 9 && size < 90 && street ? SHOPS : 0)
          : civic ? CIVIL : glazed ? TOWER : trade ? (h >= 13 ? OFFICES : SHOPS) : raw ? RAW : villa ? VILLA : h >= 10.5 || size > 420 ? FLATS : HOUSE_WALL,
        floors = Math.max(1, Math.round(h / (glazed ? 3.7 : trade ? 3.4 : 3.1))),
        rise = h / floors,
        bayWidth = 3,
        chart = PAINTS[style === FLATS || style === VILLA ? "flats" : trade ? "shops" : civic ? "civic" : "house"];
      let tint = chart[Math.floor(part(seed, 1) * chart.length)];
      if (part(seed, 23) < 0.58 && surveys.some((s) => Math.hypot(cx - s.x, cz - s.z) < (s.town ?? 0))) tint = WEATHERED[Math.floor(part(seed, 24) * WEATHERED.length)];
      if (glazed) tint = [206, 209, 210];
      if (raw) tint = CEMENT[Math.floor(part(seed, 4) * 3)];
      if (!style) tint = part(seed, 4) < 0.5 ? CEMENT[Math.floor(part(seed, 5) * 3)] : [206, 198, 180];
      const layer = glazed || raw ? 4 : part(seed, 5) < 0.6 ? 5 : 6,
        dye = Math.floor(seed * 255),
        flat = [layer, 0, dye, 1],
        parapet = shed || block ? 0 : glazed ? 1.3 : 0.8 + part(seed, 6) * 0.35,
        rim = top + parapet,
        thick = 0.2,
        cap = tint.map((v) => Math.min(255, v * 1.03)),
        edge = tint.map((v) => v * 0.94),
        cement = CEMENT[Math.floor(part(seed, 25) * 3)],
        // A bare side wall is left in cement, in brick, or painted like the front.
        bare = part(seed, 26) < 0.45 ? [[layer, BLANK, dye, floors], tint] : part(seed, 26) < 0.86 ? [[4, BLANK, dye, floors], cement] : [[4, RAW, 254, floors], cement],
        [ux, uz] = longest(polygon[0]);
      const face = (a, b, foot, rim, n, len, look, tint, ao = 0.62) => {
        const bays = Math.max(1, Math.round(len / bayWidth)),
          solid = len < 1.5 || !style,
          L = solid ? flat : look,
          w = solid ? 0 : len / bays,
          v0 = (foot - level) / rise,
          v1 = (rim - level) / rise;
        shell.quad(
          shell.vertex(a[0], foot, a[1], n[0], 0, n[1], tint, ao, L, 0, v0, w, rise),
          shell.vertex(b[0], foot, b[1], n[0], 0, n[1], tint, ao, L, bays, v0, w, rise),
          shell.vertex(a[0], rim, a[1], n[0], 0, n[1], tint, 1, L, 0, v1, w, rise),
          shell.vertex(b[0], rim, b[1], n[0], 0, n[1], tint, 1, L, bays, v1, w, rise),
        );
      };
      /** The top of a parapet and its inner side. */
      const coping = (a, b, n, top, rim) => {
        const ix = -n[0] * thick,
          iz = -n[1] * thick;
        shell.quad(
          shell.vertex(a[0], rim, a[1], 0, 1, 0, cap, 1, flat),
          shell.vertex(b[0], rim, b[1], 0, 1, 0, cap, 1, flat),
          shell.vertex(a[0] + ix, rim, a[1] + iz, 0, 1, 0, cap, 1, flat),
          shell.vertex(b[0] + ix, rim, b[1] + iz, 0, 1, 0, cap, 1, flat),
        );
        shell.quad(
          shell.vertex(b[0] + ix, top, b[1] + iz, -n[0], 0, -n[1], tint, 0.55, flat),
          shell.vertex(a[0] + ix, top, a[1] + iz, -n[0], 0, -n[1], tint, 0.55, flat),
          shell.vertex(b[0] + ix, rim, b[1] + iz, -n[0], 0, -n[1], tint, 1, flat),
          shell.vertex(a[0] + ix, rim, a[1] + iz, -n[0], 0, -n[1], tint, 1, flat),
        );
      };
      const edges = (ring) =>
        ring.flatMap((a, i) => {
          const b = ring[(i + 1) % ring.length],
            vx = b[0] - a[0],
            vz = b[1] - a[1],
            len = Math.hypot(vx, vz);
          return len < 0.12 ? [] : [{ a, b, i, vx, vz, len, n: [vz / len, -vx / len], cut: a.cut && b.cut }];
        });
      // Many top floors cover only part of the house and open onto a terrace, one storey below the surveyed height.
      let upper = polygon,
        terrace = null;
      if (rich && !block && !glazed && !raw && polygon.length === 1 && floors > 1 && size > 48 && size < 900 && part(seed, 27) < (h < 14 ? 0.62 : 0.24)) {
        const along = part(seed, 28) < 0.7 ? [ux, uz] : [-uz, ux],
          way = part(seed, 29) < 0.5 ? 1 : -1,
          n = [along[0] * way, along[1] * way],
          reach = polygon[0].map((p) => p[0] * n[0] + p[1] * n[1]),
          pieces = cleave(polygon[0], ...n, mix(Math.min(...reach), Math.max(...reach), 0.22 + 0.33 * part(seed, 30)));
        if (pieces && area(pieces[0]) > 16 && area(pieces[1]) > 9) (upper = [pieces[0]]), (terrace = pieces[1]);
      }
      const deck = top - rise,
        count = Math.min(floors - (terrace ? 1 : 0), 14);
      for (const ring of polygon)
        for (const { a, b, i, vx, vz, len, n } of edges(ring)) {
          const [nx, nz] = n,
            at = (t, d) => ground.at(a[0] + vx * t + nx * d, a[1] + vz * t + nz * d);
          // Houses are built wall to wall. Where a neighbour stands within arm's reach there are no windows.
          let look = [layer, style, dye, Math.min(255, floors)],
            paint = tint;
          if (style && !glazed && !civic && len > 1.5 && [0.2, 0.5, 0.8].filter((t) => at(t, 1.3) & HOUSE && !(at(t, 1.3) & LANE)).length > 1) [look, paint] = bare;
          // Shops face a street. Round the corner the ground floor is an ordinary one.
          else if (trade && ![2.5, 5, 8, 11].some((d) => at(0.5, d) & (LANE | WALK))) look[1] = h >= 13 ? FLATS : HOUSE_WALL;
          if (terrace) face(a, b, foot, deck, n, len, look, paint);
          else {
            face(a, b, foot, rim, n, len, look, paint);
            if (parapet) coping(a, b, n, top, rim);
          }
          if (!rich || block || full() || len < 3.2 || !style || glazed || look[1] === BLANK || look[1] === RAW) continue;
          const turn = Math.atan2(-vz, vx),
            mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
            bays = Math.max(1, Math.round(len / bayWidth)),
            wide = len / bays,
            // Nothing projects where a neighbour, a flyover or the street is within arm's reach.
            free = (t, d) => open(a[0] + vx * t + nx * d, a[1] + vz * t + nz * d);
          const shops = look[1] === SHOPS || look[1] === OFFICES;
          let airy = part(seed, 7) < (shops ? 0.8 : 0.4);
          for (let k = 0, m = Math.ceil(len / 0.8); airy && k <= m; k++) airy = free(mix(0.02, 0.98, k / m), 0.55) && free(mix(0.02, 0.98, k / m), 1.1);
          // A continuous sunshade: over the shops, and on some houses over every floor.
          if (airy)
            for (let k = 0; k < (shops ? 1 : count); k++) {
              const y = level + (k + (shops ? 0.985 : 0.86)) * rise,
                reach = shops ? 0.95 : 0.5;
              box(mid[0] + (nx * reach) / 2, y, mid[1] + (nz * reach) / 2, len * 0.98, 0.09, reach, turn, edge);
            }
          if (shops || len < 4.4 || civic) continue;
          for (let j = 0; j < bays; j++) {
            const clear = [0.5, 0.05, 0.95, 0.27, 0.73].every((f) => free((j + f) / bays, 0.6) && free((j + f) / bays, 1.2) && free((j + f) / bays, 1.8));
            if (!clear) continue;
            const stacked = style === FLATS;
            for (let k = 1; k < count; k++) {
              // Apartments repeat a stack of balconies. Houses have a few individual ones.
              const pick = stacked ? hash(j + i * 31, seed * 1e6) : hash(j * 7 + k + i * 31, seed * 1e6);
              if (pick > (stacked ? 0.42 : 0.24)) continue;
              const s = (j + 0.5) / bays,
                x = a[0] + vx * s + nx * 0.6,
                z = a[1] + vz * s + nz * 0.6,
                y = level + k * rise;
              box(x, y + 0.02, z, wide * 0.94, 0.14, 1.2, turn, edge);
              const solid = part(seed, 8) < 0.55;
              // A plastered front in the colour of the house or its trim, or dark steel.
              box(x + nx * 0.56, y + (solid ? 0.5 : 0.94), z + nz * 0.56, wide * 0.94, solid ? 0.86 : 0.07, 0.07, turn, solid ? (part(seed, 21) < 0.5 ? cap : trim(seed)) : [62, 64, 68]);
              if (!solid) for (const e of [-0.47, -0.235, 0, 0.235, 0.47]) box(x + nx * 0.56 + (vx / len) * wide * e, y + 0.5, z + nz * 0.56 + (vz / len) * wide * e, 0.05, 0.86, 0.05, turn, [62, 64, 68]);
              for (const e of [-0.46, 0.46]) if (solid) box(x + (vx / len) * wide * e, y + 0.5, z + (vz / len) * wide * e, 0.07, 0.86, 1.14, turn, cap);
            }
          }
        }
      const real = p.c === undefined ? null : seenRoof(p.c),
        // How far the colour is from grey, and whether it leans to the red of tiles and oxide paint.
        vivid = real ? Math.max(...real) - Math.min(...real) : 0,
        ruddy = real && real[0] - real[2] > 40,
        // Sheet covers on a terrace are blue where the roof leans to blue, and grey elsewhere.
        covers = !real ? SHEETS : real[2] > real[0] - 3 ? BLUE_SHEETS : GREY_SHEETS,
        cover = (n) => covers[Math.floor(part(seed, n) * covers.length)],
        roof = real ? [...real, Math.min(...real) > 196 ? 1 : ruddy ? 2 : 0] : ROOFS[Math.floor(part(seed, 2) * ROOFS.length)],
        surface0 = [4, 11, dye, roof[3]],
        across = (x, z) => [x * ux + z * uz, z * ux - x * uz, 1, 1];
      if (terrace) {
        // The part with the extra floor, then the open terrace beside it.
        for (const { a, b, len, n } of edges(upper[0])) {
          face(a, b, deck, rim, n, len, [layer, style === SHOPS ? HOUSE_WALL : style === OFFICES ? FLATS : style, dye, Math.min(255, floors)], tint, 0.8);
          coping(a, b, n, top, rim);
        }
        for (const { a, b, len, n, cut } of edges(terrace)) {
          if (cut) continue;
          face(a, b, deck, deck + parapet, n, len, [layer, style, dye, floors - 1], tint, 1);
          coping(a, b, n, deck, deck + parapet);
        }
        lid([terrace], deck, 1, roof, 0.9, surface0, across);
        if (part(seed, 35) < 0.3) {
          // Part of the terrace under a sheet.
          const spot = anchor([terrace], ...terrace.reduce((m, p) => [m[0] + p[0] / terrace.length, m[1] + p[1] / terrace.length], [0, 0]));
          if (spot && spot[3] > 1.9) awning(spot[0], deck, spot[1], spot[3] * 1.5, spot[3] * 1.5, spot[2], cover(36));
        }
      }
      // Roof deck. Sheds and workshops have profiled metal sheet, some bungalows a hipped roof in clay tiles.
      const sheet = (shed && (works || part(seed, 9) < 0.7)) || (vivid > 34 && !ruddy && h < 14) || (real && real[2] > real[0] + 8 && h < 45);
      // Coloured sheet covers yards and sheds. Halls are roofed in plain grey.
      if (sheet) lid(upper, top, 1, real ?? (size > 600 ? SHEETS[[1, 3, 5][Math.floor(part(seed, 10) * 3)]] : SHEETS[Math.floor(part(seed, 10) * SHEETS.length)]), 1, RIBBED, (x, z) => [x * ux + z * uz, 0, 1, 1]);
      else lid(upper, top, 1, roof, 0.92, surface0, across);
      if ((villa || style === HOUSE_WALL) && rich && upper.length === 1 && upper[0].length === 4 && size < 340 && (real ? ruddy : part(seed, 37) < (villa ? 0.3 : 0.06)) && bulging(upper[0])) {
        hip(upper[0], rim + 0.05, real ?? (part(seed, 38) < 0.75 ? [156, 88, 68] : [126, 74, 60]));
        continue;
      }
      let [sx, sz] = [0, 0];
      for (const p of upper[0]) (sx += p[0] / upper[0].length), (sz += p[1] / upper[0].length);
      const space = !shed && dist < radius * 0.8 && anchor(upper, sx, sz);
      if (!space) continue;
      const [px, pz, turn, room] = space,
        cos = Math.cos(turn),
        sin = Math.sin(turn),
        put = (u, v) => [px + u * cos + v * sin, pz - u * sin + v * cos],
        pale = tint.map((v) => Math.min(255, v * 1.01)),
        // Stair head with its slab, shrunk to stay inside the parapet.
        fit = Math.min(1, (room - 0.3) / 2.8);
      if (h < 45 && fit > 0.6 && part(seed, 11) < 0.82) {
        const [x, z] = put(-0.6 * fit, 0);
        box(x, top + 1.2, z, 2.7 * fit, 2.4, 3.1 * fit, turn, pale);
        box(x, top + 2.46, z, 3.1 * fit, 0.13, 3.5 * fit, turn, edgeTone(pale));
        const [dx, dz] = put(-0.6 * fit, 1.56 * fit);
        box(dx, top + 1, dz, 0.9, 1.95, 0.05, turn, [84, 66, 52]);
        const many = 1 + Math.floor(part(seed, 12) * 2.6);
        for (let k = 0; k < many; k++) {
          const [tx, tz] = put((-1.3 + k * 1.28) * fit, (-0.5 + part(seed, 13 + k) * 0.8) * fit);
          tanks.push(tx, top + (k < 2 ? 2.52 : 0.1), tz, (0.82 + part(seed, 15) * 0.35) * fit, part(seed, 16 + k));
        }
      } else if (room > 1.6) {
        const [tx, tz] = put(0, 0);
        tanks.push(tx, top + 0.1, tz, 0.95, part(seed, 16));
      }
      if (rich && room > 4.2 && h < 24 && !glazed && part(seed, 18) < 0.24) {
        const w = Math.min(8, room * 1.05),
          d = Math.min(6.5, room * 0.9),
          [x, z] = put(1.6 + w / 2 - 0.6, 0);
        awning(x, top, z, w, d, turn, cover(19));
      } else if (room > 3.2) {
        if (glazed || trade) {
          for (let k = 0; k < 5; k++) {
            const [x, z] = put(2.2 + part(seed, 20 + k) * (room - 3.2), -room * 0.5 + (k * room) / 4.4);
            box(x, top + 0.75, z, 1.7, 1.5, 1.3, turn, [172, 176, 176]);
          }
        } else if (rich && part(seed, 17) < 0.26) {
          // Rows of solar panels.
          const rows = Math.max(1, Math.min(5, Math.floor(room / 1.5)));
          for (let k = 0; k < rows; k++) {
            const [x, z] = put(1.7 + room * 0.28, -room * 0.55 + k * 1.5);
            box(x, top + 0.55, z, Math.min(6, room * 0.8), 0.07, 1.05, turn, [30, 42, 74]);
          }
        }
      }
    }
  }

  // A colony built to one plan: villas of two floors with a third over the rear, white or cream with brown bands.
  for (const s of surveys)
    for (const [x, z, cream] of s.put(s.villas ?? [])) {
      const dist = Math.hypot(x, z);
      if (dist > radius || full()) continue;
      footprints.push(villa({ shell, box, tanks, x, z, y: surface(x, z), turn: s.turn, cream, fine: dist < radius * 0.8 }));
    }

  // On the plotted land round a surveyed campus, lanes without houses are the earth tracks of the photographs.
  for (const s of surveys)
    for (const r of roads) {
      if (!["residential", "track", "unknown", "path", "footway"].includes(r.kind) || Math.hypot(r.pts[0][0] - s.x, r.pts[0][1] - s.z) > (s.tracks ?? 0)) continue;
      let all = 0,
        lived = 0;
      if (r.car) for (const p of spine(r.pts, 12)) {
        all++;
        if ([4, 10, 17].some((d) => [-1, 1].some((k) => ground.at(p.x - p.uz * k * (r.half + d), p.z + p.ux * k * (r.half + d)) & HOUSE))) lived++;
      }
      r.dirt = !r.car || lived < all * 0.6;
    }

  const photo = canDraw && masks ? await satellite(near, scale, radius) : null;
  const taken = (x, z) => ground.at(x, z) !== 0;
  for (const { ring, seed, dist } of homes) {
    if (full()) break;
    if (dist > radius * 0.7 || ring.length > 12) continue;
    const gap = 1.7 + part(seed, 31) * 1.3,
      tone = part(seed, 32) < 0.5 ? CEMENT[Math.floor(part(seed, 33) * 3)] : PAINTS.house[Math.floor(part(seed, 33) * PAINTS.house.length)],
      gate = Math.floor(part(seed, 34) * ring.length);
    const n = ring.length,
      out = ring.map((a, i) => {
        const b = ring[(i + 1) % n],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
      });
    const corner = ring.map((p, i) => {
      const u = out[(i + n - 1) % n],
        v = out[i],
        k = gap / Math.max(0.45, 1 + u[0] * v[0] + u[1] * v[1]);
      return [p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k];
    });
    for (let i = 0; i < n; i++) {
      const a = corner[i],
        b = corner[(i + 1) % n],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 2 || len > 48) continue;
      const at = (t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)],
        turn = Math.atan2(a[1] - b[1], b[0] - a[0]);
      // Lay the wall in panels so it steps with the slope and stops at roads and neighbours.
      const panels = Math.max(1, Math.round(len / 4.2)),
        w = len / panels;
      for (let k = 0; k < panels; k++) {
        const [x, z] = at((k + 0.5) / panels),
          foot = [0, 0.13, 0.25, 0.37, 0.5, 0.63, 0.75, 0.87, 1].map((f) => at((k + f) / panels));
        const [nx, nz] = [(0.35 * (b[1] - a[1])) / len, (0.35 * (a[0] - b[0])) / len];
        if (foot.some(([u, v]) => taken(u, v) || taken(u + nx, v + nz) || taken(u - nx, v - nz)) || reserved(x, z)) continue;
        const e = foot.map((p) => surface(...p)),
          y0 = Math.min(...e) - 0.2,
          y1 = Math.max(...e) + 1.55;
        if (i === gate && k === Math.floor(panels / 2)) box(x, (y0 + y1) / 2, z, Math.min(w, 3.4), y1 - y0, 0.07, turn, [66, 74, 82]);
        else box(x, (y0 + y1) / 2, z, w + 0.08, y1 - y0, 0.17, turn, tone);
      }
    }
  }

  // Trees stand where the canopy map has them, at their measured height. The lowest are drawn as bushes.
  const trees = [],
    bushes = beds,
    // No two trunks stand closer than their crowns allow, so nothing grows out of the middle of something else.
    rooted = new Map(),
    crowded = (x, z, tall) => {
      const i = Math.floor(x / 5),
        j = Math.floor(z / 5);
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const [p, q, h] of rooted.get((i + a) * 8192 + j + b) ?? []) if (Math.hypot(p - x, q - z) < clamp(0.21 * (h + tall), 1.8, 4.8)) return true;
      return false;
    },
    root = (x, z, tall) => {
      const key = Math.floor(x / 5) * 8192 + Math.floor(z / 5);
      rooted.has(key) ? rooted.get(key).push([x, z, tall]) : rooted.set(key, [[x, z, tall]]);
    },
    // Full woods next to the camera, thinner towards the rim, so the budget never ends in a line.
    rank = (d, seed) => d * (0.45 + 0.55 * part(seed, 47));
  for (const s of surveys) for (const [x, z, tall] of s.put(s.trees)) root(x, z, tall);
  near.forEach((t, n) => {
    const layer = green[n]?.trees;
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i),
        tall = f.properties.h ?? 8;
      for (const [p] of f.loadGeometry()) {
        const x = t.dx + p.x * t.unit,
          z = t.dz + p.y * t.unit,
          d = Math.hypot(x, z);
        if (d > radius || p.x < 0 || p.y < 0 || p.x >= 4096 || p.y >= 4096 || reserved(x, z) || own([x, z])) continue;
        // The trunk stands clear of the street, the walls and anything overhead.
        if (ground.at(x, z) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => ground.at(x + a, z + b) & (LANE | DECK | HOUSE))) continue;
        const seed = hash(4096 * t.x + p.x, 4096 * t.y + p.y);
        if (tall < 4) {
          bushes.push([x, z, tall * (0.62 + 0.2 * part(seed, 45)), rank(d, seed), surface(x, z)]);
          continue;
        }
        // Beside a house a tree is as small as the gap makes it, and where even that would touch the wall there is none.
        const fits = [1, 0.75, 0.55].find((k) => tall * k >= 4 && !ROUND.some(([a, b]) => ground.at(x + a * tall * k * 0.32, z + b * tall * k * 0.32) & HOUSE));
        if (!fits || crowded(x, z, tall * fits)) continue;
        root(x, z, tall * fits);
        trees.push([x, z, Math.min(seed, 0.999), rank(d, seed), Math.round(tall * fits)]);
      }
    }
  });
  // Shrubs take root where the satellite image is green and nothing is mapped.
  if (photo) {
    const cell = 4.6,
      ox = mx * scale,
      oz = my * scale,
      span = Math.ceil((radius * 0.8) / cell);
    for (let i = -span; i <= span; i++)
      for (let j = -span; j <= span; j++) {
        const a = Math.floor(ox / cell) + i,
          b = Math.floor(oz / cell) + j,
          seed = hash(a % 100003, b % 100019),
          x = (a + 0.15 + 0.7 * part(seed, 41)) * cell - ox,
          z = (b + 0.15 + 0.7 * part(seed, 42)) * cell - oz,
          d = Math.hypot(x, z);
        // The land round a surveyed campus is thorn scrub, higher than a man and closed where the picture is dark green.
        const thorn = surveys.some((s) => Math.hypot(x - s.x, z - s.z) < (s.tracks ?? 0)) ? clamp((photo.green(x, z) - 0.42) / 0.3, 0, 1) : 0;
        if (d > radius * 0.8 || part(seed, 43) > 0.03 + 0.4 * photo.green(x, z) + 0.5 * thorn || taken(x, z) || taken(x + 1.2, z) || taken(x - 1.2, z) || taken(x, z + 1.2) || taken(x, z - 1.2) || reserved(x, z) || own([x, z])) continue;
        const size = 0.55 + part(seed, 45) * (0.9 + 1.5 * thorn);
        // A high one needs more room to a wall or a lane.
        bushes.push([x, z, size > 1.5 && ROUND.some(([a, b]) => ground.at(x + a * size * 1.3, z + b * size * 1.3)) ? 1.1 : size, rank(d, seed), surface(x, z)]);
      }
  }
  const planted = new Bytes(Float32Array, 8192);
  for (const s of surveys) {
    for (const [x, z, tall, reach, kind] of s.put(s.trees)) if (Math.hypot(x, z) < radius) planted.push(x, surface(x, z), z, tall, reach, kind, hash(Math.round((x - s.x) * 10) + 9000, Math.round((z - s.z) * 10) + 9000));
    for (const [x, z, size] of s.put(s.shrubs)) if (Math.hypot(x, z) < radius * 0.8) bushes.push([x, z, size, rank(Math.hypot(x, z), hash(x, z)), surface(x, z)]);
    if (cars) for (const [x, z, turn, kind] of s.put(s.parked)) if (Math.hypot(x, z) < radius * 0.72) cars.push(x, surface(x, z) + 0.05, z, turn, kind, hash(Math.round((x - s.x) * 10) + 5000, Math.round((z - s.z) * 10) + 5000));
  }
  bushes.sort((a, b) => a[3] - b[3]);
  const shrubs = new Bytes(Float32Array, 8192);
  for (const [x, z, size, , y] of bushes.slice(0, surveys.some((s) => s.tracks) ? Math.round(budget * 1.8) : budget)) shrubs.push(x, y, z, size);
  trees.sort((a, b) => a[3] - b[3]);
  const grove = new Bytes(Float32Array, 8192);
  for (const [x, z, seed, , tall] of trees.slice(0, Math.round(budget * WOODS))) grove.push(x, surface(x, z), z, tall + seed);

  const result = {
    id, mx, my, scale, radius,
    elevation: elevation(0, 0),
    shell: shell.result(),
    boxes: boxes.done(),
    tanks: tanks.done(),
    lamps: lamps.done(),
    cars: cars?.done() ?? new Float32Array(0),
    trees: grove.done(),
    shrubs: shrubs.done(),
    planted: planted.done(),
    land,
    rise,
    water: wet ? { position: lakes.position.done(), index: lakes.index.done() } : null,
  };
  result.crowd = sow(radius, result);
  // Carriageway pieces and what stands over them, for the tests.
  if (audit) {
    // Each lane piece: both ends, then the width to the left and right of its line. A median takes some of the right.
    result.lanes = roads
      .filter((r) => r.car)
      .flatMap((r) => {
        const v = r.list ?? r.pts.map(([x, z]) => ({ x, z, h: r.half }));
        return v.slice(1).map((b, i) => [v[i].x, v[i].z, b.x, b.z, Math.min(v[i].h, b.h), Math.min(...[v[i], b].map((p) => (p.median ? p.near : p.h)))]);
      });
    result.decks = chains.map((c) => ({ type: c.type, line: c.v.map((p) => [p.x, p.y, p.z, p.h, p.ground]) }));
    result.stations = stations.map((s) => ({ ring: s.ring, base: Math.max(s.ground + 5.2, s.level - 5.6) }));
    // Everything before this corner is deck, station or kerb. The rest is buildings.
    result.drawn = drawn;
    result.marks = paint0;
    result.plots = plotted;
    result.posts = shell.posts;
    result.islands = streets.islands.map((i) => i.spot);
  }
  const moves = [result.boxes, result.tanks, result.lamps, result.cars, result.trees, result.shrubs, land.position, land.normal, land.index].map((a) => a.buffer);
  moves.push(...Object.values(result.shell).map((a) => a.buffer), ...result.crowd.flatMap((c) => [c.matrix.buffer, c.colour.buffer]));
  if (rise) moves.push(rise.buffer);
  if (canDraw && masks && surveys.length) {
    result.yard = await paintYard(surveys, masks / 2);
    moves.push(...result.yard.strips);
  }
  if (result.water) moves.push(result.water.position.buffer, result.water.index.buffer);
  if (photo) {
    Object.assign(result, await paint({ radius, masks, roads, footprints, wide, context, local, trees, photo, airfield, marks: paint0 }));
    moves.push(...result.streets, result.lots, result.aerial);
  }
  postMessage(result, moves);
}
/** One villa of Sunshine Villas beside the Sreenidhi campus, after a drone still. X runs east, to its front. */
function villa({ shell, box, tanks, x, z, y, turn, cream, fine }) {
  const c = Math.cos(turn), s = Math.sin(turn),
    at = (u, v) => [x + u * c + v * s, z - u * s + v * c],
    wall = cream ? [231, 220, 208] : [240, 240, 236],
    band = cream ? [150, 126, 114] : [216, 216, 212],
    glass = [58, 92, 98],
    look = [5, 0, 90 + Math.round(hash(Math.round(u32(x)), Math.round(u32(z))) * 40), 1];
  const part = (u0, u1, v0, v1, y0, y1, tint, top = [206, 204, 197]) => {
    const p = (u, v, h) => { const [a, b] = at(u, v); return [a, y + h, b]; };
    for (const [a, b, n] of [[[u0, v1], [u1, v1], [0, 1]], [[u1, v0], [u0, v0], [0, -1]], [[u1, v1], [u1, v0], [1, 0]], [[u0, v0], [u0, v1], [-1, 0]]])
      shell.sheet(p(...a, y0), p(...b, y0), p(...a, y1), p(...b, y1), [n[0] * c + n[1] * s, 0, -n[0] * s + n[1] * c], tint, y0 < 1 ? 0.8 : 0.95, look);
    shell.sheet(p(u0, v1, y1), p(u1, v1, y1), p(u0, v0, y1), p(u1, v0, y1), [0, 1, 0], top, 0.92, [4, 11, look[2], 1], [[u0, v1, 1, 1], [u1, v1, 1, 1], [u0, v0, 1, 1], [u1, v0, 1, 1]]);
  };
  const slab = (u, h, v, w, tall, d, tint) => { const [a, b] = at(u, v); box(a, y + h, b, w, tall, d, turn, tint); };
  part(-5, 5, -3.7, 3.7, -0.8, 6.5, wall);
  part(-5, 1.4, -3.7, 3.7, 6.5, 9.5, wall);
  // Parapets of the roof and of the open terrace in front.
  for (const [u0, u1, h] of [[-5, 1.4, 9.5], [1.4, 5, 6.5]]) {
    for (const v of [-3.62, 3.62]) slab((u0 + u1) / 2, h + 0.4, v, u1 - u0, 0.8, 0.16, wall);
    slab(u1 - 0.08, h + 0.4, 0, 0.16, 0.8, 7.2, wall);
  }
  slab(-4.92, 9.9, 0, 0.16, 0.8, 7.2, wall);
  slab(-1.4, 9.8, -1.2, 0.16, 0.6, 4.9, wall);
  const [tx, tz] = at(-3.6, 2.3);
  tanks.push(tx, y + 9.55, tz, 0.8, 0.2);
  if (fine) {
    for (const h of [3.2, 6.36]) slab(0, h, 0, 10.14, 0.2, 7.54, band);
    slab(-1.8, 9.36, 0, 6.5, 0.18, 7.54, band);
    for (const v of [-1, 1]) {
      // Tall stair windows on the side, small windows under hoods beside them.
      for (const h of [4.8, 8]) slab(-1.2, h, v * 3.72, 0.95, 1.7, 0.08, glass);
      for (const h of [1.7, 4.9, 8.1]) for (const u of h > 7 ? [-3.8] : [-3.8, 1.6, 3.8]) {
        slab(u, h, v * 3.72, 0.95, 1.15, 0.07, [70, 80, 86]);
        slab(u, h + 0.72, v * 3.86, 1.25, 0.07, 0.36, band);
      }
    }
    for (const h of [1.7, 4.9, 8.1]) for (const v of [-2, 2]) slab(-5.02, h, v, 0.07, 1.2, 1.3, [70, 80, 86]);
    // Front: porch, balcony on two columns and glazed doors.
    for (const h of [1.25, 4.45]) slab(5.02, h, 1.7, 0.08, 2.3, 1.9, h > 2 ? glass : [96, 66, 48]), slab(5.02, h + 0.4, -1.9, 0.08, 1.4, 1.7, [70, 80, 86]);
    slab(5.75, 3.2, 1.2, 1.5, 0.16, 4.6, band);
    slab(6.45, 3.75, 1.2, 0.08, 0.95, 4.6, wall);
    for (const v of [-1, 3.4]) slab(6.35, 1.2, v, 0.24, 3.9, 0.24, wall);
    slab(1.45, 7.6, 1.2, 0.08, 2.1, 1.1, [96, 66, 48]);
  }
  slab(6.6, 0.02, 1.6, 3.2, 0.12, 3, [176, 170, 160]);
  return [[at(-5, -3.7), at(5, -3.7), at(5, 3.7), at(-5, 3.7)]];
}
const u32 = (v) => (v + 5000) * 7;
const edgeTone = (c) => c.map((v) => v * 0.92);
/** Colours of parked cars and bikes. White leads by far in India, then silver and grey. */
const CARS = [...Array(8).fill([236, 236, 232]), ...Array(4).fill([176, 180, 184]), ...Array(3).fill([108, 112, 118]), [34, 36, 40], [34, 36, 40], [128, 30, 32], [38, 62, 110], [92, 70, 54], [150, 52, 44]].map((c) => c.map(linear));
const BIKES = [[30, 32, 36], [30, 32, 36], [44, 46, 50], [126, 28, 30], [36, 58, 104], [150, 152, 156]].map((c) => c.map(linear));
/** The second colour of a house, for balcony fronts. */
const TRIMS = [[150, 74, 56], [104, 74, 60], [122, 126, 130], [204, 128, 62], [84, 122, 156], [112, 142, 108], [206, 164, 84], [84, 86, 90]];
const trim = (seed) => TRIMS[Math.floor(part(seed, 22) * TRIMS.length)];

/** The Sentinel-2 composite under this region, with a test for how green a spot is. */
async function satellite(near, scale, radius) {
  const size = 256,
    canvas = new OffscreenCanvas(size, size),
    pen = canvas.getContext("2d", { willReadFrequently: true });
  pen.fillStyle = "#6b6251";
  pen.fillRect(0, 0, size, size);
  pen.setTransform(size / (2 * radius), 0, 0, size / (2 * radius), size / 2, size / 2);
  pen.imageSmoothingQuality = "high";
  await Promise.all(
    near.map(async (t) => {
      const image = await read("surface", 14, t.x, t.y, bitmap).catch(() => null),
        w = scale / 16384;
      if (image) pen.drawImage(image, t.dx, t.dz, w + 0.5, w + 0.5);
    }),
  );
  const { data } = pen.getImageData(0, 0, size, size),
    linear = (v) => (v / 255) ** 2.2;
  return {
    canvas,
    green(x, z) {
      const i = clamp(Math.floor(((x + radius) / (2 * radius)) * size), 0, size - 1),
        j = clamp(Math.floor(((z + radius) / (2 * radius)) * size), 0, size - 1),
        k = 4 * (j * size + i),
        [r, g, b] = [data[k], data[k + 1], data[k + 2]].map(linear);
      // Woods are dark from above, so this is measured against the pixel's own brightness, as in the ground shader.
      return clamp(((g * 1.05 - Math.max(r, b * 1.02)) / Math.max(g, 0.004) + 0.25) / 0.4, 0, 1) * clamp((0.2 - g) / 0.11, 0, 1);
    },
  };
}

/** Colours that stand for a surface in the yard picture. Pairs of full channels are paving, see ground() in materials.js. */
const SURFACES = { earth: [255, 0, 0], sand: [255, 255, 0], turf: [0, 255, 0], lawn: [0, 255, 88], dry: [120, 170, 0], concrete: [0, 0, 255], setts: [255, 0, 255], brick: [0, 255, 255], asphalt: [255, 255, 255], wild: [0, 0, 0] };
/** Tarpaulins: blue, deep blue, yellow, orange, red, green, silver, black, striped cloth. */
const CLOTH = [[44, 92, 140], [34, 48, 92], [190, 156, 52], [178, 92, 50], [150, 46, 48], [44, 98, 72], [158, 160, 160], [54, 53, 56], [172, 148, 120]];
/** Whitewash, cream and bare cement as the drone photographs show most walls of the old town. */
const WEATHERED = [[232, 227, 214], [224, 216, 198], [238, 234, 226], [214, 206, 190], [226, 212, 182], [196, 190, 178], [176, 170, 158], [232, 218, 190]];

/** A market stall: 0 table under a sloping tarpaulin on poles, 1 cart covered for the night, 2 cart under an umbrella. */
function stall({ shell, box, x, z, y, turn, w, d, hue, kind = 0, fine }) {
  const c = Math.cos(turn), s = Math.sin(turn),
    at = (u, h, v) => [x + u * c + v * s, y + h, z - u * s + v * c],
    put = (u, h, v, a, b, e, tint) => { const p = at(u, h, v); box(p[0], p[1], p[2], a, b, e, turn, tint); },
    seed = hash(Math.round(x * 10) + 40000, Math.round(z * 10) + 40000),
    // No two sheets are equally old: the sun bleaches them and dust greys them.
    old = 0.15 + 0.4 * part(seed, 21),
    tint = CLOTH[hue % CLOTH.length].map((k) => (k + (128 - k) * old * 0.55) * (0.8 + 0.34 * part(seed, 22))), pole = [120, 112, 102];
  const goods = [[196, 60, 88], [222, 170, 60], [92, 148, 176], [150, 92, 160], [214, 206, 190], [84, 140, 92]];
  if (kind === 1) {
    put(0, 0.95, 0, w, 1.1, d, tint);
    put(0, 0.32, 0, w * 0.86, 0.35, d * 0.8, pole);
    return;
  }
  put(0, 0.42, 0, w * 0.9, 0.78, d * 0.62, [126, 98, 70]);
  if (fine) for (let i = 0; i < 4; i++) put((i - 1.5) * w * 0.21, 0.92, 0, w * 0.19, 0.16 + 0.22 * part(seed, i), d * 0.5, goods[Math.floor(part(seed, i + 9) * goods.length)]);
  else put(0, 0.92, 0, w * 0.84, 0.24, d * 0.5, goods[Math.floor(part(seed, 9) * goods.length)]);
  const high = kind === 2 ? 2.1 : 2.55 + 0.25 * part(seed, 5), low = kind === 2 ? 2.1 : high - 0.45;
  if (kind === 2) put(0, 1.5, 0, 0.05, 1.3, 0.05, pole);
  else for (const u of [-1, 1]) for (const v of [-1, 1]) put(u * (w / 2 - 0.05), (v < 0 ? high : low) / 2, v * (d / 2 - 0.05), 0.06, v < 0 ? high : low, 0.06, pole);
  // The cloth sags towards the middle and hangs over at the front.
  const e = 0.18, sag = 0.14, n = [s * 0.17, 0.985, c * 0.17];
  for (const [a, b, h0, h1] of [[-1, 0, 0, -sag], [0, 1, -sag, 0]]) {
    const p = (u, h, v) => at(u * (w / 2 + e), h, v * (d / 2 + e));
    const q = [p(a, low + h0, 1), p(b, low + h1, 1), p(a, high + h0, -1), p(b, high + h1, -1)];
    shell.sheet(...q, n, tint, 0.95, PLAIN);
    shell.sheet(q[1], q[0], q[3], q[2], n.map((k) => -k), tint.map((k) => k * 0.6), 0.6, PLAIN);
  }
  if (kind === 0) { const p = at(0, low - 0.16, d / 2 + e); box(p[0], p[1], p[2], w + 2 * e, 0.3, 0.03, turn, tint.map((k) => k * 0.92)); }
}

/** The surveyed grounds in view as one picture. */
async function paintYard(surveys, size) {
  // Neighbouring plans share one picture while it stays sharp enough for a kerb. The nearest place always gets in.
  surveys.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  let [x0, z0, x1, z1] = surveys[0].box;
  const drawn = surveys.filter(({ box: b }) => {
    const all = [Math.min(x0, b[0]), Math.min(z0, b[1]), Math.max(x1, b[2]), Math.max(z1, b[3])];
    if (b !== surveys[0].box && Math.max(all[2] - all[0], all[3] - all[1]) > 1250) return false;
    [x0, z0, x1, z1] = all;
    return true;
  });
  const canvas = new OffscreenCanvas(size, size),
    pen = canvas.getContext("2d", { alpha: false, willReadFrequently: true }),
    shape = (pts) => (pen.beginPath(), pts.forEach(([x, z], i) => (i ? pen.lineTo(x, z) : pen.moveTo(x, z))), pen.closePath());
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, size, size);
  pen.setTransform(size / (x1 - x0), 0, 0, size / (z1 - z0), (-x0 * size) / (x1 - x0), (-z0 * size) / (z1 - z0));
  pen.lineJoin = "round";
  for (const { rings, grounds, put } of drawn) {
  const inside = new Path2D();
  for (const ring of rings) ring.forEach(([x, z], i) => (i ? inside.lineTo(x, z) : inside.moveTo(x, z))), inside.closePath();
  pen.save();
  pen.clip(inside);
  // Earth and turf run out softly over a metre or two. Concrete has an edge.
  for (const { kind, ring, soft = 0 } of grounds) {
    const tone = SURFACES[kind];
    pen.fillStyle = pen.strokeStyle = "rgb(" + tone + ")";
    shape(put(ring));
    if (soft) {
      pen.globalAlpha = 0.3;
      for (const w of [soft * 2, soft]) (pen.lineWidth = w), pen.stroke();
      pen.globalAlpha = 1;
    }
    pen.fill();
  }
  pen.restore();
  }
  const strip = size / 8;
  return { box: [x0, z0, x1 - x0, z1 - z0], turn: drawn[0].turn, strips: await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map((i) => createImageBitmap(canvas, 0, i * strip, size, strip))) };
}

/** Rasterise streets and plots. Each colour channel is an independent mask, merged with "lighten". */
async function paint({ radius, masks, roads, footprints, wide, context, local, trees, photo, airfield, marks }) {
  const surface = (size) => {
    const canvas = new OffscreenCanvas(size, size),
      // Painted by the processor. On the graphics card this one picture takes over 2 GB while it is drawn,
      // which pushes everything else out of a 4 GB card and stops the whole screen for seconds.
      // Without an alpha channel the browser passes it on as it is.
      pen = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, size, size);
    pen.setTransform(size / (2 * radius), 0, 0, size / (2 * radius), size / 2, size / 2);
    pen.lineCap = pen.lineJoin = "round";
    pen.globalCompositeOperation = "lighten";
    return [canvas, pen];
  };
  const trace = (pen, pts) => pts.forEach(([x, z], i) => (i ? pen.lineTo(x, z) : pen.moveTo(x, z)));
  /** One stroke for each width, so thousands of streets take a few dozen calls. */
  const strokes = (pen, list, colour, width) => {
    const groups = new Map();
    for (const r of list) {
      const w = Math.max(0.5, width(r)).toFixed(1);
      groups.get(w)?.push(r) ?? groups.set(w, [r]);
    }
    pen.strokeStyle = pen.fillStyle = colour;
    for (const [w, group] of groups) {
      pen.lineWidth = w;
      pen.beginPath();
      for (const r of group) trace(pen, r.middle ?? r.pts);
      pen.stroke();
    }
  };
  const [streets, ink] = surface(masks);
  const cars = roads.filter((r) => r.car && !r.dirt);
  // Where the width changes, the last few metres are drawn as a taper.
  const tapers = [];
  for (const r of cars) {
    const [a, b] = r.eased;
    if (!a && !b) continue;
    const line = spine(r.pts, 3),
      inner = line.filter((p) => p.s >= a && p.s <= r.length - b);
    r.middle = inner.length > 1 ? inner.map((p) => [p.x, p.z]) : [];
    for (let i = 1; i < line.length; i++) if (line[i - 1].s < a || line[i].s > r.length - b) tapers.push([line[i - 1], line[i], r.wide(line[i - 1].s), r.wide(line[i].s)]);
  }
  const taper = (pen, grow) => {
    pen.beginPath();
    for (const [p, q, h0, h1] of tapers) {
      const [a, b] = [(h0 + grow / 2) * p.k, (h1 + grow / 2) * q.k];
      pen.moveTo(p.x - p.uz * a, p.z + p.ux * a);
      pen.lineTo(q.x - q.uz * b, q.z + q.ux * b);
      pen.lineTo(q.x + q.uz * b, q.z - q.ux * b);
      pen.lineTo(p.x + p.uz * a, p.z - p.ux * a);
      pen.closePath();
    }
    pen.fill();
  };
  // A soft skirt then a solid core gives the shader a dusty kerb to work with.
  // Each pass is brighter than the one before, so plain paint gives the same picture as "lighten" in half the time.
  ink.globalCompositeOperation = "source-over";
  // Blue alone is an apron of concrete slabs. The rest of an airfield is asphalt.
  for (const [kind, colour] of [["apron", "#0000ff"], ["taxiway", "#ff0000"], ["runway", "#ff0000"]]) {
    ink.fillStyle = colour;
    for (const rings of airfield[kind]) {
      ink.beginPath();
      for (const ring of rings) {
        trace(ink, ring);
        ink.closePath();
      }
      ink.fill("evenodd");
    }
  }
  strokes(ink, roads.filter((r) => r.dirt), "#460000", (r) => 2 * r.half - 0.6);
  for (const [colour, grow] of [["#5c0000", 1.1], ["#b00000", -0.2], ["#ff0000", -1.8]]) {
    strokes(ink, cars, colour, (r) => Math.max(1, 2 * r.half + grow));
    taper(ink, grow);
  }
  ink.globalCompositeOperation = "lighten";
  ink.lineCap = "butt";
  for (const [list, colour, width] of [[marks.white, "#00ff00", 0.2], [marks.yellow, "#00ffff", 0.17], [marks.solid, "#00e000", 0.17], [marks.bars, "#00ff00", 0.5]]) {
    ink.strokeStyle = colour;
    ink.lineWidth = Math.max(width, ((2 * radius) / masks) * 0.7);
    ink.beginPath();
    for (const l of list) trace(ink, l);
    ink.stroke();
  }
  // Runway centre lines are white dashes of 30 m. Taxi lines are yellow.
  for (const { pts, runway } of airfield.lines) {
    ink.strokeStyle = runway ? "#00ff00" : "#00ffff";
    ink.lineWidth = Math.max(runway ? 0.9 : 0.3, ((2 * radius) / masks) * 0.7);
    ink.setLineDash(runway ? [30, 20] : []);
    ink.beginPath();
    trace(ink, pts);
    ink.stroke();
  }
  ink.setLineDash([]);
  const [lots, wash] = surface(Math.min(1024, masks));
  wide.forEach((t, n) => {
    const layer = context[n]?.land_use;
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i),
        yard = /school|college|university|pitch|playground/.test(f.properties.kind);
      wash.fillStyle = yard ? "#300000" : "#e00000";
      for (const ring of f.loadGeometry()) {
        wash.beginPath();
        trace(wash, local(t, ring));
        wash.fill();
      }
    }
  });
  wash.fillStyle = "#6a0000";
  wash.beginPath();
  for (const [x, z, , , tall] of trees) {
    const r = 1.2 + tall * 0.3;
    wash.moveTo(x + r, z);
    wash.arc(x, z, r, 0, 7);
  }
  wash.fill();
  strokes(wash, cars.filter((r) => r.major && r.half >= 3), "#0000ff", (r) => 2 * r.half + 2.4);
  strokes(wash, roads.filter((r) => WALKS.includes(r.kind) && !r.dirt), "#0000ff", (r) => 2 * r.half + 0.6);
  // Contact shade: footprints reduced and enlarged again, which blurs without a filter.
  const small = Math.round(radius / 2),
    [tiny, dot] = surface(small);
  dot.fillStyle = dot.strokeStyle = "#00ff00";
  dot.lineWidth = 3;
  // A few houses at a time. One outline around ten thousand of them takes a second to fill.
  for (let i = 0; i < footprints.length; i += 64) {
    dot.beginPath();
    for (const polygon of footprints.slice(i, i + 64)) {
      trace(dot, polygon[0]);
      dot.closePath();
    }
    dot.fill();
    dot.stroke();
  }
  wash.setTransform(1, 0, 0, 1, 0, 0);
  wash.imageSmoothingQuality = "high";
  wash.drawImage(tiny, 0, 0, lots.width, lots.height);
  // Where trees stand together the ground between them is green, with a soft edge.
  const [soft, moss] = surface(Math.round(radius / 5));
  moss.fillStyle = "#700000";
  moss.beginPath();
  for (const [x, z, , , tall] of trees) {
    const r = 9 + tall * 0.5;
    moss.moveTo(x + r, z);
    moss.arc(x, z, r, 0, 7);
  }
  moss.fill("nonzero");
  wash.drawImage(soft, 0, 0, lots.width, lots.height);
  // In strips, because handing the whole picture to the graphics card at once stops the page for 50 ms.
  const strip = masks / 8,
    strips = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map((i) => createImageBitmap(streets, 0, i * strip, masks, strip)));
  return { streets: strips, lots: lots.transferToImageBitmap(), aerial: photo.canvas.transferToImageBitmap() };
}

let pending,
  busy = false;
self.onmessage = async (e) => {
  pending = e.data;
  if (busy) return;
  busy = true;
  while (pending) {
    const task = pending;
    pending = null;
    try {
      await neighbourhood(task);
    } catch (error) {
      postMessage({ error: error.message, id: task.id });
    }
  }
  busy = false;
};
