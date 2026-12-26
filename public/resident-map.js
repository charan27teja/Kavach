import { h } from "./dom.js";
import { icon } from "./command-art.js";
import { finder } from "./command-directory.js";
import { cityOf } from "./command-cities.js";
import { markers } from "./command-map.js";
import { scene } from "./practice.js";
import { artOf, desks as peharas } from "./hazard-desks.js";
import { layers } from "./hazards.js";
import { createMap } from "./map.js";
import { metres } from "./roads.js";

export function residentMap({ notify, changeCity, onPin, nearby }) {
  const $ = id => document.getElementById(id);
  let lent = false, waiting = [], testing = false, map, city, key, pin, selecting, examples, files, enabled, previousFocus;
  const button = (label, symbol, onclick) => h("button", { type: "button", "aria-label": label, onclick }, icon(symbol, 22));
  const full = button("Full map", "map-expand", () => expand(!document.body.classList.contains("wide")));
  function expand(wide) {
    document.body.classList.toggle("wide", wide);
    full.setAttribute("aria-label", wide ? "Exit full map" : "Full map");
    full.replaceChildren(icon(wide ? "map-collapse" : "map-expand", 22));
  }
  $("mapTools").append(full, button("Zoom in", "map-plus", () => map?.zoom(1)),
    button("Zoom out", "map-minus", () => map?.zoom(-1)), button("Show city", "map-fit", () => map?.home()));
  document.querySelector(".credits summary").replaceChildren(icon("map-info"));
  const summary = (symbol, label) => h("summary", {}, icon(symbol), label, icon("map-chevron", 16));
  function configure(next, shield, point) {
    city = next;
    key = shield;
    pin = point;
    document.body.dataset.city = city.id;
    const { map: info, layers: own } = peharas[key];
    enabled = new Set(["heat", ...own.filter(k => k !== "crews")]);
    $("region").replaceChildren(summary("map-city", city.name), h("div", { class: "drop cities" }));
    $("region").ontoggle = () => {
      if (!$("region").open) return;
      const list = finder({ plain: true, wears: () => artOf(key), current: city.id, open: id => {
        $("region").open = false;
        changeCity(cityOf(id));
        if (id !== "hyderabad") notify("Street detail is limited outside Hyderabad in this offline map.");
      } });
      $("region").lastChild.replaceChildren(list.node);
      list.focus();
    };
    $("layers").replaceChildren(summary(info.icon, info.name), h("div", { class: "drop" },
      [...enabled].map(id => h("button", { type: "button", "aria-pressed": "true", onclick(event) {
        if (enabled.has(id)) enabled.delete(id); else enabled.add(id);
        event.currentTarget.setAttribute("aria-pressed", String(enabled.has(id)));
        draw();
      } }, icon(id === "heat" ? info.icon : layers[id].icon, 21), id === "heat" ? info.layer : layers[id].label, h("i", {}, icon("check", 14))))));
    $("legend").replaceChildren(h("span", { class: "key" }, h("strong", {}, icon(info.icon), info.key),
      info.steps.map((label, n) => h("span", {}, h("span", { class: "level-symbol" }, icon(info.stepIcons[n]), h("i", { class: "g" + (n + 1) })), label))));
    if (files) examples = scene(city, key, files[0], files[1].cities);
    if (map) {
      map.setCity({ center: city.center, name: city.name, radiusKm: 45 });
      if (point) map.focus(point, 15); else map.home(true);
    }
    draw();
  }
  function draw() {
    // Relief points and hospitals are always there. Reports, closed roads and an epicentre exist only while a test runs.
    const reports = testing ? examples?.reports.filter(r => !r.later && r.report.point) ?? [] : [];
    const cells = reports.filter(r => r.grade).map(r => ({ ...r.report.point, id: r.report.clientReportId, level: r.grade, size: .7, count: 1 }));
    const close = pin && reports.filter(r => metres(pin, r.report.point) <= 2000).length;
    nearby(pin && examples && testing ? close + " test " + (close === 1 ? "report" : "reports") + " within 2 km" : "");
    $("legend").classList.toggle("nokey", !enabled.has("heat"));
    if (!map || lent) return;
    const kinds = [...enabled].map(k => layers[k]?.kind).filter(Boolean);
    const { list } = markers({
      reports: [], units: [], draft: pin,
      places: examples?.places.filter(p => kinds.includes(p.kind)) ?? [],
      closures: testing && enabled.has("closures") ? examples?.closures ?? [] : [],
      quakes: testing && enabled.has("quakes") ? examples?.quakes ?? [] : [],
      act: { place: p => {
        if (selecting) return finish(p.point);
        map.focus(p.point, 16);
        notify(p.name + (p.why ? " · " + p.why : ""));
      } },
    });
    if (enabled.has("heat")) for (const r of reports) {
      const label = r.report.landmark || city.name;
      const info = peharas[key].map;
      const level = info.steps[r.grade - 1] || "Level unknown";
      list.push({ key: "sample-" + r.report.clientReportId, signature: key, point: r.report.point,
        build: () => h("div", { class: "spot" }, h("button", { class: "example-pin", type: "button",
          title: label + " · " + level, "aria-label": "Report, " + label + ", " + level,
          onclick: () => selecting ? finish(r.report.point) : notify(label + " · " + level) },
          icon(info.icon, 19))) });
    }
    map.pins(list);
    const heat = enabled.has("heat") ? cells : [];
    if (!map.danger?.(heat, artOf(key), testing && enabled.has("quakes") ? examples?.quakes.map(q => q.point) ?? [] : []))
      map.heat(heat, heat.length ? "depth" : "off", 44);
  }
  function setPin(p) {
    pin = p;
    if (pin && !lent) map?.focus(pin, 15.6);
    draw();
  }
  function finish(point) {
    const callback = selecting;
    if (!callback) return;
    selecting = null;
    map.select(false);
    document.body.classList.remove("picking");
    $("picking").hidden = true;
    $("panel").inert = false;
    $("top").inert = false;
    previousFocus?.focus({ preventScroll: true });
    if (point) callback({ lat: point.lat, lng: point.lng });
  }
  function pick(callback = onPin) {
    if (!map) return notify("The map is loading. You can still enter a landmark.");
    previousFocus = document.activeElement;
    selecting = callback;
    map.select(true);
    document.body.classList.add("picking");
    $("panel").inert = true;
    $("top").inert = true;
    const centre = h("button", { type: "button", class: "soft", onclick: () => finish(map.center()) }, "Use centre");
    $("picking").replaceChildren(h("span", {}, "Tap the map to set a pin"), centre,
      h("button", { type: "button", class: "soft", onclick: () => finish() }, "Cancel"));
    $("picking").hidden = false;
    centre.focus();
  }
  const menus = [$("region"), $("layers"), $("switch"), document.querySelector(".credits")];
  document.addEventListener("pointerdown", event => { for (const menu of menus) if (!menu.contains(event.target)) menu.open = false; });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    const menu = menus.find(d => d.open);
    if (menu) { menu.open = false; menu.querySelector("summary").focus(); }
    else if (selecting) finish();
    else expand(false);
  });
  Promise.all(["places", "practice"].map(name => fetch("/pehara/" + name + ".json").then(r => r.json())))
    .then(data => { files = data; examples = scene(city, key, files[0], files[1].cities); draw(); })
    .catch(() => notify("Map overlays are unavailable."));
  createMap($("map"), { mode() {}, select() {}, pick: finish, localOnly: true }).then(result => {
    map = result;
    map.setCity({ center: city.center, radiusKm: 45, name: city.name });
    if (pin && !lent) map.focus(pin, 15); else map.home(true);
    draw();
    for (const ready of waiting.splice(0)) ready(map);
  }).catch(() => { for (const ready of waiting.splice(0)) ready(null); notify("Map unavailable. Use GPS or describe the location."); });
  /** The page of hazards uses the same map. While it has it, nothing is drawn or moved from here. */
  function lend() {
    lent = true;
    if (!map) return new Promise((ready) => waiting.push(ready));
    map.pins([]);
    if (!map.danger?.([], artOf(key), [])) map.heat([], "off", 44);
    return Promise.resolve(map);
  }
  function back() { if (!lent) return; lent = false; if (!map) return; if (pin) map.focus(pin, 15); else map.home(true); draw(); }
  return { configure, pick, lend, back, setPin, setTesting(next) { if (next !== testing) { testing = next; draw(); } }, focus: p => map?.focus(p, 16), collapse: () => expand(false) };
}
