import { h, s } from "./dom.js";
import { metric } from "./live-series.js";

const format = options => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Asia/Kolkata" });
const day = format({ day: "numeric", month: "short" });
const clock = format({ hour: "2-digit", minute: "2-digit" });
export const stamp = t => day.format(t) + " · " + clock.format(t) + " IST";
export const status = feed => ({
  loading: "Connecting", unavailable: "Unavailable", cached: "Cached", fresh: "Updated",
})[feed.status];

export function chart(row, mini = false) {
  const { times, values, bars, unit } = row;
  if (!values?.some(Number.isFinite)) return h("div", { class: "empty-plot" },
    row.feed.status === "loading" ? "Connecting…" : "No data available");
  const daily = unit === "m³/s";
  const W = mini ? 136 : 460, H = mini ? 48 : 195;
  const left = mini ? 4 : 57, floor = H - (mini ? 5 : 30), top = mini ? 5 : 18;
  const span = W - left - (mini ? 5 : 25), step = span / (values.length - (bars ? 0 : 1));
  const x = i => left + step * (i + (bars ? 0.5 : 0));
  const peak = Math.max(...values.filter(Number.isFinite)), maximum = peak || 1;
  const y = v => floor - (floor - top) * v / maximum;
  const svg = s("svg", { viewBox: "0 0 " + W + " " + H, class: "trace", role: "img", preserveAspectRatio: mini ? "none" : "xMidYMid meet",
    "aria-label": row.title + " · " + row.range + " · peak " + metric(peak, unit) });
  if (!mini) {
    for (const ratio of unit === "events" ? [0, 1] : [0, .5, 1]) {
      const v = maximum * ratio;
      svg.append(s("line", { class: "guide", x1: left, x2: left + span, y1: y(v), y2: y(v) }),
        s("text", { x: left - 10, y: y(v) + 4, "text-anchor": "end" }, String(+v.toPrecision(3))));
    }
    for (const i of daily ? [0, 3, 7, 9] : [0, 6, 12, 18, 23]) {
      svg.append(s("text", { x: x(i), y: H - 6, "text-anchor": "middle" },
        daily ? day.format(times[i]) : clock.format(times[i])));
    }
    if (daily) svg.append(s("line", { class: "today", x1: x(7), x2: x(7), y1: top, y2: floor }));
  }
  const readout = h("output", { class: "readout" });
  function inspect(i) {
    readout.textContent = stamp(times[i]) + "   ·   " + (!Number.isFinite(values[i]) ? "Unavailable" : metric(values[i], unit));
  }
  if (bars) svg.append(s("line", { class: "stroke", x1: left, x2: left+span, y1: floor, y2: floor }));
  else {
    const path = values.map((v, i) => Number.isFinite(v)
      ? (Number.isFinite(values[i-1]) ? "L" : "M") + x(i) + " " + y(v) : "").join(" ");
    svg.append(s("path", { class: "stroke", d: path }));
  }
  values.forEach((v, i) => {
    if (!Number.isFinite(v)) return;
    svg.append(bars
      ? s("rect", { x: x(i) - step * .36, y: y(v), width: step * .72, height: floor-y(v), rx: mini ? .5 : 2 })
      : s("circle", { cx: x(i), cy: y(v), r: mini ? 1.8 : i === 7 ? 6 : 3.5 }));
  });
  if (mini) return svg;
  inspect(daily ? 7 : unit === "events" ? 23 : 0);
  times.forEach((t, i) => {
    const target = s("rect", { class: "sample", x: x(i) - step / 2, width: step, y: 0, height: floor+5,
      tabindex: 0, "aria-label": stamp(t) + " " + metric(values[i], unit) });
    for (const event of ["focus", "pointerenter", "click"]) target.addEventListener(event, () => inspect(i));
    svg.append(target);
  });
  return h("div", { class: "plot" }, svg, readout);
}
