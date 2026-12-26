// Draws the rescue vehicles and their routes into the map itself: real 3D models that stand on the street, turn with it
// and pull their trailer round the corner. Plain WebGL 2, so it works in every city, not only where the 3D city is.
import { headingAt, pointAt } from "./roads.js";

const rad = Math.PI / 180, SUN = [-0.414, 0.715, 0.564]; // the same afternoon sun as the 3D city
const mercX = (lng) => (lng + 180) / 360, mercY = (lat) => (1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2, metre = (lat) => 1 / (40075016.686 * Math.cos(lat * rad));
// Each vehicle: its model, its size, and its axles as [distance behind the middle, wheel radius, half track, steers].
const fleet = {
  ladder: { body: "engine", long: 8.6, wide: 2.42, high: 3.5, axles: [[-3.25, 0.5, 1.09, 1], [1.15, 0.5, 1.09, 0], [2.35, 0.5, 1.09, 0]], lights: [0, 2.95, -2.72, 0.5] },
  ground: { body: "truck", long: 6.8, wide: 2.34, high: 3.2, axles: [[-2.35, 0.56, 1.03, 1], [2.0, 0.56, 1.03, 0]], lights: [0, 2.9, -2.3, 0.45] },
  boat: { body: "pickup", long: 5.2, wide: 1.86, high: 2, axles: [[-1.66, 0.38, 0.85, 1], [1.5, 0.38, 0.85, 0]], lights: [0, 1.97, -0.2, 0.35], tow: { body: "trailer", load: "boat", hitch: 2.82, axle: 3.4, long: 5.6, wide: 2, load_at: [0, 0.72, 3.35], axles: [[3.4, 0.3, 0.98, 0]] } },
};

const meshes = {};
/** Reads a baked model. The format is that of scripts/hyderabad/models/kit.mjs. */
async function unpack(name) {
  const response = await fetch("/pehara/vehicles/" + name + ".bin");
  if (!response.ok) throw Error("Vehicle " + name + " " + response.status);
  const buffer = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), size = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))), n = head.vertices;
  let at = (4 + size + 3) & ~3;
  const take = (Type, count) => { const a = new Type(buffer, at, count); at = (at + a.byteLength + 3) & ~3; return a; };
  const packed = take(Uint16Array, 3 * n), position = new Float32Array(3 * n);
  for (let i = 0; i < 3 * n; i++) { if (i > 2) packed[i] += packed[i - 3]; position[i] = head.min[i % 3] + (packed[i] / 65535) * head.span[i % 3]; }
  const normal = take(Int8Array, 4 * n), tint = take(Uint8Array, 4 * n), look = take(Uint8Array, 4 * n), index = take(Uint32Array, head.indices);
  for (let i = 0, seen = 0; i < index.length; i++) { const back = index[i]; index[i] = seen - back; if (!back) seen++; }
  return { position, normal, tint, look, index };
}
const model = (name) => (meshes[name] ??= unpack(name).catch((e) => { delete meshes[name]; throw e; }));

const body = {
  vertex: `#version 300 es
precision highp float;
uniform mat4 clip, place; uniform vec3 eye;
in vec3 position; in vec4 normal, tint, look;
out vec3 n, v; out vec4 c; flat out vec3 kind;
void main(){ vec4 p=place*vec4(position,1.); gl_Position=clip*p; n=mat3(place)*normal.xyz; v=eye-p.xyz; c=tint; kind=vec3(look.x*255.,look.y,look.z); }`,
  fragment: `#version 300 es
precision highp float;
uniform vec3 sun; uniform vec4 lights; uniform float ghost;
in vec3 n, v; in vec4 c; flat in vec3 kind; out vec4 pixel;
vec3 sky(vec3 d){ vec3 up=mix(vec3(.83,.89,.95),vec3(.27,.47,.82),pow(clamp(d.y,0.,1.),.55)); vec3 land=mix(vec3(.46,.44,.41),vec3(.2,.19,.18),clamp(-d.y*1.6,0.,1.)); return mix(land,up,smoothstep(-.06,.08,d.y)); }
void main(){
  vec3 N=normalize(n), V=normalize(v); if(dot(N,V)<0.) N=-N;
  vec3 base=pow(c.rgb,vec3(2.2)); float ao=c.a, rough=max(.05,kind.y), metal=kind.z, NL=max(0.,dot(N,sun)), NV=max(.02,dot(N,V));
  float code=kind.x, on=0.;
  if(code>100.5&&code<101.5) on=lights.x; else if(code>101.5&&code<102.5) on=lights.y;
  else if(code>102.5&&code<103.5) on=.9; else if(code>103.5&&code<104.5) on=.25+.75*lights.w;
  else if(code>104.5&&code<105.5) on=max(0.,-lights.z); else if(code>105.5&&code<106.5) on=max(0.,lights.z);
  bool glass=code>109.5&&code<110.5;
  vec3 F0=mix(vec3(.045),base,metal), F=F0+(1.-F0)*pow(1.-NV,5.)*(1.-rough*.7);
  vec3 H=normalize(sun+V); float a=rough*rough, d=dot(N,H), k=d*d*(a*a-1.)+1., D=a*a/(3.1416*k*k);
  vec3 R=reflect(-V,N), seen=mix(sky(R),sky(N),rough*rough);
  vec3 lit=base*(1.-metal)*(vec3(1.,.93,.82)*1.85*NL*mix(.55,1.,ao)+sky(N)*.92*ao)+seen*F*mix(.35,1.,ao)*(glass?1.5:1.)+vec3(1.,.94,.84)*min(D,24.)*F*NL*.55;
  lit+=base*on*2.6+vec3(on*on)*.35*base;
  lit=(lit*(2.51*lit+.03))/(lit*(2.43*lit+.59)+.14);
  pixel=vec4(pow(clamp(lit,0.,1.),vec3(1./2.2)),1.)*ghost;
}`,
};
const ribbon = {
  vertex: `#version 300 es
precision highp float;
uniform mat4 clip; uniform vec3 eye; uniform float half_, lift, least; uniform vec2 screen;
in vec3 position; in vec2 across; in vec2 along;
out float side, far, wide;
// Far away, and where the ground is seen at a flat angle, the line keeps a readable width instead of breaking into dots.
void main(){ vec4 a=clip*vec4(position,1.), b=clip*vec4(position+vec3(across.x,0.,across.y)*half_,1.);
  wide=half_; if(a.w>0.&&b.w>0.) wide*=clamp(least/max(.001,length((b.xy/b.w-a.xy/a.w)*screen)),1.,9.); vec3 p=position+vec3(across.x,0.,across.y)*along.y*wide; p.y+=lift; gl_Position=clip*vec4(p,1.);
  vec3 near=p+normalize(eye-p)*min(6.,length(eye-p)*.2); vec4 q=clip*vec4(near,1.); gl_Position.z=q.z/q.w*gl_Position.w; // just in front of the road, so it never flickers
  side=along.y; far=along.x; }`,
  fragment: `#version 300 es
precision highp float;
uniform float half_, done, time, fade, total, marks; uniform vec2 turn; uniform vec3 colour;
in float side, far, wide; out vec4 pixel;
void main(){
  float w=abs(side)*wide, aa=fwidth(w), core=wide-min(1.6*aa,wide*.2);
  float shape=1.-smoothstep(wide-aa,wide,w), inner=1.-smoothstep(core-aa,core,w);
  float gone=1.-smoothstep(done-aa,done+aa,far);
  vec3 c=mix(vec3(1.),colour,inner);
  // Arrows that run towards the goal.
  float step_=half_*5.2, u=mod(far-time*half_*3.4-w*.85,step_)/half_, mark=smoothstep(0.,.18,u)*(1.-smoothstep(.62,.8,u))*(1.-smoothstep(.5,.62,abs(side)));
  c=mix(c,vec3(1.),mark*.42*marks*(1.-smoothstep(half_*.12,half_*.45,fwidth(far)))*inner*step(done+half_*2.,far)*step(far,total-half_));
  // The next turn, drawn on the street as one white arrow.
  float head=half_*2.3, tip=turn.y-far, onto=step(turn.x,far)*step(far,turn.y);
  float bar=(1.-smoothstep(half_*.3-aa,half_*.3,w))*step(head*.9,tip), point_=1.-smoothstep(-aa,aa,w-tip/head*half_*.98);
  c=mix(c,vec3(1.),onto*max(bar,step(tip,head)*point_)*step(done,far)*.97);
  float alpha=shape*fade;
  c=mix(c,vec3(.52,.6,.69),gone); alpha*=mix(1.,.42*inner,gone);
  pixel=vec4(c*alpha,alpha);
}`,
};
const patch = {
  vertex: `#version 300 es
precision highp float;
uniform mat4 clip, place; in vec2 corner; out vec2 uv;
void main(){ uv=corner; gl_Position=clip*(place*vec4(corner.x,0.,corner.y,1.)); }`,
  fragment: `#version 300 es
precision highp float;
uniform vec4 shape; uniform vec4 tone; uniform float mode; in vec2 uv; out vec4 pixel;
void main(){
  float a;
  if(mode<.5){ vec2 q=abs(uv*shape.xy)-shape.zw; float d=length(max(q,0.))+min(max(q.x,q.y),0.), soft=shape.x-shape.z; a=1.-smoothstep(-soft*.35,soft,d); a*=a; }
  else if(mode<1.5){ float r=length(uv); a=pow(max(0.,1.-r),2.2)+.5*pow(max(0.,1.-r),7.); }
  else { float r=length(uv); a=smoothstep(.98,.94,r)*(.16+.5*smoothstep(.84,.95,r)); }
  a*=tone.a; pixel=vec4(tone.rgb*a,mode>.5&&mode<1.5?0.:a);
}`,
};

const mul = (a, b) => { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
/** Metres around a spot, x east, y up, z south, to the screen. */
const frameAt = (matrix, lng, lat, up) => { const s = metre(lat); return mul(matrix, [s, 0, 0, 0, 0, 0, s, 0, 0, s, 0, 0, mercX(lng), mercY(lat), up * s, 1]); };
/** The camera inside such a frame: the one point that lands on neither x, y nor w. */
function eyeOf(m) {
  const [a, b, c] = [0, 1, 3].map((r) => [m[r], m[4 + r], m[8 + r]]), d = [-m[12], -m[13], -m[15]];
  const x = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], bc = x(b, c), ca = x(c, a), ab = x(a, b), det = a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2];
  return [0, 1, 2].map((i) => (d[0] * bc[i] + d[1] * ca[i] + d[2] * ab[i]) / det);
}
/** Turned to a heading, tipped towards the viewer on a flat map, scaled and moved. */
function pose(x, y, z, heading, k, tip = 0, bearing = 0, roll = 0) {
  const s = Math.sin(heading * rad), c = Math.cos(heading * rad), f = [c, 0, s], u = [0, 1, 0], b = [-s, 0, c];
  if (roll) for (const v of [f, u]) { const [p, q] = v === f ? [Math.cos(roll), Math.sin(roll)] : [Math.cos(roll), -Math.sin(roll)]; if (v === f) { v[0] *= p; v[2] *= p; v[1] = q; } else { v[0] = q * c; v[2] = q * s; v[1] = p; } }
  const ax = [Math.cos(bearing * rad), 0, Math.sin(bearing * rad)], C = Math.cos(-tip * rad), S = Math.sin(-tip * rad);
  const lean = ([p, q, r]) => { const d = ax[0] * p + ax[2] * r, o = [ax[1] * r - ax[2] * q, ax[2] * p - ax[0] * r, ax[0] * q - ax[1] * p]; return [0, 1, 2].map((i) => [p, q, r][i] * C + o[i] * S + ax[i] * d * (1 - C)); };
  const [i, j, l] = [f, u, b].map(tip ? lean : (v) => v);
  return [i[0] * k, i[1] * k, i[2] * k, 0, j[0] * k, j[1] * k, j[2] * k, 0, l[0] * k, l[1] * k, l[2] * k, 0, x, y, z, 1];
}
const swing = (a, b) => ((b - a + 540) % 360) - 180;

/** The graphics side. It knows nothing about maps, so a test page can use it too. */
export function painter(gl) {
  const link = ({ vertex, fragment }) => {
    const p = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, text]) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); return s; });
    ["position", "normal", "tint", "look"].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(parts.map((s) => gl.getShaderInfoLog(s)).join("\n") || gl.getProgramInfoLog(p));
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const { name } = gl.getActiveUniform(p, i); at[name] = gl.getUniformLocation(p, name); }
    return { p, at };
  };
  const solid = link(body), line = link(ribbon), quad = link(patch), ready = {}, square = gl.createVertexArray(), corners = gl.createBuffer();
  gl.bindVertexArray(square);
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(quad.p, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  function upload(name, m) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    [[m.position, 3, gl.FLOAT, false], [m.normal, 4, gl.BYTE, true], [m.tint, 4, gl.UNSIGNED_BYTE, true], [m.look, 4, gl.UNSIGNED_BYTE, true]].forEach(([data, n, type, norm], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, 0, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    ready[name] = { vao, n: m.index.length };
  }
  const waiting = new Set();
  /** Draws one model, or asks for it. */
  function put(name, clip, eye, place, lights, ghost = 1) {
    const m = ready[name];
    if (!m) return;
    gl.useProgram(solid.p);
    gl.uniformMatrix4fv(solid.at.clip, false, clip);
    gl.uniformMatrix4fv(solid.at.place, false, place);
    gl.uniform3fv(solid.at.eye, eye);
    gl.uniform3fv(solid.at.sun, SUN);
    gl.uniform4fv(solid.at.lights, lights);
    gl.uniform1f(solid.at.ghost, ghost);
    gl.bindVertexArray(m.vao);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
  }
  function flat(clip, place, shape, tone, mode) {
    gl.useProgram(quad.p);
    gl.uniformMatrix4fv(quad.at.clip, false, clip);
    gl.uniformMatrix4fv(quad.at.place, false, place);
    gl.uniform4fv(quad.at.shape, shape);
    gl.uniform4fv(quad.at.tone, tone);
    gl.uniform1f(quad.at.mode, mode);
    gl.bindVertexArray(square);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  return {
    /** Loads what a vehicle needs. */
    want(kind, done) {
      const f = fleet[kind], names = ["wheel", f.body, ...(f.tow ? [f.tow.body, f.tow.load] : [])].filter((n) => !ready[n] && !waiting.has(n));
      for (const n of names) { waiting.add(n); model(n).then((m) => { waiting.delete(n); if (!gl.isContextLost()) { upload(n, m); done(); } }, (e) => { waiting.delete(n); console.warn(e.message); }); }
      return !!ready[f.body] && !!ready.wheel && (!f.tow || (!!ready[f.tow.body] && !!ready[f.tow.load]));
    },
    /** One vehicle. `matrix` and `eye` belong to the frame at its middle. */
    vehicle(matrix, eye, { kind, heading, k, tip, bearing, steer = 0, roll = 0, trailer = heading, turn = 0, brake = 0, alert = 0, time = 0, glow = true }) {
      const f = fleet[kind], clip = new Float32Array(matrix), flash = (o) => alert * Math.pow(Math.max(0, Math.sin((time * 1.55 + o) * Math.PI * 2)), 3), blink = turn && time % 0.9 < 0.5 ? turn : 0, lights = [0.25 + 1.5 * flash(0), 0.25 + 1.5 * flash(0.5), blink, brake];
      const up = tip ? (f.long / 2) * k * Math.sin(tip * rad) * 0.8 : 0, h = heading * rad, back = [-Math.sin(h), Math.cos(h)], th = trailer * rad;
      const base = pose(0, up, 0, heading, k, tip, bearing), inside = (m, p) => Array.from(mul(m, p));
      // Shadows first: a tight one under the vehicle and a soft one away from the sun.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      const shade = (x, z, turn_, long, wide, high) => {
        const push = high * 0.42 * k;
        for (const [dx, dz, grow, dark] of [[-SUN[0] * push, -SUN[2] * push, 0.9, 0.26], [0, 0, 0.42, 0.44]]) { const w = (wide / 2 + grow) * k, l = (long / 2 + grow) * k; const m = pose(x + dx, 0.05 * k, z + dz, turn_, 1); for (let i = 0; i < 3; i++) { m[i] *= w; m[8 + i] *= l; } flat(clip, m, [w, l, w - grow * 1.5 * k, l - grow * 1.5 * k], [0.07, 0.11, 0.17, dark], 0); }
      };
      const hitch = f.tow && [back[0] * f.tow.hitch * k, back[1] * f.tow.hitch * k], along = f.tow && [-Math.sin(th), Math.cos(th)];
      if (f.tow) shade(hitch[0] + along[0] * 2.9 * k, hitch[1] + along[1] * 2.9 * k, trailer, 5.2, f.tow.wide, 1.3);
      shade(0, 0, heading, f.long, f.wide, f.high);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      // A wheel rolls about its axle first and is then steered, clockwise as seen from above.
      const wheels = (m, axles, gone) => {
        for (const [z, r, x, steers] of axles) for (const s of [-1, 1]) {
          const a = -gone / r, c = Math.cos(a), n = Math.sin(a), g = steers ? steer * rad : 0, C = Math.cos(g), S = Math.sin(g);
          put("wheel", clip, eye, inside(m, [C * r, 0, S * r, 0, -S * n * r, c * r, C * n * r, 0, -S * c * r, -n * r, C * c * r, 0, s * x, r, z, 1]), lights);
        }
      };
      put(f.body, clip, eye, base, lights);
      wheels(base, f.axles, roll);
      if (f.tow) {
        // The hitch keeps its place on the tipped pickup, and the trailer swings around it.
        const at = [base[8] * f.tow.hitch + base[12], base[9] * f.tow.hitch + base[13], base[10] * f.tow.hitch + base[14]], t = pose(...at, trailer, k, tip, bearing);
        put(f.tow.body, clip, eye, t, lights);
        put(f.tow.load, clip, eye, inside(t, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...f.tow.load_at, 1]), lights);
        wheels(t, f.tow.axles, roll);
      }
      if (!glow || !alert) return;
      // The beacons shine a little on the air around them.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      for (const [s, c, o] of [[-1, [0.12, 0.3, 1], 0], [1, [1, 0.12, 0.08], 0.5]]) {
        const [, y, z, x] = f.lights, p = [0, 1, 2].map((i) => base[i] * s * x + base[4 + i] * y + base[8 + i] * z + base[12 + i]), d = eye.map((v, i) => v - p[i]), l = Math.hypot(...d) || 1, n = d.map((v) => v / l), r = 1.7 * k, side = [n[2], 0, -n[0]], sl = Math.hypot(...side) || 1, a = side.map((v) => (v / sl) * r), b = [(n[1] * a[2] - n[2] * a[1]), (n[2] * a[0] - n[0] * a[2]), (n[0] * a[1] - n[1] * a[0])];
        const flat_ = Math.abs(n[1]) > 0.999 ? [r, 0, 0, 0, 0, 1, 0, 0, 0, 0, r, 0] : [...a, 0, 0, 0, 0, 0, ...b, 0];
        flat(clip, [...flat_, ...p.map((v, i) => v + n[i] * 0.4 * k), 1], [1, 1, 0, 0], [...c, 0.62 * flash(o)], 1);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
    /** A quiet disc under the vehicle that the desk follows or has chosen. */
    ring(matrix, r, colour, strength) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      flat(new Float32Array(matrix), [r, 0, 0, 0, 0, 1, 0, 0, 0, 0, r, 0, 0, 0.04, 0, 1], [1, 1, 0, 0], [...colour, strength], 2);
      gl.depthMask(true); gl.disable(gl.BLEND);
    },
    /** Prepares a route: a strip along the driven line, in metres around its first point. */
    strip(trip, height) {
      const n = trip.s.length, lng = trip.lng[0], lat = trip.lat[0], data = new Float32Array(n * 14), s = metre(lat), ox = mercX(lng), oy = mercY(lat);
      const x = new Float64Array(n), z = new Float64Array(n);
      for (let i = 0; i < n; i++) { x[i] = (mercX(trip.lng[i]) - ox) / s; z[i] = (mercY(trip.lat[i]) - oy) / s; }
      for (let i = 0; i < n; i++) {
        const p = Math.max(0, i - 2), q = Math.min(n - 1, i + 2), dx = x[q] - x[p], dz = z[q] - z[p], l = Math.hypot(dx, dz) || 1, y = height?.[i] ?? 0;
        for (const [j, side] of [[0, -1], [1, 1]]) data.set([x[i], y, z[i], -dz / l, dx / l, trip.s[i], side], (i * 2 + j) * 7);
      }
      const vao = gl.createVertexArray(), buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (const [name, size, at] of [["position", 3, 0], ["across", 2, 12], ["along", 2, 20]]) { const a = gl.getAttribLocation(line.p, name); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, gl.FLOAT, false, 28, at); }
      gl.bindVertexArray(null);
      return { vao, buffer, n: n * 2, lng, lat };
    },
    drop(strip) { gl.deleteBuffer(strip.buffer); gl.deleteVertexArray(strip.vao); },
    route(strip, matrix, eye, { half, least, screen, marks, done, total, time, colour, turn, hidden = 0.5 }) {
      gl.useProgram(line.p);
      gl.uniformMatrix4fv(line.at.clip, false, new Float32Array(matrix));
      gl.uniform3fv(line.at.eye, eye);
      for (const [name, v] of Object.entries({ half_: half, least, marks, lift: 0.3, done, time, total })) gl.uniform1f(line.at[name], v);
      gl.uniform2fv(line.at.turn, turn);
      gl.uniform2fv(line.at.screen, screen);
      gl.uniform3fv(line.at.colour, colour);
      gl.bindVertexArray(strip.vao);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      // Behind a building the route stays faintly visible.
      for (const [test, fade] of [[gl.GREATER, hidden], [gl.LEQUAL, 1]]) { gl.depthFunc(test); gl.uniform1f(line.at.fade, fade); gl.drawArrays(gl.TRIANGLE_STRIP, 0, strip.n); }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}

const BLUE = [0.098, 0.4, 0.98];
/** Whether a point lies in a ring of corners. */
const within = (ring, x, y) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) odd = !odd; } return odd; };
/**
 * Two layers: the routes, which belong under the street names, and the vehicles, which stand in front of everything.
 * show(list) takes { id, kind, point, heading } for a vehicle that stands, and { id, kind, track, colour } for one that drives.
 */
export function fleetLayer(map, reduced, failed) {
  let list = [], draw, chosen = "", now = 0, loop = 0, last = 0;
  const strips = new Map(), wheels = new Map();
  const ground = (lng, lat) => (map.getTerrain() ? map.queryTerrainElevation([lng, lat]) || 0 : 0);
  const raised = () => map.getPitch() > 5 && map.getZoom() > 15.4 && map.getLayer("raised-spans") && map.getLayoutProperty("raised-spans", "visibility") !== "none";
  /** Heights along a route: the ground, and the decks of the bridges it crosses. */
  function heights(trip) {
    const n = trip.s.length, h = new Float32Array(n), every = 8, high = raised();
    if (map.getTerrain()) {
      for (let i = 0; i < n; i += every) h[i] = ground(trip.lng[i], trip.lat[i]);
      h[n - 1] = ground(trip.lng[n - 1], trip.lat[n - 1]);
      for (let i = 0; i < n; i++) if (i % every && i !== n - 1) { const a = i - (i % every), b = Math.min(n - 1, a + every); h[i] = h[a] + ((h[b] - h[a]) * (i - a)) / (b - a); }
    }
    if (high && trip.bridge.includes(1)) {
      const decks = map.querySourceFeatures("scenery", { sourceLayer: "spans", filter: ["!", ["in", ["get", "kind"], ["literal", ["pier", "walk", "rail"]]]] }).flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).map(([ring]) => ({ ring, up: f.properties.t / 10 + 0.95, box: ring.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [180, 90, -180, -90]) })));
      const over = new Float32Array(n);
      for (let i = 0, was = 0; i < n; i++) {
        if (!trip.bridge[i]) { was = 0; continue; }
        const [x, y] = [trip.lng[i], trip.lat[i]], found = decks.filter(({ ring, box }) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && within(ring, x, y));
        over[i] = was = found.length ? Math.min(...found.map((d) => d.up)) : was;
      }
      for (let i = 0; i < n; i++) { let sum = 0, k = 0; for (let j = Math.max(0, i - 5); j <= Math.min(n - 1, i + 5); j++) { sum += over[j]; k++; } h[i] += Math.max(over[i], sum / k); }
    }
    return h;
  }
  function stripOf(v) {
    const { trip } = v.track, was = strips.get(v.id), rough = !!map.getTerrain() || raised(), key = rough ? "h" + Math.round(map.getZoom()) : "flat";
    if (was?.trip === trip && was.key === key && (!rough || now - was.born < 1500)) return was;
    const h = rough ? heights(trip) : null;
    if (was) draw.drop(was);
    const next = { ...draw.strip(trip, h), trip, key, h, born: now };
    strips.set(v.id, next);
    return next;
  }
  const settings = (gl) => { gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.enable(gl.DEPTH_TEST); gl.colorMask(true, true, true, true); };
  const pixels = (lat) => 512 * 2 ** map.getZoom() * metre(lat); // in one metre
  const clock = () => (reduced.matches ? 0.16 : (now / 1000) % 3600);
  const route = {
    id: "fleet-routes", type: "custom", renderingMode: "3d",
    onAdd(_, gl) { try { draw = painter(gl); } catch (e) { console.warn("Vehicles are shown as pictures.", e.message); failed(); } },
    render(gl, { defaultProjectionData: { mainMatrix } }) {
      now = performance.now();
      if (!draw) return;
      for (const [id, s] of strips) if (!list.some((v) => v.id === id && v.track)) { draw.drop(s); strips.delete(id); }
      settings(gl);
      const zoom = map.getZoom();
      for (const v of [...list].sort((a, b) => (a.id === chosen) - (b.id === chosen))) {
        if (!v.track || v.track.trip.straight) continue;
        const { trip } = v.track, { s, done } = v.track.read(now), strip = stripOf(v), px = pixels(strip.lat), frame = frameAt(mainMatrix, strip.lng, strip.lat, 0), next = trip.steps.find((t) => t.at > s + 2), reach = Math.max(15, 26 / px);
        if (done) continue;
        draw.route(strip, frame, eyeOf(frame), { half: Math.max(1.8, (v.id === chosen ? 8.5 : zoom < 13 ? 3.6 : 4.8) / px), least: 2.5 * (gl.drawingBufferWidth / map.getCanvas().clientWidth), screen: [gl.drawingBufferWidth / 2, gl.drawingBufferHeight / 2], marks: Math.max(0, Math.min(1, zoom - 14.6)), done: s, total: trip.total, time: reduced.matches ? 0 : clock(), colour: v.colour ?? BLUE, turn: next && next.kind !== "arrive" && zoom > 14.8 ? [next.at - reach, next.at + reach] : [-9, -9] });
      }
      gl.bindVertexArray(null);
    },
  };
  const cars = {
    id: "fleet", type: "custom", renderingMode: "3d",
    render(gl, { defaultProjectionData: { mainMatrix } }) {
      if (!draw || !list.length) return;
      const range = [...gl.getParameter(gl.DEPTH_RANGE)], zoom = map.getZoom(), tip = Math.max(0, 47 - map.getPitch()), bearing = map.getBearing(), time = clock();
      settings(gl);
      // In front of the city, so nobody has to look for a vehicle behind a wall.
      gl.depthRange(0, 0.04);
      gl.depthFunc(gl.LEQUAL);
      for (const { v, n, lng, lat, up, heading, trailer, steer, k } of list.filter((v) => !v.parked || zoom > 15.2 || v.id === chosen).map((v) => place(v, zoom)).sort((a, b) => b.lat - a.lat)) { // the nearest last
        if (!draw.want(v.kind, () => map.triggerRepaint())) continue;
        const frame = frameAt(mainMatrix, lng, lat, up), next = n && v.track.trip.steps.find((t) => t.at > n.s), near = next && next.kind !== "arrive" && next.at - n.s < 70;
        if (v.id === chosen) draw.ring(frame, 5 * k, BLUE, 0.42);
        draw.vehicle(frame, eyeOf(frame), { kind: v.kind, heading, trailer, k, tip, bearing, steer, roll: wheels.get(v.id)?.gone ?? 0, time, alert: v.track ? 1 : 0, brake: n && !n.moving ? 1 : 0, turn: near ? Math.sign(next.turn) : 0 });
      }
      gl.depthRange(range[0], range[1]);
      gl.bindVertexArray(null);
    },
  };
  /** Where a vehicle is and how it stands. From far away it is drawn larger than life, so it can be seen. */
  function place(v, zoom) {
    const f = fleet[v.kind], n = v.track?.read(now), p = n ? pointAt(v.track.trip, n.s) : v.point;
    const want = (zoom < 12 ? 40 : zoom < 16.5 ? 40 + (zoom - 12) * 7 : 72) * (v.id === chosen ? 1.55 : 1), k = Math.max(1.25, want / (f.tow ? 6.6 : 7.8) / pixels(p.lat));
    if (!n) return { v, ...p, up: ground(p.lng, p.lat), heading: v.heading ?? 236, trailer: v.heading ?? 236, steer: 0, k };
    const { trip } = v.track, span = Math.min(34, Math.max(3.4, f.long * k * 0.42)), heading = headingAt(trip, n.s, span), steer = Math.max(-34, Math.min(34, swing(heading, headingAt(trip, Math.min(trip.total, n.s + span * 0.8), span)) * 0.9));
    let trailer = heading;
    if (f.tow) { const back = Math.min(60, (f.tow.hitch + f.tow.axle) * k); trailer = n.s > back ? heading + Math.max(-46, Math.min(46, swing(heading, headingAt(trip, n.s - back * 0.55, back * 0.5)))) : heading; }
    const w = wheels.get(v.id) ?? { s: n.s, gone: 0 };
    wheels.set(v.id, { s: n.s, gone: w.gone + Math.min(1.2, Math.max(0, n.s - w.s)) / k });
    const h = strips.get(v.id)?.h, i = h && Math.min(h.length - 2, Math.floor((n.s / trip.total) * (h.length - 1)));
    return { v, n, ...p, up: h ? h[i] + (h[i + 1] - h[i]) * ((n.s / trip.total) * (h.length - 1) - i) : ground(p.lng, p.lat), heading, trailer, steer, k };
  }
  function beat(at) {
    loop = 0;
    if (!list.some((v) => v.track)) return;
    if (at - last > (reduced.matches ? 900 : chosen ? 15 : 31) && !document.hidden) { last = at; map.triggerRepaint(); }
    loop = requestAnimationFrame(beat);
  }
  return {
    route, cars,
    show(next) { list = next; map.triggerRepaint(); loop ||= requestAnimationFrame(beat); },
    choose(id) { if (chosen !== id) { chosen = id; map.triggerRepaint(); } },
  };
}
