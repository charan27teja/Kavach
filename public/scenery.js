// The real ground and sky under the monitoring map: a satellite picture of the country and of the city, the clouds as
// Meteosat saw them last, and the wind that blows now. Nothing here can be played or moved in time.
import { h } from "./dom.js";

/** West, south, east, north. The same extent as EXTENT in src/sky.ts and INDIA in scripts/hyderabad/sky.py. */
export const EXTENT = [50, -8, 110, 42];
const DECCAN = [72, 11.5, 86, 23], RAD = Math.PI / 180;
const corners = ([west, south, east, north]) => [[west, north], [east, north], [east, south], [west, south]];
const up = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)), down = (y) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / RAD;
const mix = (a, b, k) => a + (b - a) * k, clamp = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };

/** How white a pixel of the infrared picture is. High clouds are cold and bright, open ground and sea are dark. */
export const cloudAlpha = (grey) => smooth((grey - 92) / 113) * 0.95;
/** The wind at one place and moment, between the steps and the whole degrees of its grid. Null outside. */
export function valueOf(wind, field, t, lng, lat) {
  const x = lng - wind.west, y = wind.north - lat, s = (t - wind.from) / wind.step;
  if (x < 0 || y < 0 || x > wind.cols - 1 || y > wind.rows - 1 || s < -1 || s > wind.steps - 1) return null;
  const i = Math.min(wind.cols - 2, Math.floor(x)), j = Math.min(wind.rows - 2, Math.floor(y)), n = Math.max(0, Math.min(wind.steps - 2, Math.floor(s))), k = clamp(s - n), at = j * wind.cols + i, fx = x - i, fy = y - j;
  const of = (g) => mix(mix(g[at], g[at + 1], fx), mix(g[at + wind.cols], g[at + wind.cols + 1], fx), fy);
  return mix(of(wind[field][n]), of(wind[field][n + 1]), k);
}

export function scenery(map, reduced) {
  const sheet = (w) => { const c = document.createElement("canvas"); c.width = w; c.height = Math.round(w * (up(EXTENT[3]) - up(EXTENT[1])) / ((EXTENT[2] - EXTENT[0]) * RAD)); return c; };
  const clouds = sheet(1300), streaks = h("canvas", { class: "wind-streaks", "aria-hidden": "true" });
  map.getCanvas().after(streaks);
  let shown = false, seen = null, wind = null, windFrom = null, timer = 0, style = { clouds: 1, wind: 1 };
  const listeners = new Set();

  // ---------- Layers ----------
  const fade = (from, to, full = 1) => ["interpolate", ["linear"], ["zoom"], from, full, to, 0];
  const ids = ["sky-india", "sky-deccan", "sky-around", "sky-city", "sky-clouds", "sky-state-edge", "sky-state", "sky-seas"];
  function build() {
    if (map.getLayer("sky-india")) return;
    const image = (name, box) => map.addSource(name, { type: "image", url: "/geo/sky/" + name.slice(4) + ".webp", coordinates: corners(box) });
    image("sky-india", EXTENT);
    image("sky-deccan", DECCAN);
    for (const [name, file] of [["sky-around", "satellite-around"], ["sky-city", "satellite"]]) map.addSource(name, { type: "raster", url: "pmtiles://" + location.origin + "/geo/" + file + ".pmtiles", tileSize: 512 });
    map.addSource("sky-clouds", { type: "canvas", canvas: clouds, coordinates: corners(EXTENT), animate: false });
    map.addSource("sky-state", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addSource("sky-seas", { type: "geojson", data: { type: "FeatureCollection", features: [["Bay of Bengal", 88.3, 14.6], ["Arabian Sea", 66.6, 14.2]].map(([name, ...at]) => ({ type: "Feature", properties: { name }, geometry: { type: "Point", coordinates: at } })) } });
    void fetch("/geo/sky/telangana.json").then((r) => r.json()).then((line) => map.getSource("sky-state")?.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } })).catch(() => {});
    // Over the drawn streets, but under the water, the warnings, the standing city and every name.
    const below = map.getStyle().layers.find((l) => ["rising", "affect-area", "span-shadow", "hyd-depth", "past"].includes(l.id))?.id;
    const raster = (id, opacity) => map.addLayer({ id, type: "raster", source: id, paint: { "raster-opacity": opacity, "raster-fade-duration": 0 } }, below);
    raster("sky-india", 1);
    raster("sky-deccan", 1);
    raster("sky-around", ["interpolate", ["linear"], ["zoom"], 5.6, 0, 6.8, 1, 13, 1, 14.4, 0]);
    raster("sky-city", ["interpolate", ["linear"], ["zoom"], 9.6, 0, 10.2, 1, 13, 1, 14.4, 0]);
    raster("sky-clouds", fade(6.5, 9.2));
    const line = (id, paint) => map.addLayer({ id, type: "line", source: "sky-state", layout: { "line-join": "round" }, paint }, below);
    line("sky-state-edge", { "line-color": "#0b3b46", "line-width": 4, "line-blur": 3, "line-opacity": fade(9, 11, 0.32) });
    line("sky-state", { "line-color": "#f4fffc", "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.1, 8, 2.2], "line-opacity": fade(9, 11, 0.92) });
    map.addLayer({ id: "sky-seas", type: "symbol", source: "sky-seas", maxzoom: 7.5, layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Italic"], "text-size": 14, "text-letter-spacing": 0.14, "text-max-width": 6 }, paint: { "text-color": "#d9f3ee", "text-opacity": 0.86 } });
  }

  // ---------- Clouds ----------
  /** Turns the grey picture into white clouds with a soft shadow on the ground, and shows it. */
  async function load(at) {
    const response = await fetch("/api/v1/sky/clouds/" + at, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw Error("No picture");
    const raw = await createImageBitmap(await response.blob()), white = document.createElement("canvas");
    white.width = clouds.width; white.height = clouds.height;
    const g = white.getContext("2d", { willReadFrequently: true });
    g.drawImage(raw, 0, 0, white.width, white.height);
    const px = g.getImageData(0, 0, white.width, white.height), table = Uint8ClampedArray.from({ length: 256 }, (_, v) => cloudAlpha(v) * 255);
    for (let i = 0; i < px.data.length; i += 4) { px.data[i + 3] = table[px.data[i]]; px.data[i] = 250; px.data[i + 1] = 254; px.data[i + 2] = 253; }
    g.putImageData(px, 0, 0);
    const d = clouds.getContext("2d");
    d.clearRect(0, 0, clouds.width, clouds.height);
    d.filter = "brightness(0) blur(4px)"; d.globalAlpha = 0.3; d.drawImage(white, 4, 6);
    d.filter = "none"; d.globalAlpha = 1; d.drawImage(white, 0, 0);
    seen = at;
    const source = map.getSource("sky-clouds");
    if (source?.play) { source.play(); source.pause(); map.triggerRepaint(); }
    paint();
  }

  // ---------- Wind ----------
  let drops = [], frame = 0, last = 0, view = null, force = 0;
  function measure() {
    const canvas = map.getCanvas(), w = canvas.clientWidth, hgt = canvas.clientHeight, ratio = Math.min(2, devicePixelRatio || 1);
    if (streaks.width !== Math.round(w * ratio) || streaks.height !== Math.round(hgt * ratio)) { streaks.width = Math.round(w * ratio); streaks.height = Math.round(hgt * ratio); streaks.style.width = w + "px"; streaks.style.height = hgt + "px"; }
    const a = map.unproject([0, 0]), b = map.unproject([w, hgt]);
    view = { w, h: hgt, ratio, west: a.lng, east: b.lng, top: up(a.lat), bottom: up(b.lat) };
    const many = Math.min(1500, Math.round(w * hgt / 800));
    drops = Array.from({ length: many }, () => born({}));
    wipe();
  }
  const born = (d) => { d.x = Math.random() * view.w; d.y = Math.random() * view.h; d.age = Math.random() * 70; return d; };
  const wipe = () => streaks.getContext("2d").clearRect(0, 0, streaks.width, streaks.height);
  const windy = () => shown && wind && force > 0.02 && !document.hidden && map.getZoom() < 8.6 && map.getPitch() < 1;
  /** Moves every drop one step and adds its piece to a path for its strength: calm, fresh, strong. */
  function step(paths, pace) {
    for (const d of drops) {
      const t = Date.now(), lng = mix(view.west, view.east, d.x / view.w), lat = down(mix(view.top, view.bottom, d.y / view.h)), u = valueOf(wind, "u", t, lng, lat), v = u === null ? null : valueOf(wind, "v", t, lng, lat);
      if (v === null || d.age++ > 80 || d.x < 0 || d.y < 0 || d.x > view.w || d.y > view.h) { born(d); d.age = 0; continue; }
      const x = d.x + u / 5 * pace, y = d.y - v / 5 * pace, speed = Math.hypot(u, v) / 5, path = paths[speed > 13 ? 2 : speed > 6 ? 1 : 0];
      path.moveTo(d.x, d.y); path.lineTo(x, y);
      d.x = x; d.y = y;
    }
  }
  function stroke(g, paths) {
    g.lineCap = "round";
    paths.forEach((path, i) => { g.strokeStyle = ["#eafff97a", "#f2fffcb8", "#ffffffef"][i]; g.lineWidth = [1, 1.3, 1.8][i]; g.stroke(path); });
  }
  const fresh = () => [new Path2D(), new Path2D(), new Path2D()];
  function blow(now) {
    frame = 0;
    if (!windy()) { wipe(); return; }
    frame = requestAnimationFrame(blow);
    if (now - last < 32 || map.isMoving()) return;
    last = now;
    if (!view) measure();
    const g = streaks.getContext("2d"), paths = fresh();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "destination-in"; g.fillStyle = "rgba(0,0,0,.91)"; g.fillRect(0, 0, streaks.width, streaks.height);
    g.globalCompositeOperation = "source-over"; g.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
    step(paths, 0.24 * 2 ** ((map.getZoom() - 4.6) * 0.5));
    stroke(g, paths);
  }
  /** Without motion the same wind stands still, as short lines. */
  function still() {
    if (!windy()) return wipe();
    measure();
    const g = streaks.getContext("2d"), paths = fresh();
    g.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
    for (let n = 0; n < 12; n++) step(paths, 0.24);
    stroke(g, paths);
  }
  function stir() { streaks.style.opacity = String(force); if (reduced.matches) still(); else if (!frame && windy()) frame = requestAnimationFrame(blow); }
  map.on("movestart", wipe);
  map.on("moveend", () => { view = null; stir(); });
  map.on("resize", () => { view = null; });
  document.addEventListener("visibilitychange", stir);

  // ---------- What is shown now ----------
  function paint() {
    if (!shown) return;
    force = style.wind;
    if (map.getLayer("sky-clouds")) map.setPaintProperty("sky-clouds", "raster-opacity", fade(6.5, 9.2, style.clouds));
    stir();
    for (const run of listeners) run();
  }
  async function look() {
    clearTimeout(timer);
    if (!shown) return;
    try {
      const response = await fetch("/api/v1/sky", { cache: "no-store", signal: AbortSignal.timeout(9000) });
      const next = response.ok ? await response.json() : { clouds: [], wind: null };
      const newest = next.clouds.at(-1);
      if (newest && newest !== seen) void load(newest).catch(() => {});
      if (next.wind !== windFrom) { const r = next.wind === null ? null : await fetch("/api/v1/sky/wind", { signal: AbortSignal.timeout(15_000) }); wind = r?.ok ? await r.json() : null; windFrom = wind?.from ?? null; }
      paint();
    } catch { /* The ground stays. The sky is tried again. */ }
    timer = setTimeout(look, seen && wind ? 5 * 60_000 : 15_000);
  }
  return {
    /** Puts the pictures on the map or takes them away. `next` says how strong clouds and wind are for the chosen hazard. */
    show(on, next = style, city = true) {
      style = next;
      if (on) {
        build();
        // Close by, the country's picture is only a blur. Beside the photo of Hyderabad it may stay a little longer.
        const [from, to] = city ? [12.6, 13.8] : [8.6, 10];
        map.setPaintProperty("sky-india", "raster-opacity", fade(from, to));
        map.setPaintProperty("sky-deccan", "raster-opacity", ["interpolate", ["linear"], ["zoom"], 5, 0, 6, 1, from, 1, to, 0]);
      }
      if (on !== shown) {
        shown = on;
        for (const id of ids) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
        for (const id of ["world-place-name"]) if (map.getLayer(id)) map.setLayerZoomRange(id, on ? 10.4 : 0, 24); // from far away only this city is named
        map.setMaxBounds(on ? [[EXTENT[0], EXTENT[1]], [EXTENT[2], EXTENT[3]]] : null);
        if (on) void look(); else { clearTimeout(timer); wipe(); }
      }
      paint();
    },
    /** When the picture of the clouds was taken. Null before the first one. */
    clouds: () => seen,
    changed: (run) => listeners.add(run),
  };
}
