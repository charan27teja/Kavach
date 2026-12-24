// The living heat layer: water that moves, fire that flickers, ground that shakes.
// Colour is how bad it is, the size of a spot is how many people still wait there. Both come only from open reports.
// A small canvas holds the danger field (0 to 1, four steps). It is redrawn when the map moves. A shader then
// moves only its surface, so a spot never leaves its place and a shallow one never turns into a deep one.
const RATE = 1000 / 30, FIELD = 0.34, GROW = 900;
const styles = { jal: 0, agni: 1, bhu: 2 };

// One soft stamp per step. The peak is the step itself, and "lighten" keeps the highest value where spots meet.
const stamps = [1, 2, 3, 4].map((step) => {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const g = c.getContext("2d"), fade = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [at, k] of [[0, 1], [0.24, 0.93], [0.5, 0.6], [0.76, 0.22], [1, 0]]) { const v = Math.round(255 * (step / 4) * k); fade.addColorStop(at, `rgb(${v},${v},${v})`); }
  g.fillStyle = fade;
  g.fillRect(0, 0, 96, 96);
  return c;
});

const vertex = `#version 300 es
in vec2 at; out vec2 uv; void main(){uv=vec2(at.x,-at.y)*.5+.5;gl_Position=vec4(at,0.,1.);}`;
const fragment = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color;
uniform sampler2D field; uniform vec2 size; uniform float time, look, unit; uniform vec2 origin; uniform vec4 wave[4];
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float cloud(vec2 p){return noise(p)*.55+noise(p*2.1+7.3)*.3+noise(p*4.3+3.1)*.15;}
vec3 ramp(float v){vec3 a=vec3(1.,.812,.271),b=vec3(1.,.576,.149),c=vec3(.973,.341,.161),d=vec3(.733,.094,.263);
  return v<.5?mix(a,b,smoothstep(.25,.47,v)):mix(mix(b,c,smoothstep(.5,.72,v)),d,smoothstep(.75,.95,v));} // each step reaches its own colour at its middle
void main(){
  vec2 px=uv*size, p=(px-origin)/unit; vec2 push=vec2(0.); float lift=0., glint=0.;
  if(look<.5){ // water: slow swell at the edge, thin light lines on top
    float a=cloud(p*1.6+vec2(time*.09,time*.05)), b=cloud(p*1.6+vec2(-time*.07,time*.08)+9.);
    push=(vec2(a,b)-.5)*unit*.3;
    float w=abs(cloud(p*4.2+vec2(time*.16,-time*.1))-cloud(p*4.2-vec2(time*.12,time*.09)+4.));
    glint=smoothstep(.05,.0,w)*.34;
  }else if(look<1.5){ // fire: licks upward, brighter and darker at once
    float a=cloud(vec2(p.x*2.6,p.y*1.7+time*.95)), b=cloud(vec2(p.x*5.2+3.,p.y*3.+time*1.7));
    push=vec2((a-.5)*.24,(a*.75+b*.25-.42)*.5)*unit; lift=(b-.5)*.12; glint=smoothstep(.62,.86,b)*.32;
  }else{ // broken ground: short rings run out of every spot
    push=(vec2(cloud(p*3.),cloud(p*3.+5.))-.5)*unit*.2;
  }
  float v=texture(field,(px+push)/size).r; v=clamp(v+lift*smoothstep(.1,.5,v),0.,1.);
  if(look>1.5){ float d=texture(field,uv).r; float ring=sin((1.-d)*24.-time*4.2); glint=smoothstep(.55,1.,ring)*.5*smoothstep(.03,.2,d); }
  float body=smoothstep(.02,.24,v);
  vec3 c=mix(ramp(v),vec3(1.),glint*(look<.5?.85:.6)); float alpha=body*(look>.5&&look<1.5?.82:.74)+glint*body*.12;
  // Shock waves from an epicentre: x, y in pixels, how far it reaches, how strong.
  for(int i=0;i<4;i++){ if(wave[i].w<=0.)continue; float d=length((px-wave[i].xy)*vec2(1.,1.)), t=fract(time*.16+float(i)*.31);
    for(int k=0;k<3;k++){ float r=fract(t+float(k)/3.); float ring=smoothstep(7.,0.,abs(d-r*wave[i].z))*(1.-r)*(1.-r)*wave[i].w; c=mix(c,vec3(.46,.31,.18),ring*(1.-alpha)); alpha=max(alpha,ring*.62);} }
  color=vec4(c*alpha,alpha);
}`;

/** Lays the layer over `box`. Gives back null when the browser cannot draw it, so the caller can show the still one. */
export function dangerLayer(after) {
  const canvas = document.createElement("canvas");
  canvas.className = "heat-surface danger-surface";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) return null;
  let program, places;
  function build() {
    program = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const x = gl.createShader(kind); gl.shaderSource(x, code); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(program, x); }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, "at");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    places = Object.fromEntries(["size", "time", "look", "unit", "origin", "wave"].map((n) => [n, gl.getUniformLocation(program, n)]));
  }
  try { build(); } catch (error) { console.warn("The moving heat layer is off.", error.message); return null; }
  after.after(canvas);

  const field = document.createElement("canvas"), ctx = field.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)");
  let spots = new Map(), waves = [], look = 0, view = null, frame = 0, drawn = 0, stale = true;
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(frame); frame = 0; });
  canvas.addEventListener("webglcontextrestored", () => { build(); stale = true; wake(); });

  const smooth = (k) => k * k * (3 - 2 * k);
  /** A spot grows in, follows its number of people, and shrinks away when the last one is safe. */
  function power(s, now) { const k = Math.min(1, (now - s.since) / GROW); return s.from + (s.to - s.from) * smooth(still.matches ? 1 : k); }
  function paint(now) {
    const { width, height, project, zoom, shapeOf } = view, w = Math.max(1, Math.round(width * FIELD)), h = Math.max(1, Math.round(height * FIELD));
    if (field.width !== w || field.height !== h) { field.width = w; field.height = h; }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighten";
    const metre = spots.size ? (512 * 2 ** zoom) / (40075017 * Math.cos(([...spots.values()][0].lat * Math.PI) / 180)) : 0, reach = Math.max(76, 235 * metre);
    for (const [id, s] of spots) {
      const p = power(s, now);
      if (p <= 0.01 && s.to === 0) { spots.delete(id); continue; }
      const at = project(s), size = reach * p * FIELD, far = reach * 2.4;
      if (at.x < -far || at.x > width + far || at.y < -far || at.y > height + far) continue;
      const stamp = stamps[s.level - 1];
      ctx.globalAlpha = Math.min(1, p * 1.6);
      ctx.drawImage(stamp, at.x * FIELD - size, at.y * FIELD - size, size * 2, size * 2);
      // Close up the spot follows the streets around it.
      if (metre * 400 > 40) for (const q of shapeOf(s)) { if (q.w > 0.2) { const o = project(q), r = size * 0.72 * q.w; ctx.globalAlpha = Math.min(1, p) * q.w; ctx.drawImage(stamp, o.x * FIELD - r, o.y * FIELD - r, r * 2, r * 2); } }
    }
    view.unit = Math.max(60, reach);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, field);
  }
  const moving = (now) => [...spots.values()].some((s) => now - s.since < GROW + 60);
  function render(now) {
    if (!view || gl.isContextLost()) return;
    if (stale || moving(now)) { paint(now); stale = false; }
    const { width, height, project, unit, zoom } = view, W = Math.round(width * 0.66), H = Math.round(height * 0.66);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!spots.size && !waves.length) return;
    // The pattern hangs on a place, not on the screen, so it does not swim when the map moves.
    const anchor = spots.size ? project([...spots.values()][0]) : { x: 0, y: 0 }, list = new Float32Array(16);
    waves.slice(0, 4).forEach((q, i) => { const p = project(q); list.set([p.x, p.y, Math.max(width, height) * (zoom > 14 ? 1.4 : 0.62), 1], i * 4); });
    gl.uniform2f(places.size, width, height);
    gl.uniform1f(places.time, still.matches ? 2 : (now / 1000) % 3600);
    gl.uniform1f(places.look, look);
    gl.uniform1f(places.unit, unit ?? 80);
    gl.uniform2f(places.origin, anchor.x, anchor.y);
    gl.uniform4fv(places.wave, list);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function tick(now) {
    frame = 0;
    if (document.hidden || (!spots.size && !waves.length) || !canvas.offsetWidth) return;
    if (now - drawn >= RATE - 2) { drawn = now; render(now); }
    if (!still.matches || moving(now)) frame = requestAnimationFrame(tick);
  }
  function wake() { if (!frame) frame = requestAnimationFrame(tick); }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });

  return {
    canvas,
    /** Called with every movement of the map, so the layer sits still on the ground. */
    follow(next) { view = { ...next, unit: view?.unit }; stale = true; if (spots.size || waves.length) { drawn = performance.now(); render(drawn); wake(); } },
    /** cells: { id, lat, lng, level 1–4, size 0–1 }. quakes: { lat, lng }. */
    show(cells, key, quakes = []) {
      const now = performance.now(), fresh = new Set(cells.map((c) => c.id));
      if (styles[key] !== look) { spots = new Map(); look = styles[key]; }
      for (const c of cells) { const old = spots.get(c.id), to = 0.62 + 0.55 * c.size; if (!old || old.to !== to || old.level !== c.level) spots.set(c.id, { ...c, from: old ? power(old, now) : 0, to, since: now }); }
      for (const [id, s] of spots) if (!fresh.has(id) && s.to) spots.set(id, { ...s, from: power(s, now), to: 0, since: now });
      waves = quakes;
      stale = true;
      if (!spots.size && !waves.length) render(now);
      wake();
    },
  };
}
