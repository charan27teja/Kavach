// One physically based material family for the close-up city. Every surface samples the same two
// texture arrays, so the ground, walls and landmarks agree on light, grain and weathering.
import * as T from "three";

// Index = array layer. Metres covered by one repeat of each scan.
export const LAYERS = ["asphalt", "dirt", "grass", "paving", "concrete", "plaster", "stucco", "ashlar", "marble", "rubble", "rock", "masonry"];
const METRES = [6, 4, 5, 3, 4, 3, 5, 4, 3, 2.4, 10, 3, 1];
const SMOOTH = LAYERS.length; // Past the last scan: paint, metal and glass.

export function textures(anisotropy, compact, done) {
  const size = compact ? 512 : 1024,
    n = LAYERS.length;
  const make = (srgb) => {
    const t = new T.DataArrayTexture(new Uint8Array(4 * n).fill(srgb ? 137 : 128), 1, 1, n);
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const uniforms = {
    albedoMaps: { value: make(true) },
    normalMaps: { value: make(false) },
    layerMetres: { value: METRES },
  };
  const read = async (name) => {
    const response = await fetch(new URL("./tex/" + name, import.meta.url));
    if (!response.ok) throw Error("Missing texture " + name);
    const image = await createImageBitmap(await response.blob(), {
      resizeWidth: size,
      resizeHeight: size,
      resizeQuality: "high",
      colorSpaceConversion: "none",
    });
    const canvas = new OffscreenCanvas(size, size);
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    pen.drawImage(image, 0, 0);
    image.close();
    return pen.getImageData(0, 0, size, size).data;
  };
  async function load(suffix, srgb) {
    const data = new Uint8Array(size * size * 4 * n);
    // Two at a time keeps decoding off the interaction path on phones.
    for (let i = 0; i < n; i += 2)
      await Promise.all(
        [i, i + 1].map(async (k) => data.set(await read(String(k).padStart(2, "0") + suffix), k * size * size * 4)),
      );
    const t = new T.DataArrayTexture(data, size, size, n);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.anisotropy = anisotropy;
    t.generateMipmaps = true;
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }
  Promise.all([load("c.webp", true), load("n.jpg", false)])
    .then(([c, m]) => {
      uniforms.albedoMaps.value.dispose();
      uniforms.normalMaps.value.dispose();
      uniforms.albedoMaps.value = c;
      uniforms.normalMaps.value = m;
      done();
    })
    .catch((e) => console.warn("Surface textures unavailable", e.message));
  return uniforms;
}

const common = `
precision highp sampler2DArray;
uniform sampler2DArray albedoMaps;
uniform sampler2DArray normalMaps;
uniform float layerMetres[13];
uniform mat3 normalMatrix;
varying vec3 vLocal;
varying vec3 vLocalNormal;
float gRough, gMetal, gOcclude;
vec3 gNormal, gGlow;
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return .5*noise2(p)+.3*noise2(p*2.7+7.1)+.2*noise2(p*6.3+3.7); }
vec3 linear3(vec3 c){ return c*c*(c*.305306+.682171)+c*.012523; }
// Scans are stored around a neutral quarter grey, so a tint is the true average colour.
vec3 scan(vec2 uv,float layer,vec2 dx,vec2 dy){ return textureGrad(albedoMaps,vec3(uv,layer),dx,dy).rgb*4.; }
vec3 bump(vec2 uv,float layer,vec2 dx,vec2 dy){ vec3 t=textureGrad(normalMaps,vec3(uv,layer),dx,dy).rgb; t.xy=t.xy*2.-1.; return t; }
void surfaceAt(vec3 p,vec3 n,float layer,vec3 tint,float strength,out vec3 colour,out vec3 normalOut,out float rough){
  normalOut=n; colour=tint; rough=.6;
  if(layer>11.5) return;
  float s=1./layerMetres[int(layer+.5)];
  vec3 q=p*s, dx=dFdx(q), dy=dFdy(q);
  vec3 w=pow(abs(n),vec3(8.)); w/=w.x+w.y+w.z;
  vec3 c=vec3(0.), b=vec3(0.); float r=0.;
  if(w.x>.02){ vec2 u=vec2(-q.z,q.y)*vec2(sign(n.x),1.); vec2 a=vec2(-dx.z,dx.y)*vec2(sign(n.x),1.), e=vec2(-dy.z,dy.y)*vec2(sign(n.x),1.);
    c+=w.x*scan(u,layer,a,e); vec3 t=bump(u,layer,a,e); b+=w.x*vec3(0.,t.y,-t.x*sign(n.x)); r+=w.x*t.z; }
  if(w.y>.02){ vec2 u=vec2(q.x,-q.z); c+=w.y*scan(u,layer,vec2(dx.x,-dx.z),vec2(dy.x,-dy.z)); vec3 t=bump(u,layer,vec2(dx.x,-dx.z),vec2(dy.x,-dy.z)); b+=w.y*vec3(t.x,0.,-t.y); r+=w.y*t.z; }
  if(w.z>.02){ vec2 u=vec2(q.x*sign(n.z),q.y); vec2 a=vec2(dx.x*sign(n.z),dx.y), e=vec2(dy.x*sign(n.z),dy.y);
    c+=w.z*scan(u,layer,a,e); vec3 t=bump(u,layer,a,e); b+=w.z*vec3(t.x*sign(n.z),t.y,0.); r+=w.z*t.z; }
  colour=tint*c; normalOut=normalize(n+b*strength); rough=r;
}
`;

function patch(material, shared, key, { vertexHead = "", vertex = "", head = "", body, smooth = false }) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLocal;\nvarying vec3 vLocalNormal;\n" + vertexHead)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLocal=position; vLocalNormal=normal;\n" + vertex);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + common + head)
      .replace("#include <map_fragment>", "gRough=.8; gMetal=0.; gOcclude=1.; gGlow=vec3(0.); gNormal=normalize(vLocalNormal);\n{\n" + body + "\n}")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(gRough,.04,1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=gMetal;")
      .replace("#include <normal_fragment_maps>", smooth ? "" : "normal=normalize(normalMatrix*gNormal)*faceDirection;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=gGlow;")
      .replace(
        "#include <aomap_fragment>",
        "reflectedLight.indirectDiffuse*=gOcclude; reflectedLight.indirectSpecular*=mix(gOcclude*gOcclude,1.,.15); reflectedLight.directDiffuse*=mix(1.,gOcclude,.35);",
      );
  };
  return material;
}

/** Landmark masonry. Each vertex carries a tint, baked occlusion, scan layer, roughness and metalness. */
export function masonry(shared) {
  return patch(new T.MeshStandardMaterial({ side: T.DoubleSide, envMapIntensity: 1 }), shared, "kavach-masonry", {
    vertexHead: "attribute vec4 tint; attribute vec4 look; varying vec4 vTint; flat varying vec4 vLook;",
    vertex: "vTint=tint; vLook=look;",
    head: "varying vec4 vTint; flat varying vec4 vLook;",
    body: `
  float layer=floor(vLook.x+.5), ao=vTint.a;
  vec3 tint=linear3(vTint.rgb), c, n; float r;
  vec3 base=normalize(vLocalNormal)*(gl_FrontFacing?1.:-1.);
  surfaceAt(vLocal,base,layer,tint,.85,c,n,r);
  bool porous=layer>3.5&&layer<11.5&&abs(layer-8.)>.5;
  if(porous){
    // Rain streaks below ledges, soot in the recesses and lichen on upward faces.
    float streak=noise2(vec2((vLocal.x+vLocal.z)*1.7,vLocal.y*.16))*noise2(vec2((vLocal.x-vLocal.z)*4.1,vLocal.y*.33+9.));
    float patchy=fbm(vLocal.xz*.21+vLocal.y*.17);
    float age=vLook.w/255.;
    c*=mix(vec3(1.),vec3(.74,.69,.61),age*smoothstep(.22,.68,streak)*(1.-.6*abs(base.y)));
    c*=mix(1.,.88+.24*patchy,age);
    c*=mix(vec3(1.),vec3(.62,.56,.49),age*smoothstep(.5,.1,ao)*.7);
    c=mix(c,c*vec3(.62,.61,.55),age*smoothstep(.55,1.,base.y)*smoothstep(.35,.75,patchy)*.6);
  }
  diffuseColor.rgb=c;
  gNormal=n*(gl_FrontFacing?1.:-1.);
  gRough=vLook.y>0.?vLook.y/255.:r;
  gMetal=vLook.z/255.;
  gOcclude=ao;`,
  });
}

/** Terrain close to the camera: scanned asphalt, soil, turf and paving blended by the mapped street mask. */
export function ground(shared, region) {
  const m = new T.MeshStandardMaterial({
    // Opaque pass with blending, so it tests against the walls' depth yet fades into the map at the rim.
    blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 40,
  });
  return patch(m, { ...shared, ...region }, "kavach-ground", {
    head: `uniform sampler2D streets; uniform sampler2D land; uniform sampler2D aerial; uniform float reach; uniform vec2 origin;`,
    body: `
  vec2 uv=(vLocal.xz+reach)/(2.*reach);
  float edge=length(vLocal.xz)/reach;
  if(edge>.995) discard;
  vec3 s=texture2D(streets,uv).rgb, l=texture2D(land,uv).rgb;
  vec3 sky=texture2D(aerial,uv).rgb;
  vec2 w=vLocal.xz+origin;
  vec3 p=vec3(w.x,0.,w.y), up=normalize(vLocalNormal);
  float grain=fbm(w*.09), fine=noise2(w*1.3);
  // The satellite pixel sets the neighbourhood's hue. The scans supply everything below ten metres.
  float shade=clamp(.45+dot(sky,vec3(.3,.5,.2))*2.1,.6,1.25);
  vec3 hue=sky/max(.03,dot(sky,vec3(.333)));
  // Woods are dark from above, so greenness is measured against the pixel's own brightness: woods 0 to .4, roofs -.2, red soil below -.8.
  float tint=(sky.g*1.05-max(sky.r,sky.b*1.02))/max(sky.g,.004);
  float leafy=smoothstep(-.25,.15,tint)*(1.-smoothstep(.09,.2,sky.g));
  vec3 soil=vec3(.285,.210,.134)*mix(vec3(1.),hue,.3)*shade*(.78+.44*fine);
  vec3 ca,cb,na,nb; float ra,rb;
  surfaceAt(p,vec3(0.,1.,0.),1.,soil,.8,ca,na,ra);
  float hard=smoothstep(.36,.62,grain+.16*fine)*(1.-leafy);
  surfaceAt(p,vec3(0.,1.,0.),3.,vec3(.262,.226,.180)*shade*(.8+.4*fine),.8,cb,nb,rb);
  vec3 c=mix(ca,cb,hard*.85), n=mix(na,nb,hard*.85); float r=mix(ra,rb,hard*.85);
  // Dry scrub spreads in patches wherever ground is left open. Only mapped parks are watered.
  float scrub=.5*smoothstep(.50,.72,fbm(w*.045+17.)+.12*fine)*(1.-l.b);
  float lawn=smoothstep(.45,.85,l.r)*mix(.15,1.,smoothstep(-.9,-.35,tint)), turf=clamp(max(max(l.r*(.55+.6*grain),leafy*(.6+.5*grain)),scrub),0.,1.);
  vec3 straw=mix(vec3(.235,.215,.10),vec3(.33,.27,.15),smoothstep(.3,.75,grain));
  surfaceAt(p,vec3(0.,1.,0.),2.,mix(mix(straw,vec3(.125,.145,.058),leafy*.85),mix(vec3(.16,.205,.075),vec3(.24,.24,.11),smoothstep(.35,.8,grain)),lawn),1.,cb,nb,rb);
  c=mix(c,cb,turf); n=mix(n,nb,turf); r=mix(r,rb,turf);
  float walk=smoothstep(.35,.65,l.b);
  surfaceAt(p,vec3(0.,1.,0.),3.,vec3(.325,.292,.245)*(.8+.4*grain),.9,cb,nb,rb);
  c=mix(c,cb,walk); n=mix(n,nb,walk); r=mix(r,rb,walk);
  float road=smoothstep(.36,.62,s.r);
  surfaceAt(p,vec3(0.,1.,0.),0.,vec3(.078,.077,.078)*(.75+.6*grain),.9,cb,nb,rb);
  // Dust gathers at the kerb and tyre lanes polish the middle.
  cb=mix(cb,vec3(.215,.182,.14),.6*(1.-smoothstep(.55,.98,s.r))*(.5+fine*.6)+.08);
  c=mix(c,cb,road); n=mix(n,nb,road); r=mix(r,rb,road);
  // Airport aprons are cast in slabs of 7.5 m with dark joints.
  float slab=smoothstep(.35,.65,s.b)*(1.-road);
  vec2 joint=abs(fract(w/7.5)-.5)*7.5, thin=max(fwidth(w),vec2(1e-3));
  float seam=max(smoothstep(3.7-thin.x,3.7,joint.x),smoothstep(3.7-thin.y,3.7,joint.y))*(1.-smoothstep(.3,1.6,max(thin.x,thin.y)));
  surfaceAt(p,vec3(0.,1.,0.),4.,vec3(.37,.355,.325)*(.84+.26*grain),.6,cb,nb,rb);
  cb*=(1.-.45*seam)*(.93+.14*hash2(floor(w/7.5)));
  c=mix(c,cb,slab); n=mix(n,nb,slab); r=mix(r,rb,slab);
  float paint=smoothstep(.3,.62,s.g)*(.5+.5*smoothstep(.18,.5,noise2(w*2.3)));
  c=mix(c,mix(vec3(.68,.67,.62),vec3(.72,.50,.09),smoothstep(.35,.65,s.b)),paint*max(road,slab)); r=mix(r,.6,paint);
  diffuseColor=vec4(c,1.-smoothstep(.84,.985,edge));
  gNormal=normalize(n+vec3(up.x,0.,up.z)*1.4);
  gRough=clamp(r*1.05,.35,1.);
  gOcclude=1.-.62*l.g;`,
  });
}

/** Buildings. Windows are cut into the wall in the shader, with parallax reveals, sills, blinds and sky reflections. */
export function facade(shared, region) {
  return patch(new T.MeshStandardMaterial({ side: T.FrontSide }), { ...shared, ...region }, "kavach-facade", {
    vertexHead: "attribute vec4 tint; attribute vec4 look; attribute vec4 bay; varying vec4 vTint; flat varying vec4 vLook; varying vec4 vBay; varying vec3 vToEye;",
    vertex: "vTint=tint; vLook=look; vBay=bay; vToEye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-position;",
    head: "varying vec4 vTint; flat varying vec4 vLook; varying vec4 vBay; varying vec3 vToEye; uniform float reach;\n// Coverage of a painted line of width w, at distance d, with pixels p across.\n#define LINE(d,w,p) (clamp((w*.5-abs(d))/(p)+.5,0.,1.)*min(1.,w/(p)*1.5))",
    body: `
  float edge=length(vLocal.xz)/reach;
  float layer=floor(vLook.x+.5), style=floor(vLook.y+.5), seed=vLook.z/255., floors=vLook.w;
  vec3 tint=linear3(vTint.rgb), base=normalize(vLocalNormal), c, n; float r;
  surfaceAt(vLocal,base,layer,tint,.6,c,n,r);
  gOcclude=vTint.a;
  float drip=noise2(vec2((vLocal.x+vLocal.z)*1.3,vLocal.y*.11))*noise2(vec2((vLocal.x-vLocal.z)*3.7,vLocal.y*.24));
  float wear=fbm(vLocal.xz*.35+vLocal.y*.3+seed*31.);
  if(style>4.5){
    vec2 q=vBay.xy, px=max(fwidth(q),vec2(1e-4)); float half0=vBay.z;
    if(style<5.5){                                    // Profiled metal sheet.
      float f=fract(q.x*2.6), fade=1.-smoothstep(.2,.55,px.x*2.6);
      float rib=smoothstep(0.,.14,f)*(1.-smoothstep(.24,.4,f)), lap=1.-smoothstep(.02,.02+px.x,abs(fract(q.x/3.3)-.5)*3.3);
      c=tint*(.80+.30*rib*fade+.06*(1.-fade))*(.84+.26*wear)*(1.-.18*lap*fade);
      c=mix(c,vec3(.17,.10,.06),smoothstep(.66,.86,wear)*.3); r=.46; gMetal=.30;
    }else if(style<6.5){                              // Flyover carriageway: u across, v along, half width, lanes.
      float grain=fbm(vLocal.xz*.09), width=2.*half0, k=max(1.,floor(width/3.3)), p0=px.x;
      c*=.75+.6*grain; c=mix(c,vec3(.215,.182,.14),.5*smoothstep(half0-1.1,half0,abs(q.x)));
      float mark=LINE(abs(q.x)-(half0-.42),.16,p0);
      float dash=step(fract(q.y/9.),.334);
      if(vBay.w>1.5){ mark=max(mark,LINE(abs(q.x)-.15,.13,p0)); if(width>12.) mark=max(mark,LINE(abs(q.x)-width*.25,.15,p0)*dash); }
      else { float t=q.x/width+.5; for(float i=1.;i<4.;i++) if(i<k-.5) mark=max(mark,LINE((t-i/k)*width,.15,p0)*dash); }
      c=mix(c,vec3(.66,.65,.60),mark*(.55+.45*smoothstep(.18,.5,noise2(vLocal.xz*2.3))));
      float joint=LINE(fract(q.y/28.)*28.-14.,.12,px.y); c=mix(c,vec3(.05),joint*.7);
    }else if(style<7.5){                              // Rail track on a slab, or on ballast.
      float d=abs(q.x), bed=seed*255.;
      if(bed>.5){ float tie=smoothstep(.3,.3+px.y/.65,abs(fract(q.y/.65)-.5)*2.)*step(d,1.25); c=mix(c,vec3(.33,.31,.28),tie*(1.-smoothstep(.3,.8,px.y))*.8); }
      else { c*=.86+.2*wear; c=mix(c,c*.6,smoothstep(1.35,1.2,d)*.6); c=mix(c,vec3(.44,.42,.38),LINE(d-.72,.5,px.x)*.9); }
      float rail=LINE(d-.72,.09,px.x); c=mix(c,vec3(.23,.17,.13),rail); gMetal=.5*rail; r=mix(r,.35,rail);
    }else if(style<8.5){                              // Kerb stones painted black and cream.
      float fade=1.-smoothstep(.2,.6,px.x/1.9), band=mix(.5,smoothstep(.5-px.x/1.9,.5+px.x/1.9,abs(fract(q.x/1.9)-.5)*2.),fade);
      c=mix(vec3(.045),vec3(.55,.50,.38),band); c=mix(c,vec3(.30,.27,.22),smoothstep(.4,.7,wear)*.65);
    }else if(style<9.5){                              // Station wall: cast panels, louvres and lettering.
      float y=q.y/vBay.w, fade=1.-smoothstep(.02,.12,max(px.x,px.y));
      c*=.86+.22*wear; c*=mix(vec3(1.),vec3(.70,.65,.58),smoothstep(.2,.5,drip)*.55);
      float seam=max(LINE(fract(q.x/3.6)*3.6-1.8,.035,px.x),LINE(q.y-vBay.w*.52,.05,px.y)); c*=1.-.35*seam;
      float bay=floor(q.x/14.4), u=fract(q.x/14.4)*14.4, pick=hash2(vec2(bay,seed*31.+floor(vBay.w)));
      vec2 box=step(vec2(4.6,.20),vec2(u,y))*step(vec2(u,y),vec2(10.2,.44));
      float vent=box.x*box.y*step(.32,pick)*step(12.,vBay.z);
      float slat=.45+.55*smoothstep(.25,.6,abs(fract(q.y*5.)-.5)*2.); c=mix(c,vec3(.33,.31,.27)*mix(.75,slat,fade),vent);
      vec2 name=step(vec2(5.6,.62),vec2(u,y))*step(vec2(u,y),vec2(9.2,.74));
      float text=name.x*name.y*step(.40,noise2(vec2(q.x*5.5,bay*7.+floor(y*18.))))*step(.72,hash2(vec2(bay*3.1,vBay.w)))*step(12.,vBay.z);
      c=mix(c,vec3(.03,.06,.17),text*mix(.45,.9,fade));
    }else{                                            // Precast facing of a retaining wall.
      vec2 g=vec2(q.x/1.9+.5*mod(floor(q.y/1.5),2.),q.y/1.5), e=abs(fract(g)-.5)*vec2(1.9,1.5);
      float seam=max(LINE(e.x-.95,.05,px.x),LINE(e.y-.75,.05,px.y));
      c*=(.82+.28*wear)*(1.-.38*seam); c*=mix(vec3(1.),vec3(.66,.61,.54),smoothstep(.2,.5,drip)*.6);
    }
  }else if(style>0.5&&vBay.z>.01){
    vec2 cell=floor(vBay.xy), f=fract(vBay.xy), metres=vBay.zw;
    float id=hash2(cell+seed*97.);
    vec3 side=normalize(cross(vec3(0.,1.,0.),base));
    vec3 eye=normalize(vToEye);
    float facing=max(.12,dot(eye,base));
    vec2 slip=vec2(dot(eye,side),eye.y)/facing;
    vec2 blur=max(fwidth(vBay.xy),vec2(1e-4));
    float lod=smoothstep(.9,.28,max(blur.x,blur.y));
    bool shop=cell.y<.5&&cell.y>-.5&&style>1.5&&style<2.5, tower=style>2.5&&style<3.5;
    bool above=vBay.y>=floors||vBay.y<0.;             // Parapet, and the plinth on a slope.
    vec2 lo=vec2(.24,.30), hi=vec2(.76,.78);
    if(style<1.5&&id>.72){ lo=vec2(.12,.05); hi=vec2(.62,.80); }
    if(style>1.5&&style<2.5){ lo=vec2(.07,.26); hi=vec2(.93,.80); }
    if(style>3.5){ lo=vec2(.16,.22); hi=vec2(.84,.82); }
    if(shop){ lo=vec2(.05,.0); hi=vec2(.95,.70); }
    if(tower){ lo=vec2(.03,.22); hi=vec2(.97,.985); }
    if(style<1.5&&hash2(cell*1.7+seed*13.)<.13) hi=lo;
    float depth=tower?.05:shop?.5:.22;
    vec2 open=step(lo,f)*step(f,hi);
    vec2 soft=smoothstep(lo-blur,lo+blur,f)*(1.-smoothstep(hi-blur,hi+blur,f));
    float hole=soft.x*soft.y*(above?0.:1.);
    if(hole>.001){
      vec2 g=f-slip*depth/metres;                       // Where the ray reaches the recessed pane.
      vec2 inside=step(lo,g)*step(g,hi);
      float pane=mix(1.,inside.x*inside.y,lod);
      vec3 jamb=c*(g.y>hi.y?.36:g.y<lo.y?1.05:.62);
      vec2 t=clamp((g-lo)/(hi-lo),0.,1.);
      float bars=0.;
      if(!tower&&!shop){ vec2 e=blur*1.2/(hi-lo); float m=abs(fract(t.x*(style<1.5?2.:3.)+.5)-.5)/(style<1.5?2.:3.);
        bars=1.-smoothstep(.018,.018+e.x,m); bars=max(bars,1.-smoothstep(.035,.035+e.y,min(t.y,1.-t.y)));
        bars=max(bars,1.-smoothstep(.03,.03+e.x,min(t.x,1.-t.x)));
        if(style<1.5&&id<.5) bars=max(bars,.75*(1.-smoothstep(.12,.12+e.y*9.,abs(fract(t.y*9.)-.5)))*lod); }
      vec3 room=mix(vec3(.018,.021,.024),vec3(.10,.082,.058),step(.62,hash2(cell*3.1+seed)))*(.55+.9*t.y);
      float blind=hash2(cell*5.3+seed*7.);
      if(!shop&&blind>.45) room=mix(room,mix(vec3(.42,.38,.31),vec3(.26,.32,.36),step(.75,blind))*.55,step(1.-t.y,(blind-.4)*1.25));
      vec3 glass=room; float gr=.09, gm=0.;
      if(tower){ float cool=.5+.5*sin(seed*40.); glass=mix(vec3(.10,.17,.20),vec3(.13,.19,.27),cool)*(.75+.5*id); gm=.72; gr=.07+.05*id; }
      if(shop){
        float kind=hash2(vec2(cell.x,seed*19.));
        float slat=.75+.25*smoothstep(.2,.5,abs(fract(t.y*22.)-.5));
        glass=kind<.45?mix(vec3(.26,.28,.30),vec3(.12,.22,.33),step(.25,kind))*mix(.88,slat,lod):room*1.7+vec3(.05,.036,.02)*t.y;
        gr=kind<.45?.55:.2;
      }
      vec3 frame=style<1.5?mix(vec3(.23,.13,.075),vec3(.48,.47,.44),step(.4,seed)):vec3(.35,.36,.37);
      vec3 inner=mix(jamb,mix(glass,frame,bars),pane);
      c=mix(c,inner,hole);
      r=mix(r,mix(.85,mix(gr,.6,bars),pane),hole);
      gMetal=gm*pane*hole*(1.-bars);
      n=normalize(mix(n,normalize(base+.03*(vec3(id,hash2(cell+3.),hash2(cell+5.))-.5)),hole*pane));
      gOcclude*=mix(1.,.45+.55*smoothstep(0.,.35,hi.y-g.y),hole*(tower?.2:1.));
    }else if(!above){
      // Sill and lintel shading around each opening, plus the slab line between storeys.
      vec2 d=max(lo-f,f-hi)*metres; float gap=max(d.x,d.y);
      c*=1.-.16*smoothstep(.16,.02,gap)*lod;
      c*=1.-.10*smoothstep(.05,.0,abs(f.y-.985)*metres.y)*lod;
    }
    if(shop&&f.y>.72&&f.y<.96&&cell.y<floors){
      float brand=hash2(vec2(floor(vBay.x*.5),seed*53.)); vec3 board=brand<.2?vec3(.55,.05,.04):brand<.4?vec3(.04,.15,.40):brand<.55?vec3(.62,.42,.03):brand<.7?vec3(.03,.28,.14):vec3(.62,.60,.55);
      float rows=step(.35,noise2(vec2(vBay.x*vBay.z*3.2,cell.x*7.)))*step(.80,f.y)*step(f.y,.89);
      c=mix(board,vec3(.85),rows*lod*.8); r=.5; }
    if(!tower){
      c*=mix(vec3(1.),vec3(.60,.55,.49),smoothstep(.16,.52,drip)*(.18+.62*seed*seed));
      c*=.88+.24*wear;
      float foot=vBay.y*vBay.w; c*=mix(vec3(.66,.58,.49),vec3(1.),smoothstep(0.,1.3,foot+wear*.8-.35));
    }
  }else if(style<.5){
    c*=.70+.60*wear;
    if(base.y>.5&&floors<.5) c=mix(c,c*vec3(.50,.49,.46),smoothstep(.52,.74,fbm(vLocal.xz*.5+seed*9.))*.6);
  }
  diffuseColor.rgb=c; gNormal=n; gRough=r;`,
  });
}

/** Instanced street furniture, balconies and roof equipment, tinted per instance. */
export function fitting(shared, layer, rough = 0) {
  return patch(new T.MeshStandardMaterial({ side: T.FrontSide }), shared, "kavach-fitting-" + layer + "-" + rough, {
    vertexHead: "varying vec3 vWear;",
    vertex: `#ifdef USE_INSTANCING
  vWear=(instanceMatrix*vec4(position,1.)).xyz; vec3 grow=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vLocal=position*grow;
#else
  vWear=position;
#endif`,
    head: "varying vec3 vWear;",
    body: `
  vec3 c,n; float r; surfaceAt(vLocal,normalize(vLocalNormal),${layer.toFixed(1)},vec3(1.),.5,c,n,r);
  diffuseColor.rgb*=c*(.72+.5*fbm(vWear.xz*.6+vWear.y));
  gRough=${rough ? rough.toFixed(2) : "r"}; gNormal=normalize(vLocalNormal);`,
    smooth: true,
  });
}

export { SMOOTH };

/** Still water: green-brown depth, sky reflection and wind ripples fixed to the surface. */
export function lake(shared, region) {
  const m = new T.MeshStandardMaterial({
    side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 10, envMapIntensity: 1.25,
  });
  return patch(m, { ...shared, ...region }, "kavach-lake", {
    head: "uniform float reach; uniform vec2 origin;",
    body: `
  float edge=length(vLocal.xz)/reach; if(edge>.995) discard;
  vec2 w=vLocal.xz+origin;
  float e=.35, far=smoothstep(.0,1.6,length(fwidth(w)));
  #define SWELL(p) (noise2((p)*.55+noise2((p)*.13)*3.)*.55+noise2((p)*1.7+4.)*.28+noise2((p)*4.3+9.)*.12)
  float a=SWELL(w), b=SWELL(w+vec2(e,0.)), c=SWELL(w+vec2(0.,e));
  float gust=smoothstep(.3,.75,fbm(w*.012));
  gNormal=normalize(vec3((a-b)*(.10+.22*gust)*(1.-.75*far),e,(a-c)*(.10+.22*gust)*(1.-.75*far)));
  diffuseColor=vec4(mix(vec3(.022,.052,.045),vec3(.045,.075,.052),fbm(w*.02)),1.-smoothstep(.84,.985,edge));
  gRough=.10+.10*gust+.12*far; gMetal=.0;`,
  });
}
