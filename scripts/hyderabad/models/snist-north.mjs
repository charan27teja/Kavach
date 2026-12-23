// Long north-west block of Sreenidhi Institute (SNIST): a frame under construction in the 2019 stills, and in a later still
// a finished block of about four storeys with dark glass between pale floor bands and a sheet roof on its western half.
// Only the south front and roof are visible from afar, so entrances and the rear are plain.
import { Model, curtain, gable, mass, mat, pane, quad, shade, slabs, tree, water, white, win } from "./snist-kit.mjs";
const m = new Model("snist-north"), PI = Math.PI, glass = mat(0x3d5068, "smooth", 0, 0.12, 0.45), band = mat(0xd9d8d2, "stucco", 0.15), sheet = mat(0xa79a90, "smooth", 0.3, 0.5, 0.15), F = 3.7;
m.at(162.7, 0, 142.5, 0, () => {
  mass(m, quad(-205, -158.5, -120.5, -127.5), 4 * F + 1, white, { up: 1 }); gable(m, -204, -157.5, -164, -128.5, 4 * F + 0.2, 2.6, sheet, white, 0.2);
  m.at(-165.5, 0, -127.5, 0, () => { curtain(m, 76, 4 * F - 0.4, { glass, frame: band, floors: 4, bay: 1.9, band: 0.75, bandMat: band, transom: 0.55 }); for (let i = 0; i <= 10; i++) m.box(0.6, 4 * F + 0.6, 0.6, -38 + i * 7.6, -0.6, 0.15, white); m.box(8, 4.2, 0.2, 14, 0, 0.2, shade).box(9, 0.4, 2.6, 14, 4.2, 1.2, white); for (const x of [10, 18]) m.box(0.4, 4.2, 0.4, x, 0, 2.2, white); });
  m.at(-162.7, 0, -158.5, PI, () => { for (let k = 0; k < 4; k++) m.row(17, 4.7, (x) => win(m, x, k * F + 1.1, 2.2, 1.6, { glass: pane, bars: 2 })); });
  for (const s of [-1, 1]) m.at(s < 0 ? -205 : -120.5, 0, -143, (s * PI) / 2, () => { for (let k = 0; k < 4; k++) m.row(5, 5.6, (x) => win(m, x, k * F + 1.1, 2.2, 1.6, { glass: pane, bars: 2 })); m.box(3, 4 * F + 1.8, 0.7, 0, -0.8, 0.2, white); });
  mass(m, quad(-150, -152, -143, -145), 4 * F + 3.4, white, { foot: 4 * F }); mass(m, quad(-131, -140, -125, -133), 4 * F + 3.2, white, { foot: 4 * F }); for (const x of [-139, -136.6, -134.2]) water(m, x, 4 * F, -150); m.box(86, 0.7, 4, -162.7, -0.6, -125.4, slabs);
  for (const [x, z, h, r] of [[-208, -121.5, 8, 3.6], [-112, -128, 8, 4.2], [-113, -143, 7.5, 3.8]]) tree(m, x, z, h, r, -x);
});
await m.finish({ edge: 6, reach: 7 });
