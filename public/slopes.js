// Landslides in Hyderabad: how wet the ground is, how much rain comes, and which slopes with houses give way first.
// Three things are measured or mapped: the wetness and the rain (NASA, NOAA) and the steepness (our height map). What
// follows from them is our own estimate and always says so.
import { contour } from "./contours.js";
import { h, s } from "./dom.js";

const DAY = 864e5, OLD = 9 * DAY;
/** The ground on the day of the Bandlaguda collapse, 13 October 2020, from the same NASA series. */
export const WORST = { wet: 0.97, mm: 66, at: Date.UTC(2020, 9, 13) };
/** Rain in a day, in mm: "heavy" of the India Meteorological Department, and the amount that is enough on ground this full.
 *  From 2015 to 2026 that happened on 14 days. One of them was 13 October 2020. */
export const HEAVY = 64.5, SOAKED = 0.8, ENOUGH = 35, FULL = 0.85, MODERATE = 15.6;
const HOLDS = 50; // mm of rain that fill most of the room that is left, fitted to the days with rain in the NASA series
const RAD = Math.PI / 180, FRICTION = Math.tan(28 * RAD), LIFT = 0.516; // loose weathered granite; the share of its weight that water takes away

/** How wet the ground is after `mm` of rain in a day. */
export const afterRain = (wet, mm) => wet + (1 - wet) * (1 - Math.exp(-Math.max(0, mm) / HOLDS));
/** Loose ground steeper than this many degrees slides when it is this wet: about 28 dry and 14 when it is full. */
export const limitAngle = (wet) => Math.atan(FRICTION * (1 - LIFT * wet)) / RAD;
/** The newest day of the series. Null without one. `week` is the rain of the last seven days that are measured. */
export function soilNow(soil, now = Date.now()) {
  const last = soil?.days?.at(-1);
  if (!last) return null;
  return { wet: last.wet, at: last.at, old: now - last.at > OLD, week: Math.round(soil.days.slice(-7).reduce((sum, d) => sum + d.mm, 0) * 10) / 10 };
}
/** 0 calm, 1 watch, 2 danger. `wet` is null when nobody knows it: then only the rain counts. */
export const slopeLevel = (wet, mm) => mm >= HEAVY || (wet !== null && wet >= SOAKED && mm >= ENOUGH) ? 2 : mm >= MODERATE || (wet !== null && wet >= FULL) ? 1 : 0;
/** The slopes in one number and one sentence. `mm` is the rain of the next 24 hours, null without a forecast. Null without a reading. */
export function slopeState(soil, mm, now = Date.now()) {
  const ground = soilNow(soil, now);
  if (!ground) return null;
  const wet = ground.old ? null : ground.wet, level = wet === null && mm === null ? null : slopeLevel(wet, mm ?? 0);
  const text = level === 2 ? (wet >= SOAKED ? "Heavy rain on soaked ground" : "Heavy rain is coming") : level === 1 ? (wet >= FULL ? "Ground is soaked, little more rain is needed" : "Rain is coming, slopes get heavier")
    : wet === null ? "No fresh reading of the ground" : wet < 0.45 ? "Ground is dry, slopes hold" : "Ground is damp, slopes hold";
  return { value: Math.round(ground.wet * 100) + "% wet", text, level, ground, mm };
}
/** The places whose ground can slide when it is this wet, the steepest first. */
export const loose = (slopes, wet) => { const limit = limitAngle(wet); return slopes.places.filter((p) => p.deg >= limit); };
/** Steep ground of one place as polygons: everything of at least `deg` degrees. */
const made = new Map();
export function steepGround(place, deg) {
  const key = place.name + deg.toFixed(1);
  if (!made.has(key)) { if (made.size > 400) made.clear(); const g = place.ground; made.set(key, contour({ ...g, at: g.at.map((v) => v / 2) }, deg).filter(([ring]) => ring.length > 14)); }
  return made.get(key);
}

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), KM = 111.2;
const away = (a, b) => Math.hypot((a.lng - b.lng) * Math.cos(a.lat * RAD), a.lat - b.lat) * KM;
/** What to do about it, in the shape of do-now.js. `wet` and `mm` as above. Without a danger nobody is moved. */
export function slopePlan({ level, wet, mm, slopes, test = false, done = new Map(), reports = [] }) {
  if (!slopes) return { level: null, steps: [], confirmed: 0 };
  const near = reports.map((r) => ({ who: r.who, ...slopes.places.map((p) => ({ p, km: away(r.point, p) })).sort((a, b) => a.km - b.km)[0] })).filter((r) => r.km <= 1), confirmed = new Set(near.map((r) => r.who)).size;
  if (!level) return { level, steps: [], confirmed };
  const calls = (p) => new Set(near.filter((r) => r.p === p).map((r) => r.who)).size, after = afterRain(wet ?? 0.5, mm), first = loose(slopes, after), steps = [];
  const add = (step) => steps.push({ done: done.get(step.id) ?? null, wet: false, calls: 0, ...step });
  // Bachupally in 2024 and two more collapses in the NASA list were at building sites.
  add({ id: "slope:stop", kind: "stop", order: -2, title: "Stop all digging on slopes", short: "All digging and building on slopes", why: "Seven people died under the wall of a building site in Bachupally in 2024.", note: "7 died at a building site in Bachupally in 2024", points: slopes.places.slice(0, 3).map(({ lat, lng }) => ({ lat, lng })) });
  slopes.places.forEach((p, i) => {
    const n = calls(p), slides = first.includes(p), at = [{ lat: p.lat, lng: p.lng }], order = i - Math.min(3, n) * 2, facts = Math.round(p.deg) + "° slope, " + p.houses.toLocaleString("en-IN") + " buildings beside it";
    if (level === 2 && slides) add({ id: "slope:move-" + slug(p.name), kind: "clear", order, title: "Move families below the slope in " + p.name, short: p.name, why: "Take them to " + p.hall.name + ", " + p.hall.km + " km away on flat ground.", note: "To " + p.hall.name, km: p.hall.km, facts, wet: true, calls: n, points: at });
    else if (slides || i < (level === 2 ? 6 : 4)) add({ id: "slope:check-" + slug(p.name), kind: "check", order: 20 + order, title: "Check walls and drains in " + p.name, short: p.name, why: facts + ".", note: facts, calls: n, points: at });
  });
  steps.sort((a, b) => !!a.done - !!b.done || a.order - b.order);
  return { level, test, steps, confirmed, after };
}
/** Whether people beside the slopes say the same. */
export function slopesChecked({ level, confirmed }) {
  const reports = confirmed + (confirmed === 1 ? " report" : " reports") + " from beside these slopes";
  if (!level) return confirmed ? reports + ", but the ground is not wet. Look at " + (confirmed === 1 ? "it" : "them") + " first." : "";
  return confirmed > 1 ? reports + " confirm this." : confirmed === 1 ? reports + ". A second one would confirm it." : "Nobody has reported a moving slope yet.";
}

// ---------- Pictures ----------
const dayOf = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }), fullDay = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const soilDay = (t) => dayOf.format(t);
/** The wetness of the last weeks against the day of the collapse. */
export function wetChart({ days }) {
  const W = 430, H = 150, left = 38, right = 14, top = 14, floor = H - 24, from = days[0].at, to = Math.max(days.at(-1).at, from + DAY), last = days.at(-1);
  const x = (t) => left + (t - from) / (to - from) * (W - left - right), y = (v) => floor - v * (floor - top);
  const line = days.map((d, i) => (i ? "L" : "M") + x(d.at).toFixed(1) + " " + y(d.wet).toFixed(1)).join(""), marks = days.filter((_, i) => (days.length - 1 - i) % 14 === 0);
  return s("svg", { viewBox: "0 0 " + W + " " + H, class: "trace height-chart", role: "img", "aria-label": "How wet the ground is, now " + Math.round(last.wet * 100) + " percent. On 13 October 2020 it was 97 percent." },
    ...[0, 0.5, 1].flatMap((v) => [s("line", { class: "guide", x1: left, x2: W - right, y1: y(v), y2: y(v) }), s("text", { x: left - 8, y: y(v) + 4, "text-anchor": "end" }, v * 100 + "%")]),
    s("line", { class: "flood-mark", x1: left, x2: W - right, y1: y(WORST.wet), y2: y(WORST.wet) }), s("text", { class: "flood-word", x: W - right, y: y(WORST.wet) + 15, "text-anchor": "end" }, "Bandlaguda collapse, 13 Oct 2020, 97%"),
    ...marks.map((d) => s("text", { x: x(d.at), y: H - 5, "text-anchor": d === last ? "end" : "middle" }, dayOf.format(d.at))),
    s("path", { class: "stroke", d: line }), s("circle", { cx: x(last.at), cy: y(last.wet), r: 5 }));
}
/** The bare line for the closed row. */
export function wetLine({ days }) {
  const W = 390, H = 76, n = days.length - 1 || 1, p = (d, i) => (i / n * (W - 8) + 4).toFixed(1) + " " + (H - 4 - d.wet * (H - 10)).toFixed(1), d = days.map((v, i) => (i ? "L" : "M") + p(v, i)).join("");
  return s("svg", { viewBox: "0 0 " + W + " " + H, class: "trace", preserveAspectRatio: "none", "aria-hidden": "true" }, s("path", { opacity: 0.11, d: d + "L" + (W - 4) + " " + (H - 4) + "L4 " + (H - 4) + "Z" }), s("path", { class: "stroke", d }));
}
const tile = (name, mm, note) => h("div", { class: "lake l" + (mm >= HEAVY ? 2 : mm >= MODERATE ? 1 : 0) }, h("span", {}, name), h("b", {}, mm === null ? "—" : mm + " mm"), h("i", { style: { "--part": Math.min(100, (mm ?? 0) / HEAVY * 100) + "%" } }), h("small", {}, note));
/** The two amounts of rain beside each other, against a day of heavy rain. */
export const rainTiles = (ground, mm) => h("div", { class: "lakes" }, tile("Rain, last 7 days", ground.week, "Measured until " + dayOf.format(ground.at) + ", NASA"), tile("Rain, next 24 hours", mm, mm === null ? "No forecast right now" : "Forecast. Heavy rain is 65 mm"));
/** The steepest places with houses, and what happened before. `go(point)` flies there. */
export function slopeLists(slopes, go, wet) {
  const limit = limitAngle(wet), row = (p, i) => h("li", {}, h("button", { type: "button", onclick: () => go(p) }, h("i", { "aria-hidden": "true" }, String(i + 1)), h("span", {}, h("strong", {}, p.name), h("small", {}, p.houses.toLocaleString("en-IN") + " buildings beside it")), h("b", {}, Math.round(p.deg) + "°")));
  return [h("section", { class: "slope-list" }, h("h3", {}, "Steepest ground with houses"), h("ol", {}, slopes.places.slice(0, 5).map(row)),
    h("small", {}, "At this wetness, ground steeper than " + Math.round(limit) + "° can slide. Our estimate, from our height map.")),
  h("section", { class: "slope-past" }, h("h3", {}, "It happened here before"), h("ul", {}, [...slopes.past].sort((a, b) => b.at.localeCompare(a.at)).map((p) => h("li", {}, h("button", { type: "button", onclick: () => go(p) }, h("span", {}, h("strong", {}, p.name + ", " + fullDay.format(Date.parse(p.at))), h("small", {}, p.what + " in the rain")), h("b", {}, p.dead + " dead"))))))];
}
