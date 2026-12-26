// Where nobody calls although many homes stand in the water. The network may be down there, or the people cannot call.
// Pure arithmetic, without a map or a page, so it can be tested on its own.
const N = 2 ** 17;
export const blockOf = ({ lat, lng }) => [Math.floor(((lng + 180) / 360) * N), Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N)];
export const corner = (x, y) => ({ lng: (x / N) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * 180) / Math.PI });
export const middle = (x, y) => corner(x + 0.5, y + 0.5);
/** Buildings of a block that stand in the water at this river level. */
export function wet([, , ...n], step, level) {
  const at = level / step, i = Math.floor(at), of = (k) => (k > 0 ? n[Math.min(n.length, k) - 1] : 0);
  return at <= 0 ? 0 : of(i) + (of(i + 1) - of(i)) * (at - i);
}
/** The chance of so few calls, if this area called as often as the rest of the flooded city. */
export function chance(calls, expected) {
  let term = Math.exp(-expected), sum = term;
  for (let k = 1; k <= calls; k++) sum += term *= expected / k;
  return Math.min(1, sum);
}
const CALLS = 8, RARE = 0.01, HOMES = 40;
/**
 * The silent areas at a river level, the largest first. `reports` are the points of every call, joined or not.
 * A block is judged together with its eight neighbours, because a phone's position is only roughly right.
 * Nothing is said before there are enough calls to know how often people call at all.
 */
export function silent({ step, blocks }, level, reports) {
  const homes = new Map(), calls = new Map(), key = (x, y) => x + ":" + y;
  for (const b of blocks) { const n = wet(b, step, level); if (n >= 1) homes.set(key(b[0], b[1]), { x: b[0], y: b[1], n }); }
  let near = 0, all = 0;
  const around = (x, y, f) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) f(key(x + i, y + j)); };
  for (const p of reports) { const [x, y] = blockOf(p); let hit = false; around(x, y, (k) => (hit ||= homes.has(k))); if (hit) { near++; calls.set(key(x, y), (calls.get(key(x, y)) ?? 0) + 1); } }
  for (const h of homes.values()) all += h.n;
  if (near < CALLS || !all) return [];
  const rate = near / all, quiet = new Map();
  for (const h of homes.values()) {
    let n = 0, c = 0;
    around(h.x, h.y, (k) => { n += homes.get(k)?.n ?? 0; c += calls.get(k) ?? 0; });
    if (chance(c, n * rate) < RARE && !calls.get(key(h.x, h.y))) quiet.set(key(h.x, h.y), h);
  }
  // Blocks that touch are one area.
  const areas = [];
  while (quiet.size) {
    const [first] = quiet.values(), area = [], next = [first];
    quiet.delete(key(first.x, first.y));
    while (next.length) { const h = next.pop(); area.push(h); around(h.x, h.y, (k) => { const o = quiet.get(k); if (o) { quiet.delete(k); next.push(o); } }); }
    const n = area.reduce((s, h) => s + h.n, 0), got = area.reduce((s, h) => s + (calls.get(key(h.x, h.y)) ?? 0), 0);
    if (n < HOMES) continue;
    const heart = area.reduce((a, b) => (b.n > a.n ? b : a));
    areas.push({ id: area.map((h) => key(h.x, h.y)).sort()[0], homes: Math.round(n), expected: n * rate, calls: got, blocks: area.map((h) => [h.x, h.y]), point: middle(heart.x, heart.y) });
  }
  return areas.sort((a, b) => b.homes - a.homes);
}
