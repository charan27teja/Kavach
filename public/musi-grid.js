// Musi exercise grid. See scripts/hyderabad/flood.py for the terrain and spill calculation.
import { profiles } from "./test-meters.js";

const world = 8192 * 256;
export const reach = [78.49225, 17.3798];
const { threshold } = profiles.find(p => p.key === "jal");
const maxRise = threshold * 2;
const maxRiseCm = Math.round(maxRise * 100);

// The grid reserves zero for the channel and 10 cm for the lowest banks
// (scripts/hyderabad/flood.py). Start there at the alert, then use the rest
// of the slider to reach the full footprint. Both renderers use whole cm.
const firstSpillCm = 10;
function spillStage(rise) {
  if (rise < threshold) return 0;
  const progress = (rise - threshold) / (maxRise - threshold);
  return Math.round(firstSpillCm + progress * (maxRiseCm - firstSpillCm)) / 100;
}

export function riverReading(metres, feed) {
  const rise = Number.isFinite(metres) ? Math.min(maxRise, Math.max(0, metres)) : 0;
  const current = feed?.data?.dischargeM3s?.[0], previous = feed?.data?.flow?.[6];
  const available = (feed?.status === "fresh" || feed?.status === "cached") && Number.isFinite(current) && current >= 0;
  // The forecast is volume/time, not stage. Only tint and ripple motion depend on it.
  const flow = available ? current : null;
  const trend = available && Number.isFinite(previous) ? Math.sign(current - previous) : null;
  return { rise, spill: spillStage(rise), flow, trend, cached: available && feed.status === "cached" };
}

export function readGrid(buffer) {
  const [tx,ty,width,height] = new Uint16Array(buffer,0,4);
  if (tx !== 5881 || ty !== 3694 || width !== 512 || height !== 256 ||
      buffer.byteLength !== 8 + width * height * 6) throw Error("Invalid Musi grid");
  const data = new Int16Array(buffer,8);
  const origin = [(tx * 256 + width/2) / world, (ty * 256 + height/2) / world];
  const x = i => i%width + .5 - width/2;
  const y = i => Math.floor(i/width) + .5 - height/2;
  const lonLat = i => [(origin[0]+x(i)/world)*360-180,
    Math.atan(Math.sinh(Math.PI*(1-2*(origin[1]+y(i)/world))))*180/Math.PI];
  // Keep only the triangles which can ever get wet. Each vertex has ground,
  // relative height above the channel, and the minimum connected rise.
  const vertices = [], indices = [], ids = new Map(), counts = new Uint32Array(maxRiseCm + 1);
  const spill = i => data[3*i+2];
  const vertex = i => {
    if (!ids.has(i)) {
      ids.set(i, vertices.length/5);
      vertices.push(x(i)/world, y(i)/world, 480 + data[3*i]/100, data[3*i+1]/100, spill(i)/100);
    }
    return ids.get(i);
  };
  for (let i=0; i<width*height; i++) {
    if (spill(i) <= maxRiseCm) counts[spill(i)]++;
    if (i%width === width-1 || i+width >= width*height) continue;
    const j = i+width;
    if (Math.min(spill(i),spill(i+1),spill(j),spill(j+1)) > maxRiseCm) continue;
    const a=vertex(i), b=vertex(i+1), c=vertex(j), d=vertex(j+1);
    indices.push(a,c,b,b,c,d);
  }
  counts[0] = 0; // the mapped channel is not newly flooded land
  for (let i=1; i<counts.length; i++) counts[i] += counts[i-1];
  const metres = Math.cos(reach[1]*Math.PI/180)*40030228.884/world;
  return {
    origin, width, height, data, lonLat,
    vertices: new Float32Array(vertices), indices: new Uint32Array(indices),
    area: rise => counts[Math.round(spillStage(rise)*100)] * metres**2 / 1e6,
  };
}

// Multiply the world projection by a local translation in double precision
// before uploading floats, to keep the shoreline stable at building zoom.
export function localProjection(matrix, origin, scale) {
  const out = new Float32Array(matrix);
  for (let i=0; i<4; i++) {
    out[12+i] = matrix[12+i] + matrix[i]*origin[0] + matrix[4+i]*origin[1];
    out[8+i] = matrix[8+i]*scale;
  }
  return out;
}
