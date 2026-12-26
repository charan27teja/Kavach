import { h, icon } from "./dom.js";
import { Protocol } from "./atlas/pm.js";
import { landmarks } from "./atlas/landmarks.js";

const extent = [78.200684, 17.14079, 78.728027, 17.664959];
const archive = (name) => "pmtiles://" + location.origin + "/geo/" + name + ".pmtiles";
const areas = [
  ["HITEC City", 78.3801, 17.4485, 16.9],
  ["Hussain Sagar", 78.4747, 17.4156, 15.9],
  ["Gachibowli", 78.348, 17.44, 16.8],
  ["Begumpet", 78.462, 17.443, 16.8],
  ["Kukatpally", 78.412, 17.485, 16.8],
  ["Uppal", 78.56, 17.405, 16.8],
  ["Mehdipatnam", 78.44, 17.395, 16.8],
  ["Shamshabad", 78.395, 17.261, 16.8],
];
// Street paint for the flat map, then for the standing city, where streets are asphalt.
const surfaces = {
  "local-roads": ["#fff", "#918d87"],
  "arterial-edge": ["#c3cfd8", "#aaa398"],
  arterials: ["#fffdf6", "#787573"],
  tracks: ["#869caf", "#6f675e"],
  "crossing-edge": ["#677f91", "#948f87"],
  crossings: ["#fdf5df", "#7d7a76"],
};
const heightTint = ["#e6dfd4", "#f9f2e7", "#e0e8e9", "#b2cbdc", "#76a7c0", "#5787a6"];
// Seen from afar a house is half painted wall and half cement roof. The average matches the close-up scene.
const paintwork = ["#bab2a3", "#8d877d", "#d6d1c6", "#a49c8f", "#726d65", "#c4b498", "#989185", "#d0c8b7", "#9b6e5b", "#b0a899", "#ddd9d0", "#67615a", "#b39a7f", "#858078", "#c9c1b1", "#879299", "#a09a8c", "#cbbfa6", "#7d776d"];
const guessed = ["match", ["%", ["+", ["*", ["get", "h"], 5], ["get", "s"]], 19], ...paintwork.slice(1).flatMap((c, i) => [i + 1, c]), paintwork[0]];
// The colour of the roof in the satellite pictures, six bits each for red, green and blue. Plain blocks lack the
// stains, tanks and shaded walls of the close-up, so light and dark lie farther apart here.
const tone = (place) => ["max", 88, ["min", 250, ["-", ["*", 6.2, ["%", ["floor", ["/", ["get", "c"], place]], 64]], 86]]];
const facades = ["case", ["has", "c"], ["rgb", tone(4096), tone(64), tone(1)], guessed];
const heightRamp = (tones) => ["interpolate", ["linear"], ["get", "h"], ...[2, 6, 13, 26, 60, 120].flatMap((h, i) => [h, tones[i]])];
const reasons = [
  "",
  "Mapped height · unverified",
  "Estimated from floors × 3 m",
  "Satellite estimate · 2023",
  "Display only · height unknown",
  "Published height",
  "Measured from its shadow · December 2026",
];
// The general map draws streets at a set width and footprints as mapped. The surveyed ones replace them up close.
const general = ["building", "path", "minor", "mid-edge", "major-edge", "medium", "major",
  ...["building", "path", "minor", "rail", "medium-edge", "major-edge", "medium", "major"].map((id) => "world-" + id)];
const structures = { source: "hyd", "source-layer": "structures", minzoom: 14.3 };
let protocol;

function streetDetail(map) {
  for (const name of ["base", "transportation"])
    map.addSource("metro-" + name, { type: "vector", url: archive(name) });
  const layer = (id, type, layer, paint, filter, minzoom = 13) => {
    map.addLayer(
      {
        id,
        type,
        source: layer === "segment" ? "metro-transportation" : "metro-base",
        "source-layer": layer,
        minzoom,
        paint,
        ...(filter ? { filter } : {}),
      },
      "slopes",
    );
  };
  const match = (...kinds) => ["match", ["get", "kind"], kinds, true, false];
  const width = (a, b) => ["interpolate", ["exponential", 1.6], ["zoom"], 14, a, 18, b];
  // True ground width at every zoom, never thinner than a hairline. The tiles store decimetres.
  const lane = (least, extra = 0) => ["interpolate", ["exponential", 2], ["zoom"], 14, ["max", least, ["*", ["+", ["get", "w"], extra], 0.02193]], 20, ["*", ["+", ["get", "w"], extra], 1.4037]];
  layer("grounds", "fill", "land_use", {
    "fill-color": ["case", match("school", "university", "college"), "#c2e4dd", "#c9e0c7"],
  });
  layer("canals", "line", "water", { "line-color": "#569dc8", "line-width": width(1, 6) }, [
    "==",
    ["geometry-type"],
    "LineString",
  ]);
  layer(
    "drains",
    "line",
    "water",
    { "line-color": "#177ca5", "line-dasharray": [3, 2], "line-width": width(1, 3) },
    match("drain", "ditch"),
  );
  // Above the lines of canals and rivers, so none of them crosses a lake.
  layer("reservoirs", "fill", "water", { "fill-color": "#89c8e7" }, ["==", ["geometry-type"], "Polygon"]);
  const bridges = ["all", ["has", "bridge"], ["!", match("rail", "metro")]];
  const major = match("motorway", "trunk", "primary", "secondary", "tertiary");
  layer(
    "local-roads",
    "line",
    "segment",
    { "line-color": "#fff", "line-width": lane(0.75) },
    ["all", ["!", ["has", "bridge"]], match("residential", "service", "unclassified", "living_street", "unknown")],
    14,
  );
  layer("arterial-edge", "line", "segment", { "line-color": "#c3cfd8", "line-width": lane(2.6, 14) }, ["all", ["!", ["has", "bridge"]], major], 14);
  layer("arterials", "line", "segment", { "line-color": "#fffdf6", "line-width": lane(1.8) }, ["all", ["!", ["has", "bridge"]], major], 14);
  layer(
    "tracks",
    "line",
    "segment",
    { "line-color": "#869caf", "line-width": width(1, 4), "line-dasharray": [3, 1] },
    match("rail", "metro"),
    14,
  );
  layer(
    "crossing-edge",
    "line",
    "segment",
    { "line-color": "#677f91", "line-width": lane(2.8, 16) },
    bridges,
    14,
  );
  layer(
    "crossings",
    "line",
    "segment",
    { "line-color": "#fdf5df", "line-width": lane(1.8) },
    bridges,
    14,
  );
}

export function city(map, GL, box, dive, reduced, mapIcon = icon) {
  if (!protocol) {
    protocol = new Protocol();
    GL.addProtocol("pmtiles", protocol.tile);
  }
  const admin = document.body.dataset.role === "admin";
  const host = box.parentElement;
  let failed = false,
    network = false,
    active = false,
    picking = false,
    relief = true,
    schools = admin && document.body.dataset.schools !== "off",
    terrainFailed = false;
  const menu = h("details", { class: "urban-menu" });
  const details = h("div", { class: "urban-info", hidden: true, "aria-live": "polite" });
  const clear = () => {
    details.hidden = true;
    map.getSource("chosen")?.setData({ type: "FeatureCollection", features: [] });
  };
  const close = h("button", { type: "button", title: "Close details", onclick: clear }, "×");
  const note = h(
    "p",
    {},
    "Drag with the right button, or twist two fingers, to look around. Footprints, streets and terrain are mapped. Façades, trees and fittings are illustrative.",
  );
  const near = () => {
    const { lng, lat } = map.getCenter();
    return lng >= extent[0] && lng <= extent[2] && lat >= extent[1] && lat <= extent[3];
  };
  map.addSource("hyd", { type: "vector", url: archive("hyderabad") });
  map.addSource("scenery", { type: "vector", url: archive("scenery") });
  map.addSource("surface", { type: "raster", url: archive("surface"), tileSize: 256 });
  map.addSource("relief", { type: "raster-dem", url: archive("relief"), tileSize: 256, encoding: "terrarium" });
  map.addSource("shade-dem", { type: "raster-dem", url: archive("relief"), tileSize: 256, encoding: "terrarium" });
  map.addSource("schools", { type: "geojson", data: "/geo/schools.json" });
  map.addSource("chosen", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addLayer(
    {
      id: "slopes",
      type: "hillshade",
      source: "shade-dem",
      minzoom: 9,
      maxzoom: 15,
      paint: {
        "hillshade-exaggeration": 0.24,
        "hillshade-shadow-color": "#567384",
        "hillshade-highlight-color": "#fffdf1",
      },
    },
    "past",
  );
  streetDetail(map);
  map.addLayer(
    {
      id: "aerial",
      type: "raster",
      source: "surface",
      minzoom: 12.5,
      layout: { visibility: "none" },
      paint: {
        "raster-opacity": ["interpolate", ["linear"], ["zoom"], 14.3, 0, 14.9, 1],
        "raster-brightness-min": 0.1,
        "raster-brightness-max": 0.86,
        "raster-saturation": -0.08,
        "raster-contrast": 0.05,
      },
    },
    "reservoirs",
  );
  // The elevated deck replaces the road painted on the lake surface at close zoom.
  map.addLayer(
    {
      id: "under-bridge",
      type: "fill",
      source: "metro-base",
      "source-layer": "water",
      minzoom: 16.45,
      layout: { visibility: "none" },
      filter: ["==", ["get", "name"], "Durgam Cheruvu"],
      paint: { "fill-color": "#89c8e7" },
    },
    "past",
  );
  const spans = { source: "scenery", "source-layer": "spans", minzoom: 15.5 };
  const pier = ["==", ["get", "kind"], "pier"];
  map.addLayer(
    {
      id: "span-shadow",
      type: "fill",
      ...spans,
      paint: { "fill-color": "#183244", "fill-opacity": 0.22, "fill-translate": [5, 4] },
    },
    "past",
  );
  map.addLayer(
    {
      id: "raised-spans",
      type: "fill-extrusion",
      ...spans,
      paint: {
        // Tiles carry the deck height above the ground in decimetres.
        "fill-extrusion-height": ["+", ["/", ["get", "t"], 10], ["case", pier, 0, 0.9]],
        "fill-extrusion-base": ["case", pier, 0, ["max", 0, ["-", ["/", ["get", "t"], 10], 1.2]]],
        "fill-extrusion-color": [
          "match",
          ["get", "kind"],
          "walk",
          "#d9c8ac",
          "rail",
          "#7f858a",
          "pier",
          "#a6a6a2",
          "#a9abab",
        ],
      },
    },
    "past",
  );
  map.addLayer(
    {
      id: "canopy-shadows",
      type: "circle",
      source: "scenery",
      "source-layer": "trees",
      filter: [">=", ["get", "h"], 4],
      minzoom: 14.6,
      paint: {
        "circle-color": "#284c32",
        "circle-stroke-width": 0,
        "circle-opacity": 0.15,
        "circle-blur": 0.73,
        "circle-pitch-alignment": "map",
        "circle-pitch-scale": "map",
        "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 15, 1.6, 19, 25.6],
        "circle-translate": [
          "interpolate",
          ["exponential", 2],
          ["zoom"],
          15,
          ["literal", [1, 0.7]],
          19,
          ["literal", [16, 11]],
        ],
      },
    },
    "past",
  );
  map.addLayer(
    {
      id: "hyd-plan",
      type: "fill",
      ...structures,
      filter: ["!", ["has", "b"]],
      paint: { "fill-color": "#c9d4db", "fill-outline-color": "#b5c5cc" },
    },
    "past",
  );
  map.addLayer(
    {
      id: "hyd-shadow",
      type: "fill",
      source: "scenery",
      "source-layer": "shade",
      minzoom: 15.5,
      paint: {
        "fill-color": "#2b3440",
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 15.5, 0, 16.8, 0.235],
        "fill-antialias": false,
      },
    },
    "past",
  );
  map.addLayer(
    {
      id: "hyd-depth",
      type: "fill-extrusion",
      ...structures,
      paint: {
        "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 14.3, 0, 15.8, ["get", "h"]],
        // Metro stations stand over the street.
        "fill-extrusion-base": ["interpolate", ["linear"], ["zoom"], 14.3, 0, 15.8, ["coalesce", ["get", "b"], 0]],
        "fill-extrusion-color": [
          "case",
          ["==", ["get", "kind"], "school"],
          "#83cbc2",
          heightRamp(heightTint),
        ],
        "fill-extrusion-vertical-gradient": true,
      },
    },
    "past",
  );
  map.addLayer(
    {
      id: "chosen-block",
      type: "fill-extrusion",
      source: "chosen",
      paint: {
        "fill-extrusion-height": ["get", "h"],
        "fill-extrusion-base": ["coalesce", ["get", "b"], 0],
        "fill-extrusion-color": "#00acaa",
      },
    },
    "past",
  );
  map.addLayer({
    id: "school-points",
    source: "schools",
    type: "circle",
    minzoom: 13,
    paint: {
      "circle-color": "#086659",
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 4, 16, 8],
      "circle-stroke-width": 2,
      "circle-stroke-color": "#ffffff",
    },
  });
  map.addLayer({
    id: "school-names",
    source: "schools",
    type: "symbol",
    minzoom: 15,
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 12,
      "text-offset": [0, 1],
      "text-anchor": "top",
    },
    paint: { "text-color": "#05544b", "text-halo-color": "#ffffff", "text-halo-width": 2 },
  });
  const visibility = (id, state) => {
    const value = state ? "visible" : "none";
    if (map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== value)
      map.setLayoutProperty(id, "visibility", value);
  };
  // Full detail downloads several megabytes. It belongs in the control room, not on a resident's phone.
  let rich = admin && !navigator.connection?.saveData,
    installing = false,
    early,
    refresh,
    dressed = false,
    painted = false;
  /** The colours of the standing city, on phones as well. */
  function tint(on) {
    if (painted === on) return;
    painted = on;
    for (const [id, tones] of Object.entries(surfaces)) map.setPaintProperty(id, "line-color", tones[+on]);
    map.setPaintProperty("hyd-depth", "fill-extrusion-color", on
      ? facades
      : ["case", ["==", ["get", "kind"], "school"], "#83cbc2", heightRamp(heightTint)]);
    map.setPaintProperty("grounds", "fill-color", ["match", ["get", "kind"], ["school", "university", "college"], on ? "#b3b98f" : "#c2e4dd", on ? "#9aab78" : "#c9e0c7"]);
    for (const [id, tone] of [["canals", "#569dc8"], ["drains", "#177ca5"]]) map.setPaintProperty(id, "line-color", on ? "#6b8582" : tone);
    for (const id of ["reservoirs", "under-bridge"]) map.setPaintProperty(id, "fill-color", on ? "#656c60" : "#89c8e7");
    // Between the overview and the close-up, trees are green dots instead of shadows.
    map.setPaintProperty("canopy-shadows", "circle-color", on ? ["interpolate", ["linear"], ["get", "h"], 4, "#4b5a33", 8, "#3b4d28", 14, "#2f4120"] : "#284c32");
    map.setPaintProperty("canopy-shadows", "circle-opacity", on ? ["interpolate", ["linear"], ["zoom"], 14.6, 0, 15, 0.6] : 0.15);
    map.setPaintProperty("canopy-shadows", "circle-blur", on ? 0.75 : 0.73);
  }
  /** What changes only where the close-up is drawn. */
  function dress(on) {
    if (dressed === on) return;
    dressed = on;
    // Solid decks take over from the painted crossing.
    for (const id of ["crossing-edge", "crossings"]) map.setLayerZoomRange(id, 14, on ? 15.5 : 24);
    map.setFilter("hyd-depth", on ? ["!=", ["get", "lm"], 1] : null);
    // Decks beyond the close-up wear the asphalt of the decks inside it.
    map.setPaintProperty("raised-spans", "fill-extrusion-color", ["match", ["get", "kind"], "walk", "#d9c8ac", "rail", "#7f858a", "pier", "#a6a6a2", on ? "#66676a" : "#a9abab"]);
  }
  function giveWay(on) {
    const cap = on ? 14.3 : 24;
    for (const id of general) {
      const layer = map.getLayer(id);
      if (layer && (layer.maxzoom ?? 24) !== cap) map.setLayerZoomRange(id, Math.min(layer.minzoom ?? 0, cap), cap);
    }
  }
  // Labels are painted over the 3D models. Names of streets that hug a landmark would float across its walls.
  const beside = [">", ["distance", { type: "MultiPoint", coordinates: landmarks.flatMap((l) => l.parts ?? [l]).map((p) => [p.lng, p.lat]) }], 60];
  let hushed = false;
  function hush(on) {
    if (hushed === on || !map.getLayer("world-street-name")) return;
    hushed = on;
    map.setFilter("world-street-name", on ? beside : null);
  }
  function begin() {
    installing = true;
    import("./atlas/monument.js")
      .then((m) => {
        if (!map.getLayer("hyd-depth")) return;
        refresh = m.install(map, GL, landmarks);
        sync();
      })
      .catch((e) => {
        console.warn("Street detail unavailable", e.message);
        note.textContent = "Street detail unavailable. Basic geometry remains visible.";
      });
  }
  map.on("remove", () => clearTimeout(early));
  /** Prepare the close-up while the map rests, flat or not, so the first close look finds it ready. */
  function warm() {
    early = undefined;
    if (installing || refresh || failed || !near() || !rich || !map.getLayer("hyd-depth")) return;
    if (map.isMoving() || document.hidden) early = setTimeout(warm, 800);
    else begin();
  }
  function sync() {
    const show = !failed && near();
    giveWay(show);
    visibility("hyd-plan", show && !active);
    visibility("hyd-depth", show && active);
    const detailed = show && active && rich && !network;
    for (const id of ["aerial", "hyd-shadow", "span-shadow", "raised-spans", "canopy-shadows"]) visibility(id, detailed);
    tint(show && active && !network);
    dress(detailed);
    hush(detailed);
    visibility("school-points", schools && !picking);
    visibility("school-names", schools && !picking && !!map.getSource("world"));
    visibility("slopes", relief && !terrainFailed && !picking && !network);
    const useTerrain = show && active && relief && !terrainFailed && !network;
    if (Boolean(map.getTerrain()) !== useTerrain)
      map.setTerrain(useTerrain ? { source: "relief", exaggeration: 1 } : null);
    if (!show || picking || map.getZoom() < 14.3) clear();
    if (picking) menu.open = false;
    if (show && rich && !network && !installing && !refresh) {
      if (detailed && map.getZoom() >= 14.6) begin();
      else early ??= setTimeout(warm, 3000);
    }
    if (refresh) {
      refresh.update(detailed);
      visibility("under-bridge", detailed);
    }
    return show && map.getZoom() >= 14.3;
  }
  map.on("error", (e) => {
    if (e.sourceId === "relief") {
      terrainFailed = true;
      sync();
    }
    if (e.sourceId === "hyd") {
      failed = true;
      note.textContent = "City tiles unavailable. Showing the base map.";
      sync();
    }
  });
  let orbiting = false;
  function circle() {
    if (!orbiting) return;
    map.easeTo({ bearing: map.getBearing() + 40, duration: 9000, easing: (t) => t });
    map.once("moveend", (e) => (e.originalEvent ? halt() : circle()));
  }
  function halt() {
    if (!orbiting) return;
    orbiting = false;
    details.querySelector(".urban-orbit")?.setAttribute("aria-pressed", "false");
  }
  function introduce(site) {
    inspect(site.name, site.about + " · illustrative 3D model", new GL.LngLat(site.lng, site.lat));
    if (reduced.matches) return;
    const orbit = h("button", {
      type: "button", class: "urban-orbit", "aria-pressed": "false",
      onclick: () => {
        if (orbiting) {
          halt();
          return map.stop();
        }
        orbiting = true;
        orbit.setAttribute("aria-pressed", "true");
        circle();
      },
    }, mapIcon("map-orbit", 18), "Orbit");
    details.append(orbit);
  }
  function inspect(title, body, coords) {
    menu.open = false;
    const elevation = map.getTerrain() ? map.queryTerrainElevation(coords) : null;
    details.replaceChildren(
      close,
      h("strong", {}, title),
      h("span", {}, body),
      h(
        "small",
        {},
        coords.lng.toFixed(5) +
          "° E · " +
          coords.lat.toFixed(5) +
          "° N" +
          (Number.isFinite(elevation) && elevation > 0 ? " · Surface ~" + Math.round(elevation) + " m" : ""),
      ),
    );
    details.hidden = false;
  }
  map.on("click", (e) => {
    if (picking || !admin) return;
    clear();
    const school = map.queryRenderedFeatures(e.point, { layers: ["school-points", "school-names"] })[0];
    if (school)
      return inspect(
        school.properties.name,
        "School · mapped location",
        GL.LngLat.convert(school.geometry.coordinates),
      );
    const site = dressed && refresh?.pick(e.point);
    if (site) return introduce(site);
    const f = map.queryRenderedFeatures(e.point, { layers: ["hyd-depth", "hyd-plan"] })[0];
    if (!f) {
      const place = map.queryRenderedFeatures(e.point, {
        layers: ["grounds", "crossings", "canals", "reservoirs", "drains",
          ...(network ? ["arterials","local-roads","network-footways"].filter(id => map.getLayer(id)) : [])],
      })[0];
      if (place) {
        const { kind, name, bridge } = place.properties;
        inspect(
          name || kind,
          bridge ? "Road segment with a mapped bridge · access unverified" : "Mapped " + (kind || "feature").replaceAll("_", " ") +
            (network && place.source === "metro-transportation" ? " · access unverified" : ""),
          e.lngLat,
        );
      }
      return;
    }
    const { name, kind, h: height, s, b } = f.properties;
    map
      .getSource("chosen")
      .setData({ type: "Feature", geometry: f.geometry, properties: { h: active ? height + 0.45 : 0.1, ...(active && b ? { b } : {}) } });
    inspect(
      name || (b ? "Elevated metro station" : (kind || "Building").replaceAll("_", " ")),
      (s === 4 ? "" : "~" + height + " m · ") + reasons[s],
      e.lngLat,
    );
  });
  if (admin) {
    const toggle = (name, symbol, get, set) => {
      const btn = h(
        "button",
        {
          type: "button",
          "aria-pressed": String(get()),
          onclick: () => {
            set(!get());
            btn.setAttribute("aria-pressed", String(get()));
            sync();
          },
        },
        mapIcon(symbol, 17), name,
      );
      return btn;
    };
    const list = h("div", { class: "urban-places" });
    const visit = (site) =>
      h("button", { type: "button", onclick: () => {
        menu.open = false;
        halt();
        clear();
        dive([site.lng, site.lat], site.zoom, site);
        // With reduced motion the camera is already there, and no further event comes.
        const arrive = () => map.getZoom() > 15 && introduce(site);
        if (map.isMoving()) map.once("moveend", arrive);
        else arrive();
      } }, mapIcon(site.kind === "relief" ? "map-shelter" : "map-landmark", 18), site.name);
    const go = (label, lng, lat, z, school = false) =>
      h(
        "button",
        {
          type: "button",
          onclick: () => {
            menu.open = false;
            clear();
            if (school && !schools) menu.querySelector(".urban-toggles button:last-child").click();
            dive([lng, lat], z);
          },
        },
        mapIcon(school ? "map-school" : "map-area", 18), label,
      );
    const find = (...place) => go(...place, true);
    const input = h("input", { type: "search", placeholder: "Find a landmark, shelter or school", "aria-label": "Find a landmark, shelter or school" });
    let points = [];
    const show = () => {
      const q = input.value.trim().toLowerCase();
      if (!q)
        return list.replaceChildren(
          h("small", {}, "Relief sites"), ...landmarks.filter((l) => l.kind === "relief").map(visit),
          h("small", {}, "Landmarks"), ...landmarks.filter((l) => l.kind !== "relief").map(visit),
          h("small", {}, "Areas"), ...areas.map((a) => go(...a)));
      const has = (name) => name.toLowerCase().includes(q);
      const matches = [
        ...landmarks.filter((l) => has(l.name)).map(visit),
        ...areas.filter((a) => has(a[0])).map((a) => go(...a)),
        ...points.filter((p) => has(p.properties.name)).slice(0, 20).map((p) => find(p.properties.name, ...p.geometry.coordinates, 17.7)),
      ];
      list.replaceChildren(...matches);
      if (!matches.length) list.textContent = "No landmark, area or mapped school has that name.";
    };
    input.addEventListener("input", show);
    menu.addEventListener("toggle", async () => {
      if (!menu.open || points.length) return;
      try {
        points = (await map.getSource("schools").getData()).features;
        show();
      } catch {
        input.disabled = true;
      }
    });
    show();
    menu.append(
      h("summary", {}, mapIcon("map-explore", 20), "Explore"),
      h(
        "div",
        { class: "urban-body" },
        h("b", {}, "Hyderabad"),
        h(
          "div",
          { class: "urban-toggles" },
          toggle(
            "Detail", "map-detail",
            () => rich,
            (v) => (rich = v),
          ),
          toggle(
            "Terrain", "map-terrain",
            () => relief,
            (v) => (relief = v),
          ),
          toggle(
            "Schools", "map-school",
            () => schools,
            (v) => (schools = v),
          ),
        ),
        input,
        list,
        note,
      ),
    );
    host.append(menu, details);
    box.addEventListener("pointerdown", () => (menu.open = false));
    host.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        clear();
        menu.open = false;
      }
    });
    map.on("movestart", (e) => {
      if (e.originalEvent) halt();
      if (!orbiting) clear();
    });
  }
  return (tilted, selecting, roadsOnly = false) => {
    network = roadsOnly;
    active = tilted;
    picking = selecting;
    return sync();
  };
}
