// The map page of the app and of the residents' page: the real ground, clouds and wind, what each hazard reaches, the area of a
// warning and where the reader stands. It borrows the page's one map, because a phone has no room for a second one.
import { h, mount } from "./dom.js";
import { icon } from "./command-art.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { closest, effect, loadCityGround, overall, risk, shapes, underWaterAt } from "./city-maps.js";
import { coming } from "./live-strip.js";
import { outlook } from "./outlook.js";
import { kmBetween } from "./crew-plan.js";
import { keyOf, kmText, levelWords, placed, ring, steps, strength, untilText, verdict } from "./danger.js";

const KEYS = ["all", "cyclone", "jal", "landslide", "bhu"];
const NAMES = { all: "Overview", cyclone: "Cyclone", jal: "Flood", landslide: "Landslide", bhu: "Earthquake" };
const SKIES = { all: { clouds: 1, wind: 0.9 }, cyclone: { clouds: 0.92, wind: 1 }, landslide: { clouds: 0.8, wind: 0 }, bhu: { clouds: 0, wind: 0 }, jal: { clouds: 0, wind: 0 } };
const REGION = [{ lat: 10.4, lng: 72.4 }, { lat: 22.4, lng: 88.6 }], SEA = [{ lat: 10.4, lng: 76 }, { lat: 20.6, lng: 90.5 }];
const clock = new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: true, timeZone: "Asia/Kolkata" });
const taken = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });

/** `atlas` lends the map, `where()` is the reader's place, `locate()` asks the phone for it, `help()` opens the call for rescue. */
export function dangerView({ atlas, where, locate, help, notify }) {
  let map = null, sky = null, open = false, key = "all", city, feeds = null, alerts = [], chosen = false, framed = "", folded = false, water = 0, drawn = "", shownKey = "";
  const chips = h("div", { class: "dv-chips", role: "group", "aria-label": "Choose a hazard" }), card = h("section", { class: "dv-card", "aria-label": "What is happening" });
  const tools = h("div", { class: "dv-tools" }, ...[["map-plus", "Zoom in", () => map?.zoom(1)], ["map-minus", "Zoom out", () => map?.zoom(-1)], ["center", "Where am I", () => { const at = where(); if (at) map?.focus(at, 13); locate(); }], ["map-fit", "Whole picture", () => { framed = ""; frame(); }]]
    .map(([symbol, label, run]) => h("button", { type: "button", "aria-label": label, onclick: run }, icon(symbol, 22))));
  const node = h("div", { id: "danger-view", hidden: true }, chips, tools, card);
  const running = () => alerts.filter((a) => a.level > 0), mine = () => running().filter((a) => key === "all" || keyOf[a.hazard] === key);
  /** A warning that came from a test of the desk is drawn with the strength that was tested. */
  const valueOf = (k) => running().find((a) => a.test && keyOf[a.hazard] === k)?.value ?? 0;
  const levelOf = (k) => { const own = running().filter((a) => k === "all" || keyOf[a.hazard] === k); if (own.length) return Math.max(...own.map((a) => a.level)); if (!feeds) return null; const ahead = outlook(feeds); return k === "all" ? overall(feeds, city, ahead).level : risk(k, feeds[k], city, ahead).level; };

  function spread(k) {
    const value = valueOf(k), alert = running().find((a) => keyOf[a.hazard] === k);
    return shapes(k, feeds[k], city, value, { epicentre: k === "bhu" && value ? alert.center : null, water: k === "jal" && value ? underWaterAt(value, draw) : null });
  }
  /** What lies over the ground, and what should be in view. */
  function drawing() {
    if (!feeds) return { areas: [], lines: [], dots: [], focus: REGION, reached: null };
    if (key === "all") {
      const parts = ["cyclone", "bhu"].filter((k) => valueOf(k) || (k === "cyclone" ? feeds.cyclone.tracks?.length : feeds.bhu.events?.length)).map(spread);
      return { areas: parts.flatMap((p) => p.areas), lines: parts.flatMap((p) => p.lines).filter((l) => !l.ring && !l.note), dots: parts.flatMap((p) => p.dots), focus: REGION, reached: null };
    }
    const spec = spread(key);
    if (key === "jal") spec.focus = [{ lat: 17.338, lng: 78.43 }, { lat: 17.418, lng: 78.55 }];
    if (key === "cyclone" && !valueOf(key) && !feeds.cyclone.tracks?.length) Object.assign(spec, { focus: SEA, lines: spec.lines.filter((l) => !l.note).map((l) => ({ ...l, color: "#e9f7f4", width: 1.2 })), dots: spec.dots.map((d, i, all) => ({ ...d, r: 2, color: "#e9f7f4", label: i === all.length - 1 ? (feeds.cyclone.before?.name ?? "") + ", the last cyclone" : null })) });
    for (const l of spec.lines) if (l.ring) Object.assign(l, { color: "#eefaf7", faint: false, width: 0.8, dash: true });
    if (key === "landslide" && !valueOf(key)) spec.dots = spec.dots.filter((d) => !/ · 0 mm/.test(d.tip ?? ""));
    return spec;
  }
  function draw() {
    if (!open || !map) return;
    const spec = drawing(), you = where(), zones = mine().map((a) => ({ ring: ring(a.center, a.km), level: a.level }));
    const now = JSON.stringify([key, zones.length && mine(), you, spec.areas.length, spec.lines.length, spec.dots.map((d) => [d.point, d.r, d.large, d.label])]);
    if (now !== drawn) {
      drawn = now;
      // Beside the reader's own dot the name of the city is enough.
      const beside = you && kmBetween(you, city.center) < 9;
      map.affect?.({ ...spec, dots: beside ? spec.dots : [...spec.dots, { point: city.center, r: 5.4, color: "#0a3d62", label: city.name, home: true }] });
      map.rivers?.(key === "jal");
      map.zones?.(zones, you);
    }
    sky?.show(true, SKIES[key], city.id === "hyderabad");
    const level = key === "jal" ? valueOf("jal") : 0;
    if (level !== water) { water = level; map.water?.(level); }
    panel(spec);
    frame(spec);
  }
  /** Moves the camera only when the picture is another one, never while somebody looks around. */
  function frame(spec = drawing()) {
    if (!map) return;
    const list = mine(), you = where(), near = you && list.some((a) => placed(a, you).km < 45), next = JSON.stringify([key, list.map((a) => [a.id, a.update]), !!near]);
    if (next === framed) return;
    const first = !framed; framed = next;
    const area = list.length && key !== "cyclone" && key !== "all" ? [...list.flatMap((a) => ring(a.center, a.km * 0.86, 8)), ...(near ? [you] : [])] : spec.focus; // whoever is near sees both: the area and the own place
    requestAnimationFrame(() => { if (!open || !map) return; map.pad({ top: 58, bottom: Math.min(card.offsetHeight, node.offsetHeight * 0.55), left: 0, right: 0 }); map.lay?.(); map.fit(area, first ? 0 : 1100); });
  }

  // ---------- Words ----------
  function bars() {
    const next = feeds && coming(feeds);
    if (!next?.steps.length) return "";
    const most = Math.max(40, ...next.steps.map((s) => s.wind));
    return h("div", { class: "dv-hours" }, h("small", {}, "Wind in " + city.name + ", km/h"), h("ol", {}, next.steps.map((s) => h("li", {}, h("b", {}, String(s.wind)), h("i", { style: { height: Math.max(3, s.wind / most * 34) + "px" }, class: s.wind >= 62 ? "hard" : s.wind >= 39 ? "fresh" : "" }), h("small", {}, clock.format(s.at).replace(" ", ""))))));
  }
  function reached(spec) {
    const rows = (spec.reached?.groups ?? []).flatMap((g) => g.rows.slice(0, g.inside ? 5 : 4));
    if (!rows.length) return "";
    return h("div", { class: "dv-reached" }, h("h3", {}, "What it reaches"), h("ul", {}, rows.map((r) => h("li", {}, h("button", { type: "button", onclick: () => map?.focus(r.point, 11.5) }, h("i", { style: { "--c": r.color } }), h("span", {}, r.name), h("b", {}, r.text))))), h("small", {}, spec.reached.note));
  }
  function warning(a) {
    const at = placed(a, where()), name = signs[keyOf[a.hazard]].name;
    return h("article", { class: "dv-warning l" + a.level }, h("header", {}, hazardSign(keyOf[a.hazard], 24), h("strong", {}, name + ": " + levelWords[a.level].toLowerCase()), a.test && h("em", {}, "Test")),
      h("p", {}, [a.place, strength(a), untilText(a.until)].filter(Boolean).join(" · ")), at && h("p", { class: "dv-me" }, at.inside ? "You are inside this area." : "You are " + kmText(at.km) + " outside."));
  }
  function panel(spec) {
    // Each hazard speaks only for itself. Another warning that runs gets one line that leads to it.
    const list = mine(), others = running().filter((a) => !list.includes(a)), you = where(), now = verdict(list, you), main = list[0] ?? null, seenAt = sky?.clouds() ?? null, level = list.length ? now.level : levelOf(key);
    const text = JSON.stringify([key, now, list, others, folded, seenAt, feeds && coming(feeds), spec.reached, feeds && KEYS.map(levelOf)]);
    mount(chips, text, () => KEYS.map((k) => h("button", { type: "button", "aria-pressed": String(k === key), class: "l" + (levelOf(k) ?? "x"), onclick: () => pick(k) }, hazardSign(k, 19), NAMES[k], h("i", { "aria-hidden": "true" }))));
    if (shownKey !== key) { shownKey = key; const on = chips.querySelector("[aria-pressed=true]"); if (on) chips.scrollTo({ left: on.offsetLeft - (chips.clientWidth - on.offsetWidth) / 2, behavior: "smooth" }); }
    mount(card, text, () => [
      h("button", { type: "button", class: "dv-head l" + (level ?? "x"), "aria-expanded": String(!folded), onclick: () => { folded = !folded; panel(spec); } }, h("i", { "aria-hidden": "true" }),
        h("span", {}, h("strong", { role: list.length ? "alert" : null }, list.length ? now.title : level === null ? "Checking the readings" : level ? NAMES[key === "all" ? KEYS.slice(1).find((k) => levelOf(k) === level) : key] + (level === 2 ? ": danger possible" : ": keep an eye on it") : key === "all" ? "No danger near you now" : "No " + NAMES[key].toLowerCase() + " danger now"),
          h("small", {}, list.length ? signs[keyOf[now.alert.hazard]].name + ". " + now.detail : key === "all" || !feeds ? city.name + ", live from public feeds" : effect(key, feeds[key], city))), icon("down", 19)),
      folded ? "" : h("div", { class: "dv-body" },
        now.ask && h("button", { type: "button", class: "dv-main", onclick: locate }, icon("center", 20), "Use my location"),
        ...others.slice(0, 2).map((a) => h("button", { type: "button", class: "dv-other l" + a.level, onclick: () => pick(keyOf[a.hazard]) }, hazardSign(keyOf[a.hazard], 21), h("span", {}, signs[keyOf[a.hazard]].name + ": " + levelWords[a.level].toLowerCase()), icon("next", 17))),
        ...list.map(warning),
        main && h("div", { class: "dv-steps" }, h("h3", {}, "What to do"), h("ol", {}, steps[main.hazard][main.level].map((t) => h("li", {}, t)))),
        now.inside && h("button", { type: "button", class: "dv-help", onclick: help }, icon("rescue", 20), "I need help"),
        reached(spec),
        key === "cyclone" && feeds?.cyclone.tracks?.map((t) => { const near = closest(t, city.center); return h("p", { class: "dv-line" }, t.name + (near.forecast ? " may pass " : " passed ") + near.km + " km from " + city.name + "."); }),
        ["all", "cyclone"].includes(key) && !(main?.test) && bars(),
        h("small", { class: "dv-foot" }, seenAt ? "Clouds seen by satellite at " + taken.format(seenAt) + ". " : "", "Forecasts from public weather services. Only the desk sends warnings."))]);
  }

  const urgent = () => [...running()].sort((a, b) => b.level - a.level)[0];
  /** Until somebody chooses, the page shows the most serious warning. */
  function follow() { const a = urgent(), next = a ? keyOf[a.hazard] : "all"; if (!chosen && next !== key) { key = next; drawn = ""; } }
  function pick(k) { chosen = true; if (k === key) { framed = ""; } key = k; draw(); }
  return {
    node,
    get open() { return open; },
    async show(next) {
      city = next; open = true; node.hidden = false; document.body.classList.add("hazards");
      follow();
      drawn = framed = "";
      panel(feeds ? drawing() : { reached: null });
      map = await atlas.lend();
      if (!open) return;
      if (!map) return notify("The map did not load. The words below are current.", true);
      map.fitBox?.();
      draw();
      void loadCityGround(city).then((fresh) => { if (fresh) { drawn = ""; draw(); } });
      try { sky ??= await map.scenery?.(); sky?.changed(() => { if (open) panel(drawing()); }); } catch (error) { console.warn("The satellite ground did not load. " + error.message); }
      draw();
    },
    hide() {
      if (!open) return;
      open = false; chosen = false; node.hidden = true; document.body.classList.remove("hazards");
      if (map) { sky?.show(false); map.affect?.(null); map.zones?.([], null); map.rivers?.(false); if (water) map.water?.((water = 0)); map.pad({ top: 0, bottom: 0, left: 0, right: 0 }); map.fitBox?.(); }
      atlas.back();
    },
    update(next) { if (next.feeds) feeds = next.feeds; if (next.alerts) alerts = next.alerts; if (next.city) city = next.city; if (next.alerts) follow(); draw(); },
  };
}
