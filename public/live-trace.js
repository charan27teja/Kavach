// The live line of the ground sensor. It plays the real signal a little behind real time, so it moves all the time
// although the data arrives in packets of about ten seconds. Nothing in it is made up: without data there is no line.
import { h } from "./dom.js";
import { calm } from "./command-art.js";

const POLL_MS = 8000;
let ground = { status: "connecting", values: [] }, lag = 0, timer, skew = 0;
/** Time at the right end of the line. */
const playhead = () => Date.now() + skew - lag;
const newest = () => ground.at + ground.values.length * 1000 / ground.rate;

/** Takes a new batch. The delay only grows, so the line never jumps back or runs out before the next packet. */
export function receive(next, now = Date.now()) {
  if (next?.status !== "live") { ground = { ...ground, status: next?.status ?? "unavailable", ...(now - newest() > 180000 || !ground.at ? { values: [], at: 0 } : {}) }; return; }
  const fresh = !ground.at;
  ground = next;
  const behind = now + skew - newest();
  if (fresh || behind > 120000) lag = behind + 14000; else lag = Math.max(lag, behind + 1500);
}
/** The part of the signal between two moments, with its values and gaps. */
export function slice(from, to) {
  if (!ground.values.length) return [];
  const step = 1000 / ground.rate, list = [];
  for (let i = Math.max(0, Math.floor((from - ground.at) / step)); i < ground.values.length && ground.at + i * step <= to; i++) list.push([ground.at + i * step, ground.values[i]]);
  return list;
}
/** The strongest movement of the last seconds, or null without data. */
export function strongest(ms = 10000, end = playhead()) {
  const list = slice(end - ms, end).map(([, v]) => v).filter(Number.isFinite);
  return list.length ? Math.max(...list.map(Math.abs)) : null;
}

export function follow(read) {
  clearTimeout(timer);
  const step = async () => {
    if (!document.hidden) try { receive(await read()); } catch { receive(null); }
    timer = setTimeout(step, ground.status === "live" ? POLL_MS : 3000);
  };
  void step();
}

const span = { mini: 40000, wide: 90000, large: 120000 }, scale = { mini: 0.4, wide: 0.4, large: 0.4 }; // kept while the cards are redrawn
/** A canvas with the moving line, and `quiet` in its place while there is no signal. */
export function groundTrace(size, quiet) {
  const canvas = h("canvas", { class: "ground-line", role: "img", "aria-label": "Live ground movement measured in Kandy, Sri Lanka" });
  const station = h("div",{class:"signal-caption"},h("b",{},"Kandy, Sri Lanka"),h("span",{},"Ground velocity · "+span[size]/1000+" s"));
  const signal = h("div",{},station,canvas);
  const rest = h("div", {}, quiet), words = h("small", { class: "ground-words" }), node = h("div", { class: "ground " + size },signal,rest,words);
  signal.hidden=true;
  let drawn = 0;
  function frame(t) {
    if (!canvas.isConnected) return;
    requestAnimationFrame(frame);
    if (t - drawn < (calm.matches ? 1000 : 45) || !node.clientWidth) return;
    drawn = t;
    const live = ground.status === "live" || ground.values.length > 0, end = playhead(), list = live ? slice(end - span[size], end) : [];
    const has = list.some(([, v]) => v !== null);
    signal.hidden = !has;
    rest.hidden = has;
    const now = strongest();
    const text = has ? (ground.status==="live" ? "EarthScope · " : "Buffered · ") + (now === null ? "No signal" : now.toFixed(2) + " µm/s") + " · " + Math.round((Date.now() + skew - end) / 1000) + " s behind"
      : ground.status === "connecting" ? "Connecting to the ground sensor…" : "Ground sensor not available";
    if (words.textContent !== text && (t - (words.t ?? -1e9) > 1000)) { words.textContent = text; words.t = t; }
    if (!has) return;
    const ratio = devicePixelRatio || 1, w = canvas.clientWidth, H = canvas.clientHeight;
    if (!w || !H) return;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(H * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(H * ratio); }
    // The scale follows the signal slowly. Very small movement stays small instead of filling the box.
    const most = Math.max(0.4, ...list.map(([, v]) => Math.abs(v ?? 0)));
    const tall = scale[size] += (most - scale[size]) * (most > scale[size] ? 0.25 : 0.02);
    const g = canvas.getContext("2d"), pad = 7, mid = H / 2, x = (at) => (at - end + span[size]) / span[size] * (w - pad), y = (v) => mid - v / tall * (mid - 3);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, H);
    const color = getComputedStyle(canvas).color;
    g.strokeStyle = color; g.globalAlpha = 0.16; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke();
    g.globalAlpha = 1; g.lineWidth = size === "mini" ? 1.5 : 1.7; g.lineJoin = "round";
    g.beginPath();
    let pen = false, tip = null;
    for (const [at, v] of list) { if (v === null) { pen = false; continue; } const p = [x(at), y(v)]; pen ? g.lineTo(...p) : g.moveTo(...p); pen = true; tip = p; }
    g.stroke();
    if (tip) { const beat = (t % 1600) / 1600; g.fillStyle = color; g.globalAlpha = 0.35 * (1 - beat); g.beginPath(); g.arc(tip[0], tip[1], 2.5 + beat * 5, 0, 7); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(tip[0], tip[1], 2.6, 0, 7); g.fill(); }
  }
  requestAnimationFrame(frame);
  return node;
}
