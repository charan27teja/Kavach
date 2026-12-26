// The next 24 hours: the highest point each reading is expected to reach, when, and how far that is from its limit.
// All of it comes from the public forecast. The limits are India Meteorological Department classes, see plain-words.js.
import { h, mount, s } from "./dom.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { plainWords } from "./plain-words.js";

export const RAIN_LIMIT = 64.5, WIND_LIMIT = 62;
const ist = (options) => new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "Asia/Kolkata" });
const hourOf = ist({ hour: "numeric", minute: "2-digit", hour12: true }), dayOf = ist({ day: "numeric", month: "numeric" }), weekday = ist({ weekday: "long" });
/** "at 4:30 pm", or "tomorrow at 9:30 am" once the date has changed in India. */
export const whenText = (t, now = Date.now()) => (dayOf.format(t) === dayOf.format(now) ? "at " : "tomorrow at ") + hourOf.format(t).toLowerCase().replace(/\s+/g, " ");
const round = (v) => v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
function peak(values, times, better = (a, b) => a > b) {
  let at = -1;
  values?.forEach((v, i) => { if (Number.isFinite(v) && (at < 0 || better(v, values[at]))) at = i; });
  return at < 0 ? null : { value: values[at], at: times[at] };
}

/** Null parts mean the source did not send them. They are never replaced by a calm value. */
export function outlook(feeds, now = Date.now()) {
  const a = feeds.ahead, usable = ["fresh", "cached"].includes(a?.feed?.status) && a.times?.length;
  const whole = (list) => usable && list?.length === a.times.length && list.every(Number.isFinite);
  const out = { rain: null, wind: null, temperature: null, river: null };
  if (whole(a?.rain)) {
    let sum = 0;
    const total = a.rain.map((mm) => Math.round((sum += mm) * 10) / 10), most = peak(a.rain, a.times), words = plainWords("landslide", { feed: a.feed, amount: total.at(-1) });
    out.rain = { value: total.at(-1), line: total, times: a.times, limit: RAIN_LIMIT, unit: "mm", level: words.level, words: words.text, chance: peak(a.chance, a.times)?.value ?? null,
      detail: most.value >= 0.1 ? "Heaviest " + whenText(most.at, now) + ", " + round(most.value) + " mm in " + (a.step > 1 ? a.step + " hours" : "an hour") : null };
  }
  if (whole(a?.wind)) {
    const top = peak(a.wind, a.times), gust = peak(a.gusts, a.times), words = plainWords("cyclone", { feed: a.feed, amount: top.value, values: [] });
    out.wind = { value: top.value, at: top.at, line: a.wind, times: a.times, limit: WIND_LIMIT, unit: "km/h", level: words.level, words: words.text, detail: gust && "Gusts up to " + round(gust.value) + " km/h " + whenText(gust.at, now) };
  }
  if (whole(a?.temperature)) {
    const top = peak(a.temperature, a.times), low = peak(a.temperature, a.times, (x, y) => x < y);
    out.temperature = { value: top.value, at: top.at, low: low.value, lowAt: low.at, line: a.temperature, times: a.times, unit: "°C", level: 0, detail: "Coolest " + round(low.value) + " °C " + whenText(low.at, now) };
  }
  const flow = feeds.jal, words = plainWords("jal", flow), next = flow?.values?.[8];
  if (words && Number.isFinite(next)) out.river = { value: next, line: flow.values.slice(7), times: flow.times.slice(7), unit: "m³/s", level: words.level, words: words.text, detail: Number.isFinite(flow.values[9]) ? weekday.format(flow.times[9]) + ": " + flow.values[9] + " m³/s" : null };
  const parts = [out.rain, out.wind, out.river], missing = parts.some((p) => !p), high = parts.filter((p) => p?.level === 2), mid = parts.filter((p) => p?.level === 1);
  const name = (p) => p === out.river ? "river " + p.words.split(" · ").at(-1) : p === out.wind ? p.words.toLowerCase() + " " + whenText(p.at, now) : p.words.toLowerCase().replace(" expected", "");
  out.level = high.length ? 2 : mid.length ? 1 : 0;
  out.summary = parts.every((p) => !p) ? "No forecast right now" : out.level === 2 ? "Danger possible: " + high.map(name).join(", ") : out.level === 1 ? "Keep an eye on: " + mid.map(name).join(", ")
    : missing ? "Calm so far. Part of the forecast is missing" : "Calm. Nothing is expected to come near its limit";
  return out;
}
/** One line for a card. */
export function outlookLine(key, view, now = Date.now()) {
  if (key === "cyclone") return view.wind && "Next 24 h: up to " + round(view.wind.value) + " km/h " + whenText(view.wind.at, now);
  if (key === "landslide") return view.rain && "Next 24 h: " + (view.rain.detail ?? (view.rain.chance === null ? "dry" : "highest chance of rain " + view.rain.chance + "%"));
  if (key === "jal") return view.river && "Tomorrow: " + view.river.value + " m³/s" + (view.rain ? " · " + view.rain.value + " mm rain" : "");
  return null;
}

/** The expected course with its highest point. With a limit, the picture is drawn to the limit, so the distance is honest. */
function course(part) {
  const W = 260, H = 62, floor = H - 4, top = 9, low = part.unit === "°C" ? Math.min(...part.line) : 0, high = Math.max(part.limit ?? 0, ...part.line), room = high - low || 1;
  const pad = part.limit ? 1.08 : 1.15, x = (i) => 3 + i / (part.line.length - 1) * (W - 12), y = (v) => floor - (v - low) / (room * pad) * (floor - top);
  const d = part.line.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join(" "), most = Math.max(...part.line), best = part.unit === "mm" ? part.line.lastIndexOf(most) : part.line.indexOf(most); // rain is a running total
  return s("svg", { viewBox: "0 0 " + W + " " + H, class: "course", "aria-hidden": "true" },
    part.limit && s("line", { class: "limit", x1: 0, x2: W, y1: y(part.limit), y2: y(part.limit) }), part.limit && s("text", { x: W, y: y(part.limit) + 12, "text-anchor": "end" }, "Limit " + part.limit + " " + part.unit),
    s("path", { class: "area", d: d + "L" + x(part.line.length - 1) + " " + floor + "L3 " + floor + "Z" }), s("path", { class: "run", d }), s("circle", { cx: x(best), cy: y(part.line[best]), r: 4 }));
}
function tile(key, name, part, headline, words) {
  if (!part) return h("section", { class: "ahead" }, h("h3", {}, hazardSign(key, 17), name), h("p", {}, "No forecast right now"));
  return h("section", { class: "ahead l" + part.level, style: { "--ink": signs[key].hue } }, h("h3", {}, hazardSign(key, 17), name), h("strong", {}, headline), words && h("b", { class: "in-words l" + part.level }, words), course(part),
    h("small", { class: "axis" }, h("span", {}, part.line.length > 3 ? "Now" : "Today"), h("span", {}, part.line.length > 3 ? "In 24 hours" : "In 2 days")), part.detail && h("small", {}, part.detail));
}
export function outlookSection() {
  const node = h("section", { class: "outlook", "aria-label": "Forecast for the next 24 hours" });
  return { node, update(feeds, cityName) {
    const now = Date.now(), view = outlook(feeds, now), { rain, wind, temperature, river } = view;
    mount(node, cityName + dayOf.format(now) + feeds.ahead?.source + JSON.stringify(view), () => [
      h("div", { class: "title" }, h("h2", {}, "Next 24 hours · " + cityName), h("b", { class: "in-words l" + view.level }, view.summary)),
      h("div", { class: "aheads" },
        tile("landslide", "Rain", rain, rain && rain.value + " mm in total", rain && rain.words + (rain.chance === null ? "" : " · " + rain.chance + "% chance")),
        tile("cyclone", "Wind", wind, wind && "Up to " + round(wind.value) + " km/h " + whenText(wind.at, now), wind?.words),
        tile("jal", "River", river, river && river.value + " m³/s tomorrow", river?.words),
        tile("all", "Temperature", temperature, temperature && "Up to " + round(temperature.value) + " °C " + whenText(temperature.at, now))),
      h("small", {}, "Forecast by " + (feeds.ahead?.source ?? "Open-Meteo") + " and GloFAS. A forecast can be wrong.")]);
  } };
}
