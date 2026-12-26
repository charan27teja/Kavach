// What if the river rises? Hyderabad's Musi and Esi, set by hand to some metres above their usual level.
// The tiles say how far the river must rise to reach each spot (scripts/hyderabad/rise.py). A calculation from the
// ground of this map, never a forecast: it knows nothing of rain, drains, walls or how much water really comes.
import { PMTiles, rises } from "./atlas/pm.js";
import { icon } from "./command-art.js";
import { h } from "./dom.js";

export const TOP = 8;
const archive = "/geo/rise.pmtiles";

let tiles;
const read = new Map();
/** Metres the river has to rise before it stands at this place. Infinity where it never gets. */
export async function riseAt({ lat, lng }) {
  const n = 2 ** 13, x = ((lng + 180) / 360) * n, y = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n, key = Math.floor(x) + "/" + Math.floor(y);
  if (!read.has(key)) {
    tiles ??= new PMTiles(new URL(archive, location.href).href);
    const tile = tiles.getZxy(13, Math.floor(x), Math.floor(y)).then((t) => t && rises(new Uint8Array(t.data)));
    tile.catch(() => read.delete(key));
    read.set(key, tile);
  }
  const tile = await read.get(key), v = tile?.[Math.floor((y % 1) * 256) * 256 + Math.floor((x % 1) * 256)] ?? Infinity;
  return v > 12.6 ? Infinity : v;
}

/** The sheet of water on the city map. Close up the 3D city draws its own, from the same tiles. */
export function sheet(map) {
  map.addSource("rise", { type: "raster-dem", url: "pmtiles://" + location.origin + archive, tileSize: 256, encoding: "custom", redFactor: 0.05, greenFactor: 0, blueFactor: 0, baseShift: 0 });
  // Blue on the plain map, and the colour of the close-up water between the standing houses. Deepest first, then the shore.
  const tones = { plain: ["14,66,122,.92", "24,98,166,.88", "52,138,205,.82", "104,180,232,.82", "226,245,255"], standing: ["36,62,76,.95", "42,71,85,.94", "58,86,96,.9", "92,112,116,.84", "176,188,186"] };
  const near = () => map.getPitch() > 1 && map.getZoom() >= 15.9; // where the 3D city takes over
  let shown = 0, close;
  const color = (level) => {
    const [deep, middle, low, shallow, foam] = tones[near() ? "standing" : "plain"];
    return ["interpolate", ["linear"], ["elevation"], Math.min(0, level - 5), `rgba(${deep})`, level - 2, `rgba(${middle})`, level - 0.5, `rgba(${low})`, level - 0.12, `rgba(${shallow})`, level - 0.02, `rgba(${foam},.95)`, level + 0.05, `rgba(${foam},0)`];
  };
  const dye = () => { close = near(); map.setPaintProperty("rising", "color-relief-color", color(shown)); };
  map.on("moveend", () => { if (shown && close !== near()) dye(); });
  const above = ["span-shadow", "hyd-depth", "past"].find((id) => map.getLayer(id));
  map.addLayer({ id: "rising", type: "color-relief", source: "rise", layout: { visibility: "none" }, paint: { "color-relief-color": color(1) } }, above);
  return (level) => {
    const wet = level > 0.04;
    shown = wet ? level : 0;
    map.getContainer().dataset.water = wet ? level.toFixed(2) : "";
    map.setLayoutProperty("rising", "visibility", wet ? "visible" : "none");
    if (wet) dye();
    map.triggerRepaint();
  };
}

const count = new Intl.NumberFormat("en-IN");
/** Rounded, because the ground is only known to about a metre. */
export const about = (n) => (n < 100 ? Math.round(n / 10) * 10 : n < 10000 ? Math.round(n / 100) * 100 : Math.round(n / 1000) * 1000);
/** Buildings standing in the water at a level, from the counts for every quarter metre. */
export function buildings({ step, buildings: n }, level) {
  const at = Math.max(0, level / step), i = Math.min(n.length, Math.floor(at)), of = (k) => (k ? n[Math.min(n.length, k) - 1] : 0);
  return of(i) + (of(i + 1) - of(i)) * (at - i);
}
/** The places a real flood has reached that this level reaches too, the last one first. */
export const reached = ({ past }, level) => past.filter((p) => p.rise <= level + 1e-6).reverse();

/** The staff gauge on the map. `set` moves the water, `things` lists the open reports and relief sites with their points, `arrive` brings the river into view. */
export function staff({ set, things, show, arrive, hush = () => 0, quietest, reduced = false, buttonIcon = icon("staff", 20) }) {
  let level = 0, facts, frame = 0, open = false, wet = new Set();
  const input = h("input", { type: "range", min: "0", max: String(TOP), step: "0.1", value: "0", "aria-label": "Water level above normal", oninput: () => { cancelAnimationFrame(frame); move(Number(input.value)); } });
  const figure = (sign, one, many) => { const n = h("b"), word = h("span"), row = h("li", {}, icon(sign, 19), n, word); return { row, write(k) { n.textContent = count.format(k); word.textContent = k === 1 ? one : many; } }; };
  const homes = figure("apartment", "building", "buildings"), calls = figure("alarm", "open report", "open reports"), sites = figure("house", "relief site", "relief sites"), quiet = figure("eye", "silent area", "silent areas"), silentRow = h("button", { type: "button", class: "hushed", hidden: true, title: "Many homes in the water, but hardly any calls. Show the largest", onclick: () => quietest?.() }, ...quiet.row.childNodes, icon("next", 15));
  const value = h("strong"), last = h("p", { class: "reach", role: "status" });
  const marks = h("ol", { "aria-hidden": "true" }, Array.from({ length: TOP + 1 }, (_, i) => h("li", { style: { top: (i / TOP) * 100 + "%" } }, String(TOP - i))));
  const node = h("section", { id: "gauge", hidden: true, "aria-label": "If the Musi rises" },
    h("div", { class: "staff" }, marks, h("i", { class: "fill" }), input),
    h("div", { class: "sum" }, h("p", { class: "level" }, h("small", {}, "If the Musi rises"), value), h("ul", {}, homes.row, calls.row, sites.row), silentRow, last, h("small", { class: "hint" }, "Calculated from the terrain, not a forecast")));
  const button = h("button", { type: "button", id: "gaugeButton", "aria-expanded": "false", "aria-controls": "gauge", onclick: () => (open ? close() : begin()) }, buttonIcon, "Water level");

  let written = "";
  function write() {
    const { reports, relief } = things();
    value.textContent = "+" + level.toFixed(1) + " m";
    node.style.setProperty("--level", String(level / TOP));
    input.setAttribute("aria-valuetext", level.toFixed(1) + " metres above normal");
    homes.write(facts ? about(buildings(facts, level)) : 0);
    for (const [figure, list] of [[calls, reports], [sites, relief]]) { const k = list.filter((p) => (rise.get(p.id) ?? Infinity) <= level).length; figure.write(k); figure.row.classList.toggle("hit", k > 0); }
    const n = hush(open ? level : 0);
    quiet.write(n ?? 0); silentRow.hidden = !n;
    const [place] = facts ? reached(facts, level) : [], text = place ? place.name + place.year : "";
    if (text !== written) { written = text; last.replaceChildren(...(place ? [h("strong", {}, place.name), h("small", {}, "Flooded in " + place.year)] : [])); }
  }
  /** What the river needs to reach every report and relief site. Asked again whenever the desk changes. */
  const rise = new Map();
  async function look() {
    const { reports, relief } = things();
    await Promise.all([...reports, ...relief].filter((p) => !rise.has(p.id)).map(async (p) => rise.set(p.id, await riseAt(p.point).catch(() => Infinity))));
    if (open) tell();
  }
  function tell() {
    write();
    const now = new Set(things().relief.filter((p) => (rise.get(p.id) ?? Infinity) <= level).map((p) => p.id));
    if (now.size !== wet.size || [...now].some((id) => !wet.has(id))) { wet = now; show(); }
  }
  function move(next) {
    level = next;
    input.value = String(next);
    set(next);
    tell();
  }
  /** Lets the river rise or fall to a level. */
  function pour(to, after) {
    cancelAnimationFrame(frame);
    const from = level, start = performance.now(), time = reduced ? 0 : 1500;
    const step = (now) => {
      const t = time ? Math.min(1, (now - start) / time) : 1;
      move(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step); else after?.();
    };
    frame = requestAnimationFrame(step);
  }
  async function begin() {
    open = true;
    node.hidden = false;
    button.setAttribute("aria-expanded", "true");
    write();
    facts ??= await fetch("/geo/rise.json").then((r) => r.json());
    await look();
    if (!open) return;
    arrive(facts.past);
    pour(3.5);
  }
  function close(quick) {
    if (!open) return;
    open = false;
    node.hidden = true;
    hush(0);
    button.setAttribute("aria-expanded", "false");
    if (quick) { cancelAnimationFrame(frame); level = 0; set(0); wet = new Set(); } else pour(0, () => { wet = new Set(); show(); });
  }
  return { node, button, look, close, wet: (id) => wet.has(id), get open() { return open; }, get level() { return level; } };
}
