// One physically based material family for the close-up city. Every surface samples the same two
// texture arrays, so the ground, walls and landmarks agree on light, grain and weathering.
import * as T from "three";

/** Mid-afternoon sun in the south-west: true for Hyderabad and it lights the walls a north-up view sees. */
export const SUN = new T.Vector3(-0.44, 0.76, 0.6).normalize();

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
  const plain = (r, g, b, a, srgb) => {
    const t = new T.DataArrayTexture(new Uint8Array(4 * 64).map((_, i) => [r, g, b, a][i % 4]), 1, 1, 64);
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const uniforms = {
    albedoMaps: { value: make(true) },
    normalMaps: { value: make(false) },
    layerMetres: { value: METRES },
    wallMaps: { value: plain(231, 231, 231, 255, true) },
    wallShapes: { value: plain(128, 128, 128, 0, false) },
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
  /**
   * The 64 baked walls, one per layer, so none bleeds into its neighbour. The paint mask travels in the
   * alpha of the colours, the gloss in the alpha of the shapes.
   */
  async function walls() {
    const cell = compact ? 128 : 256,
      side = 8 * cell,
      sheet = async (name) => {
        const response = await fetch(new URL("./tex/walls-" + name + ".webp", import.meta.url));
        if (!response.ok) throw Error("Missing texture walls-" + name);
        const image = await createImageBitmap(await response.blob(), { resizeWidth: side, resizeHeight: side, resizeQuality: "high", colorSpaceConversion: "none" }),
          pen = new OffscreenCanvas(side, side).getContext("2d", { willReadFrequently: true });
        pen.drawImage(image, 0, 0);
        image.close();
        return pen;
      };
    const [colours, shapes, masks] = [await sheet("c"), await sheet("n"), await sheet("m")],
      out = [new Uint8Array(side * side * 4), new Uint8Array(side * side * 4)];
    for (let i = 0; i < 64; i++) {
      // One wall at a time, with a breath in between.
      if (i % 8 === 7) await new Promise((r) => setTimeout(r));
      const [a, b, m] = [colours, shapes, masks].map((pen) => pen.getImageData((i % 8) * cell, Math.floor(i / 8) * cell, cell, cell).data);
      for (let k = 0; k < a.length; k += 4) (a[k + 3] = m[k]), (b[k + 3] = m[k + 1]);
      out[0].set(a, i * a.length), out[1].set(b, i * b.length);
    }
    for (const [slot, data, srgb] of [["wallMaps", out[0], true], ["wallShapes", out[1], false]]) {
      const t = new T.DataArrayTexture(data, cell, cell, 64);
      t.minFilter = T.LinearMipmapLinearFilter;
      t.magFilter = T.LinearFilter;
      t.anisotropy = anisotropy;
      t.generateMipmaps = true;
      if (srgb) t.colorSpace = T.SRGBColorSpace;
      t.needsUpdate = true;
      uniforms[slot].value.dispose();
      uniforms[slot].value = t;
    }
    done();
  }
  walls().catch((e) => console.warn("Wall pictures unavailable", e.message));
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
float gRough, gMetal, gOcclude, gSun;
vec3 gNormal, gGlow;
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return .5*noise2(p)+.3*noise2(p*2.7+7.1)+.2*noise2(p*6.3+3.7); }
vec3 linear3(vec3 c){ return c*c*(c*.305306+.682171)+c*.012523; }
vec3 rgb(float r,float g,float b){ return linear3(vec3(r,g,b)/255.); }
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
  colour=tint*mix(vec3(1.),c,SCAN); normalOut=normalize(n+b*strength*SCAN); rough=r;
}
`;

function patch(material, shared, key, { vertexHead = "", vertex = "", head = "", body, smooth = false, scan = 1 }) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLocal;\nvarying vec3 vLocalNormal;\n" + vertexHead)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLocal=position; vLocalNormal=normal;\n" + vertex);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n#define SCAN " + scan.toFixed(2) + "\n" + common + head)
      .replace("#include <map_fragment>", "gRough=.8; gMetal=0.; gOcclude=1.; gSun=1.; gGlow=vec3(0.); gNormal=normalize(vLocalNormal);\n{\n" + body + "\n}")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(gRough,.04,1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=gMetal;")
      .replace("#include <normal_fragment_maps>", smooth ? "" : "normal=normalize(normalMatrix*gNormal)*faceDirection;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=gGlow;")
      .replace(
        "#include <aomap_fragment>",
        "reflectedLight.indirectDiffuse*=gOcclude; reflectedLight.indirectSpecular*=mix(gOcclude*gOcclude,1.,.15); reflectedLight.directDiffuse*=mix(1.,gOcclude,.35)*gSun; reflectedLight.directSpecular*=gSun;",
      );
  };
  return material;
}

/** Landmark masonry. Each vertex carries a tint, baked occlusion, scan layer, roughness and metalness. */
export function masonry(shared) {
  return patch(new T.MeshStandardMaterial({ side: T.DoubleSide, envMapIntensity: 1 }), shared, "pehara-masonry", {
    vertexHead: "attribute vec4 tint; attribute vec4 look; varying vec4 vTint; flat varying vec4 vLook;",
    vertex: "vTint=tint; vLook=look;",
    head: "varying vec4 vTint; flat varying vec4 vLook;",
    scan: 0.8,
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
    float age=.7*vLook.w/255.;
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
  return patch(m, { ...shared, ...region }, "pehara-ground", {
    head: `uniform sampler2D streets; uniform sampler2D land; uniform sampler2D aerial; uniform sampler2D yard; uniform vec4 yardBox; uniform float yardTurn; uniform float reach; uniform vec2 origin;`,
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
  vec3 soil=vec3(.300,.238,.170)*mix(vec3(1.),hue,.3)*shade*(.80+.40*fine);
  vec3 ca,cb,na,nb; float ra,rb;
  surfaceAt(p,vec3(0.,1.,0.),1.,soil,.8,ca,na,ra);
  float hard=smoothstep(.36,.62,grain+.16*fine)*(1.-leafy);
  surfaceAt(p,vec3(0.,1.,0.),3.,vec3(.300,.275,.238)*shade*(.8+.4*fine),.8,cb,nb,rb);
  vec3 c=mix(ca,cb,hard*.85), n=mix(na,nb,hard*.85); float r=mix(ra,rb,hard*.85);
  // Dry scrub spreads in patches wherever ground is left open. Only mapped parks are watered.
  float scrub=.5*smoothstep(.50,.72,fbm(w*.045+17.)+.12*fine)*(1.-l.b);
  float lawn=smoothstep(.45,.85,l.r)*mix(.15,1.,smoothstep(-.9,-.35,tint)), turf=clamp(max(max(l.r*(.55+.6*grain),leafy*(.6+.5*grain)),scrub),0.,1.);
  vec3 straw=mix(vec3(.150,.170,.066),vec3(.27,.245,.125),smoothstep(.35,.8,grain));
  surfaceAt(p,vec3(0.,1.,0.),2.,mix(mix(straw,vec3(.085,.115,.042),leafy*.85),mix(vec3(.105,.160,.050),vec3(.17,.20,.075),smoothstep(.35,.8,grain)),lawn),1.,cb,nb,rb);
  c=mix(c,cb,turf); n=mix(n,nb,turf); r=mix(r,rb,turf);
  float walk=smoothstep(.35,.65,l.b);
  surfaceAt(p,vec3(0.,1.,0.),3.,vec3(.325,.292,.245)*(.8+.4*grain),.9,cb,nb,rb);
  c=mix(c,cb,walk); n=mix(n,nb,walk); r=mix(r,rb,walk);
  // An earth track: two worn wheel lines, with the ground showing through between them.
  float track=smoothstep(.10,.24,s.r)*(1.-smoothstep(.34,.42,s.r))*(1.-smoothstep(.02,.1,max(s.g,s.b)));
  surfaceAt(p,vec3(0.,1.,0.),1.,vec3(.385,.282,.180)*(.8+.3*grain+.14*fine),.5,cb,nb,rb);
  c=mix(c,cb,track*.85); n=mix(n,nb,track*.85); r=mix(r,rb,track);
  float road=smoothstep(.36,.62,s.r);
  surfaceAt(p,vec3(0.,1.,0.),0.,vec3(.118,.114,.113)*(.78+.5*grain),.9,cb,nb,rb);
  // Dust gathers at the kerb and tyre lanes polish the middle.
  cb=mix(cb,vec3(.260,.228,.186),.6*(1.-smoothstep(.55,.98,s.r))*(.5+fine*.6)+.08);
  c=mix(c,cb,road); n=mix(n,nb,road); r=mix(r,rb,road);
  // Airport aprons are cast in slabs of 7.5 m with dark joints.
  float slab=smoothstep(.35,.65,s.b)*(1.-road);
  vec2 joint=abs(fract(w/7.5)-.5)*7.5, thin=max(fwidth(w),vec2(1e-3));
  float seam=max(smoothstep(3.7-thin.x,3.7,joint.x),smoothstep(3.7-thin.y,3.7,joint.y))*(1.-smoothstep(.3,1.6,max(thin.x,thin.y)));
  surfaceAt(p,vec3(0.,1.,0.),4.,vec3(.37,.355,.325)*(.84+.26*grain),.6,cb,nb,rb);
  cb*=(1.-.45*seam)*(.93+.14*hash2(floor(w/7.5)));
  c=mix(c,cb,slab); n=mix(n,nb,slab); r=mix(r,rb,slab);
  // Grounds surveyed by hand: earth, turf, sand and concrete slabs of 4.5 m laid along the campus grid.
  vec2 y=(vLocal.xz-yardBox.xy)/max(yardBox.zw,vec2(1.));
  float inside=step(1.5,yardBox.z)*step(0.,y.x)*step(y.x,1.)*step(0.,y.y)*step(y.y,1.);
  vec3 g=texture2D(yard,y).rgb*inside;
  // Two full channels stand for paving: red and blue for dark granite setts, green and blue for bands of red stone, all three for asphalt.
  float mid=max(g.r,g.g), tar=smoothstep(.8,.95,min(g.r,min(g.g,g.b))), pave=smoothstep(.55,.8,g.b)*smoothstep(.36,.48,mid)*(1.-tar), bands=pave*smoothstep(.35,.65,g.g/max(g.r+g.g,.001)), setts=pave-bands;
  g*=1.-max(tar,pave);
  float rough=(fine-.5)*.42+(grain-.5)*.5, loose=smoothstep(.34,.66,max(g.r,g.g)+rough*step(.02,max(g.r,g.g))), sandy=smoothstep(.3,.7,min(g.r,g.g)), green=smoothstep(.3,.7,g.g-g.r), slabs=smoothstep(.4,.6,g.b);
  // A trace of blue marks a lawn that is watered and mown.
  float lush=smoothstep(.22,.32,g.b)*(1.-smoothstep(.42,.52,g.b))*step(.4,g.g);
  // Worn earth is uneven over many metres: paler where feet and wheels pass, darker where water stood.
  float worn=fbm(w*.035+31.);
  vec3 dirt=mix(vec3(.340,.196,.112),vec3(.400,.292,.165),sandy)*(.74+.30*grain+.12*fine);
  dirt=mix(dirt,vec3(.43,.335,.225),.6*smoothstep(.45,.8,worn));
  // Dry blades and trodden patches keep open earth from looking poured.
  dirt=mix(dirt,vec3(.21,.18,.085),.55*smoothstep(.56,.78,fbm(w*.11+5.)+.1*fine));
  surfaceAt(p,vec3(0.,1.,0.),1.,dirt,.4,ca,na,ra);
  ca=mix(ca,dirt,.62);
  surfaceAt(p,vec3(0.,1.,0.),2.,mix(mix(vec3(.112,.158,.048),vec3(.205,.200,.082),smoothstep(.4,.85,grain+.12*fine)),mix(vec3(.066,.140,.030),vec3(.100,.168,.044),smoothstep(.35,.8,grain)),lush),1.,cb,nb,rb);
  ca=mix(ca,cb,green); na=mix(na,nb,green); ra=mix(ra,rb,green);
  c=mix(c,ca,loose); n=mix(n,na,loose); r=mix(r,ra,loose);
  vec2 cell=mat2(cos(yardTurn),-sin(yardTurn),sin(yardTurn),cos(yardTurn))*(vLocal.xz-yardBox.xy)/4.5, gap=abs(fract(cell)-.5)*4.5, hair=max(fwidth(cell)*4.5,vec2(1e-3));
  float crack=max(smoothstep(2.22-hair.x,2.22,gap.x),smoothstep(2.22-hair.y,2.22,gap.y))*(1.-smoothstep(.12,.8,max(hair.x,hair.y)));
  surfaceAt(p,vec3(0.,1.,0.),4.,vec3(.385,.345,.290)*(.80+.30*grain)*(.95+.1*hash2(floor(cell))),.6,cb,nb,rb);
  cb*=1.-.35*crack;
  cb=mix(cb,vec3(.33,.24,.155),.55*(1.-smoothstep(.5,.95,g.b))+.16*fine);
  c=mix(c,cb,slabs); n=mix(n,nb,slabs); r=mix(r,rb,slabs);
  float cobble=pave;
  if(cobble+tar>.01){
    // Setts of 60 by 30 cm in running bond, each a little different, with dusty joints and trodden dirt.
    vec2 q=mat2(cos(yardTurn),-sin(yardTurn),sin(yardTurn),cos(yardTurn))*(vLocal.xz-yardBox.xy)/vec2(.6,.3); q.x+=.5*mod(floor(q.y),2.);
    vec2 inset=abs(fract(q)-.5)*vec2(.6,.3), fw=max(fwidth(q)*vec2(.6,.3),vec2(1e-3));
    float near=1.-smoothstep(.05,.22,max(fw.x,fw.y)), line=max(smoothstep(.285-fw.x,.29,inset.x),smoothstep(.135-fw.y,.14,inset.y))*near, each=mix(.5,hash2(floor(q)),near);
    // Panels of paler and darker stone, worn paths and old stains keep a large square from looking poured.
    float panel=hash2(floor(q*vec2(.6,.3)/vec2(3.6,3.6))+7.), stain=smoothstep(.52,.78,fbm(w*.16+3.));
    vec3 stone=mix(vec3(.150,.140,.130),vec3(.190,.092,.072),bands/max(cobble,.001))*(.74+.42*each)*(.80+.34*grain)*(.86+.28*panel);
    stone=mix(stone,vec3(.245,.222,.190),.42*smoothstep(.5,.82,worn)); stone*=1.-.34*stain;
    surfaceAt(p,vec3(0.,1.,0.),4.,stone,.5,cb,nb,rb);
    cb=mix(mix(cb,stone,.5),vec3(.235,.205,.168),.22*smoothstep(.45,.8,worn)+.14*fine+.3*line);
    c=mix(c,cb,cobble); n=mix(n,nb,cobble*.7); r=mix(r,rb*.9,cobble);
    surfaceAt(p,vec3(0.,1.,0.),0.,vec3(.128,.123,.120)*(.80+.45*grain),.9,cb,nb,rb);
    cb=mix(cb,vec3(.25,.22,.18),.12+.2*fine*smoothstep(.5,.8,worn));
    c=mix(c,cb,tar); n=mix(n,nb,tar); r=mix(r,rb,tar);
  }
  float paint=smoothstep(.3,.62,s.g)*(.5+.5*smoothstep(.18,.5,noise2(w*2.3)));
  c=mix(c,mix(vec3(.68,.67,.62),vec3(.72,.50,.09),smoothstep(.35,.65,s.b)),paint*max(road,slab)); r=mix(r,.6,paint);
  diffuseColor=vec4(c,1.-smoothstep(.84,.985,edge));
  gNormal=normalize(n+vec3(up.x,0.,up.z)*1.4);
  gRough=clamp(r*1.05,.35,1.);
  gOcclude=1.-.62*l.g;`,
  });
}

/** Buildings. Each bay of each storey shows one of 64 baked wall pictures, with depth, true glass and the sun's shade. */
export function facade(shared, region) {
  return patch(new T.MeshStandardMaterial({ side: T.FrontSide }), { ...shared, ...region }, "pehara-facade", {
    vertexHead: "attribute vec4 tint; attribute vec4 look; attribute vec4 bay; varying vec4 vTint; flat varying vec4 vLook; varying vec4 vBay; varying vec3 vToEye;",
    vertex: "vTint=tint; vLook=look; vBay=bay; vToEye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-position;",
    scan: 0.8,
    head: `varying vec4 vTint; flat varying vec4 vLook; varying vec4 vBay; varying vec3 vToEye; uniform float reach;
uniform sampler2DArray wallMaps; uniform sampler2DArray wallShapes;
const vec3 SUN=vec3(${SUN.x.toFixed(4)},${SUN.y.toFixed(4)},${SUN.z.toFixed(4)});
// Coverage of a painted line of width w, at distance d, with pixels p across.
#define LINE(d,w,p) (clamp((w*.5-abs(d))/(p)+.5,0.,1.)*min(1.,w/(p)*1.5))
// For every kind of building: four main walls, four companions, four quiet ones, four ground floors.
const float WALLS[144]=float[144](
  0.,2.,8.,12.,   4.,3.,6.,7.,     6.,9.,1.,5.,     39.,38.,37.,0.,    // house
  12.,17.,21.,12.,14.,16.,14.,20., 18.,19.,6.,18.,  36.,38.,36.,12.,   // flats
  54.,59.,55.,12.,56.,20.,57.,58., 57.,58.,6.,55.,  54.,58.,37.,38.,   // villa
  12.,17.,22.,27.,14.,24.,16.,12., 18.,27.,19.,23., 30.,28.,31.,32.,   // shops with homes above
  48.,50.,0.,17., 49.,51.,50.,48., 6.,48.,50.,18.,  48.,38.,49.,50.,   // schools, offices of the state
  52.,10.,10.,53.,52.,10.,11.,53., 10.,11.,11.,53., 10.,11.,10.,53.,   // bare brick and frames
  40.,41.,42.,43.,44.,45.,46.,47., 40.,41.,46.,47., 31.,31.,31.,31.,   // glass towers
  6.,6.,6.,6.,    6.,18.,6.,6.,    6.,6.,18.,6.,    39.,39.,6.,39.,    // side walls
  22.,24.,25.,27.,26.,22.,23.,24., 23.,27.,25.,22., 31.,30.,28.,34.);  // offices over shops
const vec3 TRIM[8]=vec3[8](vec3(.24,.085,.055),vec3(.13,.075,.052),vec3(.20,.21,.22),vec3(.46,.21,.09),vec3(.11,.19,.29),vec3(.17,.25,.15),vec3(.50,.34,.13),vec3(.09,.092,.10));
vec4 wallAt(vec2 p,float cell,vec2 dx,vec2 dy){ return textureGrad(wallMaps,vec3(p.x,1.-p.y,cell),dx,dy); }
vec4 shapeAt(vec2 p,float cell,vec2 dx,vec2 dy){ return textureGrad(wallShapes,vec3(p.x,1.-p.y,cell),dx,dy); }
float reliefAt(vec2 p,float cell,vec2 dx,vec2 dy){ return (shapeAt(p,cell,dx,dy).b-.502)*1.6; }`,
    body: `
  float edge=length(vLocal.xz)/reach;
  float layer=floor(vLook.x+.5), style=floor(vLook.y+.5), seed=vLook.z/255., floors=vLook.w;
  vec3 tint=linear3(vTint.rgb), base=normalize(vLocalNormal), c, n; float r;
  surfaceAt(vLocal,base,layer,tint,.6,c,n,r);
  gOcclude=vTint.a;
  float drip=noise2(vec2((vLocal.x+vLocal.z)*1.3,vLocal.y*.11))*noise2(vec2((vLocal.x-vLocal.z)*3.7,vLocal.y*.24));
  float wear=fbm(vLocal.xz*.35+vLocal.y*.3+seed*31.);
  if(style>19.5){
    int kind=int(style-19.5);
    vec2 cell=floor(vBay.xy), f=fract(vBay.xy), metres=max(vBay.zw,vec2(.5));
    vec2 dx=dFdx(vBay.xy), dy=dFdy(vBay.xy); dx.y=-dx.y; dy.y=-dy.y;
    float span=max(length(dx),length(dy)), lod=smoothstep(.16,.05,span);
    // Depth comes from a soft copy: ledges and recesses keep it, thin bars and slats stay a clean picture.
    vec2 sx=dx*2.+vec2(.030,0.), sy=dy*2.+vec2(0.,.030);
    dx*=.72; dy*=.72;                                 // A crisper picture. Edges are smoothed anyway.
    float turn=hash2(floor(base.xz*3.+4.5)+seed*17.);
    bool tower=kind==6, blank=kind==7;
    bool above=cell.y>=floors, below=cell.y<0.;
    // One rhythm per building: main walls with a companion every second to fourth bay.
    float beat=2.+floor(hash2(vec2(seed*53.,2.))*2.99), m=mod(cell.x+floor(turn*3.),beat);
    float role=hash2(vec2(cell.x+turn*41.,seed*97.));
    int row=kind==0?(role<.5?0:role<.78?1:2):blank?int(role*2.99):m<.5?1:(m>2.5?2:0);
    if(tower) row=0;
    if(cell.y==0.&&!blank&&!tower) row=3;
    float pick=hash2(vec2(seed*71.+float(row)*3.1,float(kind)));
    if(row==3) pick=(kind==3||kind==8)?hash2(vec2(cell.x*1.7+turn*9.,seed*37.)):kind==1?hash2(vec2(seed*29.,1.)):hash2(vec2(cell.x+turn*5.,seed*37.));
    if(tower) pick=hash2(vec2(seed*83.,7.));
    if(kind==5) pick=seed>.99?.4:hash2(vec2(seed*61.,3.));
    float id=WALLS[kind*16+row*4+int(pick*3.99)];
    if(tower) id=pick<.2?42.:pick<.36?44.:pick<.5?45.:pick<.66?46.:pick<.76?40.:pick<.84?47.:pick<.92?41.:43.;
    float odd=hash2(cell+vec2(seed*97.,turn*31.));
    if(row==3&&(kind==3||kind==8)&&odd>.55) id=28.+floor((odd-.55)/.45*7.99);
    // Some windows have an air conditioner, some balconies the washing.
    if(row<3){ if(id==0.&&odd<.24) id=1.; else if(id==2.&&odd<.35) id=3.; else if((id==4.||id==14.)&&odd<.22) id+=1.; else if(id==14.&&odd>.86) id=16.; else if(id==12.&&odd<.3) id=13.; else if(id==8.&&odd<.2) id=0.; }
    if(above){ id=tower||seed<.62?60.:seed<.85?61.:62.; }
    if(below) { id=39.; f.y=0.03; }
    // Paint: the house, a second colour on some of it, and side walls as they were left.
    float scheme=hash2(vec2(seed*19.,5.)); vec3 trim=TRIM[int(hash2(vec2(seed*23.,8.))*7.99)], paint=tint;
    if(!tower&&!blank&&kind!=5){
      if(scheme<.16&&m<.5) paint=mix(trim,tint,.15);
      else if(scheme<.28&&cell.y==0.) paint=mix(trim,tint,.25);
      else if(scheme<.40&&(f.y<.075||above)) paint=trim;
      else if(scheme<.47&&cell.y==floors-1.) paint=mix(trim,tint,.35);
    }
    vec3 side=normalize(cross(vec3(0.,1.,0.),base)), eye=normalize(vToEye);
    vec2 slip=vec2(dot(eye,side),eye.y)/max(.16,dot(eye,base)); slip*=min(1.,1.7/max(length(slip),.001));
    vec2 p=f; float lift=0.;
    // Most of a blind wall is plaster and nothing else. Its few pipes run down one column.
    bool plain=blank&&role<.72;
    // Look into the wall: walk the ray from the front of a ledge to the back of a balcony.
    if(lod>.01&&!plain){
      float z=.32, last=.32, before=.32-min(.31,reliefAt(clamp(f+slip*.32/metres,0.,1.),id,sx,sy));
      for(int i=0;i<13;i++){
        z-=.08; vec2 q=clamp(f+slip*z/metres,0.,1.); float gap=z-min(.31,reliefAt(q,id,sx,sy));
        if(gap<=0.){ float t=before/max(before-gap,1e-4); z=mix(last,z,t); break; }
        before=gap; last=z;
      }
      lift=z*lod; p=mix(f,clamp(f+slip*z/metres,0.,1.),lod);
    }
    vec4 pic=wallAt(p,id,dx,dy), form=shapeAt(p,id,dx*1.6,dy*1.6);
    if(plain){ pic=vec4(vec3(.76),1.); form=vec4(.502,.502,.502,0.); }
    float mask=pic.a, gloss=form.a;
    vec3 grain=c/max(tint,vec3(.02));
    vec3 coat=pic.rgb/.791*paint*mix(vec3(1.),grain,.75);
    c=mix(pic.rgb*(tower?mix(1.,2.1,gloss):1.),coat,mask);
    vec2 t=(form.rg-.502)*2.; n=normalize(base+side*t.x+vec3(0.,1.,0.)*t.y*.9);
    r=mix(.88,.07,gloss); gMetal=0.;
    if(gloss>.55){ // Panes never lie perfectly flat, so each one catches a different bit of sky.
      n=normalize(n+.05*(vec3(odd,hash2(cell+3.),hash2(cell+5.))-.5));
      if(tower){ gMetal=.62; r=.12; } }
    // The sun's shade of ledges, balconies and window reveals.
    vec3 s=vec3(dot(SUN,side),SUN.y,dot(SUN,base));
    if(s.z>.04){
      vec2 way=s.xy/max(s.z,.22)/metres; float shade=0.;
      // Read from a coarser copy, so thin bars cast a soft shade and no saw teeth.
      if(lod>.01&&!plain) for(int i=1;i<6;i++){ float d=float(i)*float(i)*.028; shade=max(shade,smoothstep(.0,.12,reliefAt(clamp(p+way*d,0.,1.),id,sx,sy)-lift-d)); }
      gSun=1.-.95*shade*lod;
    }
    float foot=vBay.y*vBay.w;
    if(!tower){
      c*=mix(vec3(1.),vec3(.62,.58,.52),smoothstep(.16,.52,drip)*(blank?.75:.12+.5*seed*seed)*mask);
      c*=mix(1.,.86+.26*wear,mask);
      c*=mix(vec3(.70,.64,.56),vec3(1.),smoothstep(0.,1.2,foot+wear*.8-.35));
      if(above) c*=mix(vec3(1.),vec3(.60,.58,.54),smoothstep(.42,.7,wear)*.5);
    }
  }else if(style>10.5){
    vec2 q=vBay.xy, px=max(fwidth(q),vec2(1e-3)); 
    if(style<11.5){                                   // Roof deck: 0 weathered cement, 1 white coat, 2 red oxide.
      float broad=fbm(q*.16+seed*40.), spot=fbm(q*.55+seed*11.), fine=noise2(q*3.1+seed*7.), white=step(.5,floors)*step(floors,1.5);
      c*=.80+.42*broad;
      c=mix(c,c*vec3(.50,.48,.45),smoothstep(.50,.72,spot)*mix(.75,.35,white));          // where rain stood
      c=mix(c,c*1.28,smoothstep(.62,.80,fbm(q*.3+31.+seed*5.))*.6);
      vec2 slab=vec2(3.6+2.*seed,4.4), g=q/slab+seed*3.; vec2 e=(.5-abs(fract(g)-.5))*slab;
      float fade=1.-smoothstep(.1,.5,max(px.x,px.y));
      c*=1.-.32*fade*max(LINE(e.x,.10,px.x),LINE(e.y,.10,px.y));
      float patchy=hash2(floor(g)+seed*13.); c*=.90+.18*patchy; if(patchy>.90) c=mix(c,vec3(.33,.31,.28),.55);
      c*=.93+.14*fine; r=.93;
    }else{                                            // Clay tiles in rows.
      float fade=1.-smoothstep(.12,.45,max(px.x,px.y));
      float col=abs(fract(q.x/.26)-.5)*2., line=fract(q.y/.34);
      c*=(.78+.44*wear)*mix(1.,.72+.42*col,fade)*mix(1.,.80+.26*line,fade);
      c*=.86+.28*hash2(floor(vec2(q.x/.26,q.y/.34)))*fade+.14*(1.-fade);
      c=mix(c,c*vec3(.55,.52,.48),smoothstep(.55,.8,fbm(q*.4+seed*9.))*.6); r=.85;
    }
  }else if(style>4.5){
    vec2 q=vBay.xy, px=max(fwidth(q),vec2(1e-4)); float half0=vBay.z;
    if(style<5.5){                                    // Profiled metal sheet.
      float f=fract(q.x*2.6), fade=1.-smoothstep(.2,.55,px.x*2.6);
      float rib=smoothstep(0.,.14,f)*(1.-smoothstep(.24,.4,f)), lap=1.-smoothstep(.02,.02+px.x,abs(fract(q.x/3.3)-.5)*3.3);
      float sheets=hash2(vec2(floor(q.x/1.1),floor(q.y)+seed*31.));
      c=tint*(.74+.38*rib*fade+.08*(1.-fade))*(.78+.34*wear)*(1.-.30*lap*fade)*(.90+.2*sheets);
      c=mix(c,vec3(.17,.10,.06),smoothstep(.66,.86,wear)*.35); r=.46; gMetal=.20;
    }else if(style<6.5){                              // Flyover carriageway: u across, v along, half width, lanes.
      float grain=fbm(vLocal.xz*.09), width=2.*half0, k=max(1.,floor(width/3.3)), p0=px.x;
      c*=.75+.6*grain; c=mix(c,vec3(.215,.182,.14),.5*smoothstep(half0-1.1,half0,abs(q.x)));
      float mark=LINE(abs(q.x)-(half0-.42),.16,p0);
      float dash=step(fract(q.y/9.),.334);
      if(vBay.w>1.5){ mark=max(mark,LINE(abs(q.x)-.15,.13,p0)); if(width>12.) mark=max(mark,LINE(abs(q.x)-width*.25,.15,p0)*dash); }
      else { float t=q.x/width+.5; for(float i=1.;i<4.;i++) if(i<k-.5) mark=max(mark,LINE((t-i/k)*width,.15,p0)*dash); }
      c=mix(c,vec3(.70,.69,.65),mark*(.6+.4*smoothstep(.18,.5,noise2(vLocal.xz*2.3))));
      float joint=LINE(fract(q.y/28.)*28.-14.,.12,px.y); c=mix(c,vec3(.05),joint*.7);
    }else if(style<7.5){                              // Rail track on a slab, or on ballast.
      float d=abs(q.x), bed=seed*255.;
      if(bed>.5){ float tie=smoothstep(.3,.3+px.y/.65,abs(fract(q.y/.65)-.5)*2.)*step(d,1.25); c=mix(c,vec3(.33,.31,.28),tie*(1.-smoothstep(.3,.8,px.y))*.8); }
      else { c*=.86+.2*wear; c=mix(c,c*.6,smoothstep(1.35,1.2,d)*.6); c=mix(c,vec3(.44,.42,.38),LINE(d-.72,.5,px.x)*.9); }
      float rail=LINE(d-.72,.09,px.x); c=mix(c,vec3(.23,.17,.13),rail); gMetal=.5*rail; r=mix(r,.35,rail);
    }else if(style<8.5){                              // Kerb stones painted black and cream.
      float fade=1.-smoothstep(.2,.6,px.x/1.9), band=mix(.5,smoothstep(.5-px.x/1.9,.5+px.x/1.9,abs(fract(q.x/1.9)-.5)*2.),fade);
      c=mix(vec3(.05),vec3(.60,.55,.42),band); c=mix(c,vec3(.32,.29,.24),smoothstep(.4,.7,wear)*.55);
    }else if(style<9.5){                              // Station wall: cast panels, louvres and lettering.
      float y=q.y/vBay.w, fade=1.-smoothstep(.02,.12,max(px.x,px.y));
      c*=.88+.20*wear; c*=mix(vec3(1.),vec3(.74,.69,.62),smoothstep(.2,.5,drip)*.45);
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
  }else{
    c*=.74+.5*wear;
    c*=mix(vec3(1.),vec3(.66,.62,.56),smoothstep(.2,.55,drip)*.45*(1.-abs(base.y)));
  }
  diffuseColor.rgb=c; gNormal=n; gRough=r;`,
  });
}

/** Instanced street furniture, balconies and roof equipment, tinted per instance. */
export function fitting(shared, layer, rough = 0) {
  return patch(new T.MeshStandardMaterial({ side: T.FrontSide }), shared, "pehara-fitting-" + layer + "-" + rough, {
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

/**
 * The river outside its bed. Every corner of the ground knows how far the river must rise to reach it, so the sheet
 * lies at the river's level and dips below the ground where that is still dry. The shore draws itself.
 */
export function flood(shared, region, level) {
  const m = new T.MeshStandardMaterial({
    blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, envMapIntensity: 1.15,
  });
  return patch(m, { ...shared, ...region, level }, "pehara-flood", {
    vertexHead: "attribute float rise; uniform float level; varying float vDepth;",
    vertex: "vDepth=level-rise; transformed.y+=rise>12.?-40.:vDepth;",
    head: "varying float vDepth; uniform float reach; uniform vec2 origin;",
    body: `
  float edge=length(vLocal.xz)/reach; if(edge>.995||vDepth<-.6) discard;
  vec2 w=vLocal.xz+origin;
  float e=.35, far=smoothstep(.0,1.6,length(fwidth(w)));
  #define SWELL(p) (noise2((p)*.42+noise2((p)*.11)*3.)*.6+noise2((p)*1.3+4.)*.28+noise2((p)*3.6+9.)*.12)
  float a=SWELL(w), b=SWELL(w+vec2(e,0.)), c=SWELL(w+vec2(0.,e));
  gNormal=normalize(vec3((a-b)*.24*(1.-.8*far),e,(a-c)*.24*(1.-.8*far)));
  // Silt in the shallows, darker where it is deep, and a thin line of foam along the shore.
  float deep=smoothstep(.0,2.4,vDepth), foam=smoothstep(.22,.02,vDepth+.12*(noise2(w*.9)-.5));
  vec3 tone=mix(vec3(.105,.135,.125),vec3(.030,.072,.092),deep)*(.86+.28*fbm(w*.03));
  diffuseColor=vec4(mix(tone,vec3(.42,.44,.41),foam*.55),(1.-smoothstep(.84,.985,edge))*mix(.62,.94,smoothstep(.0,.9,vDepth)));
  gRough=mix(.12+.10*far,.6,foam*.6); gMetal=.0;`,
  });
}

/** Still water: the olive green of the city's lakes on the drone photographs, sky reflection and wind ripples fixed to the surface. */
export function lake(shared, region) {
  const m = new T.MeshStandardMaterial({
    side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 10, envMapIntensity: 1.25,
  });
  return patch(m, { ...shared, ...region }, "pehara-lake", {
    head: "uniform float reach; uniform vec2 origin;",
    body: `
  float edge=length(vLocal.xz)/reach; if(edge>.995) discard;
  vec2 w=vLocal.xz+origin;
  float e=.35, far=smoothstep(.0,1.6,length(fwidth(w)));
  #define SWELL(p) (noise2((p)*.55+noise2((p)*.13)*3.)*.55+noise2((p)*1.7+4.)*.28+noise2((p)*4.3+9.)*.12)
  float a=SWELL(w), b=SWELL(w+vec2(e,0.)), c=SWELL(w+vec2(0.,e));
  float gust=smoothstep(.3,.75,fbm(w*.012));
  gNormal=normalize(vec3((a-b)*(.10+.22*gust)*(1.-.75*far),e,(a-c)*(.10+.22*gust)*(1.-.75*far)));
  diffuseColor=vec4(mix(vec3(.058,.066,.030),vec3(.088,.092,.046),fbm(w*.02)),1.-smoothstep(.84,.985,edge));
  gRough=.10+.10*gust+.12*far; gMetal=.0;`,
  });
}
