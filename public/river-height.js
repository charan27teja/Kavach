// The measured height of the Musi in words and pictures: the gauge below the city and the two lakes above it.
// Nothing here is a forecast. What is too old is said to be old, and what is missing is never called calm.
import { h, s } from "./dom.js";

const HOUR = 3600_000, DAY = 24 * HOUR, FOOT = 0.3048;
/** The highest reading of the gauge in the flood of 27 September 2025, when the bus station was under water. */
export const FLOOD_2025 = 5.29;
const NEAR = 4.5, OLD = 36 * HOUR, OLD_LAKES = 8 * DAY, LITTLE_ROOM = 0.3, STRONG_INFLOW = 0.5;
const round = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;

/** The reading nearest to a moment, at most `within` away from it. */
const near = (list, at, within) => list.reduce((best, r) => Math.abs(r.at - at) <= within && (!best || Math.abs(r.at - at) < Math.abs(best.at - at)) ? r : best, null);
/** Null without a gauge. `level` is 0 calm, 1 watch, 2 danger, and null when the reading is too old to say. */
export function gaugeNow(river, now = Date.now()) {
  const list = river?.gauge, last = list?.at(-1);
  if (!last) return null;
  const day = near(list, last.at - DAY, 7 * HOUR), short = near(list, last.at - 6 * HOUR, 2 * HOUR), rise = day ? round(last.m - day.m, 2) : null, fast = short ? last.m - short.m : 0, old = now - last.at > OLD;
  const level = old ? null : last.m >= NEAR || (rise ?? 0) >= 1 || fast >= 0.5 ? 2 : (rise ?? 0) >= 0.3 || fast >= 0.2 ? 1 : 0;
  const trend = rise === null ? "" : rise >= 1 || fast >= 0.5 ? "rising fast" : rise >= 0.1 ? "rising" : rise <= -0.1 ? "falling" : "steady";
  return { m: last.m, at: last.at, rise, level, trend, old };
}
/** Each lake with the room it has left before water must be let out. Null without a report. */
export function lakesNow(river, now = Date.now()) {
  const day = river?.lakes;
  if (!day?.list?.length) return null;
  const old = now - day.day > OLD_LAKES;
  return { day: day.day, old, list: day.list.map((l) => {
    const room = Math.max(0, (l.fullFt - l.levelFt) * FOOT), level = old ? null : l.inflowTmc >= STRONG_INFLOW && room <= 1 ? 2 : room <= LITTLE_ROOM ? 1 : 0;
    return { name: l.name, room: round(room, room < 1 ? 2 : 1), part: Math.max(0, Math.min(1, l.tmc / l.fullTmc)), inflow: l.inflowTmc, level };
  }) };
}
/** The river in one number and one sentence, the most serious thing first. Null when nothing is measured. */
export function riverHeight(river, now = Date.now()) {
  const gauge = gaugeNow(river, now), lakes = lakesNow(river, now);
  if (!gauge && !lakes) return null;
  const open = lakes?.list.find((l) => l.level === 2), full = lakes?.list.find((l) => l.level === 1), levels = [gauge?.level, ...(lakes?.list.map((l) => l.level) ?? [])].filter((v) => v !== null && v !== undefined);
  const text = open ? open.name + " is full and filling fast" : gauge?.level === 2 ? "The Musi is " + (gauge.trend === "rising fast" ? "rising fast" : "as high as in a flood") : full ? full.name + " is nearly full" : gauge?.level === 1 ? "The Musi is rising"
    : gauge && !gauge.old ? "Musi " + (gauge.trend || "measured") + (lakes && !lakes.old ? ", both lakes have room" : "") : "No fresh reading of the river";
  return { value: gauge ? gauge.m.toFixed(2) + " m" : null, text, level: levels.length ? Math.max(...levels) : null, gauge, lakes };
}

const format = (options) => new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "Asia/Kolkata" });
const dayOf = format({ day: "numeric", month: "short" }), hourOf = format({ hour: "numeric", minute: "2-digit", hour12: true });
export const when = (t) => dayOf.format(t) + ", " + hourOf.format(t).replace(":00", "").toLowerCase();
/** The last seven days of the gauge against the flood of 2025. */
export function heightChart(river) {
  const list = river.gauge, W = 430, H = 150, left = 34, right = 14, top = 14, floor = H - 24, from = list[0].at, to = Math.max(list.at(-1).at, from + DAY), most = Math.max(6, Math.ceil(Math.max(...list.map((r) => r.m)) + 0.5));
  const x = (t) => left + (t - from) / (to - from) * (W - left - right), y = (m) => floor - m / most * (floor - top), last = list.at(-1), days = [];
  for (let t = Math.ceil((from + 5.5 * HOUR) / DAY) * DAY - 5.5 * HOUR; t <= to; t += DAY) days.push(t);
  const line = list.map((r, i) => (i && r.at - list[i - 1].at < 30 * HOUR ? "L" : "M") + x(r.at).toFixed(1) + " " + y(r.m).toFixed(1)).join("");
  return s("svg", { viewBox: "0 0 " + W + " " + H, class: "trace height-chart", role: "img", "aria-label": "Height of the Musi over seven days, now " + last.m.toFixed(2) + " m. In the flood of 2025 it was " + FLOOD_2025 + " m." },
    ...[0, 2, 4, 6].filter((m) => m <= most).flatMap((m) => [s("line", { class: "guide", x1: left, x2: W - right, y1: y(m), y2: y(m) }), s("text", { x: left - 8, y: y(m) + 4, "text-anchor": "end" }, String(m))]),
    s("line", { class: "flood-mark", x1: left, x2: W - right, y1: y(FLOOD_2025), y2: y(FLOOD_2025) }), s("text", { class: "flood-word", x: W - right, y: y(FLOOD_2025) - 5, "text-anchor": "end" }, "Flood of 27 Sep 2025, " + FLOOD_2025 + " m"),
    ...days.filter((_, i) => i % 2 === 0).map((t) => s("text", { x: x(t), y: H - 5, "text-anchor": "middle" }, dayOf.format(t))),
    s("path", { class: "stroke", d: line }), s("circle", { cx: x(last.at), cy: y(last.m), r: 5 }));
}
/** The bare line of the seven days, for one line of the list. */
export function heightLine(river) {
  const list = river.gauge, W = 390, H = 76, from = list[0].at, to = Math.max(list.at(-1).at, from + DAY), most = Math.max(FLOOD_2025, ...list.map((r) => r.m)) * 1.06;
  const p = (r) => ((r.at - from) / (to - from) * (W - 8) + 4).toFixed(1) + " " + (H - 4 - r.m / most * (H - 10)).toFixed(1);
  return s("svg", { viewBox: "0 0 " + W + " " + H, class: "trace", preserveAspectRatio: "none", "aria-hidden": "true" }, s("path", { opacity: 0.11, d: "M4 " + (H - 4) + "L" + list.map(p).join("L") + "V" + (H - 4) + "Z" }), s("path", { class: "stroke", d: "M" + list.map(p).join("L") }));
}
/** Both lakes as bars. The room that is left matters more than the height above the sea. */
export function lakeBars(lakes) {
  return h("div", { class: "lakes" }, lakes.list.map((l) => h("div", { class: "lake l" + (l.level ?? "x") }, h("span", {}, l.name), h("b", {}, l.room < 0.05 ? "Full" : l.room + " m below full"),
    h("i", { role: "img", "aria-label": Math.round(l.part * 100) + "% full", style: { "--part": l.part * 100 + "%" } }), h("small", {}, Math.round(l.part * 100) + "% full" + (l.inflow > 0 ? ", water flowing in" : ", nothing flowing in")))),
    h("small", { class: "feed-source" }, "Lakes: Hyderabad water board, " + dayOf.format(lakes.day) + (lakes.old ? " (old)" : "")));
}
