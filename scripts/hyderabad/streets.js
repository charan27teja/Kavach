import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// One quad shared by every wall. UVs count architectural bays and storeys, independent of zoom.
const vertexShader = `
attribute vec4 edge;
attribute vec3 building;
varying vec2 facade;
varying vec4 data;
varying float span;
void main(){
 vec2 d=edge.zw;
 float w=length(d), h=building.y;
 vec2 normal=vec2(d.y,-d.x)/w;
 vec2 p=edge.xy+d*position.x+normal*0.065;
 float height=mix(-2.0,h-0.08,position.y);
 vec4 local=vec4(p.x,building.x+height,p.y,1.0);
 gl_Position=projectionMatrix*modelViewMatrix*local;
 float floors=max(1.0,floor(h/3.25+0.4));
 float bays=max(1.0,floor(w/(h>22.?2.3:3.05)+.4));
 facade=vec2(position.x*bays,height*floors/h);
 data=vec4(building.z,h,floors,.78+.27*max(0.,dot(normal,vec2(-.839,-.545))));
 span=bays;
}`;
const fragmentShader = `
varying vec2 facade;
varying vec4 data;
varying float span;
float rand(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))+data.x));}
float area(vec2 p,vec2 lo,vec2 hi,vec2 blur){
 vec2 f=smoothstep(lo-blur,lo+blur,p)*(1.-smoothstep(hi-blur,hi+blur,p));
 return f.x*f.y;
}
void main(){
 vec2 f=fract(facade), cell=floor(facade);
 vec2 blur=clamp(fwidth(facade)*.48,vec2(.005),vec2(.18));
 float seed=data.x, story=facade.y, top=data.z-story;
 bool glass=data.y>22.&&seed>.17;
 bool veranda=seed>.63&&!glass;
 vec3 wall=mix(vec3(.94,.89,.79),vec3(.85,.89,.9),smoothstep(.26,.66,seed));
 if(seed<.21)wall=vec3(.91,.78,.66);
 if(seed>.88)wall=vec3(.83,.84,.74);
 vec3 col=wall;
 float sun=rand(cell);
 float shine=.10+.10*sin(story*.57+seed*12.)+.045*sun;
 vec3 pane=mix(vec3(.19,.285,.346),vec3(.48,.655,.735),sun*.58+shine);
 if(glass){
    col=mix(vec3(.22,.36,.44),vec3(.52,.72,.82),.48+shine+.19*sin(facade.x*.38));
    col*=.79+.23*sun;
    float frame=area(f,vec2(.04,.13),vec2(.96,.965),blur);
    col=mix(vec3(.71,.77,.78),col,frame);
    col*=.8+.2*smoothstep(.12,.26,f.y);
    if(mod(cell.x,6.)==0.) col=mix(col,wall,.22);
 }else{
    vec2 lo=veranda?vec2(.11,.12):vec2(.20,.29);
    vec2 hi=veranda?vec2(.89,.86):vec2(.8,.79);
    col*=1.-.105*smoothstep(.89,.98,f.y);
    col=mix(col,wall*.65,area(f,lo-.042,hi+.056,blur));
    col=mix(col,pane,area(f,lo,hi,blur));
    col=mix(col,wall*.90,area(f,vec2(.48,lo.y),vec2(.52,hi.y),blur));
    col=mix(col,wall*1.06,area(f,vec2(.115,hi.y),vec2(.885,hi.y+.063),blur));
    if(veranda){
      col=mix(col,wall*.95,area(f,vec2(.035,.05),vec2(.965,.25),blur));
      col=mix(col,vec3(.26,.33,.35),area(f,vec2(.04,.30),vec2(.96,.34),blur));
    }
    if(sun>.87)col=mix(col,vec3(.84,.80,.68),area(f,vec2(.58,.11),vec2(.92,.28),blur));
 }
 float sides=min(facade.x,span-facade.x);
 col=mix(wall*.94,col,smoothstep(.035,.095,sides));
 col=mix(col,wall*1.04,1.-smoothstep(.045,.135,top));
 if(story<.08)col=wall*.58;
 col*=data.w*mix(.76,1.,smoothstep(0.,2.,story));
 gl_FragColor=vec4(col,1.);
}`;

function panels(walls, anchors, ys) {
  const n = walls.length / 5;
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const edges = new Float32Array(4 * n),
    facades = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const idx = walls[i * 5 + 4];
    edges.set(walls.subarray(i * 5, i * 5 + 4), i * 4);
    facades[i * 3] = ys[idx];
    facades[i * 3 + 1] = anchors[idx * 4 + 2];
    facades[i * 3 + 2] = anchors[idx * 4 + 3];
  }
  geometry.instanceCount = n;
  geometry.setAttribute("edge", new T.InstancedBufferAttribute(edges, 4));
  geometry.setAttribute("building", new T.InstancedBufferAttribute(facades, 3));
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

// A small stair head and a ribbed water tank, shared by flat roofs.
function rooftops(roofs, anchors, base) {
  const parts = [];
  function piece(geometry, color, x, y, z) {
    const g = geometry.toNonIndexed().translate(x, y, z);
    g.deleteAttribute("uv");
    const rgb = new T.Color(color),
      buffer = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < buffer.length; i += 3) rgb.toArray(buffer, i);
    g.setAttribute("color", new T.BufferAttribute(buffer, 3));
    parts.push(g);
  }
  piece(new T.BoxGeometry(2.35, 2.45, 2.63), 0xddd5c2, -0.71, 0.88, 0);
  piece(new T.BoxGeometry(2.62, 0.18, 2.88), 0xf4edd7, -0.71, 2.12, 0);
  piece(new T.BoxGeometry(0.8, 1.78, 0.05), 0x686b67, -0.71, 0.89, 1.34);
  piece(new T.CylinderGeometry(0.68, 0.68, 1.64, 10), 0x465055, 1.36, 0.76, 0);
  for (const h of [0.45, 1.17, 1.57]) piece(new T.CylinderGeometry(0.72, 0.72, 0.09, 10), 0x657075, 1.36, h, 0);
  const mesh = new T.InstancedMesh(
    mergeGeometries(parts),
    new T.MeshLambertMaterial({ vertexColors: true }),
    roofs.length / 3,
  );
  const m = new T.Matrix4();
  for (let i = 0; i < roofs.length; i += 3) {
    const j = roofs[i],
      k = j * 4,
      s = Math.min(roofs[i + 2] / 3.2, 0.85 + anchors[k + 3] * 0.9);
    m.makeRotationY(roofs[i + 1]).scale(new T.Vector3(s, 1, s));
    m.setPosition(anchors[k], base[j] + anchors[k + 2], anchors[k + 1]);
    mesh.setMatrixAt(i / 3, m);
  }
  mesh.frustumCulled = false;
  return mesh;
}

function crown() {
  const parts = [];
  const add = (g, color) => {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute("uv");
    const v = g.getAttribute("position");
    const rgb = new Float32Array(v.count * 3);
    for (let i = 0; i < v.count; i++) {
      const k = 0.64 + 0.058 * v.getY(i) + 0.055 * Math.sin(v.getX(i) * 8 + v.getZ(i) * 3);
      rgb.set([color[0] * k, color[1] * k, color[2] * k], i * 3);
    }
    g.setAttribute("color", new T.BufferAttribute(rgb, 3));
    parts.push(g);
  };
  add(new T.CylinderGeometry(0.13, 0.24, 4.6, 5).translate(0, 2, 0), [0.15, 0.078, 0.029]);
  for (const [x, y, z, w, h] of [
    [0, 6.4, 0, 3.2, 3.6],
    [1.9, 5.4, 0.9, 2.3, 2.6],
    [-1.7, 5.6, 1.3, 2.4, 2.35],
    [-0.7, 5, -1.7, 2.7, 2.45],
  ]) {
    const leaf = new T.IcosahedronGeometry(1, 0).scale(w, h, w).translate(x, y, z);
    add(leaf, [0.18, 0.385, 0.105]);
  }
  return mergeGeometries(parts);
}
function canopy(points, ys) {
  const mesh = new T.InstancedMesh(
    crown(),
    new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    points.length / 4,
  );
  const matrix = new T.Matrix4(),
    c = new T.Color();
  for (let j = 0; j < ys.length; j++) {
    const i = j * 4,
      s = points[i + 2],
      k = 0.62 + 0.69 * s;
    matrix.makeRotationY(76 * s).scale(new T.Vector3(k, k * (0.8 + 0.4 * ((s * 59) % 1)), k));
    matrix.setPosition(points[i], ys[j] - 0.4, points[i + 1]);
    mesh.setMatrixAt(j, matrix);
    mesh.setColorAt(
      j,
      c.setRGB(0.41 + 0.56 * ((s * 15) % 1), 0.61 + 0.38 * ((s * 31) % 1), 0.52 + 0.78 * ((s * 19) % 1)),
    );
  }
  mesh.frustumCulled = false;
  return mesh;
}

function dispose(scene) {
  for (const mesh of scene.children) {
    mesh.dispose?.();
    mesh.material?.dispose();
    mesh.geometry?.dispose();
  }
  scene.clear();
}

// Elevation queries stay on the map thread, split over frames, never in the draw loop.
export function streetScene(map, GL, models) {
  const worker = new Worker("/atlas/district.js");
  let task = 0,
    timer,
    requested,
    current,
    disposed = false,
    enabled = false;
  const smallScreen = matchMedia("(max-width:820px)");
  const enabledHere = () => enabled && map.getPitch() > 1 && map.getZoom() >= 16.45;
  function request() {
    clearTimeout(timer);
    if (!enabledHere()) return;
    const compact = smallScreen.matches || navigator.deviceMemory <= 4;
    const radius = compact ? 300 : 525;
    const budget = compact ? 430 : 1100;
    const center = GL.MercatorCoordinate.fromLngLat(map.getCenter()),
      terrain = !!map.getTerrain();
    const scale = 1 / center.meterInMercatorCoordinateUnits();
    if (
      requested &&
      requested.radius === radius &&
      requested.terrain === terrain &&
      Math.hypot(center.x - requested.mx, center.y - requested.my) * scale < radius * 0.25
    ) {
      // The first zoom can land before the local DEM does. Never keep geometry at sea level.
      if (
        !terrain ||
        !current ||
        current.id !== requested.id ||
        Math.abs(map.queryTerrainElevation(current.point) - current.z) < 0.5
      )
        return;
    }
    requested = { mx: center.x, my: center.y, terrain, scale, radius, budget, id: ++task };
    worker.postMessage({ ...requested, models });
  }
  function queue() {
    clearTimeout(timer);
    if (!disposed) timer = setTimeout(request, 80);
  }
  worker.onmessage = ({ data }) => {
    if (disposed || data.id !== task) return;
    if (data.error) {
      console.warn("Street detail unavailable", data.error);
      requested = null;
      return;
    }
    const { mx, my, scale, anchors, trees, walls, roofs } = data;
    const base = new Float32Array(anchors.length / 4),
      ground = new Float32Array(trees.length / 4);
    const mc = new GL.MercatorCoordinate(mx, my);
    let n = 0,
      initialZ;
    const point = mc.toLngLat();
    const started = performance.now();
    function sample() {
      if (disposed || data.id !== task) return;
      if (!enabledHere()) {
        requested = null;
        return;
      }
      if (map.isMoving()) {
        requestAnimationFrame(sample);
        return;
      }
      if (!n && map.getTerrain()) {
        initialZ = map.queryTerrainElevation(point);
        if ((!initialZ || !map.isSourceLoaded("relief")) && performance.now() - started < 1800) {
          requestAnimationFrame(sample);
          return;
        }
        if (!initialZ) {
          requested = null;
          return;
        }
      }
      const until = performance.now() + 2.5;
      if (map.getTerrain())
        while (n < base.length + ground.length) {
          const roof = n < base.length,
            i = roof ? n : n - base.length,
            points = roof ? anchors : trees;
          mc.x = mx + points[4 * i] / scale;
          mc.y = my + points[4 * i + 1] / scale;
          (roof ? base : ground)[i] = map.queryTerrainElevation(mc.toLngLat()) ?? 0;
          n++;
          if (n % 32 === 0 && performance.now() > until) {
            requestAnimationFrame(sample);
            return;
          }
        }
      if (current) dispose(current.group);
      const group = new T.Group();
      if (walls.length) group.add(panels(walls, anchors, base));
      if (roofs.length) group.add(rooftops(roofs, anchors, base));
      if (trees.length) group.add(canopy(trees, ground));
      current = { group, point, id: data.id, z: initialZ, radius: requested.radius, terrain: !!map.getTerrain() };
      map.triggerRepaint();
    }
    sample();
  };
  map.on("moveend", queue);
  map.on("idle", queue);
  return {
    update(value) {
      enabled = value;
      if (!value && (requested || current)) {
        task++;
        requested = null;
        if (current) dispose(current.group);
        current = null;
      }
      if (value) queue();
    },
    get visible() {
      return enabledHere() &&
        current &&
        current.terrain === !!map.getTerrain() &&
        current.point.distanceTo(map.getCenter()) < current.radius
        ? current
        : null;
    },
    destroy() {
      disposed = true;
      clearTimeout(timer);
      worker.terminate();
      if (current) dispose(current.group);
      map.off("moveend", queue);
      map.off("idle", queue);
    },
  };
}
