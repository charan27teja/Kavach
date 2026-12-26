// The line of a test. It follows the slider and nothing else, and it is always marked as a test.
// Real readings are drawn elsewhere and never enter this file.
import { h } from "./dom.js";
import { calm } from "./command-art.js";

const STEP = 50, KEEP = 60000, span = { mini: 20000, wide: 40000 };
const tests = new Map();

/** The slider of one hazard moved. Zero ends the line. */
export function move(id, value, now = Date.now()) {
  if (!(value > 0)) return void tests.delete(id);
  const test = tests.get(id);
  if (test) { advance(test, now); test.target = value; }
  else tests.set(id, { target: value, began: now, at: now, values: [0] });
}
/** The line climbs towards the slider within about a second, so a jump is seen as movement. */
function advance(test, now) {
  let v = test.values.at(-1);
  if (now - test.at > KEEP) { test.values = [v = test.target]; test.at = now; return; }
  for (; test.at + STEP <= now; test.at += STEP) test.values.push(v = Math.abs(test.target - v) < test.target * 0.002 ? test.target : v + (test.target - v) * 0.14);
  if (test.values.length > KEEP / STEP) test.values.splice(0, test.values.length - KEEP / STEP);
}
/** How the made-up signal looks for each hazard. It never crosses the limit unless the slider did. */
export function shape(key, t, v, threshold) {
  if (key === "bhu") return v * (Math.sin(t / 133) * 0.62 + Math.sin(t / 71 + 1) * 0.38) * (0.72 + 0.28 * Math.sin(t / 1900));
  const [slow, fast] = { jal: [0.012, 0.006], cyclone: [0.06, 0.045], landslide: [0.025, 0.012] }[key] ?? [0, 0];
  const moved = v * (1 + slow * Math.sin(t / 640) + fast * Math.sin(t / 210 + 2));
  return v < threshold ? Math.min(moved, threshold * 0.995) : Math.max(moved, threshold);
}
/** Points of the test line between two moments. Before the test it is zero. */
export function line(id, key, threshold, from, now = Date.now()) {
  const test = tests.get(id);
  if (!test) return [];
  advance(test, now);
  const first = test.at - (test.values.length - 1) * STEP, list = [];
  for (let t = Math.ceil(from / STEP) * STEP; t <= now; t += STEP) {
    const n = Math.round((t - first) / STEP), v = n < 0 ? (first <= test.began + STEP ? 0 : test.values[0]) : test.values[Math.min(n, test.values.length - 1)];
    list.push([t, v ? shape(key, t, v, threshold) : 0]);
  }
  return list;
}

/** A canvas that draws while its test runs. */
export function testTrace(size, id, { key, name, threshold, unit }) {
  const canvas = h("canvas", { class: "test-line", role: "img", "aria-label": name + " test line. It follows the slider and is not a real reading." });
  let drawn = 0, running = false, tall = threshold * 1.3;
  function frame(t) {
    if (!canvas.isConnected || !tests.has(id)) { running = false; return; }
    requestAnimationFrame(frame);
    if (t - drawn < (calm.matches ? 500 : 40)) return;
    drawn = t;
    const w = canvas.clientWidth, H = canvas.clientHeight, ratio = devicePixelRatio || 1;
    if (!w || !H) return;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(H * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(H * ratio); }
    const now = Date.now(), from = now - span[size], list = line(id, key, threshold, from, now), quake = key === "bhu";
    const most = Math.max(threshold * 1.3, ...list.map(([, v]) => Math.abs(v) * 1.12));
    tall += (most - tall) * 0.12;
    const g = canvas.getContext("2d"), base = quake ? H / 2 : H - 3, room = quake ? H / 2 - 3 : H - 8, x = (at) => (at - from) / span[size] * (w - 7), y = (v) => base - v / tall * room;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, H);
    g.strokeStyle = "#d25349"; g.lineWidth = 1; g.setLineDash([5, 4]);
    for (const limit of quake ? [threshold, -threshold] : [threshold]) { g.beginPath(); g.moveTo(0, y(limit)); g.lineTo(w, y(limit)); g.stroke(); }
    g.setLineDash([]);
    if (size === "wide") { g.fillStyle = "#b3392f"; g.font = "600 11px system-ui, sans-serif"; g.fillText("Limit " + threshold + " " + unit, 52, y(threshold) - 4); }
    if (list.length < 2) return;
    const over = tests.get(id).target >= threshold, color = over ? "#c8102e" : "#c2560c";
    const path = () => { g.beginPath(); list.forEach(([at, v], i) => i ? g.lineTo(x(at), y(v)) : g.moveTo(x(at), y(v))); };
    path(); g.lineTo(x(list.at(-1)[0]), base); g.lineTo(x(list[0][0]), base); g.closePath(); g.fillStyle = color; g.globalAlpha = 0.13; g.fill();
    g.globalAlpha = 1; path(); g.strokeStyle = color; g.lineWidth = size === "mini" ? 1.8 : 2.2; g.lineJoin = "round"; g.stroke();
    const [at, v] = list.at(-1), beat = (t % 1100) / 1100;
    g.fillStyle = color; g.globalAlpha = 0.35 * (1 - beat); g.beginPath(); g.arc(x(at), y(v), 3 + beat * 6, 0, 7); g.fill();
    g.globalAlpha = 1; g.beginPath(); g.arc(x(at), y(v), 3, 0, 7); g.fill();
  }
  return { node: canvas, start() { if (!running && tests.has(id)) { running = true; requestAnimationFrame(frame); } } };
}
