// Finds a way along the streets the map has loaded. Practice crews follow it, so they never cross a building.
// If the streets do not connect, the caller gets null and shows a plain arc instead.
const LAT = 110574;
export const metres = (a, b) => Math.hypot((a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180), (a.lat - b.lat) * LAT);

export function route(lines, from, to) {
  const lng = 111320 * Math.cos((from.lat * Math.PI) / 180), room = 700, CELL = 13;
  const min = { x: Math.min(from.lng, to.lng) * lng - room, y: Math.min(from.lat, to.lat) * LAT - room }, max = { x: Math.max(from.lng, to.lng) * lng + room, y: Math.max(from.lat, to.lat) * LAT + room };
  const nodes = new Map(), key = (x, y) => Math.round(x / CELL) + "/" + Math.round(y / CELL);
  const at = (x, y) => { const k = key(x, y); let n = nodes.get(k); if (!n) nodes.set(k, (n = { x, y, next: new Map() })); return n; };
  const join = (a, b) => { if (a === b) return; const d = Math.hypot(a.x - b.x, a.y - b.y); a.next.set(b, d); b.next.set(a, d); };
  for (const line of lines) {
    let was = null;
    for (const [lo, la] of line) {
      const x = lo * lng, y = la * LAT;
      if (x < min.x || x > max.x || y < min.y || y > max.y) { was = null; continue; }
      // Streets that cross or were cut between map tiles meet because every line passes through the same small cells.
      if (was) { const n = Math.ceil(Math.hypot(x - was.x, y - was.y) / CELL); let a = at(was.x, was.y); for (let i = 1; i <= n; i++) { const b = at(was.x + ((x - was.x) * i) / n, was.y + ((y - was.y) * i) / n); join(a, b); a = b; } }
      was = { x, y };
    }
  }
  const near = (p) => { let best = null, far = 260; for (const n of nodes.values()) { const d = Math.hypot(n.x - p.lng * lng, n.y - p.lat * LAT); if (d < far && n.next.size) { far = d; best = n; } } return best; };
  const a = near(from), b = near(to);
  if (!a || !b || a === b) return null;
  // Shortest way with a binary heap, guided by the distance that is left.
  const heap = [[0, a]], cost = new Map([[a, 0]]), back = new Map(), left = (n) => Math.hypot(n.x - b.x, n.y - b.y);
  const up = (i) => { while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top[1]; };
  const shut = new Set();
  while (heap.length) {
    const n = pop();
    if (n === b) break;
    if (shut.has(n)) continue;
    shut.add(n);
    for (const [m, d] of n.next) { const c = cost.get(n) + d; if (c < (cost.get(m) ?? Infinity)) { cost.set(m, c); back.set(m, n); heap.push([c + left(m), m]); up(heap.length - 1); } }
  }
  if (!back.has(b)) return null;
  const path = [];
  for (let n = b; n; n = back.get(n)) path.push(n);
  path.reverse();
  return [from, ...thin(path, 8).map((n) => ({ lat: n.y / LAT, lng: n.x / lng })), to];
}
/** Drops points that lie on a straight stretch. */
function thin(path, off) {
  if (path.length < 3) return path;
  const a = path[0], b = path.at(-1), len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let far = 0, at = 0;
  for (let i = 1; i < path.length - 1; i++) { const d = Math.abs((b.x - a.x) * (a.y - path[i].y) - (a.x - path[i].x) * (b.y - a.y)) / len; if (d > far) { far = d; at = i; } }
  return far < off ? [a, b] : [...thin(path.slice(0, at + 1), off).slice(0, -1), ...thin(path.slice(at), off)];
}
/** The point `m` metres along a path, and what is left of the path from there. */
export function along(path, m) {
  for (let i = 1, gone = 0; i < path.length; i++) {
    const d = metres(path[i - 1], path[i]);
    if (gone + d >= m) { const k = d ? (m - gone) / d : 0, p = { lat: path[i - 1].lat + (path[i].lat - path[i - 1].lat) * k, lng: path[i - 1].lng + (path[i].lng - path[i - 1].lng) * k }; return { point: p, rest: [p, ...path.slice(i)] }; }
    gone += d;
  }
  return { point: path.at(-1), rest: [path.at(-1)] };
}
export const length = (path) => path.reduce((n, p, i) => n + (i ? metres(path[i - 1], p) : 0), 0);
