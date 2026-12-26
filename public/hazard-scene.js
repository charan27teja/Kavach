// Small schematic reliefs. Coordinates are in model space, never geographic
// coordinates. Each scene has one measured or forecast input and one test input.
import { h } from "./dom.js";
import { calm } from "./command-art.js";
import { riverReading } from "./musi-grid.js";

const {sin,cos,PI} = Math, tau = 2*PI;
const clamp = n => Math.max(0,Math.min(1,n));
const sequence = (n,fn) => Array.from({length:n+1},(_,i)=>fn(i/n,i));
const noise = i => Math.abs(sin(i*73.17+3.6)*312.72)%1;

export function sceneState(profile,row,value) {
  const {key,threshold} = profile, test = value>0;
  const available = ["fresh","cached"].includes(row.feed.status);
  const reading = key==="jal" ? riverReading(0,row.feed).flow :
    key==="bhu" ? row.events?.length : row.amount;
  const signal = available && Number.isFinite(reading) ? reading : null;
  const intensity = test ? (key==="jal" ? riverReading(value).rise : value)/threshold : 0;
  // Flow affects ripple speed, never height. Wind alone doesn't identify a
  // cyclone. Rain doesn't imply a moving hillside or trigger a test.
  return {
    test, intensity, signal,
    motion:test || (row.feed.status==="fresh" && signal>0),
  };
}

// Orthographic projection. The same three axes position the cut faces, ground
// features and animated samples. Draw the back of each layer first.
function relief(g,turn) {
  const a = .70+turn, ax = 1.72*cos(a), ay = 1.72*sin(a);
  const project = ([x,y,z=0]) => [135+x*ax-y*ay,76+(x*ay+y*ax)*.44-z];
  function path(points,fill,stroke,width=1) {
    g.beginPath();
    points.forEach((p,i)=> i ? g.lineTo(...project(p)) : g.moveTo(...project(p)));
    if (fill) { g.closePath(); g.fillStyle=fill; g.fill(); }
    if (stroke) { g.strokeStyle=stroke; g.lineWidth=width; g.stroke(); }
  }
  const line = (points,color,width) => path(points,null,color,width);
  function dot(p,r,color,aspect=1) {
    g.beginPath(); g.ellipse(...project(p),r,r*aspect,0,0,tau); g.fillStyle=color; g.fill();
  }
  const rect = (x,y,z,w,d) => [[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]];
  function slab(depth,colors) {
    const rim = rect(-50,-50,0,100,100);
    const bottom = rect(-50,-50,-depth,100,100);
    g.save(); g.shadowColor="#19344750"; g.shadowBlur=22; g.shadowOffsetY=8;
    path(bottom,"#52808a"); g.restore();
    for (let i=1;i<=2;i++) {
      path([rim[i],rim[i+1],bottom[i+1],bottom[i]],colors[i]);
      for (const k of [.36,.7]) line([rim[i],rim[i+1]].map(([x,y])=>[x,y,-depth*k]),"#ffffff4a",.8);
    }
    path(rim,colors[0]);
  }
  function block(x,y,z,w,d,height,colors) {
    const top = rect(x,y,z+height,w,d), base = rect(x,y,z,w,d);
    for (let i=1;i<=2;i++) path([base[i],base[i+1],top[i+1],top[i]],colors[i]);
    path(top,colors[0]);
  }
  function house(x,y,z,height,w=8) {
    if (height<1) return;
    const d = w*.83;
    path([[x,y,z],[x+w,y,z],[x+w+height*.33,y+d,z],[x,y+d,z]],"#12385829");
    block(x,y,z,w,d,height,["#fffefa","#69899a","#c3d4d6"]);
    for (let i=height-3;i>1;i-=4) {
      line([[x+1,y+d,z+i],[x+w-1,y+d,z+i]],"#7196a6",1.3);
      line([[x+w,y+1,z+i],[x+w,y+d-1,z+i]],"#355f72",1.2);
    }
    block(x+1,y+1,z+height,w*.45,d*.42,1.6,["#e6ecec","#7694a0","#abc4c9"]);
  }
  function tree(x,y,z,size) {
    dot([x+1,y,z],size*.56,"#133d4030",.36);
    line([[x,y,z],[x,y,z+size*.54]],"#435b51",1.15);
    for (const k of [.1,.41]) {
      const tip=[x,y,z+size*(k+.8)], r=size*(.31-k*.2);
      const foot=[x+.4*r,y+r,z+size*k];
      path([[x-r,y,z+size*k],tip,foot],k>.4?"#45a17f":"#298268");
      path([foot,tip,[x+r,y-r*.5,z+size*k]],k>.4?"#206b5e":"#165849");
    }
  }
  return {g,project,path,line,dot,rect,slab,block,house,tree};
}

function flood(r,s,t) {
  const {slab,path,line,rect,house,tree,block} = r;
  slab(16,["#91c6aa","#467e83","#6b9e97"]);
  const centre = x=>5*sin(x*.075);
  const width = 10 + Math.min(1,s.intensity)*4.4 + Math.max(0,s.intensity-1)*32;
  const level = -6+6*s.intensity;
  const edge = (k,z=0)=>sequence(40,u=>{ const x=u*100-50; return [x,Math.max(-50,Math.min(50,centre(x)+width*k)),z]; });
  const band = (a,b,z,color)=>path([...edge(a,z),...edge(b,z).reverse()],color);
  for (const y of [-31,27]) {
    path(rect(-50,y,0,100,4),"#e7ebde");
    line([[-50,y+2],[50,y+2]],"#9aafa7",1.6);
  }
  for (const x of [-33,12,34]) path(rect(x,-50,0,3,100),"#d6e0d6");
  function bank(side) {
    for (let i=0;i<9;i++) {
      const x=-46+i*10.7, y=side*(i%2 ? 39 : 24);
      const z=Math.max(0,level)*clamp((width-Math.abs(y-centre(x))+4)/8);
      if (i%3===1) tree(x,y,z,12-z);
      else house(x,y-4,z,10+noise(i+side)*19-z,7.5);
    }
    for (const x of [-39,-18,19,42]) if (width<17) tree(x,centre(x)+side*17,0,8);
  }
  bank(-1);
  if (level<0) path([...edge(-1,0),...edge(-1,level).reverse()],"#517975");
  band(-1,1,level,"#118ec5");
  band(-.68,.43,level,"#1ca7dc");
  band(.6,1,level,"#44c4de");
  for (const k of [-.95,-.74,.56,.9]) line(edge(k,level),"#b4f6f797",.75);
  const speed = s.test ? 12+10*s.intensity : 5+Math.log1p(s.signal??0)*4;
  for (let i=0;i<28;i++) {
    const start=(noise(i)*100+t*speed)%100-50;
    const y=(noise(i+31)*1.8-.9)*width;
    line(sequence(4,u=>{const x=Math.min(50,start+u*(3+noise(i+13)*6));return [x,centre(x)+y,level+.2];}),"#d6fcffbc",.9);
  }
  const left=edge(-1,level).at(-1), right=edge(1,level).at(-1);
  path([left,right,[50,right[1],-16],[50,left[1],-16]],"#1578ab");
  for (const depth of [2,6,10]) line([[50,left[1],level-depth],[50,right[1],level-depth]],"#6fd7ef92",.65);
  if (level<5) {
    for (const y of [-7,6]) block(-7,y,level,4,2,4-level,["#ecf3ed","#668897","#c3d2ce"]);
    block(-9,-21,4,7,40,2,["#f5f6e9","#748b96","#b9c9cd"]);
    line([[-5,-21,6],[-5,19,6]],"#85959b",4);
  }
  bank(1);
}

function earthquake(r,s,t) {
  const {slab,path,line,dot,house,tree} = r;
  slab(21,["#514165","#64557c","#827296"]);
  const strength = s.test ? s.intensity : 0;
  const split = 1.1+strength*2.4, slip = strength*(3+sin(t*19)*.55);
  const fault=sequence(15,(u,i)=>[u*100-50,noise(i)*10-5+sin(u*10)*4]);
  for (const side of [-1,1]) {
    const z=side<0 ? slip : 0;
    const rim=fault.map(([x,y])=>[x,y+side*split,z]);
    const last=rim.at(-1);
    path([...rim,[50,50*side,z],[-50,50*side,z]],side<0 ? "#bbb8d7" : "#d1cbdf");
    for (let i=1;i<5;i++) line(rim.map(([x,y])=>[x,y+(side*50-y)*i/5,z]),"#f7f3ff92",.8);
    path([last,[50,50*side,z],[50,50*side,-4],[50,last[1],-4]],"#897fa5");
    if (side<0) path([...rim,...rim.map(([x,y])=>[x,y,-6]).reverse()],"#453358");
    line(rim, strength>=1 ? "#ff8558":"#9371d1",1.6);
    for (const x of [-41,-29,-17,17,28,39]) {
      const y=side*(24+noise(x+3)*16);
      if (x%3===0 || x===-29) tree(x,y,z,11);
      else house(x,y-4,z,8+noise(x+5)*15);
    }
  }
  const y=fault.at(-1)[1];
  path([[50,y-split,0],[50,y+split,0],[50,y+6,-8],[50,y-2,-12],[50,y+1,-21],[50,y-5,-14],[50,y,-8]],"#493662");
  // Rings represent catalogued events in the time window, never local acceleration.
  if (!s.test && !s.signal) return;
  const wave = strength>=1 ? "#d45729" : "#7940c5";
  for (let i=0;i<3;i++) {
    const phase=(t*(.28+.24*strength)+i/3)%1;
    const radius=4+phase*39;
    r.g.globalAlpha=1-phase;
    line(sequence(60,u=>[radius*cos(u*tau),radius*sin(u*tau),slip+1]),wave,1.9+strength);
  }
  r.g.globalAlpha=1;
  dot([0,0,slip+1],6,"#fff");dot([0,0,slip+1],4,wave);
}

function cyclone(r,s,t) {
  const {slab,line,path,dot} = r;
  slab(15,["#329ca6","#216577","#257f88"]);
  // Depth contours along the coast.
  for (let i=0;i<7;i++) {
    const shore=sequence(24,u=>[-50+clamp(u+.1*i)*60,-50+clamp(1-u+.1*i)*55+3*cos(13*u)]);
    if (!i) path([[-50,-50],...shore],"#94bc91");
    line(shore,i ? "#b1eef04f" : "#e9e9c2",i ? .9 : 3);
  }
  const speed = s.test ? s.intensity*1.7 : Math.min(2.8,(s.signal??0)/25);
  const angle=t*speed;
  // A spiral is reserved for a deliberate storm preview. With normal weather,
  // show local wind speed with turbines and parallel streamlines.
  if (s.test) {
    for (let i=0;i<55;i++) {
      const outer=12+noise(i+1)*37;
      const spiral=sequence(28,u=>{
        const a=i%5*tau/5-angle+u*3.7+noise(i)*.48;
        const rad=7+outer*u;
        return [rad*cos(a),rad*sin(a),8+18*(1-u)+5*noise(i)];
      });
      line(spiral,i%2 ? "#baf2f0bc":"#efffffb5",1.6+i%5);
    }
    dot([0,0,28],9,"#154e65",.48);
    line(sequence(48,u=>[7*cos(u*tau),7*sin(u*tau),29]),"#fff",3);
    return;
  }
  function turbine(x,y,height) {
    const hub=[x,y,height], arm=height*.56;
    line([[x,y,0],[x+8,y+4,0]],"#0f6277a8",3);
    line([[x,y,0],hub],"#35687a",4);
    line([[x,y,0],hub],"#f2ffff",2.5);
    for (let j=0;j<3;j++) {
      const a=angle*2.5+j*tau/3;
      const blade=(len,side)=>{
        const w=len*cos(a)-side*sin(a);
        return [x+w*.45,y-w*.36,height+len*sin(a)+side*cos(a)];
      };
      path([hub,blade(arm*.3,-2.3),blade(arm,0),blade(arm*.27,1)],"#f5ffff","#96cdd1",.35);
    }
    dot(hub,3.1,"#ebfffb"); dot(hub,1.5,"#397582");
  }
  turbine(-23,-16,27); turbine(19,-20,35); turbine(7,19,43);
  if (!s.signal) return;
  for (let i=0;i<17;i++) {
    const start=(noise(i)*102+t*(8+speed*25))%102-51;
    const y=i*5.5-44;
    line(sequence(8,u=>{
      const x=Math.min(50,start+u*(10+noise(i)*18));
      return [x,y+3*sin(x*.085+i*.5),5+noise(i+1)*7];
    }),"#cbffffae",1.2);
  }
}

function terrain(r,pt,scar,width) {
  const {slab,path,line,tree}=r;
  slab(14,["#94b785","#7b8575","#a39476"]);
  const front = sequence(40,u=>pt(u*100-50,50));
  path([...front,[50,50,0],[-50,50,0]],"#afa27a");
  for(let i=1;i<5;i++) line(front.map(([x,y,h])=>[x,y,h*i/5]),"#776c567d",.8);
  // Project a triangulated height field. Contours follow the actual relief.
  for(let x=-50;x<50;x+=5) for(let y=-50;y<50;y+=5) {
    const a=pt(x,y), b=pt(x+5,y), c=pt(x+5,y+5), d=pt(x,y+5);
    const soil=Math.abs(y+2.5-scar(x))<width && x<36;
    for (const tri of [[a,b,d],[d,b,c]]) {
      const light=Math.round(54+(a[2]-d[2])*2+noise(x+y)*4);
      const color=soil ? "hsl(28 57% "+light+"%)" : "hsl("+(89+Math.round(a[2]*.95))+" 29% "+light+"%)";
      path(tri,color,color,.7);
      const heights=tri.map(p=>p[2]);
      for(let h=Math.ceil(Math.min(...heights)/5)*5;h<Math.max(...heights);h+=5) {
        const cut=[];
        for(let j=0;j<3;j++) {
          const p=tri[j], q=tri[(j+1)%3];
          if((p[2]>h)===(q[2]>h)) continue;
          const k=(h-p[2])/(q[2]-p[2]);
          cut.push([p[0]+k*(q[0]-p[0]),p[1]+k*(q[1]-p[1]),h]);
        }
        if(cut.length===2) line(cut,"#f4f4d48a",.72);
      }
    }
  }
  const road=sequence(40,u=>pt(34+5*sin(7*u),u*100-50));
  line(road,"#ede5c9",8); line(road,"#6f7f79",5);
  for(let i=0;i<56;i++) {
    const x=-43+noise(i+4)*68,y=-46+noise(i+18)*92;
    if(Math.abs(y-scar(x))>width+3) tree(...pt(x,y),6+noise(i+1)*8);
  }
}

function hillside(r,s,t) {
  const {line,dot}=r;
  const ridge = (x,y)=>.72*Math.max(0,1-(x+50)/89)**1.45 *
    (38+10*cos(y*.085)+7*sin(y*.19+x*.1)+4*cos(x*.17));
  const scar = x=>6*sin(x*.069)-4;
  const width = s.test ? 4+s.intensity*9 : 0;
  const z = (x,y)=>ridge(x,y)*(1-.18*clamp((width-Math.abs(y-scar(x)))/6));
  const pt = (x,y)=>[x,y,z(x,y)];
  // Cache the mesh while the rain or debris is moving over it.
  if (s.terrain?.turn===r.turn) {
    r.g.drawImage(s.terrain.canvas,0,0,270,154);
  } else {
    terrain(r,pt,scar,width);
    if (s.motion) {
      const canvas=s.terrain?.canvas ?? document.createElement("canvas");
      canvas.width=r.g.canvas.width; canvas.height=r.g.canvas.height;
      canvas.getContext("2d").drawImage(r.g.canvas,0,0);
      s.terrain={turn:r.turn,canvas};
    }
  }
  if(s.test) for(let i=0;i<32;i++) {
    const f=(noise(i)+t*(.12+s.intensity*.21))%1;
    const x=-43+f*(s.intensity>=1 ? 87 : 70),y=scar(x)+(noise(i+6)*2-1)*width;
    dot(pt(x,y),1.2+noise(i+3)*2,i%2 ? "#996136":"#cc9054",.83);
  }
  else if (s.signal>0) for(let i=0;i<Math.min(90,8+s.signal*2);i++) {
    const x=noise(i+1)*94-47,y=noise(i+13)*94-47;
    const h=z(x,y)+(1-(t+noise(i))%1)*28;
    line([[x,y,h],[x+1,y,h-5]],"#72c8ff",1.2);
  }
}

const draw = {jal:flood,bhu:earthquake,cyclone,landslide:hillside};
export function hazardScene(profile,row) {
  const canvas=h("canvas",{class:"relief",width:540,height:308,"aria-hidden":"true"});
  let state,frame=0,last=-Infinity,visible=false,dirty=true,turn=0,target=0;
  const paint=ms=>{
    frame=0;
    if (!visible || !canvas.isConnected) return;
    const animate = !calm.matches && state.motion;
    if (dirty || ms-last>=60) {
      const g=canvas.getContext("2d");
      if (!g) return;
      if (calm.matches) target=0;
      turn=Math.abs(target-turn)<.002 ? target : turn+(target-turn)*.22;
      g.setTransform(2,0,0,2,0,0);
      g.clearRect(0,0,270,154);
      g.lineJoin=g.lineCap="round";
      draw[profile.key]({...relief(g,turn),turn},state,animate ? ms/1000 : 0);
      dirty=false; last=ms;
    }
    if (animate || Math.abs(target-turn)>.002) frame=requestAnimationFrame(paint);
  };
  function redraw() {
    dirty=true;
    if (visible && !frame) frame=requestAnimationFrame(paint);
  }
  function tilt(n) { target=calm.matches ? 0 : n; redraw(); }
  canvas.addEventListener("pointermove",e=>tilt((e.offsetX/canvas.clientWidth-.5)*.34));
  canvas.addEventListener("pointerleave",()=>tilt(0));
  const observer=typeof IntersectionObserver==="function" && new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if (visible) redraw();
  });
  if (observer) observer.observe(canvas);
  else visible=true;
  return {canvas, update(value) { state=sceneState(profile,row,value); redraw(); },
    dispose() { observer?.disconnect?.(); if (frame) cancelAnimationFrame(frame); }};
}
