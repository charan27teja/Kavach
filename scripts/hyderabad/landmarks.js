// Stylised, original models. Local coordinates in metres, north along -Z.
// Merge the masonry, railings and ornament into one draw per visible landmark.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

function kit() {
  const parts = [];
  function add(g, c, x, y, z, theta = 0) {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute("uv");
    g.translate(x, y, z).rotateY(theta);
    const rgb = new T.Color(c),
      colors = new Float32Array(g.attributes.position.count * 3);
    for (let j = 0; j < colors.length; j += 3) rgb.toArray(colors, j);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  function finish() {
    const mesh = new T.Mesh(
      mergeGeometries(parts),
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    );
    mesh.frustumCulled = false;
    return mesh;
  }
  const box = (w, h, d, ...rest) => add(new T.BoxGeometry(w, h, d), ...rest);
  const column = (r, t, h, ...rest) => add(new T.CylinderGeometry(t, r, h, 24), ...rest);
  const ball = (w, h, d, ...rest) => add(new T.SphereGeometry(1, 20, 14).scale(w, h, d), ...rest);
  function rod(a, b, width, c, theta = 0) {
    const p = new T.Vector3(...a),
      q = new T.Vector3(...b),
      v = q.clone().sub(p),
      mid = q.lerp(p, 0.5);
    const shape = new T.CylinderGeometry(width, width, v.length(), 7);
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()));
    add(shape, c, ...mid.toArray(), theta);
  }
  return { box, column, ball, rod, finish, add };
}

export function cableBridge() {
  const { box, rod, finish } = kit();
  const concrete = 0xd9d2c3,
    trim = 0xf4eadb,
    tarmac = 0x626d79,
    blue = 0x296099;
  box(436, 2.9, 25, concrete, 0, 6.85, 0);
  box(436, 0.22, 24, tarmac, 0, 8.42, 0);
  box(436, 0.6, 0.76, trim, 0, 8.75, 0);
  for (const s of [-1, 1]) {
    box(436, 0.75, 2.3, trim, 0, 8.69, 12 * s);
    box(436, 0.27, 0.32, blue, 0, 10.2, 13 * s);
    box(436, 0.45, 0.48, 0xf4be5a, 0, 8.79, 10.75 * s);
    for (let x = -216; x <= 216; x += 6) box(0.18, 1.4, 0.19, 0x6f7b85, x, 9.62, 13 * s);
    for (const i of [1, 2]) for (let x = -215; x <= 215; x += 9) box(4, 0.05, 0.18, trim, x, 8.56, 3.6 * s * i);
    for (const x of [-116.93, 116.93]) {
      box(8, 27, 4, concrete, x, -7, 9.2 * s);
      box(12, 3.5, 4.1, concrete, x, 4.85, 9.2 * s);
      box(4.7, 25.6, 2.4, trim, x, 20.9, 11.7 * s);
      box(2.7, 25.8, 0.32, blue, x, 21, 13 * s);
      box(5.2, 0.8, 3.3, 0x94adc7, x, 34, 11.7 * s);
      for (const dir of [-1, 1])
        for (let j = 0; j < 13; j++) {
          const span = dir * (20 + j * 5.95);
          rod([x + dir * 1.7, 21 + j * 0.98, 11.7 * s], [x + span, 9, 11.7 * s], 0.166, 0xf7fbff);
        }
    }
    for (let x = -192; x < 210; x += 48) {
      rod([x, 9, 10.5 * s], [x, 15, 10.5 * s], 0.088, 0x46556b);
      rod([x, 15, 10.5 * s], [x, 16, 8.3 * s], 0.12, 0x46556b);
    }
  }
  for (const sign of [-1, 1]) box(7, 27, 25, concrete, sign * 214, -7, 0);
  const mesh = finish();
  mesh.rotation.y = 0.252;
  // Copernicus places both abutments about 20 m above the lake. Lift the
  // deck on the terrain view only. This is a visual offset, never a clearance.
  mesh.userData.terrainLift = 13;
  return mesh;
}

export function clockTower() {
  const { box, column, rod, add, finish } = kit();
  const brick = 0xad5741,
    light = 0xffe2ae,
    shadow = 0x553c38,
    slate = 0x435760;
  box(11, 3, 11, brick, 0, 0.1, 0);
  box(9.8, 19, 9.8, brick, 0, 11, 0);
  box(5.95, 6.4, 5.95, brick, 0, 23.6, 0);
  for (const y of [1.7, 3, 10, 11, 19, 20, 26.7, 27.5]) {
    const width = y < 21 ? 10.65 : 7.65;
    box(width, 0.48, width, light, 0, y, 0);
  }
  for (let j = 0; j < 4; j++) {
    const a = (j * Math.PI) / 2;
    for (const u of [-4.48, 4.48]) box(0.56, 18, 0.54, light, u, 10.5, 4.9, a);
    for (const y of [6.6, 15])
      for (const u of [-2.26, 0, 2.26]) {
        box(1.7, 4.8, 0.23, light, u, y, 5, a);
        box(1.34, 4.35, 0.18, shadow, u, y, 5.17, a);
        for (let i = -3; i <= 3; i++) box(1.27, 0.13, 0.19, brick, u, y + i * 0.45, 5.3, a);
      }
    const dial = (r, c, z) => add(new T.CylinderGeometry(r, r, 0.22, 40).rotateX(Math.PI / 2), c, 0, 23.4, z, a);
    dial(2.47, shadow, 3.02);
    dial(2.2, light, 3.21);
    dial(1.89, 0xfff8e5, 3.34);
    for (let k = 0; k < 12; k++) {
      const r = (k * Math.PI) / 6;
      rod(
        [1.55 * Math.cos(r), 23.4 + 1.55 * Math.sin(r), 3.48],
        [1.78 * Math.cos(r), 23.4 + 1.78 * Math.sin(r), 3.48],
        0.066,
        shadow,
        a,
      );
    }
    rod([0, 23.4, 3.5], [1.32, 24.18, 3.5], 0.11, shadow, a);
    rod([0, 23.4, 3.5], [-0.94, 24.02, 3.5], 0.13, shadow, a);
    column(0.55, 0.1, 3, light, 3.16, 28.8, 3.16, a);
  }
  add(new T.ConeGeometry(5.3, 8, 4).rotateY(Math.PI / 4), slate, 0, 31.8, 0);
  column(0.2, 0.06, 2, 0xc6913e, 0, 36, 0);
  return finish();
}

export function buddha() {
  const { column, box, ball, rod, finish, add } = kit();
  const rock = 0xbfa481,
    stone = 0xe5d4b5,
    robe = 0xf1e5ce,
    hair = 0xa9977e;
  column(18.5, 17.8, 5, rock, 0, -2, 0);
  column(17.9, 17.9, 0.35, stone, 0, 0.68, 0);
  // Stone promenade, rail and the landing on the island's east side.
  const rail = 0x706459;
  for (const r of [10, 15.2, 16.8]) {
    add(new T.RingGeometry(r, r + 0.28, 48).rotateX(-Math.PI / 2), rock, 0, 0.87, 0);
  }
  for (let i = 0; i < 48; i++) {
    if (i >= 11 && i <= 13) continue;
    const a = (i * Math.PI) / 24;
    box(0.31, 1.13, 0.31, rock, 0, 1.37, 17, a);
    if (i !== 10) {
      for (const y of [1.28, 1.84]) box(2.26, 0.12, 0.1, rail, 0, y, 16.96, a + Math.PI / 48);
    }
    if (i % 6 === 0) {
      box(0.2, 3.25, 0.2, rail, 0, 2.48, 16.1, a);
      ball(0.33, 0.38, 0.33, 0xffefc1, 0, 4.28, 16.1, a);
    }
  }
  box(34, 1.36, 7.5, stone, 33.8, 0.16, 0);
  for (const s of [-1, 1]) {
    box(34, 0.26, 0.28, rock, 33.8, 0.98, s * 3.64);
    box(33, 0.11, 0.11, rail, 33.8, 1.85, s * 3.64);
    for (let i = 0; i < 12; i++) box(0.18, 0.9, 0.18, rail, 17.3 + i * 3, 1.47, s * 3.64);
  }
  for (let i = 0; i < 7; i++) box(0.53, 0.4, 7.5, stone, 51 + i * 0.51, 0.64 - i * 0.21, 0);
  for (let i = 0; i < 5; i++) column(9 - i * 0.5, 9 - i * 0.5, 0.32, rock, 0, 1 + 0.32 * i, 0);
  column(6.7, 6.4, 3, rock, 0, 4, 0);
  for (let i = 0; i < 24; i++) box(1.5, 2.2, 0.3, stone, 0, 4, 6.55, (i * Math.PI) / 12);
  for (const y of [2.7, 5.55, 6]) column(7, 7, 0.28, stone, 0, y, 0);
  for (let i = 0; i < 24; i++) ball(0.64, 0.62, 1.34, robe, 0, 6.52, 4.25, (i * Math.PI) / 12);
  column(4.4, 3.9, 0.65, stone, 0, 6.94, 0);
  // Draped robe with a fluted lower edge and visible feet.
  const contour = [
    [2.78, 7.8],
    [2.35, 10],
    [2.19, 14],
    [2.05, 16.2],
    [2.65, 19.5],
    [2.7, 20.1],
    [1.2, 20.9],
  ];
  const garment = new T.LatheGeometry(
    contour.map(([r, y]) => new T.Vector2(r, y)),
    64,
  );
  const pos = garment.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const phase = Math.atan2(pos.getX(i), pos.getZ(i)) * 14 + pos.getY(i) * 0.4;
    pos.setXYZ(
      i,
      pos.getX(i) * (1 + 0.038 * Math.sin(phase)),
      pos.getY(i),
      pos.getZ(i) * 0.67 + 0.08 * Math.sin(phase),
    );
  }
  garment.computeVertexNormals();
  add(garment, robe, 0, 0, 0);
  // Shallow overlapping folds run from the shoulder across the chest.
  for (let i = 0; i < 5; i++) {
    const y = 19.95 - i * 0.62;
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(1.95, y, 1.02),
      new T.Vector3(0.8, y - 0.88, 1.57 - i * 0.06),
      new T.Vector3(-0.78, y - 1.42, 1.59 - i * 0.05),
      new T.Vector3(-1.97, y - 1.46, 0.86),
    ]);
    add(new T.TubeGeometry(curve, 12, 0.11, 5, false), stone, 0, 0, 0);
  }
  for (const s of [-1, 1]) {
    ball(0.67, 0.38, 1.22, stone, s * 0.91, 7.58, 0.55);
    ball(0.25, 0.71, 0.3, stone, s * 1.25, 22.67, 0);
    ball(0.91, 1.12, 1, robe, 2.17 * s, 19.54, 0);
  }
  column(0.8, 0.89, 2, stone, 0, 21.1, 0);
  ball(1.35, 1.73, 1.27, stone, 0, 23, 0);
  ball(1.42, 1.21, 1.32, hair, 0, 23.88, -0.15);
  ball(0.63, 0.53, 0.63, hair, 0, 25, 0);
  ball(0.18, 0.36, 0.27, stone, 0, 22.85, 1.19);
  for (const s of [-1, 1]) rod([s * 0.29, 23.22, 1.21], [s * 0.85, 23.27, 1], 0.05, hair);
  rod([-2.36, 19.5, 0.05], [-2.96, 16, 1.1], 0.78, robe);
  rod([-2.96, 16, 1.1], [-3.16, 19.16, 2.09], 0.54, stone);
  ball(0.67, 1.08, 0.3, stone, -3.16, 19.93, 2.09);
  rod([2.45, 19.6, 0], [2.66, 15.5, 0.35], 0.94, robe);
  rod([2.66, 15.5, 0.35], [1.55, 17.12, 1.2], 0.61, stone);
  ball(0.61, 0.57, 0.4, stone, 1.43, 17.3, 1.23);
  return finish();
}

export function temple() {
  const { box, ball, column, finish, add } = kit();
  const white = 0xfff5dc,
    sand = 0xd8ba91,
    shadow = 0x705546,
    gold = 0xe2a94b;
  box(40, 14, 32, sand, 0, -6, 0);
  for (let i = 0; i < 4; i++) box(38 - i, 1, 30 - i, white, 0, 1 + i * 0.66, 0);
  function tower(x, z, r, h) {
    for (let i = 0; i < 11; i++) {
      const w = r * (1 - 0.056 * i);
      box(2 * w, h * 0.09, 2 * w, i % 2 ? sand : white, x, 10 + h * 0.08 * i, z);
      box(w * 2.13, 0.42, w * 2.13, white, x, 10.35 + h * 0.08 * i, z);
    }
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4;
      ball(
        r * 0.12,
        h * 0.39,
        r * 0.12,
        white,
        x + Math.cos(a) * r * 0.58,
        10 + h * 0.41,
        z + Math.sin(a) * r * 0.58,
      );
    }
    ball(r * 0.46, 1.48, r * 0.46, white, x, 10 + h * 0.88, z);
    column(0.51, 0.1, 2.1, gold, x, 11.94 + h * 0.88, z);
  }
  box(29, 7, 21, white, 0, 6, 0);
  for (let i = -3; i <= 3; i++) {
    box(2.65, 4.76, 0.25, shadow, i * 4, 6.24, 10.57);
    column(0.59, 0.43, 5.4, white, i * 4 + 1.97, 6.04, 11.1);
  }
  for (const y of [8.8, 9.8]) box(32, 0.59, 24, sand, 0, y, 0);
  tower(-6, -2, 6.1, 18);
  tower(8, -3, 4.1, 10);
  tower(4, 7, 3.5, 7);
  for (let i = 0; i < 9; i++) box(6, 0.47, 0.74, white, 0, 3.54 - i * 0.43, 11.5 + i * 0.72);
  const mesh = finish();
  mesh.rotation.y = 0.24;
  return mesh;
}
