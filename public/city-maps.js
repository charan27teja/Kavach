// Small maps that show how one city is affected: the storm track as weather offices draw it, earthquakes around the city,
// rain across the country and, for Hyderabad, the ground beside the Musi. The same shapes go on the large map.
import { h, s } from "./dom.js";
import { coast } from "./coast.js";
import { cities } from "./command-cities.js";
import { kmBetween } from "./crew-plan.js";
import { readGrid, riverReading } from "./musi-grid.js";
import { plainWords } from "./plain-words.js";
import { bands, between, cityGrid, classOf, DEPTH, distance, hardest, RAIN, sample, SHAKING, SLOPE, stormWind, strength, shaking, lines as thinLines, slopeGrid, valueAt, WIND } from "./contours.js";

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
/** The ground of a city, one value per kilometre. Only Hyderabad has it. Other cities get the same picture without it. */
let mesh = null, asked = null;
export const useGround = (next) => { mesh = next; made.clear(); };
export const loadCityGround = (city) => city.id !== "hyderabad" ? Promise.resolve(false) : asked ??= fetch("/geo/ground-hyderabad.json").then((r) => { if (!r.ok) throw Error("No ground data"); return r.json(); }).then((next) => { useGround(next); return true; }).catch(() => { asked = null; return false; });
const groundOf = (city) => city.id === "hyderabad" ? mesh : null;
/** Contours are worked out once for each value of the slider, not for every drawing. */
const made = new Map();
function once(name, make) { if (!made.has(name)) { if (made.size > 40) made.clear(); made.set(name, make()); } return made.get(name); }
const onLand = (p) => coast.some((r) => { const ring = []; for (let i = 0; i < r.length; i += 2) ring.push([r[i] / 100, r[i + 1] / 100]); return inside(ring, p); });
/** Towns between the sea and Hyderabad. The other cities come from the list of the desk. */
const towns = [["Machilipatnam", 16.187, 81.135], ["Bapatla", 15.904, 80.467], ["Guntur", 16.307, 80.436], ["Eluru", 16.711, 81.095], ["Ongole", 15.503, 80.045], ["Khammam", 17.247, 80.151], ["Miryalaguda", 16.872, 79.566], ["Suryapet", 17.14, 79.62], ["Nalgonda", 17.054, 79.267], ["Kakinada", 16.989, 82.248], ["Nellore", 14.442, 79.986]].map(([name, lat, lng]) => ({ name, point: { lat, lng } }));
/** A made-up storm from the nearest sea to the city. It appears only while somebody moves the test slider. */
export function testStorm({ center }, gust, now = Date.now()) {
  const from = center.lng > 77 ? { lng: 89, lat: 13.2 } : { lng: 66.5, lat: 14.2 }, bend = { lng: (from.lng + center.lng) / 2, lat: Math.min(from.lat, center.lat) + 0.4 };
  const at = (t) => ({ lng: (1 - t) ** 2 * from.lng + 2 * t * (1 - t) * bend.lng + t * t * center.lng, lat: (1 - t) ** 2 * from.lat + 2 * t * (1 - t) * bend.lat + t * t * center.lat });
  const N = 60, landfall = once("landfall" + center.lat + center.lng, () => { let n = N; while (n > 0 && onLand(at(n / N))) n--; return Math.min(1, (n + 1) / N); });
  const fine = Array.from({ length: N + 1 }, (_, i) => ({ ...at(i / N), wind: strength(i / N, landfall, gust) }));
  const path = Array.from({ length: 7 }, (_, i) => { const { lng, lat, wind } = fine[i * 10]; return { lng, lat, wind, at: now + (i - 2) * DAY / 2, forecast: i > 2, kind: wind >= 118 ? "HU" : wind >= 62 ? "TS" : "TD" }; }), left = [], right = [];
  for (let i = 2; i < 7; i++) {
    const a = path[i - 1], b = path[Math.min(6, i + 1)], length = Math.hypot(b.lng - a.lng, b.lat - a.lat) || 1, wide = 0.25 + (i - 2) * 0.42, x = -(b.lat - a.lat) / length * wide, y = (b.lng - a.lng) / length * wide;
    left.push([path[i].lng + x, path[i].lat + y]);
    right.unshift([path[i].lng - x, path[i].lat - y]);
  }
  return { name: "Test storm", test: true, windKmh: gust, path, fine, cone: [...left, ...right], zones: [] };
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

// ---------- Which places it reaches ----------
const epicentreOf = (city, point) => point ?? { lng: city.center.lng + 0.045, lat: city.center.lat + 0.03 };
const box = (points, more) => ({ west: Math.min(...points.map((p) => p.lng)) - more, east: Math.max(...points.map((p) => p.lng)) + more, south: Math.min(...points.map((p) => p.lat)) - more, north: Math.max(...points.map((p) => p.lat)) + more });
/** What a test does everywhere: over the region, and in every square kilometre of a city whose ground is known. */
function testField(key, city, value, point) {
  const centre = key === "bhu" ? epicentreOf(city, point) : null, ground = groundOf(city);
  return once([key, city.id, value, centre?.lng, centre?.lat].join(), () => {
    const storm = key === "cyclone" ? testStorm(city, value, 0) : null, reach = storm ? stormWind(storm.fine) : centre ? shaking(centre, city.center, value) : () => value, scale = { cyclone: WIND, bhu: SHAKING, landslide: SLOPE }[key];
    const wide = storm ? sample(box(storm.fine, 5), 116, 82, reach) : centre ? sample(box([centre], 1.6), 60, 60, reach) : null, near = ground && (key === "landslide" ? slopeGrid(ground, value) : cityGrid(key, ground, reach));
    return { scale, reach, near, wide: wide ? bands(wide, scale) : [], thin: wide ? thinLines(wide, scale, storm ? [75, 103, 140, 170, 200] : [25, 60, 135]) : [],
      close: storm ? thinLines(sample(box([city.center], 1.7), 56, 56, reach), scale, [...new Set([...WIND.map((c) => c.from), ...Array.from({ length: 9 }, (_, i) => (Math.ceil(value / 5) + 1 - i) * 5)])].filter((v) => v >= WIND[0].from)) : [], local: near && key === "landslide" ? bands(near, scale, 2) : [] };
  });
}
const zones = [60, 90, 120].map((from) => ({ from, name: "Winds of " + from + " km/h", color: COLOR.zone[from] }));
/** Rain between the cities whose forecast we have, for the country around this one. */
function rainField(row, city) {
  const points = (row.around ?? []).flatMap(({ id, mm }) => { const c = cities.find((x) => x.id === id); return c && Number.isFinite(mm) && kmBetween(c.center, city.center) <= NEAR_KM + 300 ? [{ ...c.center, value: mm }] : []; });
  if (points.length < 3 || Math.max(...points.map((p) => p.value)) < RAIN[0].from) return null;
  return once("rain" + city.id + JSON.stringify(points.map((p) => p.value)), () => ({ bands: bands(sample(box([city.center], 6), 90, 90, between(points)), RAIN) }));
}
const shown = { cyclone: (v) => Math.round(v) + " km/h", bhu: (v) => Math.round(v) + " mg", landslide: (v) => v.toFixed(1) + " mm/h", rain: (v) => v + " mm", jal: (v) => v.toFixed(1) + " m" };
/**
 * The places a disaster reaches, the hardest hit first: on the way to the city, and inside it. Null when it reaches none.
 * A test uses the slider. Without one only published storm zones and the rain forecast count.
 */
export function affected(key, row, city, value = 0, { epicentre = null, water = null } = {}) {
  const near = (from, to) => (p) => { const km = kmBetween(p.point, city.center); return km > from && km <= to; }, way = [...towns, ...cities.map((c) => ({ name: c.name, point: c.center }))].filter((p, i, all) => all.findIndex((q) => q.name === p.name) === i);
  const ground = groundOf(city), homes = (ground?.places ?? []).map(([name, lat, lng]) => ({ name, point: { lat, lng } })), out = (scale, format, groups, note) => {
    const kept = groups.filter((g) => g.rows.length).map((g) => ({ ...g, rows: g.rows.map((r) => ({ ...r, text: format(r.value) })) }));
    return kept.length ? { test: value > 0, scale, format, groups: kept, note } : null;
  };
  const inCity = (grid, scale) => { const all = homes.map((p) => ({ ...p, value: valueAt(grid, p.point) })).filter((p) => p.value !== null), hit = all.filter((p) => classOf(scale, p.value)); const top = scale.findLast((c) => all.some((p) => p.value >= c.from)); return { title: "In " + city.name, count: hit.length ? all.filter((p) => p.value >= top.from).length + " of " + all.length + " areas reach " + shown[key](top.from).replace(".0", "") : "", inside: true, rows: hardest(all, scale, { apart: 2.6, most: 4 }) }; };
  if (key === "jal") return !value || !water?.deep?.length ? null : out(DEPTH, shown.jal, [{ title: "In " + city.name, count: water.area.toFixed(1) + " km² under water", inside: true, rows: water.deep.slice(0, 6).map((p) => ({ ...p, color: classOf(DEPTH, p.value)?.color ?? DEPTH[0].color })) }], "Water over the mapped ground, average depth.");
  if (value) {
    const field = testField(key, city, value, epicentre), groups = [];
    // One town for each stretch of the way, so that the list runs from the sea to the city.
    if (key === "cyclone") groups.push({ title: "On the way to " + city.name, rows: [[330, 450], [240, 330], [170, 240], [110, 170], [40, 110]].flatMap(([from, to]) => hardest(way.filter(near(from, to)).map((p) => ({ ...p, value: field.reach(p.point) })), field.scale, { most: 1 })) });
    if (field.near) groups.push(inCity(field.near, field.scale));
    return out(field.scale, shown[key], groups, { cyclone: "Estimated. High ground catches more wind.", bhu: "Estimated. Low ground by the rivers shakes more.", landslide: "Estimated from how steep the ground is." }[key]);
  }
  if (key === "cyclone" && row.tracks?.length) {
    const reach = (point) => Math.max(...row.tracks.map((t) => zoneAt(t, point)));
    return out(zones, (v) => v + "+ km/h", [{ title: "Near " + city.name, rows: hardest([{ name: city.name, point: city.center }, ...way.filter(near(1, 420))].map((p) => ({ ...p, value: reach(p.point) })), zones, { apart: 45, most: 6 }) }], "Wind zones published by GDACS.");
  }
  if (key === "landslide") return out(RAIN, shown.rain, [{ title: "Around " + city.name, rows: hardest((row.around ?? []).flatMap(({ id, mm }) => { const c = cities.find((x) => x.id === id); return c && kmBetween(c.center, city.center) <= 420 ? [{ name: c.name, point: c.center, value: mm }] : []; }), RAIN, { most: 6 }) }], "Rain forecast for 24 hours. Between the cities it is estimated.");
  return null;
}

// ---------- Shapes, the same for the small and the large map ----------
const fine = (list) => list.flatMap((b) => b.shapes.map((rings) => ({ rings, color: b.color, opacity: 0, thin: true, edge: " " })));
/** Bands as areas: each is one polygon with its holes and the value its edge stands for. `near` ones belong to the city itself. */
const layered = (list, unit, near = false, opacity = 0.13) => list.flatMap((b) => b.shapes.map((rings) => ({ rings, color: b.color, opacity, near, edge: b.from + " " + unit, tip: b.name + " · " + b.from + " " + unit + " or more" })));
/** Everything to draw for one hazard, in longitude and latitude. `focus` is what should be in view. */
export function shapes(key, row, city, value = 0, { epicentre = null, water = null } = {}) {
  const areas = [], lines = [], dots = [], focus = [city.center];
  const track = (t, old) => {
    if (t.cone && !old && !t.test) areas.push({ ring: t.cone, color: COLOR.cone, opacity: 0.16, tip: "Where the centre may go" });
    if (!old) for (const z of t.zones) areas.push({ ring: z.ring, color: COLOR.zone[z.kmh] ?? COLOR.test, opacity: 0.2, edge: z.kmh + " km/h", tip: "Winds of " + z.kmh + " km/h" });
    const cut = t.path.findIndex((p) => p.forecast), done = cut < 0 ? t.path : t.path.slice(0, cut), next = cut < 0 ? [] : t.path.slice(Math.max(0, cut - 1));
    if (done.length > 1) lines.push({ points: done, color: old ? COLOR.quiet : t.test ? COLOR.test : COLOR.past, width: 2.4 });
    if (next.length > 1) lines.push({ points: next, color: old ? COLOR.quiet : t.test ? COLOR.test : COLOR.next, width: 2.2, dash: true });
    t.path.forEach((p, i) => dots.push({ point: p, r: 3.6, color: old ? COLOR.quiet : t.test ? COLOR.test : p.forecast ? COLOR.next : COLOR.past, tip: t.name + " · " + when.format(p.at) + (p.wind ? " · " + Math.round(p.wind) + " km/h" : "") + (kinds[p.kind] ? " · " + kinds[p.kind] : "") + (p.forecast ? " · forecast" : ""), label: i === (old ? 0 : t.path.length > 3 ? 1 : 0) ? (old ? "Last: " + t.name + ", " + day.format(p.at) : t.name) : null, time: when.format(p.at) + (kinds[p.kind] ? " · " + kinds[p.kind] : "") }));
    const near = closest(t, city.center);
    lines.push({ points: [near.point, city.center], color: COLOR.city, width: 1.3, dash: true, note: near.km > 40 ? near.km + " km" : null });
    focus.push(...t.path);
  };
  if (key === "cyclone") {
    if (value) {
      const field = testField(key, city, value);
      areas.push(...layered(field.wide, "km/h"), ...fine(field.thin), ...field.close.flatMap((b) => b.shapes.map((rings) => ({ rings, color: b.color, opacity: 0, near: true, thin: !WIND.some((c) => c.from === b.from), edge: b.from + " km/h", tip: "" }))));
      track(testStorm(city, value));
    }
    else if (row.tracks?.length) row.tracks.forEach((t) => track(t));
    else if (row.before) track(row.before, true);
  }
  if (key === "bhu") {
    for (const km of [150, 300, 500]) lines.push({ points: [...circle(city.center, km), circle(city.center, km)[0]].map(([lng, lat]) => ({ lng, lat })), color: COLOR.quiet, width: 1, faint: true, ring: km + " km" });
    if (value) {
      const field = testField(key, city, value, epicentre), centre = epicentreOf(city, epicentre);
      areas.push(...layered(field.wide, "mg", false, 0.2), ...fine(field.thin));
      dots.push({ point: centre, r: 5, color: COLOR.test, large: "Epicentre", tip: "Epicentre of the test" });
      focus.push(...circle(centre, 44, 8).map(([lng, lat]) => ({ lng, lat })));
    }
    else for (const e of row.events?.length ? row.events : row.last ? [row.last] : []) {
      const old = !row.events?.length, age = (row.feed.at ?? Date.now()) - e.time;
      dots.push({ point: e.point, r: 3 + Math.max(0, (e.magnitude ?? 2) - 1.5) * 2.1, color: old ? COLOR.quiet : age < 36e5 ? "#d3222a" : COLOR.quake, soft: true, label: "M " + (e.magnitude ?? "?"), tip: "M " + (e.magnitude ?? "?") + " · " + e.km + " km away · " + when.format(e.time) });
      if (e === (strongest(row) ?? row.last)) lines.push({ points: [e.point, city.center], color: COLOR.city, width: 1.3, dash: true, note: e.km + " km" });
      focus.push(e.point);
    }
    if (!value) focus.push(...circle(city.center, 300, 4).map(([lng, lat]) => ({ lng, lat })));
  }
  if (key === "landslide") {
    const slopes = value ? testField(key, city, value) : null, rain = value ? null : rainField(row, city);
    if (rain) areas.push(...layered(rain.bands, "mm", false, 0.18));
    for (const { id, mm } of row.around ?? []) {
      const c = cities.find((x) => x.id === id);
      if (!c || kmBetween(c.center, city.center) > NEAR_KM) continue; // only what surrounds this city
      dots.push({ point: c.center, r: 2.6 + Math.min(7, Math.sqrt(mm) * 1.1), color: rainColor(mm), soft: mm >= 0.1, label: mm >= 15.6 ? c.name : null, tip: c.name + " · " + mm + " mm in 24 hours" });
    }
    focus.push(...circle(city.center, slopes?.near ? 27 : 280, 4).map(([lng, lat]) => ({ lng, lat })));
    if (slopes?.near) areas.push(...layered(slopes.local, "mm/h", true, 0.2));
    else if (value) areas.push({ ring: circle(city.center, 60 + value * 14), color: COLOR.test, opacity: 0.35, tip: "Test: slopes move " + value + " mm/h" });
  }
  const reached = affected(key, row, city, value, { epicentre, water });
  if (value) for (const g of reached?.groups ?? []) for (const r of g.rows) dots.push({ point: r.point, r: g.inside ? 3.4 : 3, color: r.color, near: !!g.inside, place: true, label: null, large: r.name + "\n" + r.text, tip: r.name + " · " + r.text });
  return { areas, lines, dots, focus, reached };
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
function countryMap(key, row, city, say, enter, epicentre) {
  const svg = s("svg", { viewBox: "0 0 " + W + " " + H, class: "city-map", role: "img", "aria-label": city.name }), layer = s("g");
  svg.append(layer);
  let value = 0, view = null, home = null, frame = 0;
  function fit(points) {
    const lngs = points.map((p) => p.lng), lats = points.map((p) => p.lat), lat = (Math.min(...lats) + Math.max(...lats)) / 2, wide = (Math.max(...lngs) - Math.min(...lngs)) * Math.cos(lat * RAD) * H / W;
    if (key === "cyclone") { // the city is often in a corner, so keep it clear of the buttons
      const k = Math.min(180 / Math.max(2, (Math.max(...lngs) - Math.min(...lngs)) * Math.cos(lat * RAD)), 92 / Math.max(2, Math.max(...lats) - Math.min(...lats)), 40);
      return { lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 - 24 / k / Math.cos(lat * RAD), lat: lat - 6 / k, span: H / k };
    }
    return { lng: (Math.min(...lngs) + Math.max(...lngs)) / 2, lat, span: Math.min(34, Math.max(0.6, Math.max(Math.max(...lats) - Math.min(...lats), wide) * 1.6)) }; // room for the buttons and the sentence
  }
  const p = ({ lng, lat }) => { const k = H / view.span; return [W / 2 + (lng - view.lng) * Math.cos(view.lat * RAD) * k, H / 2 - (lat - view.lat) * k]; };
  const d = (points, close) => points.map((q, i) => (i ? "L" : "M") + p(q).map((v) => v.toFixed(1)).join(" ")).join("") + (close ? "Z" : ""), pairs = (ring) => ring.map(([lng, lat]) => ({ lng, lat }));
  const text = (at, words, cls = "", down = -5) => { const [x, y] = p(at); const flip = x + 8 + words.length * 5.4 > W - 4; return s("text", { x: Math.min(W - 6, Math.max(6, x + (flip ? -7 : 7))).toFixed(1), y: Math.min(H - 6, Math.max(11, y + down)).toFixed(1), class: cls, "text-anchor": flip ? "end" : "start" }, words); };
  function draw() {
    frame = 0;
    const { areas, lines, dots } = shapes(key, row, city, value, { epicentre: epicentre?.() }), close = view.span < 1.9 && areas.some((a) => a.near), land = coast.map((r) => { const ring = []; for (let i = 0; i < r.length; i += 2) ring.push({ lng: r[i] / 100, lat: r[i + 1] / 100 }); return d(ring, true); }).join("");
    layer.replaceChildren(s("rect", { width: W, height: H, class: "sea" }), s("path", { d: land, class: "land", "fill-rule": "evenodd" }),
      ...areas.filter((a) => !!a.near === close || (close && !a.edge)).map((a) => s("path", { d: (a.rings ?? [a.ring]).map((r) => d(pairs(r), true)).join(""), "fill-rule": "evenodd", fill: a.color, "fill-opacity": a.opacity, stroke: a.color, "stroke-opacity": a.thin ? 0.5 : 0.9, "stroke-width": a.thin ? 0.5 : 1.1, ...(a.thin ? { "pointer-events": "none" } : { "data-tip": a.tip ?? "" }) })),
      ...lines.flatMap((l) => [s("path", { d: d(l.points), fill: "none", stroke: l.color, "stroke-width": l.width, "stroke-opacity": l.faint ? 0.45 : 1, "stroke-linejoin": "round", "stroke-dasharray": l.dash ? "4 3" : l.faint ? "2 3" : "none" }),
        l.note && Math.hypot(p(l.points[0])[0] - p(l.points[1])[0], p(l.points[0])[1] - p(l.points[1])[1]) > 42 && text({ lng: l.points[0].lng * 0.55 + l.points[1].lng * 0.45, lat: l.points[0].lat * 0.55 + l.points[1].lat * 0.45 }, l.note, "note", 13), l.ring && text(l.points[18], l.ring, "faint")].filter(Boolean)),
      ...dots.filter((o) => !o.place || !!o.near === close).flatMap((o) => { const [cx, cy] = p(o.point); return [s("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: o.r, fill: o.color, "fill-opacity": o.soft ? 0.62 : 1, stroke: "#fff", "stroke-width": 1, "data-tip": o.tip ?? "" }), o.label && text(o.point, o.label, "", key === "cyclone" ? 14 : -5)].filter(Boolean); }),
      (() => { const [cx, cy] = p(city.center); return s("g", { class: "home", "data-home": "1" }, s("circle", { cx, cy, r: 13, class: "touch", "data-tip": city.name + " · open in 3D" }), s("circle", { cx, cy, r: 7, class: "halo" }), s("circle", { cx, cy, r: 4 })); })(), text(city.center, city.name, "home-name", -7));
  }
  const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };
  function reset() { home = fit(shapes(key, row, city, value, { epicentre: epicentre?.() }).focus); view = { ...home }; draw(); }
  dragging(svg, (x, y) => { const k = view.span / H; view.lng -= x * k / Math.cos(view.lat * RAD); view.lat += y * k; redraw(); });
  svg.addEventListener("pointerover", (e) => say(e.target.dataset?.tip || null));
  svg.addEventListener("pointerleave", () => say(null));
  let pressed = null; // while a finger is down every event belongs to the whole map, so remember where it began
  svg.addEventListener("pointerdown", (e) => { pressed = e.target.closest?.("[data-home]") ? [e.clientX, e.clientY] : null; });
  svg.addEventListener("pointerup", (e) => { if (pressed && Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) < 6) enter(); pressed = null; });
  reset();
  return { node: svg, redraw, zoom(k) { if (k > 1 && view.span <= 0.55) return enter(); view.span = Math.min(40, Math.max(0.5, view.span / k)); if (k > 1) { view.lng += (city.center.lng - view.lng) * 0.45; view.lat += (city.center.lat - view.lat) * 0.45; } draw(); }, reset, update(next) { const flip = !value !== !next; value = next; if (flip) reset(); else redraw(); } };
}

// The ground beside the Musi. Names and places come from public/pehara/places.json.
const quarters = [["Chaderghat", 17.3822, 78.49327], ["Old Malakpet", 17.378, 78.49857], ["Afzalgunj", 17.37363, 78.47708], ["Imlibun", 17.37596, 78.48171], ["Azampura", 17.37631, 78.49052], ["Koti", 17.38504, 78.4839], ["Kacheguda", 17.38944, 78.49821], ["Goshamahal", 17.3826, 78.4691], ["Dabeerpura", 17.36773, 78.48606], ["Akbarbagh", 17.36549, 78.50811]];
let ground;
const loadGround = () => ground ??= fetch("/geo/musi.bin").then((r) => { if (!r.ok) throw Error("No ground data"); return r.arrayBuffer(); }).then(readGrid).catch((error) => { ground = null; throw error; });
const cellOf = (grid, lat, lng) => { const [w0, n0] = grid.lonLat(0), [e0, s0] = grid.lonLat(grid.width * grid.height - 1); return [(lng - w0) / (e0 - w0) * (grid.width - 1), (lat - n0) / (s0 - n0) * (grid.height - 1)]; };
/** Which quarters the water reaches, and how much new ground is under it. */
export function underWater(grid, rise) {
  const cm = Math.round(riverReading(rise).spill * 100), wet = [], deep = [];
  if (cm > 0) for (const [name, lat, lng] of quarters) {
    const [x, y] = cellOf(grid, lat, lng).map(Math.round);
    let all = 0, under = 0, sum = 0;
    for (let j = y - 7; j <= y + 7; j++) for (let i = x - 7; i <= x + 7; i++) if (i >= 0 && j >= 0 && i < grid.width && j < grid.height) { all++; const v = grid.data[3 * (j * grid.width + i) + 2]; if (v > 0 && v <= cm) { under++; sum += cm - v; } }
    if (all && under / all >= 0.15) { wet.push(name); deep.push({ name, point: { lat, lng }, value: sum / under / 100 }); }
  }
  return { area: grid.area(rise), wet, deep: deep.sort((a, b) => b.value - a.value) };
}
const tint = (color, shade) => [1, 3, 5].map((i) => Math.max(0, Math.min(255, parseInt(color.slice(i, i + 2), 16) + shade)));
/** The same for the large map. Calls `ready` once when the ground has arrived. */
let held = null;
export function underWaterAt(rise, ready) {
  if (held) return underWater(held, rise);
  if (rise) loadGround().then((grid) => { if (!held) { held = grid; ready(); } }, () => {});
  return null;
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
      const c = v === 0 ? [36, 128, 190] : new_ ? tint(classOf(DEPTH, Math.max(0.1, (cm - v) / 100)).color, shade * 0.35) : [226 + shade, 233 + shade, 218 + shade];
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
    say(near.far < 16 ? near.name + ((deep) => deep ? " · about " + deep.value.toFixed(1) + " m of water in this test" : rise ? " · stays dry in this test" : " · beside the Musi")(underWater(grid, rise).deep.find((q) => q.name === near.name)) : null);
  });
  canvas.addEventListener("pointerleave", () => say(null));
  return { node: canvas, zoom(k) { if (k > 1 && view.w <= 62) return enter(); view.w = Math.min(500, Math.max(60, view.w / k)); draw(); }, reset() { view = { x: 268, y: 128, w: 330 }; draw(); }, update(next) { rise = next; if (grid) { redraw(); changed(underWater(grid, rise)); } } };
}

/** The colours in use, for the small key on a card. */
export function keyOf(key, row, city, value = 0) {
  if (value) return key === "jal" ? riverReading(value).spill ? DEPTH : [] : { cyclone: WIND, bhu: SHAKING, landslide: SLOPE }[key].filter((c) => key !== "bhu" || c.from < value * 2.2);
  return key === "cyclone" && row.tracks?.some((t) => t.zones.length) ? zones : key === "landslide" ? rainField(row, city)?.bands ?? [] : [];
}
/** The picture of a card: the map, or the model of the hazard. The choice stays for the whole visit. */
export function cityTile(profile, row, city, scene, open, epicentre) {
  const { key, name } = profile, caption = h("span", { class: "map-says" }), stored = () => { try { return sessionStorage.monitorPicture === "model"; } catch { return false; } };
  let value = 0, water = null;
  const legend = h("div", { class: "map-key", "aria-hidden": "true" });
  const plain = () => { const text = effect(key, row, city, value, water); legend.replaceChildren(...keyOf(key, row, city, value).map((c) => h("i", { style: { "--c": c.color }, title: c.name }, String(key === "jal" ? Math.floor(c.from) : c.from)))); caption.textContent = text; caption.classList.toggle("test", value > 0); map?.node.setAttribute("aria-label", city.name + ". " + text); };
  const say = (tip) => { if (tip) caption.textContent = tip; else plain(); };
  const local = key === "jal", drawable = !local || city.id === "hyderabad";
  let map = null;
  const box = h("div", { class: "scene city-tile", "data-picture": "map" });
  const choose = (model) => { box.dataset.picture = model || !drawable ? "model" : "map"; try { sessionStorage.monitorPicture = model ? "model" : "map"; } catch { /* Private windows keep nothing. */ } };
  map = !drawable ? null : local ? riverMap(city, say, (next) => { water = next; plain(); }, () => open(true)) : countryMap(key, row, city, say, () => open(true), epicentre);
  const picture = h("div", { class: "picture" }, map?.node, scene.canvas, map && legend, caption, map && h("div", { class: "map-tools" }, tool("Zoom in", "+", () => map.zoom(1.5)), tool("Zoom out", "−", () => map.zoom(1 / 1.5)), tool("Show all", "⤢", () => map.reset())));
  const mapButton = tool(name + " map", "Map", () => choose(false)), modelButton = tool(name + " in 3D", "3D", () => choose(true)), more = h("button", { type: "button", class: "open-map", onclick: () => open(false) }, "Large map");
  more.dataset.focus = key;
  picture.append(...[map && h("div", { class: "pick" }, mapButton, modelButton), more].filter(Boolean));
  box.append(picture);
  choose(stored());
  plain();
  void loadCityGround(city).then((there) => { if (there && box.isConnected) { map?.redraw?.(); plain(); } });
  return { node: box, update(next) { value = next; map?.update(next); plain(); } };
}
