// The close-up city, drawn inside MapLibre's own frame so markers, routes and labels stay on top.
import * as T from "three";
import { masonry, textures } from "./materials.js";
import { streetScene } from "./streets.js";

// Mid-afternoon sun in the south-west: true for Hyderabad and it lights the walls a north-up view sees.
const SUN = new T.Vector3(-0.44, 0.76, 0.6).normalize();

/** A clear-sky dome, filtered once into image-based light for reflections and soft shade. */
function daylight(renderer) {
  const dome = new T.Mesh(
    new T.SphereGeometry(50, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sun: { value: SUN } },
      vertexShader: "varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `uniform vec3 sun; varying vec3 v;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec3 d=normalize(v); float y=d.y;
          vec3 sky=mix(vec3(.86,.90,.93),vec3(.20,.40,.78),pow(clamp(y,0.,1.),.52));
          vec2 c=d.xz/max(.08,y)*1.1; float cloud=smoothstep(.52,.86,.55*n(c)+.3*n(c*2.3)+.15*n(c*5.1))*smoothstep(.05,.3,y);
          sky=mix(sky,vec3(1.15),cloud*.75);
          float s=max(0.,dot(d,sun)); sky+=vec3(1.,.86,.62)*(.5*pow(s,24.)+3.*pow(s,420.));
          vec3 land=mix(vec3(.40,.36,.30),vec3(.23,.20,.165),clamp(-y*2.,0.,1.));
          gl_FragColor=vec4(mix(land,sky,smoothstep(-.03,.03,y)),1.); }`,
    }),
  );
  const scene = new T.Scene().add(dome),
    filter = new T.PMREMGenerator(renderer),
    target = filter.fromScene(scene, 0, 1, 100);
  dome.geometry.dispose();
  dome.material.dispose();
  filter.dispose();
  return target.texture;
}

/** Unpack a baked model: quantised positions, packed normals, tint with occlusion, surface settings. */
async function unpack(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error(url + " " + response.status);
  const buffer = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const size = new DataView(buffer).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  let at = (4 + size + 3) & ~3;
  const take = (Type, n) => {
    const a = new Type(buffer, at, n);
    at = (at + a.byteLength + 3) & ~3;
    return a;
  };
  const n = head.vertices,
    packed = take(Uint16Array, 3 * n),
    position = new Float32Array(3 * n);
  for (let i = 0; i < 3 * n; i++) {
    if (i > 2) packed[i] += packed[i - 3];
    position[i] = head.min[i % 3] + (packed[i] / 65535) * head.span[i % 3];
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("normal", new T.BufferAttribute(take(Int8Array, 4 * n), 4, true));
  g.setAttribute("tint", new T.BufferAttribute(take(Uint8Array, 4 * n), 4, true));
  g.setAttribute("look", new T.BufferAttribute(take(Uint8Array, 4 * n), 4));
  const order = take(Uint32Array, head.indices);
  for (let i = 0, seen = 0; i < order.length; i++) {
    const back = order[i];
    order[i] = seen - back;
    if (!back) seen++;
  }
  g.setIndex(new T.BufferAttribute(order, 1));
  g.computeBoundingSphere();
  return g;
}

export function install(map, GL, sites) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  camera.matrixAutoUpdate = camera.matrixWorldAutoUpdate = false;
  scene.matrixWorldAutoUpdate = true;
  // A site is one model, or several placed separately so each follows its own ground.
  const models = sites.flatMap((site) =>
    (site.parts ?? [site]).map((p) => ({ site, file: p.model ?? site.id, turn: p.turn ?? 0, lift: p.lift ?? 0, draped: site.draped, point: [p.lng, p.lat], reach: site.parts ? 40 : (site.reach ?? 60) })),
  );
  let renderer,
    shared,
    stone,
    enabled = true,
    previous,
    ready = false,
    shadowKey = "",
    range,
    version = 0;
  const repaint = () => {
    version++;
    map.triggerRepaint();
  };
  const streets = streetScene(
    map,
    GL,
    sites.map((s) => {
      const p = GL.MercatorCoordinate.fromLngLat([s.lng, s.lat]);
      return { x: p.x, y: p.y, clear: s.clear ?? [], grounds: s.grounds };
    }),
    {},
    repaint,
  );
  const sun = new T.DirectionalLight(0xfff0d8, 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(streets.compact ? 2048 : 4096);
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.22;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  scene.fog = new T.Fog(0xc9d5dc, 700, 6200);
  const local = new T.Matrix4(),
    turn = new T.Matrix4().makeRotationX(Math.PI / 2),
    combined = new T.Matrix4(),
    basis = new T.Matrix4();

  /** Split MapLibre's single matrix into a rigid camera and a projection, so highlights and shadows are correct. */
  function aim(matrix) {
    const e = matrix.elements,
      row = (i) => new T.Vector3(e[i], e[i + 4], e[i + 8]),
      [a, b, c] = [row(0), row(1), row(3)],
      rhs = new T.Vector3(-e[12], -e[13], -e[15]);
    const inverse = new T.Matrix3().set(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z).invert(),
      eye = rhs.applyMatrix3(inverse);
    const ahead = c.clone().normalize(),
      right = a.clone().addScaledVector(ahead, -a.dot(ahead)).normalize(),
      up = new T.Vector3().crossVectors(right, ahead);
    basis.makeBasis(right, up, ahead.negate()).setPosition(eye);
    camera.matrixWorld.copy(basis);
    camera.matrixWorldInverse.copy(basis).invert();
    camera.projectionMatrix.multiplyMatrices(matrix, basis);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  async function fetchModel(item) {
    item.state = "loading";
    try {
      const g = await unpack(new URL("./models/" + item.file + ".bin", import.meta.url));
      item.mesh = new T.Mesh(g, stone);
      item.mesh.rotation.y = item.turn;
      item.mesh.castShadow = item.mesh.receiveShadow = true;
      item.mesh.userData.site = item.site;
      item.state = "ready";
      scene.add(item.mesh);
      repaint();
    } catch (e) {
      item.state = "failed";
      console.warn("Landmark unavailable", e.message);
    }
  }
  map.addLayer(
    {
      id: "hyderabad-details",
      type: "custom",
      renderingMode: "3d",
      onAdd(_, gl) {
        renderer = new T.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
        renderer.autoClear = false;
        renderer.toneMapping = T.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.86;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = T.PCFShadowMap;
        renderer.shadowMap.autoUpdate = false;
        // Asking for a compile log makes the page wait for the graphics driver.
        renderer.debug.checkShaderErrors = false;
        shared = textures(renderer.capabilities.getMaxAnisotropy(), streets.compact, repaint);
        Object.assign(streets.shared, shared);
        stone = masonry(shared);
      },
      render(gl, { defaultProjectionData }) {
        if (!enabled || map.getZoom() < 14.6) return;
        renderer.resetState();
        renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        if (!ready) {
          scene.environment = daylight(renderer);
          scene.environmentIntensity = 0.62;
          streets.tools(renderer);
          renderer.resetState();
          ready = true;
          streets.refresh();
        }
        streets.advance((group) => renderer.compileAsync(group, camera, scene));
        renderer.resetState();
        renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        const region = streets.visible,
          center = map.getCenter(),
          coord = GL.MercatorCoordinate.fromLngLat(region?.point || center),
          scale = coord.meterInMercatorCoordinateUnits(),
          zoom = map.getZoom();
        if (previous !== region?.group) {
          if (previous) scene.remove(previous);
          previous = region?.group;
          if (previous) scene.add(previous);
          version++;
        }
        let shown = "";
        for (const item of models) {
          const far = center.distanceTo(new GL.LngLat(...item.point)) - item.reach;
          // Ramparts shaped to the hills make no sense on a flat map.
          const wanted = item.draped && !map.getTerrain() ? false : zoom >= 15.2 ? far < 1500 : far < 900;
          if (!wanted) {
            if (item.mesh) item.mesh.visible = false;
            continue;
          }
          if (!item.state) void fetchModel(item);
          if (!item.mesh) continue;
          const p = GL.MercatorCoordinate.fromLngLat(item.point);
          const lift = map.getTerrain() ? (map.queryTerrainElevation(item.point) || 0) + item.lift : 0;
          item.mesh.position.set((p.x - coord.x) / scale, lift, (p.y - coord.y) / scale);
          item.mesh.visible = true;
          shown += item.file + Math.round(lift * 4);
        }
        if (!region && !shown) return;
        local.makeTranslation(coord.x, coord.y, coord.z).scale(new T.Vector3(scale, -scale, scale)).multiply(turn);
        aim(combined.fromArray(defaultProjectionData.mainMatrix).multiply(local));
        // Fit the shadow map to what is on screen. The sun is fixed, so it only redraws when the scene changes.
        const half = Math.min(streets.compact ? 300 : 620, Math.max(150, 330 * 2 ** (17.4 - zoom))),
          here = GL.MercatorCoordinate.fromLngLat(center),
          cell = half * 0.18,
          cx = Math.round((here.x - coord.x) / scale / cell) * cell,
          cz = Math.round((here.y - coord.y) / scale / cell - half / cell / 3.2) * cell,
          size = Math.round(Math.log2(half) * 3);
        const key = [version, shown, cx, cz, size, region?.id].join();
        if (key !== shadowKey) {
          shadowKey = key;
          const extent = 2 ** (size / 3) * 1.12,
            y = map.getTerrain() ? map.queryTerrainElevation(center) || 0 : 0;
          sun.target.position.set(cx, y, cz);
          sun.position.copy(sun.target.position).addScaledVector(SUN, 1500);
          Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 500, far: 2500 });
          sun.shadow.camera.updateProjectionMatrix();
          renderer.shadowMap.needsUpdate = true;
        }
        // The neighbourhood replaces MapLibre's plain blocks and ground inside its radius. It redraws depth
        // itself, set just behind the terrain, so routes and flood outlines still land on top.
        if (region) {
          renderer.state.buffers.depth.setMask(true);
          gl.clear(gl.DEPTH_BUFFER_BIT);
        }
        // MapLibre keeps the last one per cent of the depth range for its flat layers. Three never resets
        // that, so a shadow map drawn with it puts every surface in its own shade.
        // Asking for the range makes the page wait for the graphics card, and it only depends on the layer count.
        const layers = map.getLayersOrder().length;
        if (range?.layers !== layers) range = Object.assign([...gl.getParameter(gl.DEPTH_RANGE)], { layers });
        if (renderer.shadowMap.needsUpdate) {
          T.Object3D.prototype.onBeforeShadow = () => gl.depthRange(0, 1);
          T.Object3D.prototype.onBeforeRender = () => gl.depthRange(range[0], range[1]);
        } else T.Object3D.prototype.onBeforeRender = () => {};
        renderer.render(scene, camera);
        renderer.resetState();
      },
      onRemove() {
        streets.destroy();
        for (const { mesh } of models) mesh?.geometry.dispose();
        stone?.dispose();
        renderer?.dispose();
      },
    },
    map.getLayer("past") ? "past" : undefined,
  );
  return {
    scene,
    update(value) {
      if (enabled !== value) map.triggerRepaint();
      enabled = value;
      streets.update(value);
    },
    /** Unproject only on input, using the same camera as the last draw. */
    pick({ x, y }) {
      const meshes = models.filter((item) => item.mesh?.visible).map((item) => item.mesh);
      if (!enabled || !meshes.length || !ready) return;
      const canvas = map.getCanvas(),
        inverse = combined.clone().invert(),
        at = (z) => new T.Vector3((2 * x) / canvas.clientWidth - 1, 1 - (2 * y) / canvas.clientHeight, z).applyMatrix4(inverse),
        start = at(-1),
        ray = new T.Raycaster(start, at(0.9).sub(start).normalize());
      return ray.intersectObjects(meshes, false)[0]?.object.userData.site;
    },
  };
}
