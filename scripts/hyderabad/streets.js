// Assembles the worker's geometry into a lit neighbourhood: ground, buildings, water, trees and fittings.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { facade, fitting, ground, lake } from "./materials.js";

const rand = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Paint one sheet holding a leaf spray, a palm frond and bark, so every tree shares a material. */
function foliage() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const pen = canvas.getContext("2d");
  // Colour under transparent pixels stops pale fringes in the smaller mip levels.
  pen.fillStyle = "rgba(74,92,38,.012)";
  pen.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 620; i++) {
    const a = rand(i) * 6.283,
      r = 214 * Math.sqrt(rand(i + 900)),
      light = 0.62 + 0.55 * rand(i + 77);
    pen.save();
    pen.translate(256 + Math.cos(a) * r, 256 + Math.sin(a) * r);
    pen.rotate(a + (rand(i + 31) - 0.5) * 2.4);
    pen.fillStyle = `rgb(${88 * light + 24 * rand(i + 5)},${112 * light + 16},${44 * light})`;
    pen.beginPath();
    const l = 17 + 15 * rand(i + 4);
    pen.ellipse(0, 0, l, l * 0.36, 0, 0, 7);
    pen.fill();
    pen.strokeStyle = "rgba(190,200,120,.4)";
    pen.lineWidth = 1.3;
    pen.beginPath();
    pen.moveTo(-l, 0);
    pen.lineTo(l, 0);
    pen.stroke();
    pen.restore();
  }
  for (let i = 0; i < 74; i++)
    for (const s of [-1, 1]) {
      const y = 500 - i * 6.6,
        reach = 108 * Math.sin(Math.min(1, 0.16 + i / 60) * 2.6) + 14;
      pen.strokeStyle = `rgb(${84 + 34 * rand(i * 3 + s)},${108 + 32 * rand(i * 5 + s)},${42 + 14 * rand(i)})`;
      pen.lineWidth = 4;
      pen.beginPath();
      pen.moveTo(640, y);
      pen.quadraticCurveTo(640 + s * reach * 0.6, y - 16, 640 + s * reach, y + 26);
      pen.stroke();
    }
  pen.strokeStyle = "rgb(140,138,74)";
  pen.lineWidth = 7;
  pen.beginPath();
  pen.moveTo(640, 510);
  pen.lineTo(640, 12);
  pen.stroke();
  for (let x = 768; x < 1024; x += 3)
    for (let y = 0; y < 512; y += 16) {
      const v = 70 + 62 * rand(x * 3.3 + Math.floor((y + 40 * rand(x)) / 48) * 9.1);
      pen.fillStyle = `rgb(${v},${v * 0.86},${v * 0.7})`;
      pen.fillRect(x, y, 3, 16);
    }
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function plant() {
  const parts = [];
  const push = (g, shade) => {
    g = g.index ? g.toNonIndexed() : g;
    const n = g.attributes.position.count,
      c = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      const v = typeof shade === "function" ? shade(g.attributes.position, i) : shade;
      c.fill(v, 3 * i, 3 * i + 3);
    }
    g.setAttribute("color", new T.BufferAttribute(c, 3));
    parts.push(g);
  };
  const remap = (g, u0, u1) => {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), uv.getY(i));
    return g;
  };
  return {
    limb(a, b, r0, r1, shade = 0.85) {
      const p = new T.Vector3(...a),
        q = new T.Vector3(...b),
        d = q.clone().sub(p);
      const g = new T.CylinderGeometry(r1, r0, d.length(), 7, 1, true);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()));
      g.translate(...p.lerp(q, 0.5).toArray());
      push(remap(g, 0.76, 0.99), shade);
    },
    // Cards share normals pointing out of the crown, so the whole mass is shaded as one volume.
    spray(centre, size, heart, seed) {
      const g = new T.PlaneGeometry(size, size);
      remap(g, 0.01, 0.49);
      g.rotateZ(rand(seed) * 6.28).rotateX((rand(seed + 1) - 0.5) * 2.2).rotateY(rand(seed + 2) * 6.28);
      g.translate(...centre);
      const p = g.attributes.position,
        n = g.attributes.normal,
        v = new T.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).sub(heart).normalize();
        v.y += 0.35;
        v.normalize();
        n.setXYZ(i, v.x, v.y, v.z);
      }
      const reach = new T.Vector3(...centre).distanceTo(heart);
      push(g, 0.5 + 0.13 * reach + 0.05 * (centre[1] - heart.y));
    },
    frond(turn, lift, length, y) {
      const g = new T.PlaneGeometry(length * 0.36, length, 2, 6);
      g.translate(0, length / 2, 0);
      const p = g.attributes.position,
        n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const s = p.getY(i) / length,
          a = lift - s * s * 1.55;
        p.setXYZ(i, p.getX(i), Math.sin(a) * s * length + Math.abs(p.getX(i)) * -0.45, Math.cos(a) * s * length);
        n.setXYZ(i, 0, 0.92, 0.38);
      }
      remap(g, 0.505, 0.745);
      g.rotateY(turn).translate(0, y, 0);
      push(g, 1);
    },
    done: () => mergeGeometries(parts),
  };
}

const species = [
  // Broad neem or rain tree.
  () => {
    const t = plant(),
      heart = new T.Vector3(0, 5.6, 0);
    t.limb([0, -0.6, 0], [0.1, 2.9, 0], 0.27, 0.19);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + 0.4;
      t.limb([0.1, 2.7, 0], [Math.cos(a) * 1.9, 4.9 + (i % 2) * 0.7, Math.sin(a) * 1.9], 0.13, 0.05);
    }
    for (let i = 0; i < 46; i++) {
      const y = 1 - (2 * (i + 0.5)) / 46,
        a = i * 2.39996,
        r = Math.sqrt(1 - y * y),
        k = 0.72 + 0.34 * rand(i + 60);
      t.spray([Math.cos(a) * r * 3.05 * k, 5.8 + y * 2.05 * k, Math.sin(a) * r * 3.05 * k], 2.5, heart, i * 7);
    }
    return t.done();
  },
  // Taller, narrower crown.
  () => {
    const t = plant(),
      heart = new T.Vector3(0, 6.6, 0);
    t.limb([0, -0.6, 0], [0, 6.2, 0], 0.2, 0.09);
    for (let i = 0; i < 38; i++) {
      const s = i / 37,
        a = i * 2.39996,
        r = 1.65 * Math.sin(Math.PI * (0.14 + 0.8 * s)) * (0.75 + 0.4 * rand(i + 5));
      t.spray([Math.cos(a) * r, 2.7 + s * 7.4, Math.sin(a) * r], 2.05, heart, i * 11);
    }
    return t.done();
  },
  // Coconut and royal palms.
  () => {
    const t = plant();
    let last = [0, -0.6, 0];
    for (let i = 1; i <= 5; i++) {
      const next = [0.09 * i * i * 0.35, i * 1.85, 0.03 * i * i * 0.3];
      t.limb(last, next, 0.21 - i * 0.018, 0.2 - i * 0.02, 1.1);
      last = next;
    }
    for (let i = 0; i < 17; i++) t.frond(i * 2.39996, 1.15 - (i / 17) * 1.35, 3.5 + rand(i) * 0.7, 9.1);
    const g = t.done();
    return g;
  },
];

const shrub = () => {
  const t = plant(),
    heart = new T.Vector3(0, 0.2, 0);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.39996,
      r = 0.62 * Math.sqrt((i + 0.4) / 13);
    t.spray([Math.cos(a) * r, 0.42 + 0.42 * (1 - r) + 0.12 * rand(i + 3), Math.sin(a) * r], 1.05, heart, i * 5 + 2);
  }
  return t.done();
};

function painted(parts) {
  return mergeGeometries(
    parts.map(([g, colour]) => {
      g = g.index ? g.toNonIndexed() : g;
      g.deleteAttribute("uv");
      const c = new T.Color(colour),
        rgb = new Float32Array(3 * g.attributes.position.count);
      for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
      return g.setAttribute("color", new T.BufferAttribute(rgb, 3));
    }),
  );
}
const tank = () => {
  const profile = [[0, 0.16], [0.62, 0.16], [0.66, 0.24]];
  for (let i = 0; i < 3; i++) profile.push([0.7, 0.42 + i * 0.36], [0.655, 0.56 + i * 0.36]);
  profile.push([0.6, 1.5], [0.26, 1.66], [0, 1.75]);
  const body = new T.LatheGeometry(profile.map((p) => new T.Vector2(...p)), 10);
  return painted([[body, 0xffffff], [new T.BoxGeometry(1.3, 0.16, 1.3).translate(0, 0.08, 0), 0xb9b2a4]]);
};
/** The same tank from afar. */
const drum = () => painted([[new T.LatheGeometry([[0.67, 0], [0.67, 1.5], [0, 1.75]].map((p) => new T.Vector2(...p)), 7), 0xffffff]]);
const lamp = () =>
  painted([
    [new T.CylinderGeometry(0.06, 0.11, 8.4, 8).translate(0, 4.2, 0), 0x8f989c],
    [new T.CylinderGeometry(0.16, 0.2, 0.7, 8).translate(0, 0.35, 0), 0x6d7478],
    [new T.CylinderGeometry(0.045, 0.045, 2.2, 6).rotateX(1.32).translate(0, 8.62, 1), 0x8f989c],
    [new T.BoxGeometry(0.28, 0.12, 0.72).translate(0, 8.86, 2.15), 0xdfe4e4],
  ]);

/** A texture that is filled again for every district. Its storage and settings stay. */
function sheet() {
  const t = new T.Texture();
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  // The picture is only needed until the graphics card has it. Waiting for the collector holds 70 MB a district.
  t.onUpdate = () => {
    t.image?.close?.();
  };
  return t;
}
const refill = (t, image) => {
  t.image = image;
  t.needsUpdate = true;
};
const geometry = (parts, sizes) => {
  const g = new T.BufferGeometry();
  for (const [name, [size, normalized]] of Object.entries(sizes)) g.setAttribute(name, new T.BufferAttribute(parts[name], size, normalized));
  g.setIndex(new T.BufferAttribute(parts.index, 1));
  return g;
};

/**
 * Streams neighbourhoods as the camera moves. The district on screen stays until the next one is on the
 * graphics card, which takes a few frames, one small step in each.
 */
export function streetScene(map, GL, sites, shared, changed) {
  const worker = new Worker(new URL("./district.js", import.meta.url));
  const compact = matchMedia("(max-width:820px)").matches || (navigator.deviceMemory ?? 8) <= 4;
  let task = 0,
    failures = 0,
    timer,
    requested,
    current,
    waiting,
    disposed = false,
    enabled = false,
    card,
    kit;
  const awake = () => enabled && map.getPitch() > 1 && map.getZoom() >= 15.9;
  function tools(renderer) {
    card = renderer;
    const leaves = new T.MeshStandardMaterial({
      map: foliage(), vertexColors: true, alphaTest: 0.42, side: T.DoubleSide, roughness: 0.82, envMapIntensity: 0.75,
    });
    leaves.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader
        .replace("#include <normal_fragment_begin>", "float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;")
        // Sunlight passing through the crown.
        .replace("#include <aomap_fragment>", "reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.50,.62,.16)*.10;");
    };
    const slab = fitting(shared, 5),
      plastic = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }),
      steel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.55 });
    // What the worker calls each repeated shape.
    kit = {
      shapes: {
        box: [new T.BoxGeometry(1, 1, 1), slab],
        tank: [tank(), plastic],
        drum: [drum(), plastic],
        lamp: [lamp(), steel],
        shrub: [shrub(), leaves],
        ...Object.fromEntries(species.map((s, i) => ["tree" + i, [s(), leaves]])),
      },
    };
    // Two sets of district materials take turns, one on screen and one being filled. They are never thrown
    // away: a material that goes takes its shader program with it, and compiling that again stops the page.
    kit.sets = [0, 1].map(() => {
      const region = {
        reach: { value: 1 },
        // A shared world offset keeps the grain fixed to the street when the region moves.
        origin: { value: new T.Vector2() },
        streets: { value: sheet() },
        land: { value: sheet() },
        aerial: { value: sheet() },
      };
      region.streets.value.anisotropy = renderer.capabilities.getMaxAnisotropy();
      region.aerial.value.colorSpace = T.SRGBColorSpace;
      return { region, ground: ground(shared, region), facade: facade(shared, region), lake: lake(shared, region) };
    });
  }
  function assemble(d, set) {
    const group = new T.Group(),
      owned = [];
    const keep = (x) => (owned.push(x), x);
    const add = (mesh, order = 0) => {
      mesh.renderOrder = order;
      group.add(mesh);
      return mesh;
    };
    if (d.streets) {
      const floor = new T.Mesh(keep(geometry(d.land, { position: [3], normal: [3] })), set.ground);
      floor.receiveShadow = true;
      // Water and ground come last. Their shaders cost the most and buildings hide much of them.
      add(floor, 2);
    }
    if (d.shell.index.length) {
      const g = keep(geometry(d.shell, { position: [3], normal: [4, true], tint: [4, true], look: [4], bay: [4] }));
      const walls = add(new T.Mesh(g, set.facade));
      walls.castShadow = walls.receiveShadow = true;
      walls.frustumCulled = false;
    }
    if (d.water) {
      const g = keep(geometry(d.water, { position: [3] }));
      g.setAttribute("normal", new T.BufferAttribute(new Float32Array(d.water.position.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      const mesh = add(new T.Mesh(g, set.lake), 1);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
    // The worker has laid out every copy. Nothing here depends on how many there are.
    for (const { shape, matrix, colour, middle, half, grow } of d.crowd) {
      const [g, material] = kit.shapes[shape],
        mesh = keep(new T.InstancedMesh(g, material, 0));
      mesh.instanceMatrix = new T.InstancedBufferAttribute(matrix, 16);
      mesh.instanceColor = new T.InstancedBufferAttribute(colour, 3);
      mesh.count = matrix.length / 16;
      const { center, radius } = g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere);
      mesh.boundingSphere = new T.Sphere(new T.Vector3(...middle), half + grow * (center.length() + radius));
      mesh.castShadow = mesh.receiveShadow = true;
      add(mesh);
    }
    group.userData.drop = () => {
      for (const o of owned) o.dispose();
      group.clear();
    };
    return group;
  }
  function request() {
    clearTimeout(timer);
    if (!awake() || !kit) return;
    const zoom = map.getZoom(),
      radius = Math.round((compact ? 330 : Math.max(430, Math.min(820, 520 * 2 ** (17.2 - zoom)))) / 30) * 30;
    const center = GL.MercatorCoordinate.fromLngLat(map.getCenter()),
      terrain = !!map.getTerrain(),
      scale = 1 / center.meterInMercatorCoordinateUnits();
    if (
      requested &&
      Math.abs(requested.radius - radius) < radius * 0.24 &&
      requested.terrain === terrain &&
      Math.hypot(center.x - requested.mx, center.y - requested.my) * scale < radius * 0.22
    )
      return;
    requested = {
      id: ++task, mx: center.x, my: center.y, scale, radius, terrain,
      budget: compact ? 900 : 5200,
      detail: compact ? 3500 : 26000,
      masks: compact ? 2048 : 4096,
    };
    worker.postMessage({ ...requested, sites });
  }
  function queue() {
    clearTimeout(timer);
    if (!disposed) timer = setTimeout(request, 90);
  }
  worker.onmessage = ({ data: d }) => {
    if (disposed || d.id !== task) return;
    if (d.error) {
      console.warn("Street detail unavailable", d.error);
      requested = null;
      // A dropped connection or a freshly published archive usually clears on the next try.
      if (failures++ < 3) timer = setTimeout(request, 1500 * failures);
      return;
    }
    failures = 0;
    if (!awake()) {
      requested = null;
      return;
    }
    discard();
    waiting = { d, terrain: requested.terrain, steps: prepare(d) };
    map.triggerRepaint();
  };
  /** Give up a district that never reached the screen. */
  function discard() {
    waiting?.group?.userData.drop();
    waiting = null;
  }
  /** Lay a large picture onto the graphics card strip by strip, one strip a frame. */
  function* fill(t, strips) {
    const { width, height } = strips[0];
    if (t.image?.width !== width) {
      // Reserve the storage only. Every later district fills it again.
      t.image = { width, height: height * strips.length };
      t.source.dataReady = false;
      t.needsUpdate = true;
      card.initTexture(t);
    }
    for (const [i, image] of strips.entries()) {
      // Smaller copies for the distance are made once, after the last strip.
      t.generateMipmaps = i === strips.length - 1;
      card.copyTextureToTexture(new T.Texture(image), t, null, new T.Vector2(0, i * height));
      image.close();
      yield;
    }
  }
  function* prepare(d) {
    const set = kit.sets[current ? 1 - current.set : 0],
      { region } = set;
    if (d.streets)
      for (const [slot, image] of [["land", d.lots], ["aerial", d.aerial]]) {
        refill(region[slot].value, image);
        card.initTexture(region[slot].value);
        yield;
      }
    if (d.streets) yield* fill(region.streets.value, d.streets);
    region.reach.value = d.radius;
    region.origin.value.set((d.mx * d.scale) % 240, (d.my * d.scale) % 240);
    waiting.group = assemble(d, set);
    yield;
    return kit.sets.indexOf(set);
  }
  /** Fetch the next district while the map is still being dragged, one at a time. */
  function ahead() {
    if (!disposed && !waiting && (!requested || requested.id === current?.id)) request();
  }
  map.on("moveend", queue);
  map.on("drag", ahead);
  return {
    shared,
    tools,
    compact,
    refresh: queue,
    /** One step towards the next district. Runs inside the map's own frame, where the graphics state is ours. */
    advance(compile) {
      if (!waiting || waiting.compiling) return;
      const step = waiting.steps.next();
      if (!step.done) return map.triggerRepaint();
      const next = waiting;
      next.compiling = true;
      compile(next.group).then(() => {
        if (waiting !== next || disposed) return;
        waiting = null;
        const { d, group, terrain } = next;
        current?.group.userData.drop();
        current = { group, point: new GL.MercatorCoordinate(d.mx, d.my).toLngLat(), ground: d.elevation, radius: d.radius, terrain, id: d.id, set: step.value };
        map.getContainer().dataset.detail = String(d.id);
        changed();
      });
    },
    update(value) {
      enabled = value;
      if (!value && (requested || current)) {
        task++;
        requested = null;
        discard();
        current?.group.userData.drop();
        current = null;
      }
      if (value) queue();
    },
    get visible() {
      return awake() && current && current.terrain === !!map.getTerrain() && current.point.distanceTo(map.getCenter()) < current.radius ? current : null;
    },
    destroy() {
      disposed = true;
      clearTimeout(timer);
      worker.terminate();
      discard();
      current?.group.userData.drop();
      for (const { region, ...looks } of kit?.sets ?? []) {
        for (const m of Object.values(looks)) m.dispose();
        for (const slot of ["streets", "land", "aerial"]) region[slot].value.dispose();
      }
      map.off("moveend", queue);
      map.off("drag", ahead);
    },
  };
}
