import { h, icon, model, s } from "./dom.js";
import { vessel } from "./vessel.js";
import { shade } from "./flood-map.js";
import { dangerLayer } from "./danger-map.js";
import { sheet } from "./water-level.js";
import { urgency, categories } from "./emergency-data.js";
import { buildings } from "./buildings.js";

const campusLabels = [
  ["Central Library", 17.456611, 78.6668054],
  ["Admin Block", 17.455255, 78.666539],
  ["Canteen", 17.45421, 78.66655],
];
const river = { lat: 17.3816, lng: 78.5005 };
const xy = (p) => [p.lng, p.lat];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export const POLL = document.body.dataset.showcase ? 1000 : 3500;
const MX = Math.cos((17.38 * Math.PI) / 180) * 111320,
  MY = 110574;
const metres = (a, b) => Math.hypot((a.lng - b.lng) * MX, (a.lat - b.lat) * MY);
const collection = (features) => ({ type: "FeatureCollection", features });

/** A ring of points, so past flood areas scale with the map. */
const circle = (c, radius) =>
  Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * 2 * Math.PI;
    return [c.lng + (Math.cos(a) * radius) / MX, c.lat + (Math.sin(a) * radius) / MY];
  });

// Full street detail for anywhere, drawn in our colours, when the device is online.
// The bundled Hyderabad map stays underneath and takes over if this source fails.
const ONLINE = "https://tiles.openfreemap.org/planet";
function onlineLayers() {
  const from = { source: "world" };
  const line = (id, classes, color, w, min = 0) => ({
    id: "world-" + id,
    type: "line",
    ...from,
    "source-layer": "transportation",
    minzoom: min,
    filter: ["match", ["get", "class"], classes, true, false],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": color, "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 10, w * 0.16, 14, w, 18, w * 5] },
  });
  const major = ["motorway", "trunk", "primary"],
    medium = ["secondary", "tertiary"],
    minor = ["minor", "service"];
  return [
    { id: "world-park", type: "fill", ...from, "source-layer": "park", paint: { "fill-color": "#d3e8d8" } },
    { id: "world-green", type: "fill", ...from, "source-layer": "landcover", filter: ["match", ["get", "class"], ["grass", "wood"], true, false], paint: { "fill-color": "#d3e8d8", "fill-opacity": 0.75 } },
    { id: "world-river", type: "line", ...from, "source-layer": "waterway", paint: { "line-color": "#68b7ed", "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 10, ["match", ["get", "class"], "river", 2, 0.4], 14, ["match", ["get", "class"], "river", 13, 2.5], 18, ["match", ["get", "class"], "river", 60, 10]] } },
    { id: "world-water", type: "fill", ...from, "source-layer": "water", paint: { "fill-color": "#93cdf5" } },
    { id: "world-building", type: "fill", ...from, "source-layer": "building", minzoom: 15, paint: { "fill-color": "#d5dee7", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 15, 0, 15.8, 1] } },
    line("path", ["path", "track"], "#ffffff", 0.9, 15),
    line("minor", minor, "#ffffff", 2.6, 12.5),
    line("rail", ["rail", "transit"], "#b5c1cd", 1.2, 12),
    line("medium-edge", medium, "#cbd6df", 6.2, 11),
    line("major-edge", major, "#b6c8d6", 8.4, 9),
    line("medium", medium, "#ffffff", 4.8, 11),
    line("major", major, "#fffdf8", 6.6, 9),
  ];
}
const text = (id, layer, extra) => ({
  id: "world-" + id,
  type: "symbol",
  source: "world",
  "source-layer": layer,
  ...extra,
  paint: { "text-color": "#4b6178", "text-halo-color": "#ffffff", "text-halo-width": 1.6, ...extra.paint },
});
const english = ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];
const onlineText = () => [
  text("street-name", "transportation_name", { minzoom: 15, layout: { "symbol-placement": "line", "text-field": english, "text-font": ["Noto Sans Regular"], "text-size": 12 } }),
  text("place-name", "place", { filter: ["match", ["get", "class"], ["city", "town", "village", "suburb", "quarter", "neighbourhood"], true, false], layout: { "text-field": english, "text-font": ["Noto Sans Bold"], "text-size": ["interpolate", ["linear"], ["zoom"], 10, 12, 15, 15], "text-padding": 14, "text-max-width": 8 } }),
];

export async function createMap(box, on) {
  let map, GL, depth, cartography, detailPoint,
    cells = [],
    heatMode = "off",
    least = 24,
    selecting = false,
    mode = "",
    items = [],
    frame = 0;
  let city = { center: { lat: 17.3765, lng: 78.487 }, radiusKm: 45, name: "Hyderabad" };
  // Room taken by panels that float over the map. Zero unless a page asks for it.
  let pads = { left: 0, right: 0, top: 0, bottom: 0 };
  const across = () => Math.max(120, box.clientWidth - pads.left - pads.right),
    down = () => Math.max(120, box.clientHeight - pads.top - pads.bottom);
  const sources = await Promise.all(
    ["base", "region", "campus"].map(async (name) => {
      const response = await fetch("/geo/" + name + ".json");
      if (!response.ok) throw Error("Unable to load the local map.");
      return response.json();
    }),
  );
  const base = collection(sources.flatMap((g) => g.features));
  const heat = h("canvas", { class: "heat-surface", "aria-hidden": "true" });
  const credits = document.querySelector(".credits");
  let auto = true;
  credits.addEventListener("click", () => (auto = false));
  const collapse = () => {
    if (auto && !credits.matches(":focus-within")) credits.open = false;
  };
  box.addEventListener("pointerdown", collapse);
  setTimeout(collapse, 6500);

  // Street corners near a spot give the heatmap its shape, so it spreads along streets.
  const corners = new Map();
  for (const f of sources[0].features) {
    if (!["minor", "medium", "major"].includes(f.properties.kind)) continue;
    for (const l of f.geometry.coordinates)
      for (const [lng, lat] of l) {
        const key = Math.floor(lng * 250) + "/" + Math.floor(lat * 250);
        if (!corners.has(key)) corners.set(key, []);
        corners.get(key).push({ lng, lat });
      }
  }
  const shapes = new Map();
  function shapeOf(c) {
    const key = c.lng + "/" + c.lat;
    if (shapes.has(key)) return shapes.get(key);
    const x = Math.floor(c.lng * 250),
      y = Math.floor(c.lat * 250),
      near = [];
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const p of corners.get(x + i + "/" + (y + j)) ?? []) {
          const d = metres(p, c);
          if (d < 520) near.push({ ...p, w: Math.exp(-((d / 290) ** 2)) });
        }
    const step = Math.max(1, Math.ceil(near.length / 56));
    const shape = [{ ...c, w: 1 }, ...near.filter((_, i) => i % step === 0)];
    shapes.set(key, shape);
    return shape;
  }
  // Missions are drawn above the 3D city and below the markers. A way along streets is a solid line from the vehicle
  // onward. Without one, a dotted arc to the place, so nobody reads it as a road route.
  let arcs = [], sky;
  function arch(legs) {
    arcs = legs;
    if (!sky && legs.length) map.getCanvas().after((sky = s("svg", { class: "arcs", "aria-hidden": "true" })));
    sky?.replaceChildren(...legs.flatMap(({ color, points }) => [s("path", { class: "arc-edge" }), s("path", { class: points.length > 2 ? "arc road" : "arc", stroke: color ?? "#1056b9" })]));
    trace();
  }
  function trace() {
    arcs.forEach(({ points, key }, i) => {
      const from = marks.get(key)?.at ?? points[0];
      const a = map.project(xy(from)), b = map.project(xy(points.at(-1)));
      const lift = Math.hypot(b.x - a.x, b.y - a.y) * 0.3;
      const d = points.length > 2 ? "M" + [from, ...onward(points, from)].map((p) => { const q = map.project(xy(p)); return q.x.toFixed(1) + " " + q.y.toFixed(1); }).join("L") : `M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 - lift} ${b.x} ${b.y}`;
      for (const n of [sky.children[i * 2], sky.children[i * 2 + 1]]) n.setAttribute("d", d);
    });
  }
  /** The corners a vehicle still has ahead of it. */
  function onward(points, at) {
    let best = 1, near = Infinity;
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1], points[i]], x = (q.lng - p.lng) * 0.93, y = q.lat - p.lat;
      const k = Math.max(0, Math.min(1, ((at.lng - p.lng) * 0.93 * x + (at.lat - p.lat) * y) / (x * x + y * y || 1)));
      const off = Math.hypot((p.lng - at.lng) * 0.93 + x * k, p.lat - at.lat + y * k);
      if (off < near) [near, best] = [off, i];
    }
    return points.slice(best);
  }
  let living, rising, musi, sky3 = null;
  function redraw() {
    musi?.redraw();
    if (arcs.length) trace();
    const w = box.clientWidth,
      hgt = box.clientHeight;
    if (!w || !hgt) return;
    shade(heat, cells, heatMode, shapeOf, (p) => map.project(xy(p)), map.getZoom(), w, hgt, least);
    if (living) { living.canvas.style.opacity = heat.style.opacity; living.follow({ width: w, height: hgt, zoom: map.getZoom(), shapeOf, project: (p) => map.project(xy(p)) }); }
  }
  function moved() {
    const c = map.getCenter(),
      next = metres(c, city.center) / 1000 > city.radiusKm ? "away" : metres(c, river) < 3800 && map.getZoom() > 12.6 ? "river" : "city";
    if (next === mode) return;
    mode = next;
    on.mode(next);
  }

  const vector = (id, color, w, kind = id) => ({
    id,
    type: "line",
    source: "base",
    filter: ["==", ["get", "kind"], kind],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": color, "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 11, w * 0.22, 14, w, 17, w * 3.25] },
  });
  const layers = [
    { id: "land", type: "background", paint: { "background-color": "#e9eef3" } },
    ...["green", "water"].map((id, i) => ({ id, type: "fill", source: "base", filter: ["==", ["get", "kind"], id], paint: { "fill-color": i ? "#93cdf5" : "#d3e8d8" } })),
    ...Object.entries({ campus: "#dcefe3", parking: "#cbd9df", building: "#c8d4e0" }).map(([id, color]) => ({ id, type: "fill", source: "base", filter: ["==", ["get", "kind"], id], minzoom: id === "building" ? 14 : 10, paint: { "fill-color": color } })),
    vector("path", "#fff", 1.55),
    vector("drain", "#91caf5", 3),
    vector("river", "#68b7ed", 15),
    vector("minor", "#ffffff", 2.1),
    vector("rail", "#bcc5cf", 1.4),
    vector("mid-edge", "#cdd6dc", 5.4, "medium"),
    vector("major-edge", "#b9cad6", 7, "major"),
    vector("medium", "#fff", 4.2),
    vector("major", "#fffdf8", 5.4),
  ];
  layers.find((l) => l.id === "rail").paint["line-dasharray"] = [4, 2];
  const cityZoom = () => Math.max(10.6, Math.min(12.9, Math.log2((Math.min(across(), down() * 1.35) * 360) / (512 * 0.145))));

  try {
    GL = await import("/vendor/maplibre/maplibre-gl.mjs");
    if (!document.createElement("canvas").getContext("webgl2")) throw Error("Use flat map");
    map = new GL.Map({
      container: box, center: xy(city.center), zoom: cityZoom(), minZoom: 3, maxZoom: 20,
      dragRotate: false, touchPitch: false, maxPitch: 78, canvasContextAttributes: { antialias: true, powerPreference: "high-performance" }, attributionControl: false,
      style: { version: 8, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf", sources: { base: { type: "geojson", data: base, tolerance: 0.1 } }, layers },
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    await new Promise((resolve) => map.once("load", resolve));
    map.on("click", (e) => pick(e.lngLat));
    map.on("move", redraw);
    if (on.position) map.on("move", on.position);
    map.on("zoom", sizes);
    // Boats are drawn at fixed headings, so they turn with the map.
    map.on("rotate", () => {
      for (const m of marks.values()) if (m.angle !== undefined) face(m, m.angle);
    });
    map.on("movestart", (e) => e.originalEvent && collapse());
    map.on("moveend", moved);
    map.on("zoomend", () => on.zoomed?.());
    map.addSource("past", { type: "geojson", data: collection([]) });
    map.addLayer({ id: "past", type: "fill", source: "past", paint: { "fill-color": "#2478c7", "fill-opacity": 0.2 } });
    map.addLayer({ id: "past-edge", type: "line", source: "past", paint: { "line-color": "#1b64ab", "line-width": 2, "line-dasharray": [2.5, 2] } });
    map.addSource("quiet", { type: "geojson", data: collection([]) });
    map.addLayer({ id: "quiet", type: "fill", source: "quiet", paint: { "fill-color": "#5b3f9e", "fill-opacity": 0.26 } });
    map.addLayer({ id: "quiet-edge", type: "line", source: "quiet", paint: { "line-color": "#4a3187", "line-width": 1.6, "line-dasharray": [2, 1.6] } });
    map.addSource("legs", { type: "geojson", data: collection([]) });
    for (const [id, filter, color, width, dash] of [
      ["track", "track", "#007d83", 4],
      ["way-edge", "way", "#ffffff", 8],
      ["way", "way", "#1056b9", 4.5],
      ["direction", "plan", "#1056b9", 3, [2, 2]],
    ])
      map.addLayer({ id, type: "line", source: "legs", filter: ["==", ["get", "kind"], filter], layout: { "line-cap": dash ? "butt" : "round", "line-join": "round" }, paint: { "line-color": color, "line-width": width, ...(dash ? { "line-dasharray": dash } : {}) } });
    cartography = on.networkStyle?.(map);
    depth = buildings(map, GL, box, heat, reduced, () => {
      const firstMatch = matching && [...matching].find((id) => marks.has("case:" + id));
      const target = matching ? marks.get("case:" + firstMatch)?.at : detailPoint;
      return target && xy(target);
    }, cartography, on.mapIcon);
    if (on.plan) depth.setView("plan");
    if (!on.localOnly) void goOnline();
  } catch (error) {
    console.warn("Using the simple map:", error.message);
    map?.remove();
    box.replaceChildren();
    map = flatMap(box, base, city.center, cityZoom(), pick, () => {
      redraw();
      moved();
      sizes();
      on.position?.();
    });
    GL = null;
    cartography = null;
    depth = null;
  }
  box.append(heat);
  if (on.riverView) musi = on.riverView(map, GL, box, depth, reduced);
  moved();
  sizes();
  new ResizeObserver(() => {
    if (GL) map.resize();
    redraw();
  }).observe(box);

  async function goOnline() {
    try {
      const info = await (await fetch(ONLINE, { signal: AbortSignal.timeout(6000) })).json();
      for (const id of ["river", "drain", "rail"]) map.setPaintProperty(id, "line-opacity", ["interpolate", ["linear"], ["zoom"], 13.5, 1, 14.5, 0]);
      map.addSource("world", { type: "vector", tiles: info.tiles, maxzoom: info.maxzoom });
      for (const l of onlineLayers()) map.addLayer(l, "grounds");
      depth.online();
      for (const l of onlineText()) map.addLayer(l);
      stack();
      // Where an online tile is missing, the bundled streets underneath still show.
      map.on("error", (e) => {
        if (e.sourceId !== "world") console.error(e.error?.message);
      });
    } catch {
      // Offline. The bundled city map is already on screen.
    }
  }
  function pick(p) {
    collapse();
    if (selecting) on.pick({ lat: p.lat, lng: p.lng });
  }
  function sizes() {
    const z = map.getZoom();
    box.dataset.near = z >= 15.2 ? "close" : z >= 13.2 ? "mid" : "far";
    // One smooth scale for markers that stand on their exact point. No steps, so nothing jumps.
    box.style.setProperty("--near", Math.max(0.66, Math.min(1, 0.66 + (z - 10.8) * 0.13)).toFixed(3));
    box.style.setProperty("--heat", Math.max(0.35, Math.min(1, 1 - (z - 14.6) * 0.3)).toFixed(3)); // up close the streets matter more
  }
  /** `flight` is how long a move over a great distance may take. It rises and falls on the way, so the place is never lost. */
  function focus(p, zoom = 16.9, flight = 0) {
    if (!p) return;
    release();
    collapse();
    const move = { center: xy(p), zoom, pitch: depth?.pitch(zoom), duration: reduced.matches ? 0 : flight || 900 };
    if (flight && GL && !reduced.matches) map.flyTo({ ...move, bearing: 0, curve: 1.35 }); else map.easeTo(move);
    if (!GL) moved();
  }
  function fit(list = items, flight = 0) {
    if (!list.length) return focus(city.center, cityZoom());
    const lng = list.map((p) => p.lng),
      lat = list.map((p) => p.lat),
      [a, b, d, e] = [Math.min(...lng), Math.max(...lng), Math.min(...lat), Math.max(...lat)],
      edge = box.closest(".dash") ? 85 : 170; // the dashboard map is short, so it spares less height
    const z = Math.min(
      15.4,
      Math.log2((Math.max(64, across() - 150) * 360) / (512 * (b - a || 0.0001))),
      Math.log2((Math.max(64, down() - edge) * 340) / (512 * (e - d || 0.0001))),
    );
    focus({ lng: (a + b) / 2, lat: (d + e) / 2 }, Math.max(3, z), flight);
  }

  // Markers stay put between updates. Only what changed is rebuilt, so nothing flickers.
  const marks = new Map();
  let matching = null;
  function highlight(ids) {
    if (!matching && !ids) return;
    matching = ids ? new Set(ids) : null;
    for (const [key, m] of marks) {
      if (key.startsWith("case:")) m.el.classList.toggle("dimmed", !!matching && !matching.has(key.slice(5)));
    }
  }
  let seen;
  function mark(key, signature, p, build, cls = "", exact = false) {
    seen.add(key);
    let m = marks.get(key);
    if (m && m.signature !== signature) {
      m.remove();
      m = null;
    }
    if (!m) {
      const el = build();
      el.classList.add("marker", ...cls.split(" ").filter(Boolean));
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        pick(p);
      });
      if (GL) {
        const pin = new GL.Marker({ element: el, subpixelPositioning: exact }).setLngLat(xy(p)).addTo(map);
        m = { el, at: p, signature, move: (q) => pin.setLngLat(xy(q)), remove: () => pin.remove() };
      } else {
        const remove = map.pin(p, el);
        m = { el, at: p, signature, move: (q) => map.movePin(q, el), remove };
      }
      marks.set(key, m);
    } else if (!m.glide && (m.at.lat !== p.lat || m.at.lng !== p.lng)) {
      m.at = p;
      m.move(p);
    }
    return m;
  }

  function heading(a, b) {
    return (Math.atan2((b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180), b.lat - a.lat) * 180) / Math.PI;
  }
  function face(m, angle) {
    m.angle = angle;
    const turn = Math.round((angle - (GL ? map.getBearing() : 0)) / 15) * 15;
    if (m.turn === turn) return;
    m.turn = turn;
    if (m.turned) m.turned(m.el, turn);
    else m.el.querySelector("canvas")?.replaceWith(vessel(turn, 81));
  }
  /** Follows the streets the crew was last seen heading down, then arrives at its new fix. */
  function glide(m, to, way) {
    const from = m.at;
    if (reduced.matches || metres(from, to) < 3 || metres(from, to) > 1500) {
      m.glide = null;
      m.at = to;
      m.move(to);
      return;
    }
    const path = [from];
    let best = -1;
    (m.way ?? []).forEach((p, i) => {
      if (metres(p, to) < 60 && best < 0) best = i;
    });
    if (best > 0) path.push(...m.way.slice(0, best));
    path.push(to);
    let total = 0;
    const lengths = path.slice(1).map((p, i) => (total += metres(path[i], p)));
    m.glide = { path, lengths, total, start: performance.now() };
    if (!frame) frame = requestAnimationFrame(sail);
  }
  // Without motion the map still tells the truth: it moves in steps, once a second.
  const later = (run) => (reduced.matches ? setTimeout(() => run(performance.now()), 1000) : requestAnimationFrame(run));
  function sail(now) {
    frame = 0;
    for (const m of marks.values()) {
      if (m.live) {
        const q = m.live(now);
        if (metres(m.at, q) > 0.05) { m.at = q; m.move(q); }
        if (m.turned) face(m, q.heading);
        frame ||= later(sail);
        continue;
      }
      const g = m.glide;
      if (!g) continue;
      const t = Math.min(1, (now - g.start) / (POLL + 250)),
        far = t * g.total,
        i = Math.max(0, g.lengths.findIndex((l) => l >= far));
      const a = g.path[i],
        b = g.path[i + 1],
        before = i ? g.lengths[i - 1] : 0,
        k = Math.min(1, (far - before) / (g.lengths[i] - before || 1));
      m.at = { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k };
      m.move(m.at);
      if (metres(a, b) > 4) face(m, heading(a, b));
      if (t >= 1) m.glide = null;
      else if (!frame) frame = requestAnimationFrame(sail);
    }
    if (chase) steer(now);
    if (arcs.length) trace();
  }

  // ---------- Vehicles in 3D, and riding along with one ----------
  let fleet = null, riding = [], chase = null;
  /** Shows the vehicles as models on the street. Until they are ready, and where they cannot be drawn, the markers keep their pictures. */
  function convoy(list) {
    riding = list;
    if (!GL) return;
    if (fleet) return fleet.show(list);
    if (fleet === false || !list.length) return;
    fleet = false; // asked once
    import("./fleet-layer.js").then(({ fleetLayer }) => {
      let works = true;
      const f = fleetLayer(map, reduced, () => { works = false; });
      map.addLayer(f.route);
      if (!works) return map.removeLayer(f.route.id);
      map.addLayer(f.cars);
      fleet = f;
      stack();
      box.dataset.fleet = "3d";
      f.show(riding);
      f.choose(chase?.key ?? "");
    }).catch((error) => console.warn("Vehicles are shown as pictures.", error.message));
  }
  /** Routes lie under the street names, vehicles stand on top of everything. */
  function stack() {
    if (!fleet) return;
    map.moveLayer("fleet-routes", map.getStyle().layers.find((l) => l.type === "symbol")?.id);
    map.moveLayer("fleet");
  }
  const swing = (a, b) => ((b - a + 540) % 360) - 180;
  const view = () => ({ center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), turn: map.getBearing(), top: map.getPadding().top });
  /** Rides behind a vehicle. `loose` hears when somebody moves the map by hand, so the page can offer the way back.
   *  `low` tells how many pixels at the bottom are covered, so the vehicle always stays above a card. */
  function follow(key, { loose, low = () => 0, zoom = 18.05 } = {}) {
    if (!GL || !key) {
      if (!chase) return;
      chase = null;
      map.scrollZoom.enable();
      map.setPadding(pads);
      depth.hold(false);
      return fleet && fleet.choose("");
    }
    chase = { key, loose, low, zoom: chase?.zoom ?? zoom, from: view(), start: performance.now(), last: 0, free: false };
    map.stop();
    map.scrollZoom.disable();
    depth.hold(true);
    if (fleet) fleet.choose(key);
    frame ||= later(sail);
  }
  function release() {
    if (!chase || chase.free) return;
    chase.free = true;
    map.scrollZoom.enable();
    chase.loose?.();
  }
  function steer(now) {
    frame ||= later(sail);
    const at = marks.get(chase.key)?.live?.(now);
    if (!at || chase.free) return;
    const dt = chase.last ? Math.min(0.12, (now - chase.last) / 1000) : 0, from = chase.from, tall = box.clientHeight;
    chase.last = now;
    chase.turn = chase.turn === undefined ? at.heading : chase.turn + swing(chase.turn, at.heading) * (1 - Math.exp(-dt * 2.4));
    if (now - (chase.asked ?? 0) > 350) { // the detailed streets of Hyderabad are fetched ahead of the vehicle
      chase.asked = now;
      const reach = 130, a = (at.heading * Math.PI) / 180;
      box.dispatchEvent(new CustomEvent("ride", { detail: { lng: at.lng + (Math.sin(a) * reach) / MX, lat: at.lat + (Math.cos(a) * reach) / MY } }));
    }
    const room = Math.max(0, Math.min(tall * 0.34, tall - 2 * chase.low() - 190)); // the vehicle sits low, so the road ahead has the room
    chase.top = chase.top === undefined ? room : chase.top + (room - chase.top) * (1 - Math.exp(-dt * 5));
    const t = reduced.matches ? 1 : Math.min(1, (now - chase.start) / 1700), u = t * t * (3 - 2 * t), mix = (a, b) => a + (b - a) * u;
    map.jumpTo({ center: [mix(from.center.lng, at.lng), mix(from.center.lat, at.lat)], zoom: mix(from.zoom, chase.zoom), pitch: mix(from.pitch, 50), bearing: from.turn + swing(from.turn, chase.turn) * u,
      padding: { ...pads, top: mix(from.top ?? 0, chase.top), bottom: 0 } });
  }
  if (GL) {
    for (const gesture of ["dragstart", "rotatestart", "pitchstart"]) map.on(gesture, (e) => e.originalEvent && release());
    box.addEventListener("wheel", (e) => {
      if (!chase || chase.free) return;
      e.preventDefault();
      e.stopPropagation();
      chase.zoom = Math.max(14.8, Math.min(19, chase.zoom - e.deltaY * 0.0022));
    }, { capture: true, passive: false });
  }

  function sweep() {
    for (const [key, m] of marks)
      if (!seen.has(key)) {
        m.remove();
        marks.delete(key);
      }
  }
  /** Markers for a desk that draws its own. Each entry brings key, signature, point and build(), which returns an
      element without a size: whatever sits at its corner sits on the point, at any zoom.
      Entries with `glide` travel between fixes, along `way` if they have one. Entries with `fit` count when framing the map. */
  function pins(list, legs = []) {
    seen = new Set();
    items = list.filter((p) => p.fit).map((p) => p.point);
    detailPoint = (list.find((p) => p.chosen) ?? list.find((p) => p.fit))?.point;
    for (const p of list) {
      const was = marks.get(p.key);
      const m = mark(p.key, p.signature, p.live ? p.live() : p.glide ? was?.at ?? p.point : p.point, p.build, p.cls, true);
      m.el.style.zIndex = Math.round((90 - p.point.lat) * 10000); // what is nearer to the viewer stands in front
      if (was && was !== m) Object.assign(m, { at: was.at, angle: was.angle, glide: was.glide });
      m.live = p.live;
      if (p.live) { m.glide = null; m.turned = p.turned; if (!frame) frame = later(sail); continue; }
      if (!p.glide) continue;
      m.turned = p.turned;
      if (was && was !== m && was.turn !== undefined) p.turned?.(m.el, (m.turn = was.turn));
      if (p.way) m.way = p.way;
      if (!m.glide || metres(m.glide.path.at(-1), p.point) > 1) glide(m, p.point);
    }
    sweep();
    if (GL) arch(legs);
    else map.routes(legs);
  }
  function update(data, point, selected, info) {
    seen = new Set();
    items = [];
    const legs = [];
    for (const [name, lat, lng] of campusLabels) mark("campus:" + name, name, { lat, lng }, () => h("div", { class: "blocklabel" }, name), "only-close");
    const places = data.landmarks?.length ? data.landmarks : (info?.relief ?? []).map((r) => ({ ...r, kind: "relief" }));
    for (const l of places) {
      mark("place:" + l.id, JSON.stringify([l.name, l.kind, l.sheltered, l.capacity, selected === l.id]), l.point, () =>
        h("button", { type: "button", class: "land land-" + l.kind + (selected === l.id ? " chosen" : ""), title: l.name, "aria-label": l.name, onclick: () => !selecting && on.select("place", l.id) },
          model(l.kind, l.kind === "office" ? 62 : 51),
          h("span", {}, l.name, l.kind === "relief" && l.capacity ? h("small", {}, (l.sheltered ?? 0) + "/" + l.capacity) : null)), "spot");
      if (l.kind === "relief" && data.units) items.push(l.point);
    }
    const cases = (data.cases || []).filter((c) => !c.closed && c.point),
      brief = data.brief?.cases ?? {};
    detailPoint = point ?? cases.find((c) => c.id === selected)?.point ??
      cases.find((c) => urgency(c, brief[c.id]) === "critical")?.point ?? cases[0]?.point;
    for (const c of cases) {
      const r = brief[c.id] ?? {},
        level = c.people > 0 && c.picked === c.people ? "covered" : urgency(c, r),
        left = c.people - c.picked;
      if (!r.same) items.push(c.point);
      const weak = r.tier === "weak" && !c.approved;
      const pin = mark("case:" + c.id, JSON.stringify([level, left, weak, c.id === selected, !!r.same, c.assigned > 0, c.place]), c.point, () =>
        h("button", { type: "button", class: "casepin level-" + level + (c.id === selected ? " chosen" : "") + (r.same ? " repeat" : "") + (c.assigned > 0 ? " coming" : ""), title: c.place, "aria-label": c.place + ", " + (categories[level]?.label ?? "Boarded") + (weak ? ", weak evidence" : ""), onclick: () => !selecting && on.select("case", c.id) },
          h("span", {}, level === "covered" ? icon("check", 18) : c.people ? String(left) : icon("water", 17)),
          weak && h("em", {}, "?"),
          c.id === selected && h("b", {}, c.place)), "reportmarker");
      pin.el.classList.toggle("dimmed", !!matching && !matching.has(c.id));
    }
    for (const u of data.units || []) {
      items.push(u.point);
      const load = u.aboard.reduce((n, p) => n + p.seats, 0),
        key = "unit:" + u.id,
        was = marks.get(key),
        stops = u.stops.map((s) => cases.find((c) => c.id === s.caseId)?.point).filter(Boolean);
      const m = mark(key, JSON.stringify([u.name, load, u.capacity, u.id === selected, u.paused, u.kind]), was?.at ?? u.point, () =>
        h("button", { type: "button", class: "unitpin" + (u.id === selected ? " chosen" : "") + (u.paused ? " muted" : ""), title: u.name, onclick: () => !selecting && on.select("unit", u.id) },
          u.kind === "boat" ? vessel(was?.turn ?? 60, 81) : model("team", 61),
          h("span", {}, h("b", {}, u.name), load + "/" + u.capacity)), "crewmarker");
      if (was && was !== m) Object.assign(m, { at: was.at, way: was.way, turn: was.turn, angle: was.angle, glide: was.glide });
      glide(m, u.point, u.way);
      m.way = u.way?.length ? u.way : null;
      if (!m.glide && stops[0]) face(m, heading(u.point, u.way?.[1] ?? stops[0]));
      if (u.way?.length > 1) legs.push({ kind: "way", points: [u.point, ...u.way] });
      const plan = [u.point];
      for (const s of u.stops) {
        (s.via || []).forEach((p, i) => {
          plan.push(p);
          mark("via:" + u.id + s.caseId + i, String(i), p, () => h("div", { class: "waypoint" }, String(i + 1)));
        });
        const c = cases.find((c) => c.id === s.caseId);
        if (c) plan.push(c.point);
      }
      const shelter = u.aboard.length || u.stops.length ? places.find((l) => l.id === u.reliefId) : null;
      if (shelter) plan.push(shelter.point);
      const rest = u.way?.length > 1 ? plan.slice(1) : plan;
      if (rest.length > 1) legs.push({ kind: "plan", points: rest });
      if (u.trail?.length > 1) legs.push({ kind: "track", points: u.trail });
    }
    if (point) {
      items.push(point);
      mark("you", String(!!point.accuracy), point, () => h("div", { class: "you", title: point.accuracy ? "Your position" : "Selected location" }, h("b")), "myspot");
    }
    for (const f of info?.showFloods ? info.floods : [])
      mark("past:" + f.id, f.id + selected, f, () => h("button", { type: "button", class: "pastpin" + (selected === f.id ? " chosen" : ""), title: f.name, "aria-label": "Flood of " + f.date.slice(0, 4) + " at " + f.name, onclick: () => !selecting && on.select("flood", f.id) }, model("flood", 38), h("span", {}, f.date.slice(0, 4))), "past");
    sweep();
    if (GL) {
      map.getSource("legs").setData(collection(legs.map(({ points, kind }) => ({ type: "Feature", properties: { kind }, geometry: { type: "LineString", coordinates: points.map(xy) } }))));
      map.getSource("past").setData(collection((info?.showFloods ? info.floods : []).map((f) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [circle(f, f.radius)] } }))));
    } else map.routes(legs.map((l) => ({ ...l, track: l.kind === "track" })));
  }
  return {
    musi,
    hasDepth: !!GL,
    viewMode: () => depth?.mode() ?? "plan",
    networkPin: (point) => cartography?.pin?.(point),
    setView: (mode, point) => depth?.setView(mode, point && xy(point)) ?? false,
    zoomLevel: () => map.getZoom(),
    update,
    pins,
    convoy,
    follow,
    /** Whether the camera is riding along right now. */
    riding: () => !!chase && !chase.free,
    /** Takes the new size at once. `x` moves the view so that the same place stays where it is on the screen. */
    fitBox(x = 0) { if (!GL) return; map.resize(); if (x) map.panBy([x, 0], { duration: 0 }); },
    pad(next) {
      pads = { ...pads, ...next };
      if (GL) map.setPadding(pads);
    },
    highlight,
    /** Runs whenever the map has come to rest. */
    settled(run) {
      if (GL) map.on("moveend", run);
    },
    focus,
    fit,
    setCity(next) {
      city = next;
      moved();
    },
    home: (quick = false) => (quick && GL ? map.jumpTo({ center: xy(city.center), zoom: cityZoom(), pitch: 0, bearing: 0 }) : focus(city.center, cityZoom())),
    river: () => focus(river, Math.min(14, Math.max(12.8, Math.log2((box.clientWidth * 360) / (512 * 0.047))))),
    zoomed: () => map.getZoom(),
    zoom: (d) => {
      collapse();
      if (chase && !chase.free) return void (chase.zoom = Math.max(14.8, Math.min(18.8, chase.zoom + d / 2)));
      const zoom = map.getZoom() + d;
      map.easeTo({ zoom, pitch: depth?.pitch(zoom), duration: reduced.matches ? 0 : 200 });
    },
    select: (v) => {
      selecting = v;
      depth?.select(v);
      box.classList.toggle("choosing", v);
    },
    center: () => {
      const { lat, lng } = map.getCenter();
      return { lat, lng };
    },
    heat(next, value, smallest = 24) {
      least = smallest; // pixels: how far a spot reaches when the whole city is in view
      cells = next;
      heatMode = value;
      redraw();
    },
    /** Marks the blocks nobody calls from. Each is a list of its corners. */
    quiet(rings) { if (GL) map.getSource("quiet")?.setData(collection(rings.map((r) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...r, r[0]].map(xy)] } })))); },
    /** Flies from anywhere down between the standing buildings of a place. False when this browser cannot show them. */
    dive(point, bearing = -18) {
      if (!GL || !depth || depth.mode() === "network") return false;
      release();
      collapse();
      depth.enable3D();
      map.flyTo({ center: xy(point), zoom: 16.3, pitch: depth.pitch(16.3), bearing, duration: reduced.matches ? 0 : 4600, curve: 1.35 });
      return true;
    },
    /** Up again until all of these places are in view. */
    rise(points) { depth?.lay(); fit(points, 3000); },
    /** How a storm, an earthquake or rain reaches the city, drawn over the ground. Null takes it away. */
    affect(spec) {
      if (!GL) return;
      const feature = (type, coordinates, properties) => ({ type: "Feature", properties, geometry: { type, coordinates } });
      const data = collection(!spec ? [] : [...(spec.land ?? []).map((r) => feature("Polygon", [[...r, r[0]]], { kind: "land" })), ...spec.areas.flatMap((a) => { const rings = (a.rings ?? [a.ring]).map((r) => [...r, r[0]]), near = a.near ? 1 : 0; return [feature("Polygon", rings, { kind: "area", near, color: a.color, opacity: a.opacity, hold: a.hold ? 0.85 : 0.25 }), ...(a.edge ? rings.map((r) => feature("LineString", r, { kind: "edge", near, color: a.color, width: a.thin ? (near ? 1.3 : 0.8) : 2.2, faint: a.thin ? (near ? 0.8 : 0.55) : 0.95, label: a.edge.trim() })) : [])]; }),
        ...spec.lines.map((l) => feature("LineString", l.points.map(xy), { kind: l.dash || l.faint ? "dash" : "line", color: l.color, width: l.width * 1.4, faint: l.faint ? 0.5 : 1, label: l.note ?? l.ring ?? "" })),
        ...spec.dots.map((d) => feature("Point", xy(d.point), { kind: "dot", home: d.home ? 1 : 0, near: d.near ? 1 : 0, sort: d.home ? -1 : d.place ? 0 : 1, color: d.color, r: d.r * 1.5, opacity: d.soft ? 0.65 : 1, label: d.large ?? d.label ?? "" }))]);
      const source = map.getSource("affect");
      // The region's bands make way for the city's own ones on the way down. Without those they stay.
      const near = !!spec?.areas.some((a) => a.near), wide = !!spec?.areas.some((a) => !a.near && a.edge);
      const ranges = () => { for (const id of ["affect-area", "affect-edge", "affect-value"]) { map.setLayerZoomRange(id, 0, near ? 8.6 : 24); map.setLayerZoomRange(id + "-near", wide ? 8.6 : 0, 24); } for (const id of ["affect-dot-near", "affect-name-near"]) map.setLayerZoomRange(id, wide ? 8.6 : 0, 24); };
      if (source) { source.setData(data); if (spec) ranges(); return; }
      if (!spec) return;
      map.addSource("affect", { type: "geojson", data });
      const only = (kind) => ["==", ["get", "kind"], kind], of = (kind, near) => ["all", only(kind), ["==", ["get", "near"], near]], words = { "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 12.5 }, ink = { "text-color": "#1c3340", "text-halo-color": "#ffffff", "text-halo-width": 1.6 };
      // Under every street and name: from far away the bundled city map is only a small part of the picture.
      map.addLayer({ id: "affect-land", type: "fill", source: "affect", maxzoom: 9, filter: only("land"), paint: { "fill-color": "#f1f3e6", "fill-outline-color": "#9fb5ad" } }, map.getStyle().layers.find((l) => l.type !== "background")?.id);
      const above = map.getStyle().layers.find((l) => ["fill-extrusion", "custom", "symbol"].includes(l.type))?.id; // below the buildings and every name
      for (const near of [0, 1]) {
        const end = near ? "-near" : "", fade = (full) => ["interpolate", ["linear"], ["zoom"], near ? 12.5 : 6.2, full, near ? 15 : 8.6, ["*", near ? ["to-number", ["get", "hold"], 0.25] : 0.4, full]];
        map.addLayer({ id: "affect-area" + end, type: "fill", source: "affect", filter: of("area", near), paint: { "fill-color": ["get", "color"], "fill-opacity": fade(["get", "opacity"]), "fill-antialias": false } }, above);
        map.addLayer({ id: "affect-edge" + end, type: "line", source: "affect", filter: of("edge", near), layout: { "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": ["get", "width"], "line-opacity": ["get", "faint"] } }, above);
        map.addLayer({ id: "affect-value" + end, type: "symbol", source: "affect", filter: of("edge", near), layout: { ...words, "text-size": 11.5, "symbol-placement": "line", "symbol-spacing": 420, "text-max-angle": 40 }, paint: { ...ink, "text-halo-width": 2 } });
      }
      map.addLayer({ id: "affect-line", type: "line", maxzoom: 11, source: "affect", filter: only("line"), layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": ["get", "color"], "line-width": ["get", "width"] } });
      map.addLayer({ id: "affect-dash", type: "line", maxzoom: 11, source: "affect", filter: only("dash"), paint: { "line-color": ["get", "color"], "line-width": ["get", "width"], "line-opacity": ["get", "faint"], "line-dasharray": [2.4, 1.8] } });
      map.addLayer({ id: "affect-dot", type: "circle", maxzoom: 11, source: "affect", filter: of("dot", 0), paint: { "circle-color": ["get", "color"], "circle-radius": ["get", "r"], "circle-opacity": ["get", "opacity"], "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5 } });
      map.addLayer({ id: "affect-note", type: "symbol", maxzoom: 11, source: "affect", filter: ["any", only("dash"), only("line")], layout: { ...words, "symbol-placement": "line-center" }, paint: ink });
      map.addLayer({ id: "affect-name", type: "symbol", maxzoom: 11, source: "affect", filter: of("dot", 0), layout: { ...words, "text-size": ["case", ["==", ["get", "home"], 1], 17, 12.5], "symbol-sort-key": ["get", "sort"], "text-anchor": "left", "text-justify": "left", "text-offset": [1, 0], "text-optional": true }, paint: ink });
      map.addLayer({ id: "affect-dot-near", type: "circle", source: "affect", filter: of("dot", 1), paint: { "circle-color": ["get", "color"], "circle-radius": 7, "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
      map.addLayer({ id: "affect-name-near", type: "symbol", source: "affect", filter: of("dot", 1), layout: { ...words, "text-anchor": "left", "text-justify": "left", "text-offset": [0.9, 0], "text-optional": true }, paint: { ...ink, "text-halo-width": 2.2 } });
      ranges();
    },
    /** The rivers over the photo of the ground, where they are hard to see. */
    rivers(on) {
      if (!GL || !on && !map.getLayer("river-glow")) return;
      if (!map.getLayer("river-glow")) {
        const above = map.getStyle().layers.find((l) => ["affect-area", "zone-area"].includes(l.id))?.id ?? map.getStyle().layers.find((l) => l.type === "symbol")?.id, wide = (k) => ["interpolate", ["exponential", 1.5], ["zoom"], 9, 2 * k, 12, 4.5 * k, 15, 12 * k];
        for (const [id, color, k, blur] of [["river-glow", "#dff6ff", 1.9, 2], ["river-line", "#2f9be6", 1, 0]]) map.addLayer({ id, type: "line", source: "base", filter: ["==", ["get", "kind"], "river"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": wide(k), "line-blur": blur, "line-opacity": 0.85 } }, above);
      }
      for (const id of ["river-glow", "river-line"]) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    },
    /** The areas of warnings, and where the reader stands. An empty list takes them away. */
    zones(list, you = null) {
      if (!GL) return;
      const data = collection([...list.map((z) => ({ type: "Feature", properties: { level: z.level }, geometry: { type: "Polygon", coordinates: [z.ring.map(xy)] } })), ...(you ? [{ type: "Feature", properties: { you: 1 }, geometry: { type: "Point", coordinates: xy(you) } }] : [])]);
      const source = map.getSource("zones");
      if (source) return void source.setData(data);
      if (!data.features.length) return;
      map.addSource("zones", { type: "geojson", data });
      const color = ["match", ["get", "level"], 2, "#d3222a", "#e07b00"], above = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
      map.addLayer({ id: "zone-area", type: "fill", source: "zones", filter: ["has", "level"], paint: { "fill-color": color, "fill-opacity": 0.13 } }, above);
      map.addLayer({ id: "zone-glow", type: "line", source: "zones", filter: ["has", "level"], paint: { "line-color": "#ffffff", "line-width": 6, "line-opacity": 0.75, "line-blur": 1.5 } }, above);
      map.addLayer({ id: "zone-edge", type: "line", source: "zones", filter: ["has", "level"], paint: { "line-color": color, "line-width": 2.8 } }, above);
      map.addLayer({ id: "zone-you-ring", type: "circle", source: "zones", filter: ["has", "you"], paint: { "circle-radius": 17, "circle-color": "#1467d6", "circle-opacity": 0.22 } });
      map.addLayer({ id: "zone-you", type: "circle", source: "zones", filter: ["has", "you"], paint: { "circle-radius": 7.5, "circle-color": "#1467d6", "circle-stroke-color": "#ffffff", "circle-stroke-width": 3 } });
      map.addLayer({ id: "zone-you-name", type: "symbol", source: "zones", filter: ["has", "you"], layout: { "text-field": "You", "text-font": ["Noto Sans Bold"], "text-size": 14, "text-offset": [0, 1.5], "text-allow-overlap": true, "text-ignore-placement": true }, paint: { "text-color": "#0d3f86", "text-halo-color": "#ffffff", "text-halo-width": 2.4 } });
    },
    /** The satellite ground and the sky over it, for the monitoring page. It is loaded when somebody first opens that page. */
    scenery: () => !GL ? null : (sky3 ??= import("./scenery.js").then((m) => m.scenery(map, reduced))),
    lay: () => depth?.lay(),
    /** Lets the Musi stand some metres above its usual level. Only Hyderabad has the ground for it. */
    water(level) {
      if (!GL) return;
      if (!rising && level) rising = sheet(map);
      rising?.(level);
    },
    /** The Pehara room's moving heat. False when this browser cannot draw it. */
    danger(next, kind, quakes) {
      living ??= dangerLayer(heat) ?? false;
      if (!living) return false;
      redraw();
      living.show(next, kind, quakes);
      return true;
    },
  };
}

// A browser with WebGL disabled still gets the local street geometry, markers, pan and zoom.
function flatMap(box, geo, origin, zoom, pick, changed) {
  let center = origin,
    paths = [],
    drag = null,
    moved = false;
  const markers = new Map(),
    canvas = h("canvas", { class: "flat" });
  box.append(canvas);
  const ctx = canvas.getContext("2d"),
    scale = () => (512 * 2 ** zoom) / 360,
    cos = () => Math.max(0.01, Math.cos((center.lat * Math.PI) / 180));
  function pos(lng, lat) {
    return [
      box.clientWidth / 2 + (lng - center.lng) * scale(),
      box.clientHeight / 2 + ((center.lat - lat) * scale()) / cos(),
    ];
  }
  function place(p, el) {
    const [x, y] = pos(p.lng, p.lat);
    el.style.left = x + "px";
    el.style.top = y + "px";
  }
  const lines = geo.features.flatMap((f) =>
    f.geometry.coordinates.map((points) => {
      const xs = points.map((p) => p[0]),
        ys = points.map((p) => p[1]);
      return {
        kind: f.properties.kind,
        points,
        w: Math.min(...xs),
        e: Math.max(...xs),
        s: Math.min(...ys),
        n: Math.max(...ys),
      };
    }),
  );
  function draw() {
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = box.clientWidth * dpr;
    canvas.height = box.clientHeight * dpr;
    ctx.scale(dpr, dpr);
    ctx.lineJoin = ctx.lineCap = "round";
    function line(list, color, w, fill = false) {
      ctx.beginPath();
      for (const [lng, lat] of list) ctx.lineTo(...pos(lng, lat));
      if (fill) {
        ctx.fillStyle = color;
        ctx.fill();
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.stroke();
      }
    }
    const k = 2 ** (zoom - 14);
    const styles = {
      campus: ["#d8ece0", 0],
      parking: ["#cbd9df", 0],
      building: ["#c0cedc", 0],
      path: ["#fff", 1.5],
      green: ["#c4e2cb", 0],
      water: ["#96cff4", 0],
      drain: ["#91caf5", 4],
      river: ["#68b7ed", 19],
      minor: ["white", 2],
      rail: ["#bdcad5", 2],
      medium: ["white", 4],
      major: ["#fffdf9", 7],
    };
    const halfX = box.clientWidth / 2 / scale(),
      halfY = ((box.clientHeight / 2) * cos()) / scale();
    const visible = lines.filter(
      (f) =>
        f.w <= center.lng + halfX &&
        f.e >= center.lng - halfX &&
        f.s <= center.lat + halfY &&
        f.n >= center.lat - halfY,
    );
    for (const [kind, [color, width]] of Object.entries(styles))
      for (const f of visible)
        if (f.kind === kind) line(f.points, color, Math.max(0.6, width * k ** 0.65), width === 0);
    for (const r of paths) {
      ctx.setLineDash(r.track ? [] : [5, 5]);
      line(r.points.map(xy), r.color ?? (r.track ? "#007d83" : "#1056b9"), 3);
    }
    markers.forEach((p, el) => place(p, el));
    changed();
  }
  canvas.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY, center];
    moved = false;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag[0],
      dy = e.clientY - drag[1];
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    if (moved) {
      center = { lng: drag[2].lng - dx / scale(), lat: drag[2].lat + (dy * cos()) / scale() };
      draw();
    }
  };
  canvas.onpointerup = (e) => {
    drag = null;
    if (!moved)
      pick({
        lng: center.lng + (e.offsetX - box.clientWidth / 2) / scale(),
        lat: center.lat - ((e.offsetY - box.clientHeight / 2) * cos()) / scale(),
      });
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  new ResizeObserver(draw).observe(box);
  return {
    project: ([lng, lat]) => {
      const [x, y] = pos(lng, lat);
      return { x, y };
    },
    getCenter: () => center,
    getZoom: () => zoom,
    easeTo: (opt) => {
      if (opt.center) center = { lng: opt.center[0], lat: opt.center[1] };
      zoom = Math.min(19, Math.max(3, opt.zoom));
      draw();
    },
    pin(p, el) {
      box.append(el);
      markers.set(el, p);
      place(p, el);
      return () => {
        markers.delete(el);
        el.remove();
      };
    },
    movePin(p, el) {
      markers.set(el, p);
      place(p, el);
    },
    routes(list) {
      paths = list;
      draw();
    },
  };
}
/* Pehara, jury build of 26 December 2026. */
