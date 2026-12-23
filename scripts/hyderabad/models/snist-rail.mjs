// Overhead line masts of the four-track Secunderabad to Wadi railway south of Sreenidhi Institute (SNIST). Track positions are
// mapped, and the mast type was seen in a drone video taken beside the line. Spacing of 52 m is typical, not surveyed.
// Left out around the Outer Ring Road bridge. Origin 0, 222 in metres east and south of the campus point.
import { Model, mat } from "./snist-kit.mjs";
import { high, masts } from "./snist-ground.mjs";
const m = new Model("snist-rail"), OZ = 222, base = high(0, OZ), zinc = mat(0xa3a8a8, "smooth", 0.2, 0.45, 0.5), wire = mat(0x4a4642, "smooth", 0, 0.5, 0.4), pot = mat(0x6b4336, "smooth", 0, 0.35), foot = mat(0xb5b0a5, "concrete", 0.4), last = {};
for (const [x, z, s, slope, tracks] of masts) {
  const y = high(x, z) - base, t = -Math.atan(slope), n = tracks.length, own = s < 0 ? tracks.slice(0, Math.ceil(n / 2)) : tracks.slice(Math.ceil(n / 2)).reverse();
  m.box(0.9, 1.3, 0.9, x, y - 0.8, z - OZ, foot, t); for (const [a, b] of [[-0.17, -0.13], [0.17, -0.13], [0.17, 0.13], [-0.17, 0.13]]) m.box(0.09, 8.2, 0.09, x + a, y + 0.4, z - OZ + b, zinc);
  for (let i = 0; i < 9; i++) for (const b of [-0.13, 0.13]) m.rod([x - 0.17, y + 0.6 + i * 0.88, z - OZ + b], [x + 0.17, y + 1.44 + i * 0.88, z - OZ + b], 0.022, zinc, 4);
  // Bracket arms over the two nearer tracks, carrying wire and contact wire.
  own.forEach((track, k) => {
    const d = track - z, rail = y + 0.45, end = z - OZ + d; m.rod([x, rail + 6.9, z - OZ], [x, rail + 6.75, end], 0.045, zinc, 6).rod([x, rail + 5.9 - k * 0.5, z - OZ], [x, rail + 6.7, z - OZ + d * 0.72], 0.045, zinc, 6).rod([x, rail + 5.75, z - OZ + d * 0.3], [x, rail + 5.7, end - s * 0.3], 0.03, zinc, 5); m.box(0.16, 0.16, 0.5, x, rail + 6.8, z - OZ - s * 0.5, pot);
    const key = s + ":" + k, p = [x, rail + 6.8, end], q = [x, rail + 5.6, end], o = last[key]; if (o && x - o.x < 60) { const mid = (a, b, sag) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2]; m.tube([o.p, mid(o.p, p, 0.75), p], 0.028, wire, 4, 6).rod(o.q, q, 0.028, wire, 4); for (let i = 1; i < 6; i++) { const f = i / 6, sag = 4 * 0.75 * f * (1 - f), at = o.q.map((v, j) => v + (q[j] - v) * f); m.rod(at, [at[0], at[1] + 1.2 - sag, at[2]], 0.014, wire, 3); } } last[key] = { x, p, q };
  });
}
await m.finish({ edge: 9, rays: 12, reach: 3 });
