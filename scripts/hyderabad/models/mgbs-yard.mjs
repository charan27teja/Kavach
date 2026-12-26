// Yards of the Mahatma Gandhi Bus Station: railed garden with yellow and black kerbs before the name front, the two long sheds of
// the parcel office, small huts of the court and the railing on the river side. In the grid of the station, metres from its
// point; +v is the front. The sheds follow the mapped outlines, the blue-roofed hut a drone picture of 2025; the garden's
// railing and kerb follow a photograph of the front. Estimated: the garden's shape, sheds' walls and heights.
import { Model, PI, blueSheet, boundary, house, iron, kerb, lamp, mat, place, plaster, rect, say, sheet, steel } from "./musi-kit.mjs";
const m = new Model("mgbs-yard"), TURN = -2.2742, { G, up } = place("mgbs", TURN);
const stone = mat(0x8f8577, "masonry", 0.5), cream = plaster(0xdccbaa, 0.45), red = plaster(0x94503f, 0.5), dark = mat(0x2a2d31, "smooth", 0, 0.4), board = mat(0x1f5fa8, "smooth", 0, 0.45), ink = mat(0xf5f4ef, "smooth", 0, 0.5);
const at = (x, z, turn, fn) => { const [u, v] = G([x, z]); m.at(u, up(u, v), v, turn - TURN, fn); };
// Garden before the name front: earth beds behind a low railing, kerb stones painted yellow and black.
const bed = [[-117, -88], [-101, -103], [-88, -109], [-66, -119], [-57, -113], [-58, -106], [-78, -79], [-86, -70], [-93, -70]].map(G), y = up(...bed[0]);
m.at(0, y, 0, 0, () => kerb(m, [...bed, bed[0]], undefined, undefined, 1.1, 0.3, 0.34));
const inner = bed.map(([u, v]) => { const cu = bed.reduce((s, p) => s + p[0], 0) / bed.length, cv = bed.reduce((s, p) => s + p[1], 0) / bed.length; return [cu + (u - cu) * 0.94, cv + (v - cv) * 0.94]; });
boundary(m, up, [...inner, inner[0]], { wall: 0.25, thick: 0.25, stone, rail: 0.95, gap: 0.3, bars: iron, post: 4, size: 0.2, tall: 1.25 });
// Parcel sheds and huts on the front side, by their mapped outlines.
const shed = (x, z, t, w, d, h, wall, cover) => at(x, z, t, () => { house(m, rect(0, 0, w, d), 1, { storey: h, wall, parapet: 0.1, seed: x, tanks: false, foot: 1.2, bay: 4.4 }); m.box(w + 1.2, 0.14, d + 1.2, 0, h + 0.5, 0, cover); });
shed(-113, -43.4, -0.74, 43, 13, 4, cream, sheet); shed(-101, -56.6, -0.73, 46, 6, 4.4, cream, blueSheet); shed(-150, -5.6, -0.7, 10, 5, 3, cream, sheet); shed(-184, 60.6, 0.42, 15, 9, 3.6, cream, sheet);
shed(-47.4, -5.2, 0.35, 14, 8.6, 4.2, red, blueSheet);
// Railing on the verge between the bus yard and the river road.
for (const l of [[[113, -101.6], [154, -56.6], [158, -47.4], [148, -19.4], [131.6, 11], [101, 39]], [[64.4, 70], [53, 90.4], [23, 121.6], [-4, 146], [-11, 151.8], [-56, 142.4], [-110, 140.4], [-178, 101.4]]]) boundary(m, up, l.map(G), { wall: 0.5, thick: 0.35, stone, rail: 1.1, gap: 0.24, bars: steel, post: 5, size: 0.35, tall: 1.75 });
// Board over the western entrance for buses.
at(-186.5, 47, 1.2, () => { for (const s of [-1, 1]) m.box(0.45, 6.4, 0.45, s * 6.4, -0.5, 0, steel); m.box(13.4, 1.5, 0.3, 0, 5, 0, board); for (const t of [0, PI]) m.at(0, 0, 0, t, () => say(m, "MAHATMA GANDHI BUS STATION", 0.42, 0, 5.5, 0.16, ink, 0.17)); });
for (const [x, z] of [[-60, -98], [-88, -92], [-104, -82], [-140, -36], [-168, 20]]) { const [u, v] = G([x, z]); lamp(m, u, up(u, v), v, 6, 2, 0.6, dark); }
await m.finish({ edge: 5, reach: 6, rays: 22, ground: null });
