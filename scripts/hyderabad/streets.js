// Assembles the worker's geometry into a lit neighbourhood: ground, buildings, water, trees and fittings.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { facade, fitting, flood, ground, lake } from "./materials.js";
import { distant, foliageTexture, leafMaterial, shrub, species } from "./plants.js";
import { parked } from "./traffic.js";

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
  const profile = [[0, 0.14], [0.68, 0.14]];
  for (let i = 0; i < 3; i++) profile.push([0.71, 0.36 + i * 0.32], [0.68, 0.46 + i * 0.32]);
  profile.push([0.7, 1.24], [0.6, 1.4], [0.3, 1.47], [0.3, 1.54], [0, 1.55]);
  const body = new T.LatheGeometry(profile.map((p) => new T.Vector2(...p)), 11);
  return painted([[body, 0xffffff], [new T.BoxGeometry(1.34, 0.14, 1.34).translate(0, 0.07, 0), 0xb9b2a4]]);
};
/** The same tank from afar. */
const drum = () => painted([[new T.LatheGeometry([[0.69, 0], [0.7, 1.28], [0.4, 1.46], [0, 1.5]].map((p) => new T.Vector2(...p)), 7), 0xffffff]]);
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
  // Brave reports a made-up, often tiny memory to every site, so its word does not count.
  const compact = matchMedia("(max-width:820px)").matches || (!navigator.brave && (navigator.deviceMemory ?? 8) <= 4);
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
  /** How many metres the river stands above its usual level. */
  const level = { value: 0 };
  const awake = () => enabled && map.getPitch() > 1 && map.getZoom() >= 15.9;
  function tools(renderer) {
    card = renderer;
    const leaves = leafMaterial(foliageTexture(changed));
    const slab = fitting(shared, 5),
      plastic = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }),
      steel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.55 }),
      enamel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1 });
    // What the worker calls each repeated shape.
    kit = {
      shapes: {
        box: [new T.BoxGeometry(1, 1, 1), slab],
        tank: [tank(), plastic],
        drum: [drum(), plastic],
        lamp: [lamp(), steel],
        shrub: [shrub(), leaves],
        ...Object.fromEntries(["hatchback", "saloon", "suv", "auto", "scooter", "van", "motorbike"].map((name, i) => ["car" + i, [parked[name](), enamel]])),
        ...Object.fromEntries(species.map((s, i) => ["tree" + i, [s(), leaves]])),
        ...Object.fromEntries(distant.map((s, i) => ["far" + i, [s(), leaves]])),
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
        yard: { value: sheet() },
        yardBox: { value: new T.Vector4() },
        yardTurn: { value: 0 },
      };
      region.streets.value.anisotropy = renderer.capabilities.getMaxAnisotropy();
      region.aerial.value.colorSpace = T.SRGBColorSpace;
      return { region, ground: ground(shared, region), facade: facade(shared, region), lake: lake(shared, region), flood: flood(shared, region, level) };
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
    const soil = keep(geometry(d.land, { position: [3], normal: [3] }));
    if (d.streets) {
      const floor = new T.Mesh(soil, set.ground);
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
    if (d.rise) {
      // It shares the corners of the ground.
      const g = keep(new T.BufferGeometry()).setIndex(soil.index);
      for (const name of ["position", "normal"]) g.setAttribute(name, soil.getAttribute(name));
      g.setAttribute("rise", new T.BufferAttribute(d.rise, 1));
      const mesh = add(new T.Mesh(g, set.flood), 3);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.userData.flood = mesh;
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
  /** A district of one triangle and one copy of every shape. */
  function sample() {
    const corner = new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]),
      index = new Uint32Array([0, 1, 2]);
    return assemble({
      streets: true,
      land: { index, position: corner, normal: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]) },
      shell: { index, position: corner, normal: new Int8Array(12), tint: new Uint8Array(12), look: new Float32Array(12), bay: new Float32Array(12) },
      rise: new Float32Array(3),
      water: { index, position: corner },
      crowd: Object.keys(kit.shapes).map((shape) => ({ shape, matrix: new Float32Array(16), colour: new Float32Array(3), middle: [0, 0, 0], half: 1, grow: 1 })),
    }, kit.sets[0]);
  }
  function request(at) {
    clearTimeout(timer);
    if (!awake() || !kit) return;
    const zoom = map.getZoom(),
      radius = Math.round((compact ? 330 : Math.max(430, Math.min(820, 520 * 2 ** (17.2 - zoom)))) / 30) * 30;
    const center = GL.MercatorCoordinate.fromLngLat(at?.lng ? at : map.getCenter()),
      terrain = !!map.getTerrain(),
      scale = 1 / center.meterInMercatorCoordinateUnits();
    if (
      requested &&
      Math.abs(requested.radius - radius) < radius * 0.24 &&
      requested.terrain === terrain &&
      Math.hypot(center.x - requested.mx, center.y - requested.my) * scale < radius * (at?.lng ? 0.4 : 0.22)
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
    region.yardBox.value.set(...(d.yard?.box ?? [0, 0, 0, 0]));
    if (d.yard) {
      region.yardTurn.value = d.yard.turn;
      yield* fill(region.yard.value, d.yard.strips);
    }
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
  /** While the camera rides along with a vehicle it never rests, so the next district is fetched in front of it. */
  function ride({ detail }) {
    if (!disposed && !waiting && (!requested || requested.id === current?.id)) request(detail);
  }
  map.on("moveend", queue);
  map.on("drag", ahead);
  map.getContainer().addEventListener("ride", ride);
  return {
    shared,
    tools,
    sample,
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
    /** Sets the river to its present level. */
    pour(metres) {
      level.value = metres;
      const sheet = current?.group.userData.flood;
      if (sheet) sheet.visible = metres > 0.04;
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
        for (const slot of ["streets", "land", "aerial", "yard"]) region[slot].value.dispose();
      }
      map.off("moveend", queue);
      map.off("drag", ahead);
      map.getContainer().removeEventListener("ride", ride);
    },
  };
}
