// Telangana Legislative Assembly. Front block: the Town Hall of 1905-13, restored for the Legislative Council in March 2026.
// Behind it stands the assembly building of 1985, built "in the style of the old one". Front faces north-east (+Z here).
// Plan from OpenStreetMap: front 65 x 31 m, rear 75 x 47 m with a rounded end. Heights and bays of the front were measured from a level
// photograph of the whole front, scaled to that plan. No photograph shows the 1985 building from behind, so its walls stay plain.
import { Model, PI, arch, cos, dark, dome, hypot, mat, max, min, sd, sin } from "./kit.mjs";
import { finial } from "./deccan.mjs";
const white = mat(0xefeae0, "plaster", 0.06), trim = mat(0xf3efe6, "smooth", 0.05, 0.75), roof = mat(0xb9b4a9, "concrete", 0.6), granite = mat(0x8f8b85, "ashlar", 0.5), pane = mat(0x3c4a52, "smooth", 0, 0.2, 0.2), gilt = mat(0xb98a35, "smooth", 0, 0.35, 0.8), bronze = mat(0x4d443b, "smooth", 0.2, 0.5, 0.3), red = mat(0x6d2f28, "marble", 0.2), floor = mat(0xcfc8ba, "paving", 0.5);
const m = new Model("assembly"), MID = 6.9, EAVE = 12.45, C = -0.3;
/** Turned urn on a post. */
const pin = (x, y, z, h = 1.5, w = 0.42) => { m.box(w, h * 0.5, w, x, y, z, trim); m.turn([[0.22, 0], [0.12, 0.14], [0.31, 0.38], [0.16, 0.62], [0.06, 0.74], [0.01, 1]].map(([r, t]) => [r * w * 2.2, t * h * 0.62]), trim, { seg: 7, x, y: y + h * 0.5, z }); };
/** Balustrade along X with urns. */
const rail = (l, x, y, z, h = 1.15, step = 2.6, urns = true) => {
  m.box(l, h * 0.14, 0.3, x, y + h * 0.84, z, trim).box(l, h * 0.16, 0.28, x, y, z, trim);
  const n = max(1, Math.round(l / 0.5)), k = max(1, Math.round(l / step)); m.row(n, l / n, (u) => m.cyl(0.1, 0.055, h * 0.7, x + u, y + h * 0.15, z, trim, 4, true));
  for (let i = 0; i <= k; i++) urns ? pin(x - l / 2 + (i * l) / k, y, z, h * 1.75) : m.box(0.34, h * 1.05, 0.34, x - l / 2 + (i * l) / k, y, z, trim);
};
/** Bracketed ledge along X, its top at y. */
const ledge = (l, x, y, z, out = 0.8, step = 1.4) => { m.box(l + out * 2, 0.16, out, x, y - 0.16, z + out / 2, trim).box(l + out, 0.14, out * 0.75, x, y - 0.3, z + out * 0.36, trim).box(l, 0.14, 0.1, x, y - 1.02, z, trim); m.corbels(l, step, 0.62, out * 0.8, x, y - 0.92, z, trim, 0.2); };
/** Bracketed ledge and parapet round a square. */
const crown = (w, y, out, p = 1) => { m.cornice(w, w, [[0, -0.95], [0.12, -0.9], [0.12, -0.8], [0.02, -0.76], [0.02, -0.36], [out * 0.7, -0.3], [out * 0.72, -0.18], [out, -0.16], [out, 0], [0, 0.03]], trim, 0, y, 0); m.ring(4, () => { m.corbels(w * 0.94, 0.8, 0.5, out * 0.8, 0, y - 0.82, w / 2, trim, 0.17); const n = max(3, Math.round(w / 0.42)), l = w - 0.1; m.box(l, p * 0.18, 0.2, 0, y, w / 2 - 0.12, trim).box(l, p * 0.16, 0.26, 0, y + p * 0.84, w / 2 - 0.12, trim); m.row(n, l / n, (u) => m.box(0.13, p * 0.7, 0.12, u, y + p * 0.16, w / 2 - 0.12, trim)); m.at(w / 2 - 0.12, 0, w / 2 - 0.12, 0, () => pin(0, y, 0, p * 1.9, min(0.42, w * 0.13))); }); };
/** White dome on a petal ring, lotus cap, gilded spike. Tip is the height of the spike. */
const cupola = (R, y, h, tip) => {
  const k = max(16, Math.round(R * 14)); m.cyl(R * 1.02, R * 1.02, h * 0.16, 0, y, 0, white, 24);
  m.turn([[R * 1.0, 0], [R * 1.09, 0.05 * h], [R * 1.1, 0.12 * h], [R * 1.02, 0.18 * h]], trim, { flutes: k, depth: 0.05, y: y + h * 0.06 });
  m.turn(dome(R, h * 0.8, 1.05, 14), white, { seg: 32, y: y + h * 0.14 });
  m.turn([[R * 0.56, h * 0.76], [R * 0.6, h * 0.79], [R * 0.42, h * 0.87], [R * 0.24, h * 0.94], [R * 0.13, h * 1.02], [0.02, h * 1.05]], trim, { flutes: 10, depth: 0.12, y });
  finial(m, 0, y + h, 0, tip, gilt);
};
const cusp = (w, y0, spring, rise) => arch(w, spring, rise, "cusped", 8).map(([a, b]) => [a, b + y0]);
/** Domed belvedere, square on plan, one cusped opening each side. */
const belvedere = (w, y0, y1, R, h, tip, o = 0.42) => {
  const H = y1 - y0, a = w * o, s = 0.32;
  m.ring(4, () => { m.panel([[-w / 2, y0], [w / 2, y0], [w / 2, y1], [-w / 2, y1]], [cusp(a, y0 + H * 0.06, H * 0.42, a * 0.55)], s, 0, 0, w / 2 - s, white); m.ribbon(cusp(a * 1.2, y0 + H * 0.06, H * 0.43, a * 0.62), 0.07, 0.07, 0, 0, w / 2, trim); if (w > 2.4) rail(a, 0, y0 + H * 0.06, w / 2 - 0.16, H * 0.17, 9, false); });
  m.box(w - 0.1, 0.1, w - 0.1, 0, y0, 0, roof).box(w - 0.1, 0.12, w - 0.1, 0, y1 - 0.14, 0, white).box(w - 0.2, 0.1, w - 0.2, 0, y1 + 0.02, 0, roof);
  crown(w, y1, w * 0.14 + 0.16, w > 2.4 ? 1 : 0.55); m.at(0, 0, 0, 0, () => cupola(R, y1 + (w > 2.4 ? 0.75 : 0.3), h, tip));
};
/** Small solid domed kiosk on a parapet corner. */
const kiosk = (w, x, y, z, h) => m.at(x, y, z, 0, () => { m.box(w, h * 0.42, w, 0, 0, 0, white); m.ring(4, () => m.panel(cusp(w * 0.4, 0.2, h * 0.14, w * 0.22), [], 0.05, 0, 0, w / 2, dark)); m.cornice(w, w, [[0, -0.2], [0.24, -0.06], [0.24, 0], [0, 0.04]], trim, 0, h * 0.42, 0); m.box(w * 0.9, 0.24, w * 0.9, 0, h * 0.42, 0, white); m.turn(dome(w * 0.47, h * 0.36, 1.07, 9), white, { seg: 18, y: h * 0.42 + 0.22 }); finial(m, 0, h * 0.8 + 0.2, 0, h * 0.24, gilt); });
/** Triple-light window under a round fanlight and a scalloped hood. y is the sill. */
const holeOf = (x, y, w, h) => { const r = w * 0.3; return [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], ...Array.from({ length: 9 }, (_, i) => [x + r * cos((i * PI) / 8), y + h + 0.22 + r * 1.15 * sin((i * PI) / 8)]), [x - w / 2, y + h]]; };
const lights = (x, y, w, h, lean) => {
  m.box(w, h + 1.1, 0.05, x, y, -0.34, pane); for (const u of lean ? [-w / 6, w / 6] : [-w / 2 + 0.05, -w / 6, w / 6, w / 2 - 0.05]) m.box(0.1, h, 0.1, x + u, y, -0.28, trim); for (const v of lean ? [h * 0.5, h] : [0, h * 0.35, h * 0.68, h]) m.box(w, 0.08, 0.09, x, y + v, -0.28, trim); m.box(0.06, w * 0.3, 0.08, x, y + h, -0.28, trim);
  m.ribbon(Array.from({ length: 9 }, (_, i) => { const a = PI - (i * PI) / 8, r = w * 0.5 * (i % 2 ? 1.03 : 0.95); return [x + r * cos(a), y + h + 0.1 + r * 0.98 * sin(a)]; }), 0.1, 0.08, 0, 0, 0, trim); m.box(w + 0.3, 0.14, 0.2, x, y - 0.14, 0.06, trim);
};
/** Shuttered window under a domed canopy on brackets. */
const hood = (x, y, w, h) => { m.box(w, h, 0.05, x, y, 0, pane).box(w + 0.3, 0.14, 0.3, x, y - 0.14, 0.15, trim).box(0.12, h, 0.12, x - w / 2, y, 0.05, trim).box(0.12, h, 0.12, x + w / 2, y, 0.05, trim).box(0.08, h, 0.08, x, y, 0.05, trim).box(w, 0.08, 0.08, x, y + h * 0.66, 0.05, trim).box(w + 0.9, 0.12, 0.75, x, y + h + 0.2, 0.36, trim); m.row(2, w + 0.3, (u) => m.corbels(0.2, 0.2, 0.5, 0.6, x + u, y + h - 0.3, 0, trim, 0.14)); m.at(x, y + h + 0.32, 0.1, 0, () => m.turn(dome(w * 0.42, 0.62, 1.05, 6), white, { seg: 14 }), [1, 1, 0.7]); };
/** Plain two-storey wall along X, outer face at z = 0. ops: [x, "window" | "hood" | "loggia"]. */
const wall = (l, ops, { eave = true, base = 1.1, mid = MID, top = EAVE, parapet = true, lean = false } = {}) => {
  const low = [], high = [], f = (mid - base) / 5.8, g = (top - mid) / 5.55;
  for (const [x, k] of ops) { if (k === "window") { low.push(holeOf(x, base + 0.8 * f, 1.65, 1.8 * f)); high.push(holeOf(x, mid + 1 * g, 1.65, 1.7 * g)); } if (k === "loggia") { low.push(cusp(1.7, base + 0.1, 2.5, 0.95).map(([a, b]) => [a + x, b])); high.push(cusp(1.7, mid + 0.15, 2.5, 0.95).map(([a, b]) => [a + x, b])); } }
  m.panel([[-l / 2, 0], [l / 2, 0], [l / 2, mid], [-l / 2, mid]], low, 0.45, 0, 0, -0.45, white).panel([[-l / 2, mid], [l / 2, mid], [l / 2, top], [-l / 2, top]], high, 0.45, 0, 0, -0.45, white);
  m.box(l + 0.1, base - 0.16, 0.16, 0, 0, 0.02, granite).box(l + 0.2, 0.16, 0.3, 0, base - 0.16, 0.05, trim);
  for (const [x, k] of ops) {
    if (k === "window") { lights(x, base + 0.8 * f, 1.65, 1.8 * f, lean); lights(x, mid + 1 * g, 1.65, 1.7 * g, lean); }
    if (k === "hood") { hood(x, base + 1 * f, 1.15, 2 * f); hood(x, mid + 1.2 * g, 1.15, 2 * g); }
    if (k === "loggia") for (const y of [base, mid]) { m.box(3.4, 4.6, 0.1, x, y, -2.2, white).box(1.3, 2.9, 0.06, x, y + 0.1, -2.14, dark); m.ribbon(cusp(1.95, y + 0.12, 2.5, 1.08).map(([a, b]) => [a + x, b]), 0.1, 0.09, 0, 0, 0, trim); rail(1.6, x, y + 0.12, -0.2, 0.95, 9, false); for (const s of [-1, 1]) m.cyl(0.13, 0.11, 2.7, x + s * 1.35, y + 0.4, 0.12, trim, 8).box(0.4, 0.3, 0.4, x + s * 1.35, y + 0.1, 0.12, trim).box(0.36, 0.24, 0.36, x + s * 1.35, y + 3.1, 0.12, trim); }
  }
  if (eave) { ledge(l, 0, mid, 0, 0.45); ledge(l, 0, top, 0, 0.8); } if (parapet) rail(l, 0, top, 0.1);
};
const face = (x, z, turn, fn) => m.at(x, 0, z, turn, fn);

// The Town Hall.
const F = 52.4, B = 22.2, W = 29.9;
m.at(C, 0, 0, 0, () => {
  m.box(2 * W - 1, 0.3, F - B - 1, 0, EAVE - 0.3, (F + B) / 2, roof);
  for (const s of [-1, 1]) {
    face(s * 12.55, F, 0, () => wall(12.9, [-2, -1, 0, 1, 2].map((i) => [i * 2.45, "window"])));
    m.box(0.8, EAVE, 0.4, s * 19.3, 0, F - 1.1, white);
    face(s * 22.1, F + 0.6, 0, () => wall(4.8, [[0, "loggia"]])); m.box(0.4, EAVE, 1.7, s * 19.9, 0, F - 0.25, white);
    // Corner towers, front and back.
    for (const [z, d] of [[F + 1.2 - 2.5, 0], [B - 0.4 + 2.5, PI]]) m.at(s * (W - 2.5), 0, z, 0, () => {
      m.ring(4, (i) => { const seen = i * (PI / 2) === d || (i === 1 && s > 0) || (i === 3 && s < 0); m.at(0, 0, 2.5, 0, () => { if (seen) wall(5, [[0, "hood"]], { eave: false, parapet: false }); else m.box(5, 13, 0.3, 0, 0, -0.15, white); if (seen) ledge(5, 0, MID, 0, 0.45); }); m.box(5, 3.4, 0.45, 0, EAVE, 2.275, white).box(1.1, 0.3, 0.06, 0, 14.2, 2.5, dark); });
      m.cornice(5, 5, [[0, -0.95], [0.12, -0.9], [0.1, -0.4], [0.75, -0.18], [0.78, 0], [0, 0.02]], trim, 0, 15.8, 0); m.ring(4, () => m.corbels(4.8, 0.95, 0.5, 0.6, 0, 14.98, 2.5, trim, 0.19));
      belvedere(4.7, 15.8, 21.1, 1.72, 2.95, 1.75);
    });
    // Side: windows, and a projecting pavilion with a kiosk on each corner.
    const mid = (F + B) / 2 + 0.4;
    face(s * (W - 0.7), mid, s * PI / 2, () => { wall(21, [[-8.2, "window"], [8.2, "window"]]); });
    face(s * (W + 3), mid, s * PI / 2, () => { wall(11.5, [[-3.7, "window"], [0, "loggia"], [3.7, "window"]], { parapet: false }); rail(9, 0, EAVE, 0.1); });
    for (const t of [-1, 1]) { face(s * (W + 1.15), mid + t * 5.75, t > 0 ? 0 : PI, () => { wall(3.7, [], { parapet: false }); rail(2.6, 0, EAVE, 0.1); }); kiosk(1.4, s * (W + 2.3), EAVE, mid + t * 5.05, 3.9); }
    m.box(3.6, 0.3, 11.2, s * (W + 1.1), EAVE - 0.35, mid, roof);
    // Raised roof behind the loggia bay.
    const rx = s * 21.8, rl = 6.6, z0 = B + 4.9, z1 = F - 1.4;
    m.box(rl, 1.95, z1 - z0, rx, EAVE, (z0 + z1) / 2, white); for (const [z, t] of [[z1, 0], [z0, PI]]) face(rx, z, t, () => { ledge(rl, 0, 14.4, 0, 0.5); rail(rl - 1.2, 0, 14.4, 0); for (const u of [-1, 1]) kiosk(0.95, (u * (rl - 0.7)) / 2, 14.4, -0.1, 3); });
    face(s * 18.5, (z0 + z1) / 2, -s * PI / 2, () => rail(z1 - z0 - 1.6, 0, 14.4, 0));
  }
  // Clerestory over the hall.
  m.box(48.6, 3.25, 15.5, 0, EAVE, 37.4, white).box(47.6, 0.12, 14.6, 0, 15.7, 37.4, roof);
  for (const [z, t] of [[45.15, 0], [29.65, PI]]) face(0, z, t, () => { ledge(48.6, 0, 15.7, 0, 0.6, 1.3); rail(48.6, 0, 15.7, 0, 1.15, 2.7); for (let i = -8; i <= 8; i++) if (t || Math.abs(i) > 2) m.panel(Array.from({ length: 12 }, (_, k) => [i * 2.7 + 0.28 * cos((k * PI) / 6), 14.1 + 0.28 * sin((k * PI) / 6)]), [], 0.05, 0, 0, 0, dark); });
  for (const s of [-1, 1]) face(s * 24.3, 37.4, s * PI / 2, () => { ledge(15.5, 0, 15.7, 0, 0.6, 1.3); rail(15.5, 0, 15.7, 0); });
  // Rear wall towards the building of 1985.
  face(0, B, PI, () => wall(2 * W - 10, [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i * 3.2, "window"])));
  // Centre: two turrets, the tall tower behind them, a domed bay and the porch.
  const T = F + 1.1;
  for (const s of [-1, 1]) {
    face(s * 4.55, T, 0, () => { wall(3.4, [], { parapet: false }); hood(0, MID + 1.3, 0.9, 1.9); }); face(s * 6.25, T - 1.7, s * PI / 2, () => wall(3.4, [], { parapet: false }));
    m.at(s * 4.55, 0, T - 1.7, 0, () => { m.box(3.4, 2, 3.4, 0, EAVE, 0, white); m.cornice(3.4, 3.4, [[0, -0.9], [0.1, -0.86], [0.08, -0.36], [0.5, -0.18], [0.52, 0], [0, 0.02]], trim, 0, 14.4, 0); m.ring(4, () => m.corbels(3.2, 0.8, 0.45, 0.42, 0, 13.6, 1.7, trim, 0.16)); belvedere(3.2, 14.4, 18.7, 1.42, 2.35, 1.35); });
  }
  const Z = T + 1.5; // front of the domed bay
  face(0, Z, 0, () => { m.panel([[-3.75, 0], [3.75, 0], [3.75, EAVE], [-3.75, EAVE]], [[[-1.15, MID + 0.1], [1.15, MID + 0.1], [1.15, MID + 2.9], [-1.15, MID + 2.9]]], 0.45, 0, 0, -0.45, white); m.box(2.3, 2.8, 0.05, 0, MID + 0.1, -0.35, pane).box(1, 2.1, 0.06, 0, MID + 0.1, -0.3, dark).box(2.3, 0.1, 0.12, 0, MID + 2.1, -0.28, trim); m.row(4, 0.76, (u) => m.box(0.09, 2.8, 0.1, u, MID + 0.1, -0.28, trim)); m.ribbon(cusp(3.1, MID + 0.1, 2.7, 1.5), 0.16, 0.1, 0, 0, 0, trim).ribbon(cusp(2.6, MID + 0.1, 2.75, 1.15), 0.08, 0.07, 0, 0, 0, trim); ledge(7.5, 0, EAVE, 0, 0.8, 0.95); rail(7.5, 0, EAVE, 0.1, 1.15, 2.5); });
  for (const s of [-1, 1]) { m.box(0.4, EAVE, 2, s * 3.55, 0, Z - 1.1, white); face(s * 3.75, Z - 0.75, s * PI / 2, () => { ledge(1.5, 0, EAVE, 0, 0.6); }); }
  m.box(7.4, 0.3, 4.4, 0, EAVE - 0.3, Z - 2.2, roof); m.at(0, 0, Z - 2.1, 0, () => { m.cyl(1.75, 1.75, 0.7, 0, EAVE, 0, white, 24); cupola(1.55, EAVE + 0.6, 2.1, 1.1); });
  // Tall tower.
  m.at(0, 0, T - 3.5 - 3.25, 0, () => {
    const w = 6.5; m.box(w, 0.2, w, 0, 22.8, 0, white);
    m.ring(4, () => {
      m.panel([[-w / 2, EAVE], [w / 2, EAVE], [w / 2, 23.1], [-w / 2, 23.1]], [cusp(2.1, 16.4, 2.5, 1.15)], 0.4, 0, 0, w / 2 - 0.4, white); m.ribbon(cusp(2.45, 16.4, 2.5, 1.3), 0.12, 0.1, 0, 0, w / 2, trim); m.box(w * 0.7, 0.1, 0.08, 0, 21, w / 2, trim);
      m.box(3.2, 0.2, 0.9, 0, 16.1, w / 2 + 0.45, trim); m.corbels(2.8, 0.7, 0.6, 0.8, 0, 15.5, w / 2, trim, 0.18); rail(3.1, 0, 16.3, w / 2 + 0.75, 0.95, 9, false); for (const s of [-1, 1]) m.box(0.16, 0.9, 0.9, s * 1.5, 16.3, w / 2 + 0.45, trim);
    });
    m.box(w - 1, 0.1, w - 1, 0, 16.2, 0, white); crown(w, 23.2, 0.95, 1.05);
    const r = 3.0, b = 2 * r * Math.tan(PI / 8);
    m.ring(8, () => { m.panel([[-b / 2, 23.2], [b / 2, 23.2], [b / 2, 28.1], [-b / 2, 28.1]], [cusp(1.15, 24.4, 1.6, 0.75)], 0.35, 0, 0, r - 0.35, white); m.ribbon(cusp(1.4, 24.4, 1.6, 0.86), 0.08, 0.07, 0, 0, r, trim).box(b, 0.12, 0.08, 0, 26.95, r, trim); m.corbels(b * 0.9, 0.8, 0.5, 0.62, 0, 27.3, r, trim, 0.17); const n = 5; m.box(b, 0.18, 0.2, 0, 28.1, r - 0.1, trim).box(b, 0.16, 0.26, 0, 28.98, r - 0.1, trim); m.row(n, b / n, (u) => m.box(0.14, 0.75, 0.12, u, 28.25, r - 0.1, trim)); });
    const e = r / cos(PI / 8); m.at(0, 0, 0, PI / 8, () => m.turn([[e, 27.15], [e + 0.1, 27.2], [e + 0.1, 27.34], [e, 27.4], [e, 27.7], [e + 0.75, 27.92], [e + 0.78, 28.1], [e - 0.2, 28.13], [0.05, 28.2]], trim, { seg: 8 })); m.ring(8, () => pin(0, 28.1, e - 0.12, 1.75, 0.34), PI / 8); m.cyl(2.2, 2.2, 0.1, 0, 24.2, 0, white, 8);
    m.cyl(2.75, 2.75, 1.6, 0, 28.1, 0, white, 28); cupola(2.72, 29.55, 4.75, 2.9);
  });
  // Porch.
  const P = Z + 6.2; for (const s of [-1, 1]) {
    face(s * 3.9, (Z + P) / 2, s * PI / 2, () => { m.panel([[-3.1, 0], [3.1, 0], [3.1, 6.2], [-3.1, 6.2]], [cusp(3.4, 0.05, 3.1, 1.5)], 0.5, 0, 0, -0.5, white); m.ribbon(cusp(3.75, 0.05, 3.1, 1.65), 0.1, 0.08, 0, 0, 0, trim); ledge(6.2, 0, 6.2, 0, 0.6, 1); rail(4.6, 0, 6.2, 0, 0.95, 9, false); });
    kiosk(1.55, s * 3.1, 6.2, P - 0.8, 4.5);
  }
  face(0, P, 0, () => { m.panel([[-3.9, 0], [3.9, 0], [3.9, 6.2], [-3.9, 6.2]], [cusp(4.4, 0.05, 3, 1.75)], 0.6, 0, 0, -0.6, white); m.ribbon(cusp(4.8, 0.05, 3, 1.9), 0.1, 0.08, 0, 0, 0, trim); ledge(7.8, 0, 6.2, 0, 0.6, 1); rail(4.6, 0, 6.2, 0, 0.95, 9, false); });
  m.box(7.6, 0.25, P - Z, 0, 5.9, (Z + P) / 2, white).box(7.6, 0.12, P - Z, 0, 0, (Z + P) / 2, floor); m.box(3, 3.6, 0.1, 0, 1.1, Z + 0.06, mat(0x5a3a26, "smooth", 0.2, 0.5)).steps(4.6, 6, 0.18, 0.32, 0, 0, Z + 0.05, granite); m.box(3.4, 1.1, 0.06, 0, 4.7, Z + 0.03, trim);

  // Mahatma Gandhi in bronze, seated on a stepped plinth in the front garden, 22 ft with its plinth (1998).
  m.at(0, 0, 75.5, 0, () => {
    m.box(7.4, 1.5, 6.4, 0, -1, 0, granite).box(5.4, 1.5, 4.4, 0, 0, 0, red).box(4.4, 1.25, 3.5, 0, 1.2, 0, mat(0x2c2a2a, "marble", 0.1));
    const { egg, limb, join, ball } = sd, f = (x, y, z) => {
      const a = Math.abs(x), k = 0.3;
      let d = egg(x, y, z, 0, 1.75, -0.15, 0.88, 1.2, 0.62); d = join(d, egg(x, y, z, 0, 2.55, -0.12, 1.02, 0.5, 0.52), 0.4); d = join(d, limb(x, y, z, [0, 2.9, -0.05], [0, 3.35, 0.1], 0.3), 0.2);
      d = join(d, egg(x, y, z, 0, 3.8, 0.12, 0.5, 0.64, 0.56), 0.12); d = join(d, egg(a, y, z, 0.52, 3.75, 0.08, 0.09, 0.2, 0.14), 0.06); d = join(d, egg(x, y, z, 0, 3.68, 0.66, 0.1, 0.17, 0.12), 0.08);
      d = join(d, limb(a, y, z, [0.98, 2.5, -0.1], [1.25, 1.45, 0.1], 0.3, 0.25), k); d = join(d, limb(a, y, z, [1.25, 1.45, 0.1], [0.28, 0.98, 0.95], 0.25, 0.2), 0.15);
      d = join(d, limb(a, y, z, [0.5, 0.5, 0], [1.75, 0.45, 0.75], 0.5, 0.4), k); d = join(d, limb(x, y, z, [1.7, 0.42, 0.8], [-0.7, 0.35, 1.25], 0.36, 0.25), k); d = join(d, limb(x, y, z, [-1.7, 0.42, 0.75], [0.7, 0.35, 1.0], 0.36, 0.25), k);
      return max(join(d, egg(x, y, z, 0, 0.5, 0, 1.2, 0.7, 0.8), 0.3), -y);
    };
    m.at(0, 2.45, -0.3, 0, () => m.sculpt(f, [-2.4, -0.1, -1.1], [2.4, 4.6, 1.8], 0.11, bronze), 0.98);
  });
});

// The assembly building of 1985: long sides, a rounded end to the south-west, a taller chamber over that end.
const BASE = 0.7, M2 = 5, E2 = 9.4, opt = { base: BASE, mid: M2, top: E2, parapet: false, lean: true };
const ends = Array.from({ length: 15 }, (_, i) => { const a = PI - (i * PI) / 14; return [0.3 + 23.7 * cos(a), -45 - 22.3 * sin(a)]; });
const ring = [...ends, [24, 14.4], [-23.4, 14.4]];
m.walls(ring, (l) => { const n = max(1, Math.floor(l / 3.55)), s = l / n; wall(l, Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * s, "window"]), opt); rail(l, 0, E2, 0.1, 1, max(3, s), l > 8); });
m.slab(ring, [], E2 - 0.35, 0.3, roof);
const hall = Array.from({ length: 28 }, (_, i) => { const a = (i * 2 * PI) / 28, r = (p) => Math.sign(p) * Math.abs(p) ** 0.72; return [0.3 + 19.5 * r(cos(a)), -44.5 + 18.5 * r(sin(a))]; });
m.walls(hall, (l) => { m.box(l + 0.05, 3.3, 0.4, 0, E2, -0.2, white); ledge(l - 0.3, 0, 12.6, 0, 0.5, 1.3); rail(l, 0, 12.6, -0.05, 0.9, 9, false); });
m.slab(hall, [], 12.3, 0.3, roof);
// Lower link between the two, on its south side. The north side is an open court.
m.box(30, 6.2, 8.4, -8, 0, 18.3, white).box(30, 0.2, 8, -8, 6.15, 18.3, roof);
face(-23.05, 18.3, -PI / 2, () => { ledge(8, 0, 6.2, 0, 0.45); rail(7.8, 0, 6.2, 0, 0.95, 9, false); hood(0, 1.6, 1.4, 2.4); }); face(7.05, 18.3, PI / 2, () => { ledge(8, 0, 6.2, 0, 0.45); rail(7.8, 0, 6.2, 0, 0.95, 9, false); });
m.slab([[7, 14.2], [30, 14.2], [30, 22.4], [7, 22.4]], [], 0, 0.06, floor);
await m.finish({ edge: 3.8, rays: 32 });
