import { h, icon } from "./dom.js";
import { Protocol } from "./atlas/pm.js";

const extent = [78.244629, 17.20377, 78.706054, 17.602139];
const archive = (name) => "pmtiles://" + location.origin + "/geo/" + name + ".pmtiles";
const landmarks = [
  ["Charminar", 78.47464, 17.3616, 18.2, 18],
  ["Durgam Cheruvu Bridge", 78.39, 17.43172, 16.95, 22],
  ["Hussain Sagar Buddha", 78.474926, 17.415637, 19, 18],
  ["Secunderabad Clock Tower", 78.498599, 17.440939, 19, 9],
  ["Birla Mandir", 78.469178, 17.406179, 18.7, 23],
];
const presets = [
  ...landmarks,
  ["Cyber Towers", 78.3801, 17.45035, 17.1],
  ["Hussain Sagar", 78.4747, 17.4156, 15.5],
  ["Gachibowli", 78.348, 17.44, 16.8],
  ["Begumpet", 78.462, 17.443, 16.8],
  ["Kukatpally", 78.412, 17.485, 16.8],
  ["Uppal", 78.56, 17.405, 16.8],
  ["Mehdipatnam", 78.44, 17.395, 16.8],
  ["Shamshabad", 78.395, 17.261, 16.8],
];
const reasons = [
  "",
  "Mapped height · unverified",
  "Estimated from floors × 3 m",
  "Satellite estimate · 2023",
  "Display only · height unknown",
];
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
  layer("grounds", "fill", "land_use", {
    "fill-color": ["case", match("school", "university", "college"), "#c2e4dd", "#c9e0c7"],
  });
  layer("reservoirs", "fill", "water", { "fill-color": "#89c8e7" }, ["==", ["geometry-type"], "Polygon"]);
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
  const major = match("motorway", "trunk", "primary", "secondary", "tertiary");
  layer(
    "local-roads",
    "line",
    "segment",
    { "line-color": "#fff", "line-width": width(0.75, 6) },
    match("residential", "service", "unclassified", "living_street"),
    14,
  );
  layer("arterial-edge", "line", "segment", { "line-color": "#c3cfd8", "line-width": width(3, 16) }, major, 14);
  layer("arterials", "line", "segment", { "line-color": "#fffdf6", "line-width": width(2, 13) }, major, 14);
  layer(
    "tracks",
    "line",
    "segment",
    { "line-color": "#869caf", "line-width": width(1, 4), "line-dasharray": [3, 1] },
    match("rail"),
    14,
  );
  layer(
    "crossing-edge",
    "line",
    "segment",
    { "line-color": "#677f91", "line-width": width(3.5, 15) },
    ["has", "bridge"],
    14,
  );
  layer(
    "crossings",
    "line",
    "segment",
    { "line-color": "#fdf5df", "line-width": width(2, 11) },
    ["has", "bridge"],
    14,
  );
}

export function city(map, GL, box, dive) {
  if (!protocol) {
    protocol = new Protocol();
    GL.addProtocol("pmtiles", protocol.tile);
  }
  const admin = document.body.dataset.role === "admin";
  const host = box.parentElement;
  let failed = false,
    active = false,
    picking = false,
    relief = true,
    schools = admin,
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
    "Select buildings at street level. Façades, trees and bridge clearances are illustrative.",
  );
  const near = () => {
    const { lng, lat } = map.getCenter();
    return lng >= extent[0] && lng <= extent[2] && lat >= extent[1] && lat <= extent[3];
  };
  map.setLight({ anchor: "map", position: [1.45, 303, 43], intensity: 0.48, color: "#fffbf3" });
  map.addSource("hyd", { type: "vector", url: archive("hyderabad") });
  map.addSource("scenery", { type: "vector", url: archive("scenery") });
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
        "fill-extrusion-height": ["case", pier, 5.45, 6.4],
        "fill-extrusion-base": ["case", pier, 0, 5.4],
        "fill-extrusion-color": [
          "match",
          ["get", "kind"],
          "walk",
          "#e0c8a6",
          "rail",
          "#687583",
          "pier",
          "#9a9d9e",
          "#a2aeb3",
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
      minzoom: 15.5,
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
        "fill-color": "#293e51",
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
        "fill-extrusion-color": [
          "case",
          ["==", ["get", "kind"], "school"],
          "#83cbc2",
          [
            "interpolate",
            ["linear"],
            ["get", "h"],
            2,
            "#e6dfd4",
            6,
            "#f9f2e7",
            13,
            "#e0e8e9",
            26,
            "#b2cbdc",
            60,
            "#76a7c0",
            120,
            "#5787a6",
          ],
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
  let rich = true,
    installing = false,
    refresh,
    showModels = false;
  function sync() {
    const show = !failed && near();
    visibility("hyd-plan", show && !active);
    visibility("hyd-depth", show && active);
    const detailed = show && active && rich;
    for (const id of ["hyd-shadow", "span-shadow", "raised-spans", "canopy-shadows"]) visibility(id, detailed);
    visibility("school-points", schools && !picking);
    visibility("school-names", schools && !picking && !!map.getSource("world"));
    visibility("slopes", relief && !terrainFailed && !picking);
    const useTerrain = show && active && relief && !terrainFailed;
    if (Boolean(map.getTerrain()) !== useTerrain)
      map.setTerrain(useTerrain ? { source: "relief", exaggeration: 1 } : null);
    if (!show || picking || map.getZoom() < 14.3) clear();
    if (picking) menu.open = false;
    if (detailed && map.getZoom() >= 16.45 && !installing && !refresh) {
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
    if (refresh) {
      refresh.update(detailed);
      visibility("under-bridge", detailed);
      if (showModels !== detailed) {
        showModels = detailed;
        map.setFilter(
          "hyd-depth",
          detailed
            ? [
                "any",
                ["<", ["zoom"], 16.45],
                ["!", ["in", ["get", "name"], ["literal", ["Charminar", "Birla Mandir"]]]],
              ]
            : null,
        );
      }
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
    if (showModels && map.getZoom() >= 16.45) {
      const surface = refresh.pick(e.point);
      for (const [name, x, y, , radius] of surface ? [surface] : landmarks) {
        const dx = (e.lngLat.lng - x) * 106200,
          dz = (e.lngLat.lat - y) * 110600;
        const hit =
          name === "Durgam Cheruvu Bridge"
            ? Math.abs(dx) < 212 && Math.abs(dz - 0.255 * dx) < radius
            : Math.hypot(dx, dz) < radius;
        if (surface || hit)
          return inspect(name, "Hyderabad landmark · illustrative 3D model", GL.LngLat.convert([x, y]));
      }
    }
    const f = map.queryRenderedFeatures(e.point, { layers: ["hyd-depth", "hyd-plan"] })[0];
    if (!f) {
      const place = map.queryRenderedFeatures(e.point, {
        layers: ["grounds", "crossings", "canals", "reservoirs", "drains"],
      })[0];
      if (place) {
        const { kind, name, bridge } = place.properties;
        inspect(
          name || kind,
          bridge ? "Road segment with a mapped bridge · access unverified" : "Mapped " + kind.replaceAll("_", " "),
          e.lngLat,
        );
      }
      return;
    }
    const { name, kind, h: height, s } = f.properties;
    map
      .getSource("chosen")
      .setData({ type: "Feature", geometry: f.geometry, properties: { h: active ? height + 0.45 : 0.1 } });
    inspect(
      name || (kind || "Building").replaceAll("_", " "),
      (s === 4 ? "" : "~" + height + " m · ") + reasons[s],
      e.lngLat,
    );
  });
  if (admin) {
    const toggle = (name, get, set) => {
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
        name,
      );
      return btn;
    };
    const list = h("div", { class: "urban-places" });
    const go = (label, lng, lat, z) =>
      h(
        "button",
        {
          type: "button",
          onclick: () => {
            menu.open = false;
            clear();
            if (input.value.trim() && !schools) menu.querySelector(".urban-toggles button:last-child").click();
            dive([lng, lat], z);
          },
        },
        label,
      );
    const input = h("input", { type: "search", placeholder: "Find a school", "aria-label": "Find a school" });
    let points = [];
    const show = () => {
      const q = input.value.trim().toLowerCase();
      if (!q) return list.replaceChildren(...presets.map((p) => go(...p)));
      const matches = points.filter((p) => p.properties.name.toLowerCase().includes(q)).slice(0, 20);
      list.replaceChildren(...matches.map((p) => go(p.properties.name, ...p.geometry.coordinates, 17.7)));
      if (!matches.length) list.textContent = "No matching school in this dataset.";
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
      h("summary", {}, icon("buildings", 18), "Explore"),
      h(
        "div",
        { class: "urban-body" },
        h("b", {}, "Hyderabad"),
        h(
          "div",
          { class: "urban-toggles" },
          toggle(
            "Detail",
            () => rich,
            (v) => (rich = v),
          ),
          toggle(
            "Terrain",
            () => relief,
            (v) => (relief = v),
          ),
          toggle(
            "Schools",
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
    map.on("movestart", clear);
  }
  return (tilted, selecting) => {
    active = tilted;
    picking = selecting;
    return sync();
  };
}
