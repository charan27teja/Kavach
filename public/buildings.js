import { h, icon } from "./dom.js";
import { city } from "./city.js";

// Build height gradually as streets come into view. Turning the map is a 3D-only gesture: the
// overview and pin placement always return to north up.
const start = 14.4;
const rise = (value) => ["interpolate", ["linear"], ["zoom"], start, 0, 15.8, value];
const height = (field, fallback) => ["to-number", ["coalesce", ["get", field], fallback], fallback];
// Whitewash, cream, bare cement and a few painted houses. The remainder of the height picks the tone.
const paint = ["match", ["%", ["round", ["*", 5, height("render_height", 9)]], 19], 1, "#8d877d", 2, "#d6d1c6", 3, "#a49c8f", 4, "#726d65", 5, "#c4b498", 6, "#989185", 7, "#d0c8b7", 8, "#9b6e5b", 9, "#b0a899", 10, "#ddd9d0", 11, "#67615a", 12, "#b39a7f", 13, "#858078", 14, "#c9c1b1", 15, "#879299", 16, "#a09a8c", 17, "#cbbfa6", 18, "#7d776d", "#bab2a3"];
// The ground of the standing city: [flat map, 3D]. Asphalt, dry ground, leaves and water as they are.
const tones = {
  land: ["background-color", "#e9eef3", "#e2dfd7"], green: ["fill-color", "#d3e8d8", "#b5ca9b"], water: ["fill-color", "#93cdf5", "#7db1cc"],
  "world-park": ["fill-color", "#d3e8d8", "#b5ca9b"], "world-green": ["fill-color", "#d3e8d8", "#b5ca9b"], "world-water": ["fill-color", "#93cdf5", "#7db1cc"],
  "world-path": ["line-color", "#ffffff", "#cfcac0"], "world-minor": ["line-color", "#ffffff", "#b3b0ab"], "world-medium": ["line-color", "#ffffff", "#a5a29e"], "world-major": ["line-color", "#fffdf8", "#989592"],
  "world-medium-edge": ["line-color", "#cbd6df", "#d6d2c9"], "world-major-edge": ["line-color", "#b6c8d6", "#d6d2c9"], "world-building": ["fill-color", "#d5dee7", "#c9c4ba"],
  river: ["line-color", "#68b7ed", "#7db1cc"], drain: ["line-color", "#91caf5", "#7db1cc"], "world-river": ["line-color", "#68b7ed", "#7db1cc"],
  path: ["line-color", "#fff", "#cfcac0"], minor: ["line-color", "#ffffff", "#b3b0ab"], medium: ["line-color", "#fff", "#a5a29e"], major: ["line-color", "#fffdf8", "#989592"],
  "mid-edge": ["line-color", "#cdd6dc", "#d6d2c9"], "major-edge": ["line-color", "#b9cad6", "#d6d2c9"],
};
const extrusion = (id, props) => ({
  id, ...props, type: "fill-extrusion", minzoom: start,
  paint: {
    "fill-extrusion-height": rise(["max", 2, height("render_height", 9)]),
    "fill-extrusion-base": rise(["max", 0, height("render_min_height", 0)]),
    "fill-extrusion-color": paint,
    "fill-extrusion-vertical-gradient": true,
  },
});

export function buildings(map, GL, box, heat, reduced, target, styleNetwork, mapIcon) {
  let network = false;
  let flat = false, picking = false, held = false, streamed = false, checkTiles = false, tilt = 56;
  const pitch = (zoom) => held ? (zoom < start ? 0 : 50) : flat || picking ? 0 : Math.max(0, Math.min(network ? Math.min(tilt, 44) : tilt, (zoom - start) * 34));
  const caption = h("span");
  const note = h("small", {}, "Approx. heights");
  const control = h("button", { type: "button", class: "map-depth", onclick: toggle },
    icon("buildings", 19), caption, note);
  box.parentElement.append(control);
  const north = h("button", { type: "button", class: "map-north", title: "Face north", "aria-label": "Face north", hidden: true,
    onclick: () => map.easeTo({ bearing: 0, duration: reduced.matches ? 0 : 500 }) }, h("i", { "aria-hidden": "true" }), "N");
  box.parentElement.append(north);
  map.on("rotate", () => {
    const turned = Math.abs(map.getBearing()) > 0.5;
    north.hidden = !turned;
    if (turned) north.firstChild.style.transform = "rotate(" + -map.getBearing() + "deg)";
  });
  map.on("pitchend", (event) => { if (event.originalEvent && map.getPitch() > 8) tilt = Math.min(76, map.getPitch()); });
  const urban = city(map, GL, box, (center, zoom, view = {}) => {
    flat = false;
    tilt = view.pitch ?? 56;
    // Landmarks open on their best side. Small landmarks sit a little above centre.
    const move = { center, zoom, pitch: pitch(zoom), bearing: view.bearing ?? 0 };
    move.offset = [0, Math.round((view.drop ?? 0) * map.getContainer().clientHeight)];
    if (reduced.matches) map.easeTo({ ...move, duration: 0 });
    else map.flyTo({ ...move, duration: 2600, curve: 1.3 });
  }, reduced, mapIcon);
  map.addLayer(extrusion("campus-3d", { source: "base", filter: ["==", ["get", "kind"], "building"] }), "past");

  function visible(id, show) {
    if (!map.getLayer(id)) return;
    if ((map.getLayoutProperty(id, "visibility") !== "none") !== show)
      map.setLayoutProperty(id, "visibility", show ? "visible" : "none");
  }
  let standing, shine;
  const light = (intensity) => { if (Math.abs(intensity - (shine ?? 9)) > 0.01) map.setLight({ anchor: "map", position: [1.45, 216, 41], intensity: (shine = intensity), color: standing ? "#fffdfa" : "#ffffff" }); };
  /** One light, sky and palette for the standing city, wherever it is. */
  function dress(on) {
    if (!styleNetwork?.day) for (const [id, [property, plain, raised]] of Object.entries(tones)) if (map.getLayer(id) && map.getPaintProperty(id, property) !== (on ? raised : plain)) map.setPaintProperty(id, property, on ? raised : plain);
    if (standing === on) return;
    standing = on;
    // Mid-afternoon in the south-west, the same as the close-up scene of Hyderabad.
    light(on ? 0.5 : 0.42);
    map.setSky(on ? { "sky-color": "#6fa6dc", "horizon-color": "#d6e2ea", "fog-color": "#cbd8e2", "sky-horizon-blend": 0.7, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.6, "atmosphere-blend": 0 } : undefined);
  }
  function sync() {
    const zoom = map.getZoom();
    const active = pitch(zoom) > 0;
    if (!network) dress(active);
    const local = urban(active, picking, network);
    for (const [handler, on, off] of [["dragRotate", "enable", "disable"], ["touchPitch", "enable", "disable"], ["touchZoomRotate", "enableRotation", "disableRotation"], ["keyboard", "enableRotation", "disableRotation"]])
      map[handler][active ? on : off]();
    if (!local && zoom >= 14 && !map.getSource("districts") &&
        map.getBounds().intersects([[78.40, 17.31], [78.53, 17.41]])) {
      map.addSource("districts", { type: "geojson", data: "/geo/buildings.json", tolerance: 0.12, maxzoom: 17 });
      map.addLayer({ id: "districts-flat", source: "districts", type: "fill", minzoom: start,
        paint: { "fill-color": "#c9d6e2" } }, "past");
      map.addLayer(extrusion("districts-3d", { source: "districts" }), "past");
    }
    visible("districts-flat", !local && !streamed);
    visible("districts-3d", active && !local && !streamed);
    visible("campus-3d", active && !local && !streamed);
    visible("world-3d", active && streamed && !local);
    if (network) styleNetwork(true);
    else styleNetwork?.day?.(active);
    caption.textContent = active ? "2D" : "3D";
    note.hidden = !active;
    control.title = active ? "Return to overhead view" : "Zoom in and show buildings in 3D";
    control.setAttribute("aria-label", control.title);
  }
  function adjust() {
    sync();
    if (held) return; // the camera rides along with a vehicle
    const next = pitch(map.getZoom());
    const bearing = next ? map.getBearing() : 0;
    if (Math.abs(map.getPitch() - next) > 0.2 || bearing !== map.getBearing())
      map.easeTo({ pitch: next, bearing, duration: reduced.matches || picking ? 0 : 320 });
  }
  function toggle() {
    flat = pitch(map.getZoom()) > 0;
    const wide = map.getZoom() < 14;
    if (flat || map.getZoom() >= 16) return adjust();
    const center = wide && target();
    map.easeTo({ center: center || map.getCenter(), zoom: 16.9, pitch: pitch(16.9), duration: reduced.matches ? 0 : 850 });
  }
  function online() {
    map.addLayer(extrusion("world-3d", {
      source: "world", "source-layer": "building", filter: ["!=", ["get", "hide_3d"], true],
    }), "past");
    // Wait for visible building tiles before substituting them for the bundled geometry.
    checkTiles = true;
    map.on("sourcedata", (event) => { if (event.sourceId === "world") checkTiles = true; });
    map.on("idle", () => {
      if (!checkTiles) return;
      checkTiles = false;
      const ready = map.getZoom() >= 15.1 && map.queryRenderedFeatures({ layers: ["world-building"] }).length > 0;
      if (streamed !== ready) {
        streamed = ready;
        sync();
      }
    });
    sync();
  }
  map.on("error", e=>{if(e.sourceId==="hyd")sync();});
  // Seen from above the glow is the message. Close to the ground it would only tint the houses, so it steps back.
  // Seen against the sun every wall is in shade, so the shade itself gets lighter.
  map.on("moveend", () => { if (standing) light(0.42 + 0.08 * Math.cos(((map.getBearing() - 36) * Math.PI) / 180)); });
  const glow = () => { heat.style.opacity = map.getPitch() > 4 ? (Math.max(0.12, Math.min(1, 1 - (map.getZoom() - 14.4) * 0.4)) * (1 - map.getPitch() / 83)).toFixed(3) : ""; };
  map.on("pitch", glow);
  map.on("zoom", glow);
  map.on("zoomend", adjust);
  map.on("moveend", () => { checkTiles = true; sync(); });
  sync();
  return {
    pitch, online,
    mode: () => network ? "network" : flat ? "plan" : "3d",
    setView(mode, focus) {
      if (held || picking || !["plan", "3d", "network"].includes(mode)) return false;
      if (mode === "network" && !styleNetwork) return false;
      if (network && mode !== "network") styleNetwork(false);
      if (!network && mode === "network") dress(false);
      network = mode === "network";
      flat = mode === "plan";
      const zoom = flat ? map.getZoom() : Math.max(16.6, map.getZoom());
      const center = !flat && (map.getZoom() < 14.5 || (network && focus)) && (focus || target());
      sync();
      map.easeTo({ center: center || map.getCenter(), zoom, pitch: pitch(zoom),
        bearing: flat ? 0 : map.getBearing(), duration: reduced.matches ? 0 : 560 });
      return true;
    },
    hold(value) { held = value; adjust(); },
    enable3D() { flat = false; },
    lay() { if (network) return; flat = true; sync(); }, // seen from above again, without a move of its own
    select(value) {
      if (picking === value) return;
      picking = value;
      adjust();
    },
  };
}
