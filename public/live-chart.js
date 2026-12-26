import { h, s } from "./dom.js";
import { day, format, metric } from "./live-series.js";

const clock = format({ hour: "2-digit", minute: "2-digit" });
export const stamp = t => day.format(t) + " · " + clock.format(t) + " IST";
export const status = feed => ({
  loading: "Connecting", unavailable: "Unavailable", cached: "Cached", fresh: "Updated",
})[feed.status];

/** A light that runs along the line. It shows that the desk is watching. The reading itself never moves with it. */
const sweep = (d) => s("g", {}, ...["sweep", "sweep head"].map((cls) =>
  s("path", { class: cls, d, pathLength: 100, style: "animation-delay:-" + Date.now() % 4200 + "ms" })));
/** The next round number, so the scale is easy to read and leaves room above the highest point. */
const roundUp = (v) => { const ten = 10 ** Math.floor(Math.log10(v)); return +([1, 2, 5, 10].find((n) => n * ten >= v) * ten).toPrecision(3); };
/** `size` is "line" for the bare line on the first screen, "wide" in the list beside the monitoring map, and otherwise a full chart that can be inspected. */
export function chart(row, size) {
  const mini = size === "mini" || size === "line", wide = size === "wide";
  const { times, values, bars, unit } = row;
  if (!values?.some(Number.isFinite)) return h("div", { class: "empty-plot" },
    row.feed.status === "loading" ? "Connecting…" : row.feed.reason === "limit" ? "The weather services are not answering right now. Trying again soon." : "No data available");
  const daily = unit === "m³/s";
  if (wide && bars && !values.some((v) => v > 0)) return h("div", { class: "empty-plot" }, unit === "mm" ? "No rain in the next 24 hours" : "Nothing in the past 24 hours");
  const W = mini ? 390 : wide ? 430 : 460, H = mini ? 76 : wide ? 156 : 195;
  const left = mini ? 4 : wide ? 40 : 57, floor = H - (mini ? 5 : wide ? 26 : 30), top = mini ? 5 : wide ? 12 : 18;
  const span = W - left - (mini ? 5 : wide ? 14 : 25), step = span / (values.length - (bars ? 0 : 1));
  const x = i => left + step * (i + (bars ? 0.5 : 0));
  const peak = Math.max(...values.filter(Number.isFinite)), maximum = !peak ? 1 : mini ? peak*1.12 : unit === "events" ? peak : roundUp(peak * 1.18);
  const y = v => floor - (floor - top) * v / maximum;
  const svg = s("svg", { viewBox: "0 0 " + W + " " + H, class: "trace", role: "img", preserveAspectRatio: mini ? "none" : "xMidYMid meet",
    "aria-label": row.title + " · " + row.range + " · peak " + metric(peak, unit) });
  if (!mini) {
    for (const ratio of unit === "events" ? [0, 1] : [0, .5, 1]) {
      const v = maximum * ratio;
      svg.append(s("line", { class: "guide", x1: left, x2: left + span, y1: y(v), y2: y(v) }),
        s("text", { x: left - 10, y: y(v) + 4, "text-anchor": "end" }, String(+v.toPrecision(3))));
    }
    const n = values.length; // 24 hours or 8 steps of 3 hours
    for (const i of daily ? [0, 3, 7, 9] : wide ? [0, n / 4, n / 2, 3 * n / 4] : [0, n / 4, n / 2, 3 * n / 4, n - 1]) {
      svg.append(s("text", { x: x(i), y: H - 6, "text-anchor": "middle" },
        daily ? day.format(times[i]) : clock.format(times[i])));
    }
    if (daily) svg.append(s("line", { class: "today", x1: x(7), x2: x(7), y1: top, y2: floor }));
  }
  // What has not happened yet is shaded, and its highest point carries the value.
  if (wide || !size) {
    const from = daily ? 7 : 0, ahead = values.map((v, i) => i >= from && Number.isFinite(v) ? v : -1), best = ahead.indexOf(Math.max(...ahead)), forecast = daily || unit !== "events";
    if (forecast) svg.append(s("rect", { class: "future", x: daily ? x(7) : left, width: daily ? left + span - x(7) : span, y: top - 6, height: floor - top + 6 }));
    if (forecast && daily) svg.append(s("text", { class: "future-word", x: left + span, y: floor - 6, "text-anchor": "end" }, "Forecast"));
    if (forecast && !daily && ahead[best] > 0) svg.append(s("text", { class: "peak-word", x: Math.min(Math.max(x(best), left + 46), left + span - 46), y: y(ahead[best]) - 9, "text-anchor": "middle" },
      "Peak " + metric(Math.round(ahead[best] * 10) / 10, unit) + ", " + clock.format(times[best])));
  }
  const readout = h("output", { class: "readout" });
  function inspect(i) {
    readout.textContent = stamp(times[i]) + "   ·   " + (!Number.isFinite(values[i]) ? "Unavailable" : metric(values[i], unit));
  }
  if (mini && daily) svg.append(
    s("rect",{class:"future",x:x(7),y:0,width:x(9)-x(7),height:floor}),
    s("line",{class:"today",x1:x(7),x2:x(7),y1:0,y2:floor}));
  if (bars) svg.append(s("line", { class: "stroke", x1: left, x2: left+span, y1: floor, y2: floor }), sweep("M" + left + " " + floor + "L" + (left + span) + " " + floor));
  else {
    const path = values.map((v, i) => Number.isFinite(v)
      ? (Number.isFinite(values[i-1]) ? "L" : "M") + x(i) + " " + y(v) : "").join(" ");
    if (mini && values.every(Number.isFinite)) svg.append(s("path",{
      d:path+" L"+x(values.length-1)+" "+floor+" H"+left+" Z",opacity:.11}));
    svg.append(s("path", { class: "stroke", d: path }), sweep(path));
  }
  const top1 = values.indexOf(peak);
  values.forEach((v, i) => {
    if (!Number.isFinite(v) || (wide && !bars && i !== (daily ? 7 : top1))) return; // beside the map only today or the peak is marked
    svg.append(bars
      ? s("rect", { x: x(i) - step * .36, y: y(v), width: step * .72, height: floor-y(v), rx: mini ? .5 : 2 })
      : s("circle", { cx: x(i), cy: y(v), r: mini ? daily && i===7 ? 4.5 : 2.6 : daily && i === 7 ? 6 : 3.5 }));
  });
  if (wide || size === "line") return svg;
  if (!mini) inspect(daily ? 7 : unit === "events" ? 23 : 0);
  times.forEach((t, i) => {
    const start = Math.max(0,x(i)-step/2);
    const target = s("rect", { class: "sample", x:start, width:Math.min(W,x(i)+step/2)-start, y: 0, height: floor+5,
      tabindex: mini ? null : 0, "aria-label": stamp(t) + " " + metric(values[i], unit) });
    for (const event of ["focus", "pointerenter", "click"]) target.addEventListener(event, () => inspect(i));
    svg.append(target);
  });
  if (mini) {
    const label = daily ? "River flow" : unit==="events" ? "Earthquakes per hour" :
      unit==="mm" ? "Rain forecast" : "Wind forecast";
    const caption = daily ? "7 days ago · 2 days ahead" : row.range;
    readout.textContent=caption;
    svg.addEventListener("pointerleave",()=>{ readout.textContent=caption; });
    const ticks=daily ? [0,3,7,9] : [0,Math.floor(times.length/3),Math.floor(times.length*2/3),times.length-1];
    return h("div",{class:"signal-chart"},
      h("div",{class:"signal-caption"},h("b",{},label+" · "+unit),readout),svg,
      h("div",{class:"signal-axis"},ticks.map(i=>h("span",{style:{"--tick":x(i)/W*100+"%"}},
        daily ? day.format(times[i]) : clock.format(times[i])))));
  }
  return h("div", { class: "plot" }, svg, readout);
}
