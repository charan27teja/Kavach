import { localProjection, reach, readGrid, riverReading } from "./musi-grid.js";
import { h } from "./dom.js";

// MapLibre shares the terrain / building depth buffer with this layer. As the
// stage rises, the surface intersects the lower storeys while roofs remain above.
const vertex = `#version 300 es
layout(location=0) in vec2 position;
layout(location=1) in vec3 elevation;
uniform mat4 projection;
uniform float rise;
uniform float spill;
uniform float terrain;
out vec2 xy;
out float depth;
out float edge;
void main() {
  float channel = 1.0-step(0.001, elevation.z);
  // Keep the river rising continuously. Newly reached land starts shallow.
  float level = channel > 0. ? rise-elevation.y : spill-max(0.,elevation.y);
  depth = max(0.,level);
  edge = mix(elevation.z,-0.08,channel);
  xy = position*38200000.0;
  float altitude = terrain*elevation.x + depth + 0.22;
  gl_Position = projection * vec4(position,altitude,1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 xy;
in float depth;
in float edge;
uniform float rise;
uniform float spill;
uniform float phase;
uniform float trend;
out vec4 color;
void main() {
  if (edge>spill) discard;
  float t = clamp(depth/3.,0.,1.);
  vec3 shallow = vec3(.23,.82,.91);
  vec3 deep = vec3(.025,.28,.61);
  vec3 base = mix(shallow,deep,sqrt(t));
  if (rise==0.) base = mix(vec3(.13,.69,.79),vec3(.03,.34,.68),.52+.3*trend);
  float ripple = sin(xy.y*.63+sin(xy.x*.3-phase)*1.3+xy.x*.18-phase)
    * sin(xy.y*1.6+xy.x*.21-phase*.47);
  float detail = 1.-smoothstep(1.,5.,length(fwidth(xy)));
  base += detail*(.038*ripple+.12*pow(max(ripple,0.),5.));
  if (rise>0.) base += .12*(1.-smoothstep(0.,.18,depth));
  float alpha = rise>0. ? mix(.46,.87,t) : .82;
  color = vec4(base*alpha,alpha);
}`;

function programFor(gl) {
  const program = gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  return program;
}

function waterLayer(grid, state, GL, reduced) {
  const scale = GL.MercatorCoordinate.fromLngLat(reach).meterInMercatorCoordinateUnits();
  let map, program, vao, vbo, ebo, uniforms, timer;
  return {
    id:"musi-water", type:"custom", renderingMode:"3d",
    onAdd(owner,gl) {
      map = owner;
      program = programFor(gl);
      uniforms = Object.fromEntries(["projection","rise","spill","phase","trend","terrain"].map(k=>[k,gl.getUniformLocation(program,k)]));
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
      gl.bufferData(gl.ARRAY_BUFFER,grid.vertices,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,2,gl.FLOAT,false,20,0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1,3,gl.FLOAT,false,20,8);
      ebo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ebo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,grid.indices,gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    },
    render(gl,{defaultProjectionData}) {
      const {visible,reading} = state;
      if (!visible || (!reading.rise && reading.flow === null) || map.getZoom()<12 ||
          !map.getBounds().intersects([[78.44,17.348],[78.531,17.394]])) return;
      const {rise,flow,trend,cached} = reading;
      const projection = localProjection(defaultProjectionData.mainMatrix,grid.origin,scale);
      // A compressed visual scale lets the animation respond to discharge without
      // implying a velocity or changing the height of the live water surface.
      const motion = reduced.matches ? 0 : rise ? 1.2 : cached || !flow ? 0 :
        .5 + Math.min(1.2, Math.log1p(flow)*.15) + .17*(trend ?? 0);
      gl.useProgram(program);
      gl.uniformMatrix4fv(uniforms.projection,false,projection);
      gl.uniform1f(uniforms.terrain,map.getTerrain() ? 1 : 0);
      gl.uniform1f(uniforms.rise,rise);
      gl.uniform1f(uniforms.spill,reading.spill);
      gl.uniform1f(uniforms.trend,trend ?? 0);
      gl.uniform1f(uniforms.phase,(performance.now()/1000 % 6000)*motion);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES,grid.indices.length,gl.UNSIGNED_INT,0);
      gl.bindVertexArray(null);
      if (motion && !timer && map.getZoom()>=15 && !document.hidden) {
        timer = setTimeout(()=>{timer=null;map.triggerRepaint();},80);
      }
    },
    onRemove(_,gl) {
      clearTimeout(timer);
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ebo);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    },
  };
}

// The non-WebGL fallback is an overhead view of the same connected cells.
function flatWater(map,box,grid,state) {
  const canvas = h("canvas",{class:"musi-flat","aria-hidden":"true"});
  box.querySelector(".flat").after(canvas);
  const ctx = canvas.getContext("2d");
  canvas.width=grid.width;
  canvas.height=grid.height;
  const rgba = ctx.createImageData(grid.width,grid.height);
  let signature;
  return () => {
    const {rise,spill,flow,trend} = state.reading;
    canvas.hidden = !state.visible || (!rise && flow === null);
    if (canvas.hidden) return;
    const a=map.project(grid.lonLat(0)), b=map.project(grid.lonLat(grid.width*grid.height-1));
    const w=(b.x-a.x)/(grid.width-1), v=(b.y-a.y)/(grid.height-1);
    Object.assign(canvas.style,{left:a.x-w/2+"px",top:a.y-v/2+"px",width:grid.width*w+"px",height:grid.height*v+"px"});
    const key = [rise,trend].join("/");
    if (key===signature) return;
    signature=key;
    const spillCm = Math.round(spill*100);
    for (let i=0; i<grid.width*grid.height; i++) {
      const edge = grid.data[3*i+2], wet = edge <= spillCm;
      const relative = grid.data[3*i+1]/100;
      const level = edge === 0 ? rise-relative : spill-Math.max(0,relative);
      const t=rise ? Math.min(1,Math.max(0,level/3)) : .6+.25*(trend??0);
      rgba.data.set([40-30*t,204-110*t,232-45*t,wet?135+80*t:0],4*i);
    }
    ctx.putImageData(rgba,0,0);
  };
}

export function riverView(map,GL,box,depth,reduced) {
  const state = { visible:false,reading:riverReading(0) };
  const label=h("strong"), note=h("small");
  const badge=h("button",{class:"musi-key",type:"button",hidden:true,onclick:focus,
    title:"Centre the map on the Musi River near Chaderghat"},label,note);
  box.parentElement.append(badge);
  let grid, loading=false, failed=false, flat, signature;
  function focus() {
    if (!state.visible) return;
    if (GL) depth.enable3D();
    map.easeTo({center:reach,zoom:GL ? 16.3 : 15.1,pitch:GL ? depth.pitch(16.3) : 0,
      bearing:GL ? -18 : 0,duration:reduced.matches ? 0 : 740});
  }
  function paint() {
    badge.hidden=!state.visible;
    const {rise,flow,cached,trend}=state.reading;
    badge.classList.toggle("test",rise>0);
    label.textContent = rise ? "Musi · Test rise +" + rise.toFixed(1) + " m" :
      "Musi · " + (flow===null ? "Flow unavailable" : (cached?"Cached ":"Model ") + flow+" m³/s"+(trend===1?" ↑":trend===-1?" ↓":""));
    const area = grid?.area(rise);
    note.textContent = failed ? "Water layer unavailable" : !grid ? "Loading terrain…" :
      area > 0 ? (area < 0.01 ? "<0.01" : area.toFixed(2))+" km² flooded · illustrative" :
      rise ? "Within banks · 0.00 km² flooded" :
      "No measured height · "+(GL?"View in 3D":"View river");
    if (GL) map.triggerRepaint();
    else flat?.();
  }
  async function load() {
    loading=true;
    failed=false;
    try {
      const response=await fetch("/geo/musi.bin");
      if (!response.ok) throw Error("Water grid unavailable");
      grid=readGrid(await response.arrayBuffer());
      if (GL) map.addLayer(waterLayer(grid,state,GL,reduced));
      else flat=flatWater(map,box,grid,state);
    } catch (e) {
      failed=true;
      console.warn("Musi preview unavailable",e);
    } finally {
      loading=false;
    }
    paint();
  }
  return {
    focus,
    redraw() { flat?.(); },
    update(visible, metres, feed) {
      const reading=riverReading(metres,feed);
      const next=JSON.stringify([visible,reading]);
      if (next===signature) return;
      signature=next;
      const entering = visible && !state.visible;
      Object.assign(state,{visible,reading});
      if (entering && !loading && (!grid || failed)) void load();
      paint();
    },
  };
}
