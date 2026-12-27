// The switchboard on the home screen: everything Pehara is connected to, with the desk in the middle. A line is drawn from
// what the server saw answer (src/connections.ts). A pulse runs along it only when that side has just answered or sent something.
import { h, s } from "./dom.js";
import { hazardSign } from "./hazard-signs.js";

const EVERY = 4000, KEEP = 30;
const calm = globalThis.matchMedia?.("(prefers-reduced-motion:reduce)") ?? { matches: true };
const icon = (id) => h("img", { src: "/pehara/desk-icons.svg#" + id, alt: "", width: 28, height: 28 });
const signs = { sms: "sms", call: "voice", telegram: "telegram", social: "social", app: "app", relay: "relay" }, hazard = { gauge: "jal", lakes: "jal", weather: "cyclone", quakes: "bhu", ground: "bhu", soil: "landslide", storms: "cyclone" };
const word = { on: "Connected", wait: "Waiting", down: "Not connected", off: "Off" };
/** "just now", "3 min ago". Null for never. */
export function ago(at, now) {
  if (!at) return "";
  const sec = Math.max(0, Math.round((now - at) / 1000));
  return sec < 8 ? "just now" : sec < 60 ? sec + " s ago" : sec < 5400 ? Math.round(sec / 60) + " min ago" : sec < 48 * 3600 ? Math.round(sec / 3600) + " h ago" : Math.round(sec / 86400) + " days ago";
}
/** What may be off without anything missing: the radio of a laptop, and the second model. */
const spare = new Set(["relay", "gemma"]);
/** One sentence over everything. A fault comes first, then what is switched off. */
export function verdict(rows) {
  const used = rows.filter((r) => r.state !== "off" || !spare.has(r.id)), off = used.filter((r) => r.state === "off"), down = used.filter((r) => r.state === "down"), on = used.filter((r) => r.state === "on").length;
  return { level: down.some((r) => r.group === "people") ? 2 : down.length || off.length ? 1 : 0, on, of: used.length, text: down.length === 1 ? down[0].name + " is not connected" : down.length ? down.length + " connections are not working" : off.length === 1 ? off[0].name + " is switched off" : off.length ? off.length + " connections are switched off" : on === used.length ? "Everything is connected" : on + " of " + used.length + " connected" };
}
/** Which lines answered or carried something since the last look. The first look wakes all that are on. */
export const moved = (rows, before) => rows.filter((r) => r.state === "on" && (!before || r.seen > (before.get(r.id)?.seen ?? 0) || r.last > (before.get(r.id)?.last ?? 0))).map((r) => ({ id: r.id, news: !!before && r.group === "people" && r.last > (before.get(r.id)?.last ?? 0) }));

export function connectionBoard({ request, go }) {
  const wires = s("svg", { class: "wires", "aria-hidden": "true" }), sides = { people: h("ul", { class: "side" }), minds: h("ul", { class: "side" }), data: h("ul", { class: "side" }) };
  const sum = h("strong"), beat = s("svg", { class: "beat", viewBox: "0 0 120 26", "aria-hidden": "true" }, s("path")), speed = h("small"), title = h("p", { class: "verdict", role: "status" }), fresh = h("small", { class: "fresh" });
  const hub = h("div", { class: "hub" }, h("span", { class: "core" }, h("img", { src: "/pehara/flag.svg", alt: "", width: 56, height: 56 })), sum, h("span", { class: "speed" }, beat, speed));
  const board = h("div", { class: "board" }, wires, h("div", { class: "column people" }, h("h3", {}, "How people reach us"), sides.people, h("h3", {}, "Who reads and answers"), sides.minds), hub, h("div", { class: "column data" }, h("h3", {}, "What we measure"), sides.data));
  const node = h("section", { class: "connections", "aria-label": "Connections" }, h("header", {}, h("h2", {}, "Connections"), title, fresh), board);
  let rows = [], before = null, timer = 0, busy = false, shift = 0, lookedAt = 0, failed = 0, since = 0;
  const took = [], items = new Map(), paths = new Map();

  function item(r) {
    const state = h("i", { class: "dot" }), note = h("small"), when = h("time"), box = h("li", { "data-id": r.id }, h("button", { type: "button", onclick: () => go(r) }, h("span", { class: "sign" }, signs[r.id] ? icon(signs[r.id]) : hazard[r.id] ? hazardSign(hazard[r.id], 22) : s("svg", { viewBox: "0 0 24 24", width: 22, height: 22, "aria-hidden": "true" }, r.id === "clouds" ? s("path", { d: "M7 18a4.200 4.200 0 0 1-.4-8.400A5.800 5.800 0 0 1 17.700 11 3.600 3.600 0 0 1 17.400 18Z" }) : s("path", { d: "M12 3.500 13.900 10.100 20.500 12 13.900 13.900 12 20.500 10.100 13.900 3.500 12 10.100 10.100Z" }))), h("span", { class: "what" }, h("strong", {}, r.name), note), when, state));
    const it = { box, note, when, state }; items.set(r.id, it); return it;
  }
  function paint() {
    for (const r of rows) {
      const it = items.get(r.id) ?? item(r), side = sides[r.group];
      if (it.box.parentNode !== side) side.append(it.box);
      if (it.box.dataset.state !== r.state) it.box.dataset.state = r.state;
      if (it.note.textContent !== r.note) it.note.textContent = r.note;
      it.box.firstChild.setAttribute("aria-label", r.name + ": " + word[r.state] + ". " + r.note);
    }
    const v = verdict(rows);
    title.textContent = failed > 1 ? "The desk does not answer" : v.text; title.className = "verdict l" + (failed > 1 ? 2 : v.level);
    sum.textContent = v.on + " of " + v.of;
    clock(); draw();
  }
  /** The times go on between two looks, by the clock of the server. */
  function clock() {
    const now = Date.now() + shift;
    for (const r of rows) { const text = ago(r.last ?? (r.group === "minds" ? r.seen : null), now), t = items.get(r.id)?.when; if (t && t.textContent !== text) t.textContent = text; }
    fresh.textContent = lookedAt ? "Checked " + ago(lookedAt, Date.now()) + (since ? ", running since " + new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(since) : "") : "Checking";
  }
  /** Lines from each row to the middle. Drawn again only when something has moved. */
  let shape = "";
  function draw() {
    const box = board.getBoundingClientRect(), core = hub.firstChild.getBoundingClientRect();
    if (!box.width || getComputedStyle(wires).display === "none") return;
    const x = core.left - box.left + core.width / 2, y = core.top - box.top + core.height / 2, key = JSON.stringify([Math.round(box.width), Math.round(box.height), Math.round(y), rows.map((r) => [r.id, r.state])]);
    if (key === shape) return;
    shape = key; wires.setAttribute("viewBox", "0 0 " + box.width + " " + box.height); wires.replaceChildren(); paths.clear();
    for (const r of rows) {
      const it = items.get(r.id), a = it.box.getBoundingClientRect(), left = r.group !== "data";
      const from = { x: (left ? a.right : a.left) - box.left, y: a.top - box.top + a.height / 2 }, to = { x: x + (left ? -1 : 1) * core.width / 2, y: y + Math.max(-30, Math.min(30, (from.y - y) * 0.17)) };
      const bend = (to.x - from.x) * 0.55, d = `M${from.x} ${from.y}C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}`;
      paths.set(r.id, d); wires.append(s("path", { d, class: "wire " + r.state }));
    }
  }
  /** A light that runs from the side that answered to the desk. A message is a larger one, and its row lights up. */
  function run({ id, news }, wait) {
    const d = paths.get(id); if (!d || calm.matches) return;
    const dot = s("circle", { r: news ? 6 : 3.4, class: "run" + (news ? " news" : "") }); dot.style.offsetPath = `path("${d}")`; wires.append(dot);
    dot.animate([{ offsetDistance: "0%", opacity: 0 }, { offsetDistance: "12%", opacity: 1, offset: 0.12 }, { offsetDistance: "88%", opacity: 1, offset: 0.88 }, { offsetDistance: "100%", opacity: 0 }], { duration: news ? 1500 : 1050, delay: wait, easing: "cubic-bezier(.45,.05,.4,1)", fill: "both" }).finished.then(() => { dot.remove(); hub.firstChild.animate?.([{ boxShadow: "0 0 0 0 #0b9a7f66" }, { boxShadow: "0 0 0 " + (news ? 22 : 11) + "px #0b9a7f00" }], { duration: 620 }); }, () => dot.remove());
    if (news) items.get(id)?.box.animate([{ background: "#c9f0e4" }, { background: "#c9f0e400" }], { duration: 3200, easing: "ease-out" });
  }
  function pulse(ms) {
    took.push(ms); if (took.length > KEEP) took.shift();
    const most = Math.max(120, ...took), step = 120 / (KEEP - 1), x = (i) => 60 + (i - (took.length - 1) / 2) * step; // grows from the middle
    beat.firstChild.setAttribute("d", took.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + (23 - v / most * 19).toFixed(1)).join(""));
    speed.textContent = ms + " ms";
  }
  async function look() {
    if (busy || document.hidden || !node.isConnected) return;
    busy = true; const at = performance.now();
    try {
      const got = await request("command/connections"); pulse(Math.round(performance.now() - at));
      failed = 0; shift = got.now - Date.now(); since = got.since; lookedAt = Date.now(); rows = got.rows; paint();
      moved(rows, before).forEach((m, i) => run(m, before ? i * 90 : 300 + i * 70)); before = new Map(rows.map((r) => [r.id, r]));
    } catch { if (++failed > 1 && rows.length) paint(); }
    finally { busy = false; }
  }
  new ResizeObserver(() => { shape = ""; draw(); }).observe(board);
  /** Looks only while the home screen is there to be seen. */
  timer = setInterval(() => { if (!node.isConnected) return; clock(); if (Date.now() - lookedAt >= EVERY && !busy) void look(); }, 1000);
  return { node, look, stop: () => clearInterval(timer) };
}
