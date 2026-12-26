// Contour bands, as weather offices and earthquake services draw them: everything inside a ring reaches at least that strength.
// All of them are estimates of this desk. Zones that a public service has published are drawn as they are, in city-maps.js.
const RAD = Math.PI / 180, KM = 111.2;

/** Wind classes of the India Meteorological Department, in km/h. */
export const WIND = [{ from: 50, name: "Strong wind", color: "#f1cf3a" }, { from: 62, name: "Cyclonic storm", color: "#f29a2e" }, { from: 89, name: "Severe storm", color: "#e2502c" }, { from: 118, name: "Very severe storm", color: "#a5123c" }];
/** Shaking classes and colours of the USGS ShakeMap, in thousandths of g. */
export const SHAKING = [{ from: 14, name: "Light", color: "#6fcfdd" }, { from: 39, name: "Moderate", color: "#79d481" }, { from: 92, name: "Strong", color: "#f2dc35" }, { from: 180, name: "Very strong", color: "#f39a1f" }];
/** Rain classes of the India Meteorological Department, in mm over 24 hours. */
export const RAIN = [{ from: 2.5, name: "Light rain", color: "#8cc8f5" }, { from: 15.6, name: "Moderate rain", color: "#2f7fc9" }, { from: 64.5, name: "Heavy rain", color: "#f0b429" }, { from: 115.6, name: "Very heavy rain", color: "#e8590c" }, { from: 204.5, name: "Extremely heavy rain", color: "#b3123a" }];
export const SLOPE = [{ from: 2, name: "Slow", color: "#f1cf3a" }, { from: 4, name: "Watch", color: "#f29a2e" }, { from: 8, name: "Alert", color: "#e2502c" }, { from: 12, name: "Fast", color: "#a5123c" }];
export const DEPTH = [{ from: 0.1, name: "Up to 1 m", color: "#8fd0f2" }, { from: 1, name: "1 to 2 m", color: "#3f9fdb" }, { from: 2, name: "2 to 4 m", color: "#1f6fb8" }, { from: 4, name: "Over 4 m", color: "#123f86" }];
/** The class a value belongs to, or null below the first one. */
export const classOf = (scale, value) => scale.findLast((c) => value >= c.from) ?? null;

export function distance(a, b) {
  return Math.hypot((a.lng - b.lng) * Math.cos((a.lat + b.lat) / 2 * RAD), a.lat - b.lat) * KM;
}
/** Values over a box, row by row from the south-west corner. */
export function sample({ west, south, east, north }, cols, rows, value) {
  const dx = (east - west) / (cols - 1), dy = (north - south) / (rows - 1), at = new Float64Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) at[j * cols + i] = value({ lng: west + i * dx, lat: south + j * dy }, j * cols + i);
  return { west, south, dx, dy, cols, rows, at };
}

const turn = (ring) => ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0) / 2;
function holds(ring, [lng, lat]) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i], [u, v] = ring[j];
    if ((y > lat) !== (v > lat) && lng < (u - x) * (lat - y) / (v - y) + x) odd = !odd;
  }
  return odd;
}
/** Cuts every corner once, so that a line over a coarse grid looks like a line. */
const soften = (ring) => ring.length < 8 ? ring : ring.flatMap(([x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return [[x * 0.75 + u * 0.25, y * 0.75 + v * 0.25], [x * 0.25 + u * 0.75, y * 0.25 + v * 0.75]]; });
/** Polygons around everything at or above `level`. Each is its outer ring and then its holes, open rings of [lng, lat]. */
export function contour(grid, level) {
  const { west, south, dx, dy, cols, rows, at } = grid, wide = cols + 2;
  const get = (i, j) => i < 0 || j < 0 || i >= cols || j >= rows ? -1e9 : at[j * cols + i];
  // Every edge between two corners has one number: even ones run east, odd ones run north.
  const flat = (i, j) => ((j + 1) * wide + i + 1) * 2, tall = (i, j) => flat(i, j) + 1, next = new Map(), spots = new Map();
  const spot = (edge, i, j, u, v) => { if (!spots.has(edge)) { const a = get(i, j), t = (level - a) / (get(u, v) - a); spots.set(edge, [west + (i + (u - i) * t) * dx, south + (j + (v - j) * t) * dy]); } };
  for (let j = -1; j < rows; j++) for (let i = -1; i < cols; i++) {
    const a = get(i, j), b = get(i + 1, j), c = get(i + 1, j + 1), d = get(i, j + 1);
    const kind = (a >= level ? 1 : 0) + (b >= level ? 2 : 0) + (c >= level ? 4 : 0) + (d >= level ? 8 : 0);
    if (!kind || kind === 15) continue;
    const S = flat(i, j), E = tall(i + 1, j), N = flat(i, j + 1), W = tall(i, j), full = (a + b + c + d) / 4 >= level;
    if ((a >= level) !== (b >= level)) spot(S, i, j, i + 1, j);
    if ((b >= level) !== (c >= level)) spot(E, i + 1, j, i + 1, j + 1);
    if ((d >= level) !== (c >= level)) spot(N, i, j + 1, i + 1, j + 1);
    if ((a >= level) !== (d >= level)) spot(W, i, j, i, j + 1);
    // The higher side is always on the left, so outer rings run against the clock and holes run with it.
    for (const [from, to] of { 1: [[S, W]], 2: [[E, S]], 3: [[E, W]], 4: [[N, E]], 5: full ? [[S, E], [N, W]] : [[S, W], [N, E]], 6: [[N, S]], 7: [[N, W]], 8: [[W, N]], 9: [[S, N]], 10: full ? [[E, N], [W, S]] : [[E, S], [W, N]], 11: [[E, N]], 12: [[W, E]], 13: [[S, E]], 14: [[W, S]] }[kind]) next.set(from, to);
  }
  const outer = [], holes = [];
  while (next.size) {
    const ring = [];
    for (let edge = next.keys().next().value; next.has(edge);) { ring.push(spots.get(edge)); const to = next.get(edge); next.delete(edge); edge = to; }
    if (ring.length < 4) continue;
    (turn(ring) > 0 ? outer : holes).push(ring);
  }
  const shapes = outer.sort((a, b) => turn(a) - turn(b)).map((ring) => [ring]);
  for (const hole of holes) shapes.find(([ring]) => holds(ring, hole[0]))?.push(hole);
  return shapes.map((rings) => rings.map((ring) => soften(soften(ring))));
}
/** One entry for each class that occurs: its name, colour and polygons. */
/** Spots smaller than `least` squares of the grid are left out. */
export const bands = (grid, scale, least = 0) => { const top = grid.at.reduce((a, b) => Math.max(a, b), -Infinity); return scale.filter((c) => top >= c.from).map((c) => ({ ...c, shapes: contour(grid, c.from).filter(([ring]) => turn(ring) >= least * grid.dx * grid.dy).map(([ring, ...holes]) => [ring, ...holes.filter((r) => -turn(r) >= least * grid.dx * grid.dy)]) })).filter((b) => b.shapes.length); };

// ---------- A storm on its way ----------
const CORE = 55; // the wind keeps most of its strength up to about this many km from the centre
/**
 * How strong the wind gets anywhere while a storm passes. `path` has close positions with the strongest wind at each.
 * North of the equator the right-hand side of the track is the stronger one.
 */
export function stormWind(path) {
  const steps = path.map((p, i) => {
    const q = path[i + 1] ?? p, o = path[i + 1] ? p : path[i - 1] ?? p, k = Math.cos(p.lat * RAD), x = (q.lng - o.lng) * k, y = q.lat - o.lat, long = Math.hypot(x, y) || 1;
    return { lng: p.lng, lat: p.lat, wind: p.wind, k, x: x / long, y: y / long };
  });
  return ({ lng, lat }) => {
    let best = 0;
    for (const s of steps) {
      const x = (lng - s.lng) * s.k * KM, y = (lat - s.lat) * KM, r = Math.hypot(x, y);
      if (r > 900 || s.wind <= best / 1.1) continue;
      const v = s.wind * (1 + (r / CORE) ** 2) ** -0.36 * (1 + 0.1 * (x * s.y - y * s.x) / (r + CORE));
      if (v > best) best = v;
    }
    return best;
  };
}
/** How strong a test storm is at each step. It grows over the sea and loses strength over land, down to `gust` at the city. */
export function strength(share, landfall, gust) {
  const peak = Math.min(260, gust * (1 + 0.7 * Math.min(1, (1 - landfall) / 0.3)));
  if (share >= landfall) return landfall >= 1 ? gust : peak * (gust / peak) ** ((share - landfall) / (1 - landfall));
  const start = Math.min(peak, 45);
  return start + (peak - start) * Math.sin(share / landfall * Math.PI / 2);
}

// ---------- Shaking ----------
/** Shaking around an epicentre when the desk's own reading at `from` is `value`. */
export function shaking(centre, from, value, depthKm = 12) {
  const reach = (p) => Math.hypot(distance(centre, p), depthKm) ** -1.3, unit = value / reach(from);
  return (p) => unit * reach(p);
}

// ---------- Rain between the places that are measured ----------
/** Near places count most. Null when nothing is close enough to say anything. */
export function between(points, reachKm = 330) {
  return (p) => {
    let sum = 0, weight = 0, nearest = Infinity;
    for (const q of points) { const km = Math.max(8, distance(p, q)), w = km ** -2.4; nearest = Math.min(nearest, km); sum += w * q.value; weight += w; }
    return nearest > reachKm ? 0 : sum / weight * Math.min(1, (reachKm - nearest) / 90);
  };
}

// ---------- Inside a city ----------
const clamp = (low, x, high) => Math.min(high, Math.max(low, x));
/** What the ground does to it. High ground catches more wind, low ground by the rivers shakes more, and only steep ground slides. */
const grounds = {
  cyclone: (steep, rise) => 1 + clamp(-0.08, rise / 220, 0.2),
  bhu: (steep, rise) => 1 - clamp(-0.28, rise / 75, 0.18),
  landslide: (steep) => clamp(0, steep / 80, 1),
};
/** The strength in every square kilometre. `ground` comes from scripts/hyderabad/mesh.py. */
export function cityGrid(key, ground, value) {
  const { west, south, step, cols, rows, steep, rise } = ground, box = { west, south, east: west + step * (cols - 1), north: south + step * (rows - 1) };
  const soft = (list, k) => { const i = k % cols, j = (k - i) / cols; let sum = 0, n = 0; for (let v = Math.max(0, j - 1); v <= Math.min(rows - 1, j + 1); v++) for (let u = Math.max(0, i - 1); u <= Math.min(cols - 1, i + 1); u++) { const w = u === i && v === j ? 3 : 1; sum += list[v * cols + u] * w; n += w; } return sum / n; };
  return sample(box, cols, rows, (p, k) => value(p) * grounds[key](soft(steep, k), soft(rise, k)));
}
/** Thin lines between the classes, as on a contour map. They have no fill and no name. */
export const lines = (grid, scale, levels) => levels.map((from) => ({ from, color: (classOf(scale, from) ?? scale[0]).color, shapes: contour(grid, from) })).filter((b) => b.shapes.length);
/** Steep ground as smooth hills: the steepest reaches `value`, and it fades out at the edge of the mapped ground. */
export function slopeGrid(ground, value) {
  const { west, south, step, cols, rows } = ground;
  let list = ground.steep;
  for (let n = 0; n < 4; n++) list = list.map((_, k) => { const i = k % cols, j = (k - i) / cols; let sum = 0, all = 0; for (let v = Math.max(0, j - 1); v <= Math.min(rows - 1, j + 1); v++) for (let u = Math.max(0, i - 1); u <= Math.min(cols - 1, i + 1); u++) { sum += list[v * cols + u]; all++; } return sum / all; });
  const top = [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.992)];
  return sample({ west, south, east: west + step * (cols - 1), north: south + step * (rows - 1) }, cols, rows, (_, k) => { const i = k % cols, j = (k - i) / cols, edge = Math.min(i, j, cols - 1 - i, rows - 1 - j); return value * Math.min(1, list[k] / top) * Math.min(1, edge / 3); });
}
/** The value of a grid at one place, or null outside it. */
export function valueAt(grid, { lng, lat }) {
  const x = (lng - grid.west) / grid.dx, y = (lat - grid.south) / grid.dy, i = Math.floor(x), j = Math.floor(y);
  if (i < 0 || j < 0 || i >= grid.cols - 1 || j >= grid.rows - 1) return null;
  const at = (u, v) => grid.at[v * grid.cols + u], a = x - i, b = y - j;
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}
/** The hardest hit places first, and never two that are neighbours. */
export function hardest(places, scale, { apart = 0, most = 6 } = {}) {
  const chosen = [];
  for (const p of places.filter((p) => p.value !== null && classOf(scale, p.value)).sort((a, b) => b.value - a.value)) {
    if (chosen.length === most) break;
    if (chosen.every((q) => distance(p.point, q.point) >= apart)) chosen.push({ ...p, ...classOf(scale, p.value), name: p.name });
  }
  return chosen;
}
