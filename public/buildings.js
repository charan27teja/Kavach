import { h, icon } from "./dom.js";
import { city } from "./city.js";

// Build height gradually as streets come into view. Turning the map is a 3D-only gesture: the
// overview and pin placement always return to north up.
const start = 14.4;
const rise = (value) => ["interpolate", ["linear"], ["zoom"], start, 0, 15.8, value];
const height = (field, fallback) => ["to-number", ["coalesce", ["get", field], fallback], fallback];
const extrusion = (id, props) => ({
  id, ...props, type: "fill-extrusion", minzoom: start,
  paint: {
    "fill-extrusion-height": rise(["max", 2, height("render_height", 9)]),
    "fill-extrusion-base": rise(["max", 0, height("render_min_height", 0)]),
    "fill-extrusion-color": "#dce6f0",
    "fill-extrusion-opacity": 0.96,
    "fill-extrusion-vertical-gradient": true,
  },
});

export function buildings(map, GL, box, heat, reduced, target) {
  let flat = false, picking = false, streamed = false, checkTiles = false, tilt = 56;
  const pitch = (zoom) => flat || picking ? 0 : Math.max(0, Math.min(tilt, (zoom - start) * 34));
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
  }, reduced);
  map.addLayer(extrusion("campus-3d", { source: "base", filter: ["==", ["get", "kind"], "building"] }), "past");

  function visible(id, show) {
    if (!map.getLayer(id)) return;
    if ((map.getLayoutProperty(id, "visibility") !== "none") !== show)
      map.setLayoutProperty(id, "visibility", show ? "visible" : "none");
  }
  function sync() {
    const zoom = map.getZoom();
    const active = pitch(zoom) > 0;
    const local = urban(active,picking);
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
    caption.textContent = active ? "2D" : "3D";
    note.hidden = !active;
    control.title = active ? "Return to overhead view" : "Zoom in and show buildings in 3D";
    control.setAttribute("aria-label", control.title);
  }
  function adjust() {
    sync();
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
  map.on("pitch", () => { heat.style.opacity = String(1 - map.getPitch() / 83); });
  map.on("zoomend", adjust);
  map.on("moveend", () => { checkTiles = true; sync(); });
  sync();
  return {
    pitch, online,
    enable3D() { flat = false; },
    select(value) {
      if (picking === value) return;
      picking = value;
      adjust();
    },
  };
}
