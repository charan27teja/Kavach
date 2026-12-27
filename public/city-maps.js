// How one city is affected, for the monitoring map: the storm track as weather offices draw it, earthquakes around the city,
// rain across the country and, for Hyderabad, the ground beside the Musi.
import { coast } from "./coast.js";
import { cities } from "./command-cities.js";
import { kmBetween } from "./crew-plan.js";
import { readGrid, riverReading } from "./musi-grid.js";
import { plainWords } from "./plain-words.js";
import { riverHeight } from "./river-height.js";
import { bands, between, cityGrid, classOf, DEPTH, distance, hardest, RAIN, sample, SHAKING, stormWind, strength, shaking, lines as thinLines, valueAt, WIND } from "./contours.js";
import { afterRain, limitAngle, loose, slopeLevel, soilNow, steepGround } from "./slopes.js";

const NEAR_KM = 600, RAD = Math.PI / 180, DAY = 864e5;
const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", hour12: true, timeZone: "Asia/Kolkata" });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const monthOf = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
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
let mesh = null, hills = null, asked = null;
export const useGround = (next) => { mesh = next; made.clear(); };
/** The steep places with houses, see geo/slopes.json. Null until they are loaded, and for every other city. */
export const useSlopes = (next) => { hills = next; };
export const slopesOf = (city) => city.id === "hyderabad" ? hills : null;
/** How wet the ground of today would be after `mm` of rain. Without a reading it is taken as half full. */
export const wetAfter = (row, mm) => { const ground = soilNow(row.soil); return afterRain(ground && !ground.old ? ground.wet : 0.5, mm); };
export const loadCityGround = (city) => city.id !== "hyderabad" ? Promise.resolve(false) : asked ??= Promise.all(["ground-hyderabad", "slopes"].map((name) => fetch("/geo/" + name + ".json").then((r) => { if (!r.ok) throw Error("No ground data"); return r.json(); }))).then(([ground, slopes]) => { useGround(ground); useSlopes(slopes); return true; }).catch(() => { asked = null; return false; });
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
  if (value) { const near = slopesOf(city), n = near && loose(near, wetAfter(row, value)).length; return "Test: " + value + " mm of rain in a day" + (near ? ", " + (n ? n + (n === 1 ? " slope" : " slopes") + " can slide" : "slopes hold") : ""); }
  return !Number.isFinite(row.amount) ? "No rain forecast" : name + ": " + row.amount + " mm of rain in 24 hours";
}

const steps = ["Normal", "Watch", "Danger"];
/** The colour of a card. Forecast classes of rain and wind, and storms that are active now. Never the test slider. */
export function risk(key, row, city, ahead) {
  const height = key === "jal" ? riverHeight(row.musi) : null; // measured heights count even when the model does not answer
  if (height?.level) return { text: steps[height.level], level: height.level };
  if (row.feed.status === "loading") return { text: "Loading", level: null };
  if (row.value === "—" || !["fresh", "cached"].includes(row.feed.status)) return { text: "No data", level: null };
  if (key === "bhu") {
    const words = plainWords("bhu", row);
    return !words || !row.events?.length ? { text: "Quiet", level: 0 } : words.level === 2 ? { text: "Strong quake", level: 2 } : { text: "Small quake", level: 0 };
  }
  let level = (key === "cyclone" ? ahead.wind?.level : key === "landslide" ? ahead.rain?.level : plainWords(key, row)?.level) ?? 0;
  if (key === "landslide") { const ground = soilNow(row.soil); if (ground && !ground.old) level = Math.max(level, slopeLevel(ground.wet, row.amount ?? 0)); }
  if (key === "cyclone") for (const t of row.tracks ?? []) level = Math.max(level, zoneAt(t, city.center) ? 2 : closest(t, city.center).km <= 500 ? 1 : 0);
  return { text: steps[level], level };
}
/** The whole city in one word and one sentence. Earthquakes are left out of the outlook, because nobody can forecast them. */
export function overall(feeds, city, ahead) {
  const all = ["jal", "cyclone", "landslide", "bhu"].map((key) => risk(key, feeds[key], city, ahead)), known = all.filter((r) => r.level !== null), level = known.length ? Math.max(...known.map((r) => r.level)) : null;
  return { level, text: level === null ? "No data" : steps[level], detail: level === null ? "Waiting for the public feeds" : level === 0 ? (known.length < all.length ? "Part of the data is missing" : "Nothing is expected to come near its limit") : riverHeight(feeds.jal.musi)?.level === level ? riverHeight(feeds.jal.musi).text : ahead.summary };
}

// ---------- Which places it reaches ----------
const epicentreOf = (city, point) => point ?? { lng: city.center.lng + 0.045, lat: city.center.lat + 0.03 };
const box = (points, more) => ({ west: Math.min(...points.map((p) => p.lng)) - more, east: Math.max(...points.map((p) => p.lng)) + more, south: Math.min(...points.map((p) => p.lat)) - more, north: Math.max(...points.map((p) => p.lat)) + more });
/** What a test does everywhere: over the region, and in every square kilometre of a city whose ground is known. */
function testField(key, city, value, point) {
  const centre = key === "bhu" ? epicentreOf(city, point) : null, ground = groundOf(city);
  return once([key, city.id, value, centre?.lng, centre?.lat].join(), () => {
    const storm = key === "cyclone" ? testStorm(city, value, 0) : null, reach = storm ? stormWind(storm.fine) : centre ? shaking(centre, city.center, value) : () => value, scale = { cyclone: WIND, bhu: SHAKING }[key];
    const wide = storm ? sample(box(storm.fine, 5), 116, 82, reach) : centre ? sample(box([centre], 1.6), 60, 60, reach) : null, near = ground && cityGrid(key, ground, reach);
    return { scale, reach, near, wide: wide ? bands(wide, scale) : [], thin: wide ? thinLines(wide, scale, storm ? [75, 103, 140, 170, 200] : [25, 60, 135]) : [],
      close: storm ? thinLines(sample(box([city.center], 1.7), 56, 56, reach), scale, [...new Set([...WIND.map((c) => c.from), ...Array.from({ length: 9 }, (_, i) => (Math.ceil(value / 5) + 1 - i) * 5)])].filter((v) => v >= WIND[0].from)) : [] };
  });
}
const zones = [60, 90, 120].map((from) => ({ from, name: "Winds of " + from + " km/h", color: COLOR.zone[from] }));
/** Rain between the cities whose forecast we have, for the country around this one. */
function rainField(row, city) {
  const points = (row.around ?? []).flatMap(({ id, mm }) => { const c = cities.find((x) => x.id === id); return c && Number.isFinite(mm) && kmBetween(c.center, city.center) <= NEAR_KM + 300 ? [{ ...c.center, value: mm }] : []; });
  if (points.length < 3 || Math.max(...points.map((p) => p.value)) < RAIN[0].from) return null;
  return once("rain" + city.id + JSON.stringify(points.map((p) => p.value)), () => ({ bands: bands(sample(box([city.center], 6), 90, 90, between(points)), RAIN) }));
}
const shown = { cyclone: (v) => Math.round(v) + " km/h", bhu: (v) => Math.round(v) + " mg", rain: (v) => v + " mm", jal: (v) => v.toFixed(1) + " m" };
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
  if (key === "landslide" && (value || slopesOf(city))) return null; // the numbers on the map and the list beside it say it already
  if (value) {
    const field = testField(key, city, value, epicentre), groups = [];
    // One town for each stretch of the way, so that the list runs from the sea to the city.
    if (key === "cyclone") groups.push({ title: "On the way to " + city.name, rows: [[330, 450], [240, 330], [170, 240], [110, 170], [40, 110]].flatMap(([from, to]) => hardest(way.filter(near(from, to)).map((p) => ({ ...p, value: field.reach(p.point) })), field.scale, { most: 1 })) });
    if (field.near) groups.push(inCity(field.near, field.scale));
    return out(field.scale, shown[key], groups, { cyclone: "Estimated. High ground catches more wind.", bhu: "Estimated. Low ground by the rivers shakes more." }[key]);
  }
  if (key === "cyclone" && row.tracks?.length) {
    const reach = (point) => Math.max(...row.tracks.map((t) => zoneAt(t, point)));
    return out(zones, (v) => v + "+ km/h", [{ title: "Near " + city.name, rows: hardest([{ name: city.name, point: city.center }, ...way.filter(near(1, 420))].map((p) => ({ ...p, value: reach(p.point) })), zones, { apart: 45, most: 6 }) }], "Wind zones published by GDACS.");
  }
  if (key === "landslide") return out(RAIN, shown.rain, [{ title: "Around " + city.name, rows: hardest((row.around ?? []).flatMap(({ id, mm }) => { const c = cities.find((x) => x.id === id); return c && kmBetween(c.center, city.center) <= 420 ? [{ name: c.name, point: c.center, value: mm }] : []; }), RAIN, { most: 6 }) }], "Rain forecast for 24 hours. Between the cities it is estimated.");
  return null;
}

// ---------- Shapes ----------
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
  const steep = key === "landslide" ? slopesOf(city) : null;
  if (steep) {
    // All steep ground beside houses as a quiet line, and in red what can slide after this much rain.
    const mm = value || (row.amount ?? 0), wet = wetAfter(row, mm), limit = limitAngle(wet), red = value || slopeLevel(soilNow(row.soil)?.wet ?? null, mm) ? loose(steep, wet) : [];
    for (const p of steep.places) for (const rings of steepGround(p, 12)) areas.push({ rings, color: "#ffd45e", opacity: 0.16, near: true, hold: true, edge: " " });
    for (const p of red) for (const rings of steepGround(p, Math.max(12.5, limit - 1.5))) areas.push({ rings, color: "#d3222a", opacity: 0.42, near: true, hold: true, edge: " " });
    for (const p of steep.past) dots.push({ point: p, r: 5, near: true, color: "#6b1f3a", large: p.name + "\n" + monthOf.format(Date.parse(p.at)), tip: p.name + " · " + p.what });
    focus.splice(0, 1, ...steep.places.slice(0, 9));
  } else if (key === "landslide") {
    const rain = value ? null : rainField(row, city);
    if (rain) areas.push(...layered(rain.bands, "mm", false, 0.18));
    for (const { id, mm } of row.around ?? []) {
      const c = cities.find((x) => x.id === id);
      if (!c || kmBetween(c.center, city.center) > NEAR_KM) continue; // only what surrounds this city
      dots.push({ point: c.center, r: 2.6 + Math.min(7, Math.sqrt(mm) * 1.1), color: rainColor(mm), soft: mm >= 0.1, label: mm >= 15.6 ? c.name : null, tip: c.name + " · " + mm + " mm in 24 hours" });
    }
    focus.push(...circle(city.center, 280, 4).map(([lng, lat]) => ({ lng, lat })));
    if (value) areas.push({ ring: circle(city.center, 30 + value * 0.6), color: COLOR.test, opacity: 0.3, tip: "Test: " + value + " mm of rain in a day" });
  }
  const reached = affected(key, row, city, value, { epicentre, water });
  if (value) for (const g of reached?.groups ?? []) for (const r of g.rows) dots.push({ point: r.point, r: g.inside ? 3.4 : 3, color: r.color, near: !!g.inside, place: true, label: null, large: r.name + "\n" + r.text, tip: r.name + " · " + r.text });
  return { areas, lines, dots, focus, reached };
}

// ---------- Water over the ground ----------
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
/** The same at once. Calls `ready` once when the ground has arrived. */
let held = null;
export function underWaterAt(rise, ready) {
  if (held) return underWater(held, rise);
  if (rise) loadGround().then((grid) => { if (!held) { held = grid; ready(); } }, () => {});
  return null;
}
