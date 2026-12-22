// Original, illustrative Charminar. Local units are metres, +Y up, +Z south.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { cableBridge, clockTower, buddha, temple } from "./landmarks.js";
import { streetScene } from "./streets.js";

function monument() {
  const parts = [];
  const limestone = 0xe9be88,
    plaster = 0xffdfa4,
    trim = 0xffedc2,
    shade = 0x935735,
    dark = 0x50352c;
  function add(g, c, x, y, z, angle = 0) {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute("uv");
    g.translate(x, y, z).rotateY(angle);
    const rgb = new T.Color(c),
      colors = new Float32Array(3 * g.attributes.position.count);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  const box = (w, h, d, ...args) => add(new T.BoxGeometry(w, h, d), ...args);
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    // A pierced pointed arch on each face.
    const face = new T.Shape();
    face.moveTo(-10, -1);
    face.lineTo(-5.5, -1);
    face.lineTo(-5.5, 8);
    face.bezierCurveTo(-5.5, 12, -3, 14, 0, 16);
    face.bezierCurveTo(3, 14, 5.5, 12, 5.5, 8);
    face.lineTo(5.5, -1);
    face.lineTo(10, -1);
    face.lineTo(10, 20);
    face.lineTo(-10, 20);
    face.closePath();
    add(new T.ExtrudeGeometry(face, { depth: 3, bevelEnabled: false }), limestone, 0, 0, 7, a);
    for (const y of [19.5, 20, 24, 25.5, 30]) box(20, 0.45, 1.2, trim, 0, y, 10, a);
    for (const y of [20, 25.5]) {
      for (let i = -5; i <= 5; i++) {
        box(0.42, 4.5, 1, plaster, i * 1.6, y + 2, 9.55, a);
        box(0.7, 0.35, 1.2, trim, i * 1.6, y + 3.3, 10, a);
      }
      box(18, 0.65, 1.1, plaster, 0, y + 3.9, 9.75, a);
      box(18, 3.8, 0.5, dark, 0, y + 2, 8.7, a);
    }
    for (let i = -6; i <= 6; i++) box(0.42, 0.95, 0.6, trim, i * 1.15, 30.5, 10, a);
    add(new T.CylinderGeometry(1.15, 1.15, 0.3, 24).rotateX(Math.PI / 2), shade, 0, 18, 10, a);
    add(new T.CylinderGeometry(0.93, 0.93, 0.3, 24).rotateX(Math.PI / 2), trim, 0, 18, 10.2, a);
    box(0.14, 0.75, 0.1, dark, 0, 18.31, 10.4, a);
    box(0.64, 0.12, 0.1, dark, 0.29, 18, 10.4, a);
    const ring = (low, high, y, h, c) => add(new T.CylinderGeometry(high, low, h, 20), c, 10, y, 10, a);
    ring(3.35, 2.8, 9, 21, limestone);
    ring(2.8, 2.2, 25, 12, plaster);
    ring(2.2, 1.75, 39, 17, limestone);
    for (const [y, r] of [
      [19, 3],
      [25, 2.7],
      [31, 2.5],
      [39, 2.25],
      [47, 2.15],
    ]) {
      ring(r - 0.5, r + 0.45, y - 0.45, 0.85, shade);
      ring(r + 0.52, r + 0.52, y, 0.35, trim);
      ring(r + 0.15, r + 0.15, y + 0.55, 0.8, plaster);
      ring(r + 0.3, r + 0.3, y + 1, 0.18, trim);
    }
    ring(1.8, 1.8, 49, 2, dark);
    for (let i = 0; i < 12; i++) {
      const b = (i * Math.PI) / 6;
      add(new T.CylinderGeometry(0.14, 0.14, 2, 6), trim, 10 + 1.8 * Math.cos(b), 49, 10 + 1.8 * Math.sin(b), a);
    }
    ring(2.4, 2.4, 50.2, 0.4, trim);
    add(
      new T.SphereGeometry(2.15, 24, 12, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 1.35, 1),
      plaster,
      10,
      50.4,
      10,
      a,
    );
    ring(0.43, 0.05, 54.5, 3, shade);
  }
  box(19, 0.8, 19, plaster, 0, 29.8, 0);
  const mesh = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  mesh.rotation.y = -0.192;
  mesh.frustumCulled = false;
  return mesh;
}

export function install(map, GL, sites) {
  const scene = new T.Scene(),
    camera = new T.Camera();
  const makers = [monument, cableBridge, buddha, clockTower, temple];
  const models = sites.map(([, x, y], i) => ({ point: [x, y], make: makers[i] }));
  const streets = streetScene(
    map,
    GL,
    models.map((m) => GL.MercatorCoordinate.fromLngLat(m.point)),
  );
  const sun = new T.DirectionalLight(0xfff3df, 2.1);
  sun.position.set(-12, 22, -8);
  scene.add(sun, new T.HemisphereLight(0xfffaff, 0xdadfff, 1.8));
  let renderer,
    enabled = true,
    previous;
  const transform = new T.Matrix4(),
    rotation = new T.Matrix4().makeRotationX(Math.PI / 2);
  map.addLayer({
    id: "hyderabad-details",
    type: "custom",
    renderingMode: "3d",
    onAdd(_, gl) {
      renderer = new T.WebGLRenderer({ canvas: map.getCanvas(), context: gl });
      renderer.autoClear = false;
    },
    render(gl, { defaultProjectionData }) {
      if (!enabled || map.getZoom() < 16.45 || map.getPitch() < 1) return;
      const bounds = map.getBounds();
      const region = streets.visible;
      const coord = GL.MercatorCoordinate.fromLngLat(region?.point || map.getCenter());
      const scale = coord.meterInMercatorCoordinateUnits();
      if (previous !== region?.group) {
        if (previous) scene.remove(previous);
        previous = region?.group;
        if (previous) scene.add(previous);
      }
      let nearby = false;
      for (const item of models) {
        if (!bounds.contains(item.point) && map.getCenter().distanceTo(item.point) > 260) {
          if (item.mesh) item.mesh.visible = false;
          continue;
        }
        if (!item.mesh) {
          item.mesh = item.make();
          scene.add(item.mesh);
        }
        const p = GL.MercatorCoordinate.fromLngLat(item.point);
        const elevation = map.getTerrain()
          ? (map.queryTerrainElevation(item.point) || 0) + (item.mesh.userData.terrainLift || 0)
          : 0;
        item.mesh.position.set((p.x - coord.x) / scale, elevation, (p.y - coord.y) / scale);
        nearby = item.mesh.visible = true;
      }
      if (!region && !nearby) return;
      transform
        .makeTranslation(coord.x, coord.y, coord.z)
        .scale(new T.Vector3(scale, -scale, scale))
        .multiply(rotation);
      camera.projectionMatrix.fromArray(defaultProjectionData.mainMatrix).multiply(transform);
      renderer.resetState();
      renderer.render(scene, camera);
    },
    onRemove() {
      streets.destroy();
      for (const { mesh } of models) {
        mesh?.geometry.dispose();
        mesh?.material.dispose();
      }
      renderer?.dispose();
    },
  });
  return {
    update(value) {
      if (enabled !== value) map.triggerRepaint();
      enabled = value;
      streets.update(value);
    },
    // A click on a tower or cable can be far from the footprint in a pitched view.
    // Unproject only on input, using the same combined matrix as the last draw.
    pick({ x, y }) {
      const meshes = models.filter((item) => item.mesh?.visible).map((item) => item.mesh);
      if (!enabled || !meshes.length) return;
      const canvas = map.getCanvas();
      const inverse = camera.projectionMatrix.clone().invert();
      const unproject = (z) =>
        new T.Vector3((2 * x) / canvas.clientWidth - 1, 1 - (2 * y) / canvas.clientHeight, z).applyMatrix4(
          inverse,
        );
      const start = unproject(-1);
      const ray = new T.Raycaster(start, unproject(0.9).sub(start).normalize());
      const hit = ray.intersectObjects(meshes, false)[0];
      if (hit) return sites[models.findIndex((item) => item.mesh === hit.object)];
    },
  };
}
