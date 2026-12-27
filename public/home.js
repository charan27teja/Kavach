// The first screen: how the rescue is going over time, and the two ways on from here, both already showing what is behind them.
import { h, s, mount } from "./dom.js";
import { chart } from "./live-chart.js";
import { plainWords } from "./plain-words.js";
import { heightLine, riverHeight } from "./river-height.js";
import { slopeState, wetLine } from "./slopes.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { glyph } from "./pehara.js";
import { clay } from "./pehara/clay.js";
import { priorities } from "./hazards.js";

const clock = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const kinds = [["none", "no crew yet"], ["sent", "crew sent"], ["safe", "safe"]];
const DAY = 24 * 3600_000;

/** People at one moment, by what had happened to their report until then. A report without a number counts for nobody. */
export function moment(cases, at) {
  const sum = { none: 0, sent: 0, safe: 0 };
  for (const i of cases) {
    if (Date.parse(i.receivedAt) > at) continue;
    const people = i.report.people ?? (i.outstanding === null ? 0 : i.outstanding + i.rescued);
    let now = i.events[0];
    for (const e of i.events) if (Date.parse(e.at) <= at) now = e;
    const safe = now.status === "rescued" ? Math.max(people, now.rescued ?? 0) : now.rescued ?? 0, left = Math.max(0, people - safe);
    sum.safe += safe;
    sum[now.unitId && now.status !== "delivered" && now.status !== "acknowledged" ? "sent" : "none"] += left;
  }
  return sum;
}
/** Every moment at which something changed, from the first report of the last day until now. */
export function course(cases, now) {
  const from = now - DAY, stamps = cases.flatMap((i) => [i.receivedAt, ...i.events.map((e) => e.at)]).map(Date.parse).filter((t) => t > from && t <= now);
  if (!stamps.length) return null;
  const first = Math.min(...stamps), start = Math.max(from, Math.min(first - (now - first) * 0.04, now - 4 * 60_000)), times = [start, ...[...new Set(stamps)].sort((a, b) => a - b), now];
  return { start, end: now, steps: times.map((at) => ({ at, ...moment(cases, at) })) };
}
/** Round moments for the axis, at most `most` of them. */
export function marks(start, end, most) {
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 180, 240, 360].map((m) => m * 60_000).find((m) => (end - start) / m <= most) ?? DAY / 2, shift = 5.5 * 3600_000, out = [];
  for (let t = Math.ceil((start + shift) / step) * step - shift; t <= end; t += step) out.push(t);
  return out;
}

export function story() {
  const plot = h("div", { class: "course-plot" }), tip = h("output", { class: "course-tip", hidden: true });
  const node = h("section", { class: "course", hidden: true }, h("h2", {}, "People since the first report"), h("div", { class: "course-box" }, plot, tip));
  let run = null, drawn = "";
  new ResizeObserver(() => { drawn = ""; draw(); }).observe(plot);
  function draw() {
    const w = Math.round(plot.clientWidth), key = JSON.stringify([w, run?.steps, run && Math.round(run.end / 60_000)]);
    if (!run || w < 200 || key === drawn) return;
    drawn = key;
    const H = w < 520 ? 170 : 212, left = 34, right = 14, floor = H - 26, top = 12, most = Math.max(4, ...run.steps.map((p) => p.none + p.sent + p.safe)), unit = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000].find((u) => most / u <= 4) ?? most, ceiling = Math.ceil(most / unit) * unit;
    const x = (t) => left + (t - run.start) / (run.end - run.start) * (w - left - right), y = (n) => floor - n / ceiling * (floor - top);
    const lines = []; for (let n = 0; n <= ceiling; n += unit) lines.push(n);
    /** A number of people holds until something happens, so the edge goes in steps. */
    const edge = (of) => run.steps.map((p, n) => (n ? "H" + x(p.at).toFixed(1) + "V" : "M" + x(p.at).toFixed(1) + " ") + y(of(p)).toFixed(1)).join("");
    const lower = { none: () => 0, sent: (p) => p.none, safe: (p) => p.none + p.sent }, upper = { none: (p) => p.none, sent: (p) => p.none + p.sent, safe: (p) => p.none + p.sent + p.safe };
    const last = run.steps.at(-1), cross = s("line", { class: "cross", y1: top, y2: floor, x1: 0, x2: 0, opacity: 0 });
    const svg = s("svg", { width: w, height: H, viewBox: "0 0 " + w + " " + H, role: "img", "aria-label": "People over time. Now " + kinds.map(([k, name]) => last[k] + " " + name).join(", ") },
      ...lines.map((n) => s("g", {}, s("line", { class: "guide", x1: left, x2: w - right, y1: y(n), y2: y(n) }), s("text", { x: left - 9, y: y(n) + 4, "text-anchor": "end" }, String(n)))),
      ...marks(run.start, run.end, w < 520 ? 4 : 7).map((t) => s("text", { x: Math.min(w - right - 18, Math.max(left + 18, x(t))), y: H - 7, "text-anchor": "middle" }, clock.format(t))),
      ...kinds.map(([k]) => s("path", { class: "band " + k, d: edge(upper[k]) + stepsBack(lower[k]) + "Z" })), cross);
    function stepsBack(of) { // the lower edge, walked from the end to the start
      const p = run.steps; let d = "V" + y(of(p.at(-1))).toFixed(1);
      for (let n = p.length - 1; n > 0; n--) d += "V" + y(of(p[n - 1])).toFixed(1) + "H" + x(p[n - 1].at).toFixed(1);
      return d;
    }
    svg.onpointermove = (e) => {
      const box = svg.getBoundingClientRect(), px = Math.min(w - right, Math.max(left, e.clientX - box.left)), at = run.start + (px - left) / (w - left - right) * (run.end - run.start), sum = [...run.steps].reverse().find((p) => p.at <= at) ?? run.steps[0];
      cross.setAttribute("x1", px); cross.setAttribute("x2", px); cross.setAttribute("opacity", 1);
      tip.hidden = false;
      tip.replaceChildren(h("strong", {}, clock.format(at)), ...kinds.map(([k, name]) => h("span", { class: k }, h("b", {}, String(sum[k])), name)));
      tip.style.left = Math.min(w - 150, Math.max(0, px + (px > w * 0.6 ? -162 : 14))) + "px";
    };
    svg.onpointerleave = () => { tip.hidden = true; cross.setAttribute("opacity", 0); };
    plot.replaceChildren(svg);
  }
  return { node, update(cases) { run = course(cases, Date.now()); node.hidden = !run; if (run) draw(); } };
}

const order = ["jal", "bhu", "cyclone", "landslide"];
/** What is measured on the spot goes before the forecast of a model: the height of the river, and the ground of the slopes. "No rain expected" says nothing about a slope. */
export function measured(key, row, now = Date.now()) {
  const river = key === "jal" ? riverHeight(row.musi, now) : null, ground = key === "landslide" ? slopeState(row.soil, Number.isFinite(row.amount) ? row.amount : null, now) : null;
  return river?.gauge ? { ...river, line: () => heightLine(row.musi) } : ground?.level !== null && ground ? { ...ground, line: () => wetLine(row.soil) } : null;
}
/** The two large cards beside the analysis. The live map itself lies in the first one, see .door in pehara.css. */
export function doors({ go, place, waiting, status }) {
  const count = h("b"), list = h("span", { class: "door-list" }), feeds = h("span", { class: "door-feeds" }), alert = h("span", { class: "door-alert", hidden: true });
  const head = (sign, name, text, extra) => h("span", { class: "door-head" }, h("i", {}, clay(sign, 25) ?? glyph(sign, 25)), h("span", {}, h("strong", {}, name), h("small", {}, text)), extra, h("em", {}, glyph("arrow", 20)));
  const operations = h("button", { type: "button", id: "operationsDoor", class: "door", onclick: () => go("dashboard") }, head("dashboard", "Operations", "Reports, crews and the live map", count), list);
  const monitoring = h("button", { type: "button", id: "monitoringDoor", class: "door", onclick: () => go("monitoring") }, head("monitoring", "Monitoring", "River, ground, wind and slopes", alert), feeds);
  return { operations, monitoring, update({ rows, feeds: now, crews, free, tests, offline }) {
    const ready = crews.filter(free).length, top = rows.slice(0, 2);
    mount(count, String(rows.length), () => rows.length ? [rows.length + " open"] : []);
    mount(list, JSON.stringify([offline, ready, crews.length, rows.length, top.map((i) => [i.id, i.revision, place(i), waiting(i), status(i)])]), () => top.length
      ? top.map((i) => h("span", { class: "door-case", "data-level": i.report.priority }, clay(i.report.priority, 24), h("span", {}, h("strong", {}, place(i)), h("small", {}, priorities[i.report.priority].label + ", " + waiting(i).toLowerCase() + ", " + status(i).toLowerCase()))))
      : [h("span", { class: "door-case calm" }, glyph("fleet", 24), h("span", {}, h("strong", {}, offline ? "Reports unavailable" : "Nobody is waiting"), h("small", {}, offline ? "Trying to reconnect to the desk" : ready + " of " + crews.length + " crews ready")))]);
    alert.hidden = !tests.length;
    alert.textContent = tests.length === 1 ? tests[0].name + " test" : tests.length + " tests";
    mount(feeds, JSON.stringify(order.map((k) => [now[k].value, now[k].feed.status, now[k].values, now[k].musi, now[k].soil?.days?.at(-1), now[k].amount])), () => order.map((k) => {
      const height = measured(k, now[k]), words = height ?? plainWords(k, now[k]);
      return h("span", { class: "door-feed", style: { "--ink": signs[k].hue } }, hazardSign(k, 26), h("span", {}, h("strong", {}, signs[k].name), h("small", { class: words ? "in-words l" + words.level : "" }, words?.text ?? now[k].label)), height ? height.line() : chart(now[k], "line"), h("b", {}, height?.value ?? now[k].value));
    }));
  } };
}
/* Pehara, jury build of 26 December 2026. */
