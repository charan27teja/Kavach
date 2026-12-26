// Small maps that show how one city is affected: the storm track as weather offices draw it, earthquakes around the city,
// rain across the country and, for Hyderabad, the ground beside the Musi. The same shapes go on the large map.
import { h, s } from "./dom.js";
import { coast } from "./coast.js";
import { cities } from "./command-cities.js";
import { kmBetween } from "./crew-plan.js";
import { readGrid, riverReading } from "./musi-grid.js";
import { plainWords } from "./plain-words.js";

const NEAR_KM = 600, RAD = Math.PI / 180, W = 300, H = 168, DAY = 864e5;
const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", hour12: true, timeZone: "Asia/Kolkata" });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const kinds = { TD: "Depression", TS: "Cyclonic storm", HU: "Severe cyclone" };
const COLOR = { cone: "#2f9e5b", past: "#d3222a", next: "#8d1220", city: "#0a3d62", quiet: "#6c8791", quake: "#7940c5", test: "#d45a10", zone: { 60: "#f2b544", 90: "#ee7f2d", 120: "#d3222a" } };
const rainColor = (mm) => mm >= 115.6 ? "#b3123a" : mm >= 64.5 ? "#e8590c" : mm >= 15.6 ? "#1864ab" : mm >= 2.5 ? "#4dabf7" : mm >= 0.1 ? "#a5d8ff" : "#c3ced1";

// ---------- What it means for the city ----------
/** Where a track comes closest to a point, also between two positions. */
export function closest(track, point) {
  let best = null;
  track.path.forEach((a, i) => {
    const b = track.path[i + 1] ?? a;
    for (let k = 0; k <= 10; k++) {
      const at = { lat: a.lat + (b.lat - a.lat) * k / 10, lng: a.lng + (b.lng - a.lng) * k / 10 }, km = kmBetween(at, point);
      if (!best || km < best.km) best = { km, point: at, forecast: b.forecast, at: a.at + (b.at - a.at) * k / 10 };
    }
  });
  return best && { ...best, km: Math.round(best.km) };
}
export function inside(ring, { lat, lng }) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i], [u, v] = ring[j];
    if ((y > lat) !== (v > lat) && lng < (u - x) * (lat - y) / (v - y) + x) odd = !odd;
  }
  return odd;
}
/** The strongest wind zone of a storm that covers a point, in km/h. */
export const zoneAt = (track, point) => Math.max(0, ...track.zones.filter((z) => inside(z.ring, point)).map((z) => z.kmh));
function circle({ lat, lng }, km, n = 48) {
  return Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return [lng + km / 111.2 / Math.cos(lat * RAD) * Math.cos(a), lat + km / 111.2 * Math.sin(a)]; });
}
/** A made-up storm from the nearest sea to the city. It appears only while somebody moves the test slider. */
export function testStorm({ center }, gust, now = Date.now()) {
  const from = center.lng > 77 ? { lng: 89, lat: 13.2 } : { lng: 66.5, lat: 14.2 }, bend = { lng: (from.lng + center.lng) / 2, lat: Math.min(from.lat, center.lat) + 0.4 };
  const at = (t) => ({ lng: (1 - t) ** 2 * from.lng + 2 * t * (1 - t) * bend.lng + t * t * center.lng, lat: (1 - t) ** 2 * from.lat + 2 * t * (1 - t) * bend.lat + t * t * center.lat });
  const path = Array.from({ length: 7 }, (_, i) => ({ ...at(i / 6), at: now + (i - 2) * DAY / 2, forecast: i > 2, kind: i < 2 ? "TD" : i < 6 ? "TS" : "TD" })), left = [], right = [];
  for (let i = 2; i < 7; i++) {
    const a = path[i - 1], b = path[Math.min(6, i + 1)], length = Math.hypot(b.lng - a.lng, b.lat - a.lat) || 1, wide = 0.25 + (i - 2) * 0.42, x = -(b.lat - a.lat) / length * wide, y = (b.lng - a.lng) / length * wide;
    left.push([path[i].lng + x, path[i].lat + y]);
    right.unshift([path[i].lng - x, path[i].lat - y]);
  }
  return { name: "Test storm", test: true, windKmh: gust, path, cone: [...left, ...right], zones: [{ kmh: 60, ring: circle(center, 60 + gust) }] };
}
const strongest = (row) => [...(row.events ?? [])].sort((a, b) => (b.magnitude ?? 0) - (a.magnitude ?? 0))[0];

/** One sentence: how this city is affected. `value` is the test slider. */
export function effect(key, row, city, value = 0, water = null) {
  const usable = ["fresh", "cached"].includes(row.feed.status), name = city.name;
  if (key === "jal") {
    if (!value) return plainWords("jal", row)?.text ?? "No river reading";
    if (city.id !== "hyderabad") return "Test: river " + value + " m higher";
    return !riverReading(value).spill ? "Test: the Musi stays inside its banks" : water ? "Test: " + water.area.toFixed(1) + " km² under water" + (water.wet.length ? " · " + water.wet.slice(0, 2).join(", ") : "") : "Test: the Musi is over its banks";
  }
  if (key === "bhu") {
    if (value) return "Test: " + value + " mg of shaking in " + name;
    const e = strongest(row);
    return !usable || !row.events ? "No earthquake list" : e ? "M " + (e.magnitude ?? "?") + ", " + e.km + " km from " + name : "None within 500 km in 24 hours";
  }
  if (key === "cyclone") {
    if (value) return "Test storm reaches " + name + " · gusts " + value + " km/h";
    const now = row.tracks?.[0];
    if (now) {
      const zone = zoneAt(now, city.center), near = closest(now, city.center);
      return zone ? now.name + ": winds of " + zone + " km/h reach " + name : now.name + (near.forecast ? " may pass " : " passed ") + near.km + " km from " + name;
    }
    if (!row.bulletinAt) return "Storm list unavailable";
    return "No cyclone near India now";
  }
  if (value) return "Test: slopes move " + value + " mm/h";
  return !Number.isFinite(row.amount) ? "No rain forecast" : name + ": " + row.amount + " mm of rain in 24 hours";
}

const steps = ["Normal", "Watch", "Danger"];
/** The colour of a card. Forecast classes of rain and wind, and storms that are active now. Never the test slider. */
export function risk(key, row, city, ahead) {
  if (row.feed.status === "loading") return { text: "Loading", level: null };
  if (row.value === "—" || !["fresh", "cached"].includes(row.feed.status)) return { text: "No data", level: null };
  if (key === "bhu") {
    const words = plainWords("bhu", row);
    return !words || !row.events?.length ? { text: "Quiet", level: 0 } : words.level === 2 ? { text: "Strong quake", level: 2 } : { text: "Small quake", level: 0 };
  }
  let level = (key === "cyclone" ? ahead.wind?.level : key === "landslide" ? ahead.rain?.level : plainWords(key, row)?.level) ?? 0;
  if (key === "cyclone") for (const t of row.tracks ?? []) level = Math.max(level, zoneAt(t, city.center) ? 2 : closest(t, city.center).km <= 500 ? 1 : 0);
  return { text: steps[level], level };
}
/** The whole city in one word and one sentence. Earthquakes are left out of the outlook, because nobody can forecast them. */
export function overall(feeds, city, ahead) {
  const all = ["jal", "cyclone", "landslide", "bhu"].map((key) => risk(key, feeds[key], city, ahead)), known = all.filter((r) => r.level !== null), level = known.length ? Math.max(...known.map((r) => r.level)) : null;
  return { level, text: level === null ? "No data" : steps[level], detail: level === null ? "Waiting for the public feeds" : level === 0 ? (known.length < all.length ? "Part of the data is missing" : "Nothing is expected to come near its limit") : ahead.summary };
}
/** One coloured block for each step of the forecast. Rain adds up over the day, as its classes are for 24 hours. */
export function hours(key, row) {
  if (!["cyclone", "landslide"].includes(key) || !row.values?.length || !row.values.every(Number.isFinite)) return null;
  let sum = 0;
  return row.values.map((v, i) => { const amount = key === "landslide" ? Math.round((sum += v) * 10) / 10 : v; return { at: row.times[i], amount, level: plainWords(key, { feed: { status: "fresh" }, amount, values: [] })?.level ?? 0 }; });
}

// ---------- Shapes, the same for the small and the large map ----------
/** Everything to draw for one hazard, in longitude and latitude. `focus` is what should be in view. */
export function shapes(key, row, city, value = 0) {
  const areas = [], lines = [], dots = [], focus = [city.center];
  const track = (t, old) => {
    if (t.cone && !old) areas.push({ ring: t.cone, color: COLOR.cone, opacity: 0.34, tip: "Where the centre may go" });
    if (!old) for (const z of t.zones) areas.push({ ring: z.ring, color: COLOR.zone[z.kmh] ?? COLOR.test, opacity: 0.2, tip: "Winds of " + z.kmh + " km/h" });
    const cut = t.path.findIndex((p) => p.forecast), done = cut < 0 ? t.path : t.path.slice(0, cut), next = cut < 0 ? [] : t.path.slice(Math.max(0, cut - 1));
    if (done.length > 1) lines.push({ points: done, color: old ? COLOR.quiet : t.test ? COLOR.test : COLOR.past, width: 2.4 });
    if (next.length > 1) lines.push({ points: next, color: old ? COLOR.quiet : t.test ? COLOR.test : COLOR.next, width: 2.2, dash: true });
    t.path.forEach((p, i) => dots.push({ point: p, r: 3.6, color: old ? COLOR.quiet : t.test ? COLOR.test : p.forecast ? COLOR.next : COLOR.past, tip: t.name + " · " + when.format(p.at) + (kinds[p.kind] ? " · " + kinds[p.kind] : "") + (p.forecast ? " · forecast" : ""), label: i === (old ? 0 : t.path.length > 3 ? 1 : 0) ? (old ? "Last: " + t.name + ", " + day.format(p.at) : t.name) : null, time: when.format(p.at) + (kinds[p.kind] ? " · " + kinds[p.kind] : "") }));
    const near = closest(t, city.center);
    lines.push({ points: [near.point, city.center], color: COLOR.city, width: 1.3, dash: true, note: near.km > 40 ? near.km + " km" : null });
    focus.push(...t.path);
  };
  if (key === "cyclone") {
    if (value) track(testStorm(city, value));
    else if (row.tracks?.length) row.tracks.forEach((t) => track(t));
    else if (row.before) track(row.before, true);
  }
  if (key === "bhu") {
    for (const km of [150, 300, 500]) lines.push({ points: [...circle(city.center, km), circle(city.center, km)[0]].map(([lng, lat]) => ({ lng, lat })), color: COLOR.quiet, width: 1, faint: true, ring: km + " km" });
    if (value) for (const [km, k] of [[25, 1], [70, 0.62], [140, 0.34]]) areas.push({ ring: circle(city.center, km), color: COLOR.test, opacity: 0.16 + 0.12 * k, tip: "Test shaking, about " + Math.round(value * k) + " mg" });
    else for (const e of row.events?.length ? row.events : row.last ? [row.last] : []) {
      const old = !row.events?.length, age = (row.feed.at ?? Date.now()) - e.time;
      dots.push({ point: e.point, r: 3 + Math.max(0, (e.magnitude ?? 2) - 1.5) * 2.1, color: old ? COLOR.quiet : age < 36e5 ? "#d3222a" : COLOR.quake, soft: true, label: "M " + (e.magnitude ?? "?"), tip: "M " + (e.magnitude ?? "?") + " · " + e.km + " km away · " + when.format(e.time) });
      if (e === (strongest(row) ?? row.last)) lines.push({ points: [e.point, city.center], color: COLOR.city, width: 1.3, dash: true, note: e.km + " km" });
      focus.push(e.point);
    }
    focus.push(...circle(city.center, 300, 4).map(([lng, lat]) => ({ lng, lat })));
  }
  if (key === "landslide") {
    for (const { id, mm } of row.around ?? []) {
      const c = cities.find((x) => x.id === id);
      if (!c || kmBetween(c.center, city.center) > NEAR_KM) continue; // only what surrounds this city
      dots.push({ point: c.center, r: 2.6 + Math.min(7, Math.sqrt(mm) * 1.1), color: rainColor(mm), soft: mm >= 0.1, label: mm >= 15.6 ? c.name : null, tip: c.name + " · " + mm + " mm in 24 hours" });
    }
    focus.push(...circle(city.center, 280, 4).map(([lng, lat]) => ({ lng, lat })));
    if (value) areas.push({ ring: circle(city.center, 60 + value * 14), color: COLOR.test, opacity: 0.35, tip: "Test: slopes move " + value + " mm/h" });
  }
  return { areas, lines, dots, focus };
}
/** Land around India for the large map, so that it is never empty where the bundled city map ends. */
export const land = () => coast.map((r) => { const ring = []; for (let i = 0; i < r.length; i += 2) ring.push([r[i] / 100, r[i + 1] / 100]); return ring; });

// ---------- The small map ----------
const tool = (label, name, run) => h("button", { type: "button", "aria-label": label, title: label, onclick: run }, name);
/** Drag to move, + and − to zoom, point at anything to read it. */
function dragging(node, move) {
  let from = null;
  node.addEventListener("pointerdown", (e) => { from = [e.clientX, e.clientY]; node.setPointerCapture?.(e.pointerId); });
  node.addEventListener("pointermove", (e) => { if (!from) return; const k = W / (node.clientWidth || W); move((e.clientX - from[0]) * k, (e.clientY - from[1]) * k); from = [e.clientX, e.clientY]; });
  for (const name of ["pointerup", "pointercancel"]) node.addEventListener(name, () => { from = null; });
}
function countryMap(key, row, city, say, enter) {
  const svg = s("svg", { viewBox: "0 0 " + W + " " + H, class: "city-map", role: "img", "aria-label": city.name }), layer = s("g");
  svg.append(layer);
  let value = 0, view = null, home = null, frame = 0;
  function fit(points) {
    const lngs = points.map((p) => p.lng), lats = points.map((p) => p.lat), lat = (Math.min(...lats) + Math.max(...lats)) / 2, wide = (Math.max(...lngs) - Math.min(...lngs)) * Math.cos(lat * RAD) * H / W;
    if (key === "cyclone") { // the city is often in a corner, so keep it clear of the buttons
      const k = Math.min(180 / Math.max(2, (Math.max(...lngs) - Math.min(...lngs)) * Math.cos(lat * RAD)), 92 / Math.max(2, Math.max(...lats) - Math.min(...lats)), 40);
      return { lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 - 24 / k / Math.cos(lat * RAD), lat: lat - 6 / k, span: H / k };
    }
    return { lng: (Math.min(...lngs) + Math.max(...lngs)) / 2, lat, span: Math.min(34, Math.max(3.2, Math.max(Math.max(...lats) - Math.min(...lats), wide) * 1.6)) }; // room for the buttons and the sentence
  }
  const p = ({ lng, lat }) => { const k = H / view.span; return [W / 2 + (lng - view.lng) * Math.cos(view.lat * RAD) * k, H / 2 - (lat - view.lat) * k]; };
  const d = (points, close) => points.map((q, i) => (i ? "L" : "M") + p(q).map((v) => v.toFixed(1)).join(" ")).join("") + (close ? "Z" : ""), pairs = (ring) => ring.map(([lng, lat]) => ({ lng, lat }));
  const text = (at, words, cls = "", down = -5) => { const [x, y] = p(at); const flip = x + 8 + words.length * 5.4 > W - 4; return s("text", { x: Math.min(W - 6, Math.max(6, x + (flip ? -7 : 7))).toFixed(1), y: Math.min(H - 6, Math.max(11, y + down)).toFixed(1), class: cls, "text-anchor": flip ? "end" : "start" }, words); };
  function draw() {
    frame = 0;
    const { areas, lines, dots } = shapes(key, row, city, value), land = coast.map((r) => { const ring = []; for (let i = 0; i < r.length; i += 2) ring.push({ lng: r[i] / 100, lat: r[i + 1] / 100 }); return d(ring, true); }).join("");
    layer.replaceChildren(s("rect", { width: W, height: H, class: "sea" }), s("path", { d: land, class: "land", "fill-rule": "evenodd" }),
      ...areas.map((a) => s("path", { d: d(pairs(a.ring), true), fill: a.color, "fill-opacity": a.opacity, stroke: a.color, "stroke-opacity": 0.55, "stroke-width": 0.8, "data-tip": a.tip ?? "" })),
      ...lines.flatMap((l) => [s("path", { d: d(l.points), fill: "none", stroke: l.color, "stroke-width": l.width, "stroke-opacity": l.faint ? 0.45 : 1, "stroke-linejoin": "round", "stroke-dasharray": l.dash ? "4 3" : l.faint ? "2 3" : "none" }),
        l.note && Math.hypot(p(l.points[0])[0] - p(l.points[1])[0], p(l.points[0])[1] - p(l.points[1])[1]) > 42 && text({ lng: l.points[0].lng * 0.55 + l.points[1].lng * 0.45, lat: l.points[0].lat * 0.55 + l.points[1].lat * 0.45 }, l.note, "note", 13), l.ring && text(l.points[18], l.ring, "faint")].filter(Boolean)),
      ...dots.flatMap((o) => { const [cx, cy] = p(o.point); return [s("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: o.r, fill: o.color, "fill-opacity": o.soft ? 0.62 : 1, stroke: "#fff", "stroke-width": 1, "data-tip": o.tip ?? "" }), o.label && text(o.point, o.label, "", key === "cyclone" ? 14 : -5)].filter(Boolean); }),
      (() => { const [cx, cy] = p(city.center); return s("g", { class: "home", "data-home": "1" }, s("circle", { cx, cy, r: 13, class: "touch", "data-tip": city.name + " · open in 3D" }), s("circle", { cx, cy, r: 7, class: "halo" }), s("circle", { cx, cy, r: 4 })); })(), text(city.center, city.name, "home-name", -7));
  }
  const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };
  function reset() { home = fit(shapes(key, row, city, value).focus); view = { ...home }; draw(); }
  dragging(svg, (x, y) => { const k = view.span / H; view.lng -= x * k / Math.cos(view.lat * RAD); view.lat += y * k; redraw(); });
  svg.addEventListener("pointerover", (e) => say(e.target.dataset?.tip || null));
  svg.addEventListener("pointerleave", () => say(null));
  let pressed = null; // while a finger is down every event belongs to the whole map, so remember where it began
  svg.addEventListener("pointerdown", (e) => { pressed = e.target.closest?.("[data-home]") ? [e.clientX, e.clientY] : null; });
  svg.addEventListener("pointerup", (e) => { if (pressed && Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) < 6) enter(); pressed = null; });
  reset();
  return { node: svg, zoom(k) { if (k > 1 && view.span <= 1.5) return enter(); view.span = Math.min(40, Math.max(1.4, view.span / k)); if (k > 1) { view.lng += (city.center.lng - view.lng) * 0.45; view.lat += (city.center.lat - view.lat) * 0.45; } draw(); }, reset, update(next) { const flip = !value !== !next; value = next; if (flip) reset(); else redraw(); } };
}

// The ground beside the Musi. Names and places come from public/pehara/places.json.
const quarters = [["Chaderghat", 17.3822, 78.49327], ["Old Malakpet", 17.378, 78.49857], ["Afzalgunj", 17.37363, 78.47708], ["Imlibun", 17.37596, 78.48171], ["Azampura", 17.37631, 78.49052], ["Koti", 17.38504, 78.4839], ["Kacheguda", 17.38944, 78.49821], ["Goshamahal", 17.3826, 78.4691], ["Dabeerpura", 17.36773, 78.48606], ["Akbarbagh", 17.36549, 78.50811]];
let ground;
const loadGround = () => ground ??= fetch("/geo/musi.bin").then((r) => { if (!r.ok) throw Error("No ground data"); return r.arrayBuffer(); }).then(readGrid).catch((error) => { ground = null; throw error; });
const cellOf = (grid, lat, lng) => { const [w0, n0] = grid.lonLat(0), [e0, s0] = grid.lonLat(grid.width * grid.height - 1); return [(lng - w0) / (e0 - w0) * (grid.width - 1), (lat - n0) / (s0 - n0) * (grid.height - 1)]; };
/** Which quarters the water reaches, and how much new ground is under it. */
export function underWater(grid, rise) {
  const cm = Math.round(riverReading(rise).spill * 100), wet = [];
  if (cm > 0) for (const [name, lat, lng] of quarters) {
    const [x, y] = cellOf(grid, lat, lng).map(Math.round);
    let all = 0, under = 0;
    for (let j = y - 7; j <= y + 7; j++) for (let i = x - 7; i <= x + 7; i++) if (i >= 0 && j >= 0 && i < grid.width && j < grid.height) { all++; const v = grid.data[3 * (j * grid.width + i) + 2]; if (v > 0 && v <= cm) under++; }
    if (all && under / all >= 0.15) wet.push(name);
  }
  return { area: grid.area(rise), wet };
}
function riverMap(city, say, changed, enter) {
  const canvas = h("canvas", { class: "city-map", width: W * 2, height: H * 2, role: "img", "aria-label": "The Musi in Hyderabad" }), g = canvas.getContext?.("2d");
  let grid = null, picture = null, painted = -1, rise = 0, frame = 0, view = { x: 268, y: 128, w: 330 };
  function paint() {
    const cm = Math.round(riverReading(rise).spill * 100);
    if (cm === painted) return;
    painted = cm;
    picture ??= Object.assign(document.createElement("canvas"), { width: grid.width, height: grid.height });
    const p = picture.getContext("2d"), image = p.createImageData(grid.width, grid.height), { data, width } = grid;
    for (let i = 0; i < width * grid.height; i++) {
      const v = data[3 * i + 2], shade = Math.max(-26, Math.min(26, (data[3 * i] - (data[3 * (i - width - 1)] ?? data[3 * i])) * 0.16)), new_ = v > 0 && v <= cm;
      const c = v === 0 ? [36, 128, 190] : new_ ? [62 + shade * 0.3, 165, 225] : [226 + shade, 233 + shade, 218 + shade];
      image.data.set([...c, 255], i * 4);
    }
    p.putImageData(image, 0, 0);
  }
  function draw() {
    frame = 0;
    if (!g || !grid) return;
    paint();
    const tall = view.w * H / W, k = W * 2 / view.w, left = view.x - view.w / 2, top = view.y - tall / 2, { wet } = underWater(grid, rise);
    g.fillStyle = "#dfe7da"; g.fillRect(0, 0, W * 2, H * 2);
    g.imageSmoothingEnabled = true;
    g.drawImage(picture, -left * k, -top * k, grid.width * k, grid.height * k);
    g.font = "600 21px Archivo, sans-serif"; g.lineWidth = 5; g.lineJoin = "round";
    for (const [name, lat, lng] of quarters) {
      const [x, y] = cellOf(grid, lat, lng).map((v, i) => (v - (i ? top : left)) * k), hit = wet.includes(name);
      if (x < 8 || y < 24 || x > W * 2 - 20 || y > H * 2 - 8 || (y < 62 && x < 190) || (y < 200 && x > W * 2 - 80)) continue; // not under the buttons
      g.beginPath(); g.arc(x, y, hit ? 8 : 5, 0, 7); g.fillStyle = hit ? "#c92a2a" : "#33515c"; g.fill();
      g.textAlign = x > W * 2 - 150 ? "right" : "left"; const tx = x + (x > W * 2 - 150 ? -12 : 12);
      g.strokeStyle = "#ffffffd9"; g.strokeText(name, tx, y + 7); g.fillStyle = hit ? "#a61e1e" : "#27424c"; g.fillText(name, tx, y + 7);
    }
  }
  const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };
  loadGround().then((next) => { grid = next; draw(); changed(underWater(grid, rise)); }, () => say("The ground map did not load"));
  dragging(canvas, (x, y) => { view.x -= x * view.w / W; view.y -= y * view.w / W; redraw(); });
  canvas.addEventListener("pointermove", (e) => {
    if (!grid) return;
    const k = view.w / (canvas.clientWidth || W), x = view.x - view.w / 2 + e.offsetX * k, y = view.y - view.w * H / W / 2 + e.offsetY * k;
    const near = quarters.map(([name, lat, lng]) => { const [a, b] = cellOf(grid, lat, lng); return { name, far: Math.hypot(a - x, b - y) }; }).sort((a, b) => a.far - b.far)[0];
    say(near.far < 16 ? near.name + (underWater(grid, rise).wet.includes(near.name) ? " · water reaches it in this test" : rise ? " · stays dry in this test" : " · beside the Musi") : null);
  });
  canvas.addEventListener("pointerleave", () => say(null));
  return { node: canvas, zoom(k) { if (k > 1 && view.w <= 62) return enter(); view.w = Math.min(500, Math.max(60, view.w / k)); draw(); }, reset() { view = { x: 268, y: 128, w: 330 }; draw(); }, update(next) { rise = next; if (grid) { redraw(); changed(underWater(grid, rise)); } } };
}

/** The picture of a card: the map, or the model of the hazard. The choice stays for the whole visit. */
export function cityTile(profile, row, city, scene, open) {
  const { key, name } = profile, caption = h("span", { class: "map-says" }), stored = () => { try { return sessionStorage.monitorPicture === "model"; } catch { return false; } };
  let value = 0, water = null;
  const plain = () => { const text = effect(key, row, city, value, water); caption.textContent = text; caption.classList.toggle("test", value > 0); map?.node.setAttribute("aria-label", city.name + ". " + text); };
  const say = (tip) => { if (tip) caption.textContent = tip; else plain(); };
  const local = key === "jal", drawable = !local || city.id === "hyderabad";
  let map = null;
  const box = h("div", { class: "scene city-tile", "data-picture": "map" });
  const choose = (model) => { box.dataset.picture = model || !drawable ? "model" : "map"; try { sessionStorage.monitorPicture = model ? "model" : "map"; } catch { /* Private windows keep nothing. */ } };
  map = !drawable ? null : local ? riverMap(city, say, (next) => { water = next; plain(); }, () => open(true)) : countryMap(key, row, city, say, () => open(true));
  const picture = h("div", { class: "picture" }, map?.node, scene.canvas, caption, map && h("div", { class: "map-tools" }, tool("Zoom in", "+", () => map.zoom(1.5)), tool("Zoom out", "−", () => map.zoom(1 / 1.5)), tool("Show all", "⤢", () => map.reset())));
  const mapButton = tool(name + " map", "Map", () => choose(false)), modelButton = tool(name + " in 3D", "3D", () => choose(true)), more = h("button", { type: "button", class: "open-map", onclick: () => open(false) }, "Large map");
  more.dataset.focus = key;
  picture.append(...[map && h("div", { class: "pick" }, mapButton, modelButton), more].filter(Boolean));
  box.append(picture);
  choose(stored());
  plain();
  return { node: box, update(next) { value = next; map?.update(next); plain(); } };
}
