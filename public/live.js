import { h, s } from "./dom.js";
import { cities, cityOf } from "./command-cities.js";
import { hazards, series } from "./live-series.js";
import { chart, stamp, status } from "./live-chart.js";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const city = cityOf(params.get("city")) ?? cityOf(sessionStorage.kavachCity) ?? cityOf("hyderabad");
const key = Object.hasOwn(hazards, params.get("hazard")) ? params.get("hazard") : "";
const url = (hazard, id = city.id) => "/admin?city=" + id + (hazard ? "&hazard=" + hazard : "");
sessionStorage.kavachCity = city.id;
document.body.dataset.city = city.id;
document.body.dataset.detail = String(!!key);
$("location").append(...[...cities].sort((a,b) => a.name.localeCompare(b.name))
  .map(c => h("option", { value: c.id, selected: c.id === city.id }, c.name)));
$("location").onchange = e => location.assign(url(key, e.target.value));
$("overview").href = $("back").href = url("");
$("back").hidden = !key;
$("practice").href = url(key || "jal") + "&practice=1";
$("heading").textContent = key ? hazards[key].name : "Control room";
document.title = $("heading").textContent + " · " + city.name + " | Kavach";
const accent = hazards[key]?.color ?? "#155eb3";
document.body.style.setProperty("--accent", accent);

function glyph(id) {
  return s("svg", { width: 23, height: 23, viewBox: "0 0 24 24", "aria-hidden": "true" },
    s("path", { d: hazards[id].path, stroke: "currentColor", "stroke-width": 1.9,
      "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" }));
}
function badge(feed) {
  return h("small", { class: "badge " + feed.status }, status(feed),
    feed.received ? " " + stamp(feed.received).split(" · ")[1] : "");
}
function card(id, row) {
  const hazard = hazards[id];
  return h("a", { href: url(id), class: "signal", style: { "--accent": hazard.color } },
    h("div", { class: "lineup" }, glyph(id), h("h2", {}, hazard.name), badge(row.feed), h("span", { class: "arrow" }, "›")),
    h("div", { class: "reading" }, h("div", {}, h("strong", {}, row.value), h("p", {}, row.label)), chart(row, true)),
    h("small", {}, id === "cyclone" ? "GDACS · " + row.bulletin :
      id === "landslide" ? "Rainfall only · No slope feed" : row.source));
}

function graph(row) {
  return h("article", { class: "graph" },
    h("div", { class: "lineup" }, h("h2", {}, row.title + " (" + row.unit + ")"), badge(row.feed)),
    h("p", {}, row.range + " · IST"), chart(row),
    h("small", {}, row.source, row.feed.at ? " · " + stamp(row.feed.at) : ""));
}

let map, current, homePoints = [], framed = false, rainLayer = false;
function reset() {
  if (!map) return;
  if (key === "bhu") {
    const { lat, lng } = city.center;
    const delta = 2.25 / Math.cos(lat * Math.PI / 180);
    map.fit([{ lat: lat + 2.25, lng: lng + delta }, { lat: lat - 2.25, lng: lng - delta }]);
  } else if (homePoints.length === 1) map.focus(homePoints[0], key === "cyclone" ? 8 : 11);
  else if (homePoints.length) map.fit([city.center, ...homePoints]);
  else map.home(true);
}
function renderMap(row) {
  const pins = [];
  function pin(id, point, label, color = accent) {
    if (!point) return;
    pins.push({ key: id, point, signature: [label,point.lat,point.lng].join("/"),
      build: () => h("div", { class: "locator", style: { "--accent": color } }, h("span", {}, label)) });
  }
  if (!key) pin("city", city.center, city.name);
  if (key === "bhu") {
    pin("center", city.center, city.name + (row.events?.length === 0 ? " · 0 events" : ""));
    row.events?.forEach((event, i) => pin("event" + i, event.point, "M " + (event.magnitude ?? "?")));
  } else if (key) {
    if (row.secondary?.point && (rainLayer || !row.point))
      pin("rain", row.secondary.point, "Rain · " + row.secondary.value);
    else pin("grid", row.point, row.value);
    row.points?.forEach((point,i) => pin("storm" + i, point, point.name, "#af4316"));
  }
  const caption = $("mapCaption");
  if (key === "jal" && row.point && row.secondary.point) {
    caption.replaceChildren(...["River grid", "Rain grid"].map((label, i) =>
      h("button", { "aria-pressed": String(rainLayer === !!i), onclick: () => {
        rainLayer = !!i;
        framed = false;
        renderMap(current);
        caption.children[i].focus();
      } }, label)));
  } else {
    caption.textContent = !key ? city.name + " · " + city.state :
      key === "jal" && !row.point && row.secondary.point ? "Precipitation grid · No river data" :
      row.map + (pins.length ? "" : " · No locations available");
  }
  if (!map) return;
  map.pins(pins);
  homePoints = pins.filter(p => p.key !== "city" && p.key !== "center").map(p => p.point);
  if (!framed && (!key || pins.length)) {
    framed = true;
    reset();
  }
}
function render(snapshot) {
  const all = series(snapshot);
  current = all[key];
  renderMap(current);
  const feeds = (key ? [current, current.secondary].filter(Boolean) : Object.values(all)).map(r => r.feed);
  const state = feeds.some(f => f.status === "loading") ? "Connecting" :
    feeds.every(f => f.status === "unavailable") && !(snapshot?.storms && (!key || key === "cyclone")) ? "Feeds unavailable" :
    feeds.every(f => f.status === "fresh") && (key && key !== "cyclone" || snapshot?.storms) ? "Live feeds" : "Partial feeds";
  $("connection").textContent = state;
  $("connection").className = state === "Live feeds" ? "online" : "";
  if (!key) {
    $("summary").textContent = "4 hazard monitors";
    $("signals").replaceChildren(...Object.entries(all).map(([id, row]) => card(id, row)));
    return;
  }
  const row = current;
  $("summary").replaceChildren(h("strong", {}, row.value), h("span", {}, row.label));
  const context = h("section", { class: "context" }, h("p", {}, row.note));
  if (key === "cyclone") {
    context.append(h("strong", {}, "GDACS · " + row.bulletin));
    if (snapshot?.storms) context.append(h("small", {}, "Checked " + stamp(snapshot.storms.at)));
  }
  if (key === "landslide" && row.archive != null)
    context.append(h("strong", {}, row.archive + " historical records within 100 km"), h("small", {}, "NASA Global Landslide Catalog archive"));
  if (key === "bhu" && row.events) {
    context.append(h("strong", {}, row.events.length ? "Nearby events" : "No events in this catalogue window"));
    for (const e of row.events) context.append(h("button", { class: "event", onclick: () => map?.focus(e.point, 9) },
      "M " + (e.magnitude ?? "?") + " · " + (e.place ?? "Location unnamed") + " · " + e.km + " km", h("small", {}, stamp(e.time))));
  }
  $("signals").replaceChildren(graph(row), context, ...(row.secondary ? [graph(row.secondary)] : []));
}

render();
import("./map.js").then(({ createMap }) => createMap($("map"), { mode() {}, pick() {} })).then(result => {
  map = result;
  map.setCity({ ...city, radiusKm: 45 });
  map.home(true);
  $("closer").onclick = () => map.zoom(1);
  $("farther").onclick = () => map.zoom(-1);
  $("resetView").onclick = reset;
  renderMap(current);
}).catch(error => {
  console.warn("Monitoring map unavailable", error);
  $("map").textContent = "Map unavailable. Monitoring data remains accessible.";
});

const session = sessionStorage.kavachSession ||= crypto.randomUUID().replaceAll("-", "");
let timer, fetching = false, previous;
async function refresh() {
  if (fetching || document.hidden) return;
  clearTimeout(timer);
  fetching = true;
  let snapshot = null;
  try {
    const response = await fetch("/api/v1/environment/" + city.id, {
      headers: { "x-session-id": session }, cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (response.ok) snapshot = await response.json();
  } catch { /* Disconnects must not leave the live indicator on. */ }
  fetching = false;
  const signature = JSON.stringify(snapshot);
  if (signature !== previous) render(snapshot);
  previous = signature;
  const pending = Object.values(snapshot?.feeds ?? {}).some(f => f.status === "loading");
  timer = setTimeout(refresh, pending ? 3000 : 60000);
}
document.addEventListener("visibilitychange", refresh);
window.addEventListener("pageshow", refresh);
void refresh();
