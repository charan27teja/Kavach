// Only the admin desk supplies this style. Incident, closure, flood and vehicle layers
// keep their own semantics and are never recoloured or used to infer a route.
import { networkLabels } from "./network-labels.js";

const daylight = [
  ["land", "background-color", "#e4efed", "#d5e3df"],
  ["green campus world-green world-park", "fill-color", "#b8dfce", "#9bc4ac"],
  ["parking building world-building hyd-plan districts-flat", "fill-color", "#c5d9d9", "#bccfcf"],
  ["hyd-plan","fill-outline-color","#a4c6c7"],
  ["water world-water reservoirs", "fill-color", "#82cbdc", "#529bb1"],
  ["river world-river canals drain drains", "line-color", "#51b1cd", "#4392a7"],
  ["major-edge mid-edge world-major-edge world-medium-edge arterial-edge crossing-edge", "line-color", "#a4c5cb", "#cbd5d3"],
  ["major medium world-major world-medium arterials crossings", "line-color", "#fffdf3", "#7a8e92"],
  ["minor world-minor local-roads path world-path", "line-color", "#ffffff", "#96a8a8"],
  ["world-street-name world-place-name", "text-color", "#183e53"],
  ["world-street-name world-place-name", "text-halo-color", "#f3fbf9"],
];

// Heights from the Hyderabad archive. Source 4 is a visual placeholder, never a height class.
const volumes = ["case", ["==",["get","s"],4], "#607e93",
  ["interpolate",["linear"],["get","h"], 0,"#308ba3", 9,"#43bdca", 18,"#72eddb", 40,"#c0fff0"]];
const palette = [
  ["land", "background-color", "#071f31"],
  ["green campus grounds world-green world-park", "fill-color", "#103f43"],
  ["parking building world-building hyd-plan districts-flat", "fill-color", "#14374c"],
  ["hyd-plan","fill-outline-color","#285873"],
  ["reservoirs water world-water", "fill-color", "#084886"],
  ["river world-river canals drain drains", "line-color", "#1689bd"],
  ["major-edge mid-edge world-major-edge world-medium-edge arterial-edge crossing-edge", "line-color", "#0b435b"],
  ["major medium world-major world-medium arterials", "line-color", "#abebef"],
  ["minor world-minor local-roads", "line-color", "#6299ac"],
  ["crossings", "line-color", "#ffdb97"],
  ["tracks rail world-rail", "line-color", "#8999ba"],
  ["path world-path", "line-color", "#68f4b9"],
  ["world-street-name world-place-name school-names", "text-color", "#f1fffb"],
  ["world-street-name world-place-name school-names", "text-halo-color", "#071f31"],
  ["hyd-depth", "fill-extrusion-color", volumes],
  ["world-3d districts-3d campus-3d", "fill-extrusion-color", "#53c3d0"],
  ["hyd-depth world-3d districts-3d campus-3d", "fill-extrusion-opacity", 0.36],
  ["chosen-block","fill-extrusion-color","#65ffe1"],
];

const details = [
  { id:"network-footways", type:"line", source:"metro-transportation", "source-layer":"segment", minzoom:14.5,
    filter:["all",["!",["has","bridge"]],["match",["get","kind"],["pedestrian","footway","steps","path"],true,false]],
    paint:{ "line-color":"#68f4b9", "line-dasharray":[2.8,1.8],
      "line-width":["interpolate",["linear"],["zoom"],14.5,1.3,17,2.6,20,4] } },
  { id:"network-outline", type:"line", source:"hyd", "source-layer":"structures", minzoom:15.4,
    paint:{ "line-color":"#74e5df", "line-opacity":["interpolate",["linear"],["zoom"],15.4,0,16.7,.34,19,.62],
      "line-width":["interpolate",["linear"],["zoom"],15,.45,19,1.25] } },
];

export function networkStyle(map) {
  const saved = new Map();
  let enabled = false, labels;
  function apply(network) {
    if (!network) {
      if (!enabled) return;
      enabled = false;
      labels?.hide();
      for (const {id} of details) if (map.getLayer(id)) map.removeLayer(id);
      for (const [id, key, value] of saved.values()) {
        if (map.getLayer(id)) map.setPaintProperty(id, key, value ?? null);
      }
      saved.clear();
      return;
    }
    // A late tile source can add a layer after the first move.
    for (const [ids, key, paint] of palette) for (const id of ids.split(" ")) {
      const token = id + "/" + key;
      if (saved.has(token) || !map.getLayer(id)) continue;
      saved.set(token, [id, key, map.getPaintProperty(id, key)]);
      map.setPaintProperty(id, key, paint);
    }
    for (const layer of details) {
      if (map.getSource?.(layer.source) && !map.getLayer(layer.id)) map.addLayer(layer, "past");
    }
    if (!enabled && map.getContainer) {
      labels ??= networkLabels(map);
      labels.show();
    }
    enabled = true;
  }
  apply.day = raised => {
    for (const [ids, key, plain, volume = plain] of daylight) for (const id of ids.split(" ")) {
      const paint = raised ? volume : plain;
      if (map.getLayer(id) && map.getPaintProperty(id,key) !== paint) map.setPaintProperty(id,key,paint);
    }
  };
  apply.pin = point => labels?.pin(point);
  return apply;
}
