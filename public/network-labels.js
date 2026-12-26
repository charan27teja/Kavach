import { landmarks } from "./atlas/landmarks.js";

// Short geodesics on a sphere are accurate enough for a screen scale at 50–100 m.
// Bearings are clockwise from geographic north, regardless of the camera heading.
export function rangePoint({lat, lng}, metres, degrees) {
  const rad = Math.PI / 180, az = degrees * rad, delta = metres / 6371008.8, y = lat * rad;
  const next = Math.asin(Math.sin(y)*Math.cos(delta) + Math.cos(y)*Math.sin(delta)*Math.cos(az));
  return [lng + Math.atan2(Math.sin(az)*Math.sin(delta)*Math.cos(y), Math.cos(delta)-Math.sin(y)*Math.sin(next))/rad, next/rad];
}

export function mappedHeight({h,s}) {
  return [1,2,3,5,6].includes(s) && Number.isFinite(h) && h >= 1 ? "~" + Math.round(h) + " m" : "";
}

// Use the longest visible road segment or the centre of the feature bounds as a label anchor.
// Names come only from local geometry. Generic road classifications are not street names.
export function labelAnchor(geometry, project, width, height) {
  const {type, coordinates} = geometry;
  const lines = type === "MultiLineString" ? coordinates : type === "LineString" ? [coordinates] : null;
  if (lines) {
    let best, length = 0;
    for (const line of lines) {
      if (line.length < 2) continue;
      let a = project(line[0]);
      for (const p of line.slice(1)) {
        const b = project(p), x = (a.x+b.x)/2, y = (a.y+b.y)/2;
        const size = Math.hypot(a.x-b.x,a.y-b.y);
        if (size > length && x > 0 && x < width && y > 0 && y < height) {
          best = {x,y};
          length = size;
        }
        a = b;
      }
    }
    return best;
  }
  if (type === "Point") return project(coordinates);
  const outline = type === "Polygon" ? coordinates[0] : type === "MultiPolygon" ? coordinates[0][0] : [];
  if (!outline.length) return;
  let l=Infinity, r=-Infinity, t=Infinity, b=-Infinity;
  for (const p of outline) {
    const {x,y} = project(p);
    l = Math.min(l,x); r = Math.max(r,x); t = Math.min(t,y); b = Math.max(b,y);
  }
  return {x:(l+r)/2, y:(t+b)/2};
}

const labelLayers = ["crossings","arterials","local-roads","network-footways","grounds","hyd-depth","reservoirs","canals"];
const tones = {road:"#e3f3ff", site:"#96ffdf", height:"#95dae5", range:"#a6ffed", water:"#8cdcff"};

// Drawing local text on a single transparent canvas also works with external glyphs disabled.
// The canvas sits below interactive pins and never captures gestures.
export function networkLabels(map) {
  const box = map.getContainer();
  const description = document.createElement("span");
  description.className = "queue-announcement";
  description.id = "network-description";
  const canvas = document.createElement("canvas");
  canvas.className = "network-annotations";
  canvas.setAttribute("aria-hidden","true");
  const ctx = canvas.getContext("2d");
  const project = coords => map.project(coords);
  let active = false, origin = null, pending = 0;
  const ranges = () => {
    const pin = origin && project([origin.lng,origin.lat]);
    return pin && pin.x >= 0 && pin.x <= box.clientWidth && pin.y >= 0 && pin.y <= box.clientHeight;
  };
  function paint() {
    pending = 0;
    if (!active || !ctx || map.isMoving()) return;
    const w = box.clientWidth, h = box.clientHeight, zoom = map.getZoom();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w*ratio);
    canvas.height = Math.round(h*ratio);
    ctx.scale(ratio,ratio);
    canvas.hidden = false;
    const showRange = zoom >= 15 && !!ranges();
    box.toggleAttribute("data-pin-ranges",showRange);
    description.textContent = "";
    if (zoom < 13.5 || !w || !h) return;
    const compact = w < 530 || h < 355;
    const rect = box.getBoundingClientRect();
    const taken = [];
    const names = new Set(), spoken = [];
    if (showRange) spoken.push("Straight-line distances from the report pin");
    const reserve = (left,top,right,bottom) => taken.push({left,top,right,bottom});
    for (const el of box.querySelectorAll(".pin .body,.pin.named .name")) {
      const r = el.getBoundingClientRect();
      reserve(r.left-rect.left-9,r.top-rect.top-9,r.right-rect.left+9,r.bottom-rect.top+6);
    }
    function label(text, pt, kind) {
      if (!pt || !text || names.has(text)) return false;
      const mono = kind === "range" || kind === "height";
      const x = Math.round(pt.x), y = Math.round(pt.y);
      ctx.font = mono ? "bold 13px Consolas, monospace" : "600 13px Archivo, sans-serif";
      const half = Math.ceil(ctx.measureText(text).width / 2) + 7;
      if (x-half < 8 || x+half > w-10 || y < 76 || y > h-70 ||
          (x-half < 158 && y < 122) || (x+half > w-70 && y > h-252) ||
          (x-half < 264 && y > h-132)) return false;
      if (taken.some(r => x+half+6 > r.left && x-half-6 < r.right && y+15 > r.top && y-15 < r.bottom)) return false;
      reserve(x-half,y-11,x+half,y+((kind === "site" || kind === "height") ? 25 : 11));
      names.add(text);
      if (kind !== "height") spoken.push(text);
      const color = tones[kind];
      if (kind === "site" || kind === "height") {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x,y+9); ctx.lineTo(x,y+23); ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(x,y+23,2.5,0,2*Math.PI); ctx.fill();
      }
      if (kind !== "road" && kind !== "water") {
        ctx.fillStyle = "#042432ed";
        ctx.beginPath(); ctx.roundRect(x-half,y-10,half*2,20,5); ctx.fill();
        ctx.strokeStyle = color+"80"; ctx.stroke();
      }
      ctx.textBaseline = "middle"; ctx.textAlign = "center";
      ctx.strokeStyle = "#062031"; ctx.lineWidth = 3; ctx.lineJoin = "round";
      ctx.strokeText(text,x,y+1);
      ctx.fillStyle = color; ctx.fillText(text,x,y+1);
      return true;
    }
    // Only draw when the reference report is in view. These are distances, not access boundaries.
    if (showRange) {
        for (const metres of [50,100]) {
          const ring = Array.from({length:72}, (_,n) => project(rangePoint(origin,metres,n*5)));
          ctx.beginPath();
          for (const p of ring) ctx.lineTo(p.x,p.y);
          ctx.closePath();
          ctx.strokeStyle = "#002234aa"; ctx.lineWidth = 3.5; ctx.stroke();
          ctx.setLineDash([8,5]); ctx.strokeStyle = "#9bffef"; ctx.lineWidth = 1.65; ctx.stroke(); ctx.setLineDash([]);
          for (const n of (metres === 50 ? [54,18,45,9,27,63,0,36] : [18,54,9,45,63,27,36,0])) {
            if (label(metres+" m",ring[n],"range")) break;
          }
        }
    }
    let count = 0;
    const max = compact ? 4 : 11;
    for (const site of landmarks) {
      const p = project([site.lng,site.lat]);
      if (label(site.name,{x:p.x,y:p.y-23},"site") && ++count >= max) break;
    }
    const layers = labelLayers.filter(id => map.getLayer(id));
    const named = layers.length && count < max ? map.queryRenderedFeatures({layers,filter:["has","name"]}) : [];
    // Favour named crossings and streets over minor building labels.
    named.sort((a,b) => labelLayers.indexOf(a.layer.id)-labelLayers.indexOf(b.layer.id));
    let streets = 0;
    for (const f of named.slice(0,350)) {
      const id = f.layer.id, text = f.properties.name?.trim();
      if (!text || text.length > 48 || names.has(text) || /^(residential|service|unnamed) road$/i.test(text)) continue;
      const kind = ["hyd-depth","grounds"].includes(id) ? "site" : ["reservoirs","canals"].includes(id) ? "water" : "road";
      if (kind === "road" && streets >= (compact ? 2 : 5)) continue;
      const p = labelAnchor(f.geometry,project,w,h);
      if (p && label(text,{x:p.x,y:p.y-(kind === "site" ? 23 : 0)},kind)) {
        if (kind === "road") streets++;
        if (++count >= max) break;
      }
    }
    // Sample small windows instead of decoding every building in a dense neighbourhood.
    description.textContent = spoken.join(". ");
    if (count >= max || zoom < 15.9 || !map.getLayer("hyd-depth")) return;
    let heights = 0;
    for (const [u,v] of [[.31,.38],[.72,.62],[.68,.32],[.32,.68],[.48,.4],[.55,.72]]) {
      const x = u*w, y = v*h;
      const blocks = map.queryRenderedFeatures([[x-38,y-30],[x+38,y+30]],{layers:["hyd-depth"]});
      const block = blocks.filter(f => !f.properties.name && mappedHeight(f.properties)).sort((a,b) => b.properties.h-a.properties.h)[0];
      if (!block) continue;
      const p = labelAnchor(block.geometry,project,w,h);
      if (p && label(mappedHeight(block.properties),{x:p.x,y:p.y-23},"height") && ++heights >= (compact ? 1 : 3)) break;
    }
  }
  function refresh() {
    if (active && !pending) pending = requestAnimationFrame(paint);
  }
  const moving = () => { canvas.hidden = true; box.removeAttribute("data-pin-ranges"); };
  function hide() {
    active = false;
    origin = null;
    cancelAnimationFrame(pending);
    pending = 0;
    for (const event of ["moveend","idle","resize"]) map.off(event,refresh);
    map.off("movestart",moving);
    box.removeAttribute("data-pin-ranges");
    box.removeAttribute("aria-describedby");
    description.remove();
    canvas.remove();
  }
  map.once("remove",hide);
  return {
    show() {
      active = true;
      box.append(canvas,description);
      box.setAttribute("aria-describedby",description.id);
      map.on("movestart",moving);
      for (const event of ["moveend","idle","resize"]) map.on(event,refresh);
      refresh();
    },
    hide,
    pin(point) {
      if (!active || (origin?.lat === point?.lat && origin?.lng === point?.lng)) return;
      origin = point ? {lat:point.lat,lng:point.lng} : null;
      refresh();
    }
  };
}
