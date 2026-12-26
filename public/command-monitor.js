import { h, mount } from "./dom.js";
import { icon } from "./command-art.js";
import { feedReader } from "./live-series.js";
import { chart, stamp } from "./live-chart.js";

// The desk owns the map, city, navigation and mode. This module only reads public feeds.
export function commandMonitor({ read, render, getMap }) {
  let city, key, rain = false, visible = true, framed = false;
  const $ = id => document.getElementById(id);
  const reader = feedReader(read, render, () => document.hidden);
  document.addEventListener("visibilitychange", reader.refresh);
  function stop() {
    city = null;
    reader.stop();
  }
  function select(next, hazard) {
    key = hazard;
    framed = rain = false;
    visible = true;
    city = next;
    void reader.start(city);
  }
  function selected() {
    const row = reader.feeds[key];
    return row.secondary?.point && (rain || !row.point) ? row.secondary : row;
  }
  function pins() {
    const row = selected(), list = [];
    function pin(id, point, label) {
      if (!point) return;
      list.push({ key: "source:" + id, point, signature: label,
        build: () => h("div", { class: "feed-pin" }, h("span", {}, label)) });
    }
    if (key === "bhu") {
      pin("center", city.center, city.name + (row.events?.length === 0 ? " · 0 events" : ""));
      row.events?.forEach((e, i) => pin("event" + i, e.point, "M " + (e.magnitude ?? "?")));
    } else {
      pin("grid", row.point, row.value);
      row.points?.forEach((p, i) => pin("storm" + i, p, p.name));
    }
    return list;
  }
  function frame() {
    const map = getMap();
    if (!map || !city) return;
    map.pad({top: 58, bottom: 50});
    const points = pins().map(p => p.point);
    if (key === "bhu") {
      const {lat, lng} = city.center, d = 2.25 / Math.cos(lat * Math.PI / 180);
      map.fit([{lat:lat + 2.25, lng:lng + d}, {lat:lat - 2.25, lng:lng - d}]);
    } else if (points.length > 1) map.fit([city.center, ...points]);
    else if (points.length) map.focus(points[0], key === "cyclone" ? 8 : 11);
    else map.home(true);
    framed = points.length > 0;
  }
  function draw() {
    const row = reader.feeds[key], active = selected(), map = getMap();
    const caption = active === row ? row.map : "Precipitation grid";
    const menu = $("layers");
    function layer(label, pressed, click) {
      return h("button", { type:"button", "aria-pressed": String(pressed), onclick: () => {
        click();
        menu.open = false;
        draw();
        frame();
      } }, icon("pin",18), label, h("i",{},icon("check",14)));
    }
    const grids = key === "jal" && row.point && row.secondary.point;
    menu.replaceChildren(h("summary",{},icon("layers",19), "Map layers", icon("map-chevron",16)),
      h("div",{class:"drop"}, grids ? [
        layer("River flow", !rain, () => { rain = false; visible = true; }),
        layer("Rainfall", rain, () => { rain = true; visible = true; }),
      ] : layer("Source markers", visible, () => { visible = !visible; })));
    $("legend").replaceChildren(h("span",{}, icon("info",15), visible ? caption : "Markers hidden"));
    mount($("brief"), "live:" + key + active.value, () => h("span",{},active.label,h("strong",{},active.value)));
    if (map) {
      map.pins(visible ? pins() : []);
      if (!framed && !(key === "jal" && city.id === "hyderabad" && map.musi)) frame();
    }
  }
  function graph(row) {
    return h("section", {class:"feed-chart"},
      h("h2",{},row.title + " (" + row.unit + ")"),
      h("small",{},row.range + " · IST"), chart(row),
      h("small",{},row.source, row.feed.at ? " · " + stamp(row.feed.at) : "",
        row.feed.status === "cached" ? " · Cached" : ""));
  }
  function context(row) {
    const info = h("section",{class:"feed-context"},
      h("h2",{},row.label), h("strong",{},row.value), h("p",{},row.note));
    if (key === "cyclone") {
      info.append(h("b",{},"GDACS · " + row.bulletin));
      if (row.bulletinAt) info.append(h("small",{},"Checked " + stamp(row.bulletinAt)));
    }
    if (key === "landslide" && row.archive != null)
      info.append(h("b",{},row.archive + " historical records within 100 km"), h("small",{},"NASA Global Landslide Catalog archive"));
    if (key === "bhu" && row.events) {
      if (!row.events.length) info.append(h("b",{},"No events in this catalogue window"));
      for (const e of row.events) info.append(h("button", { class:"link", onclick: () => getMap()?.focus(e.point,9) },
        "M " + (e.magnitude ?? "?") + " · " + (e.place ?? "Location unnamed") + " · " + e.km + " km · " + stamp(e.time)));
    }
    return info;
  }
  function page(tab, name) {
    const node = h("div", {class:tab === "dashboard" ? "page dash" : "page"});
    return {node, update() {
      if (tab !== "dashboard") {
        node.replaceChildren(h("h1",{},name),h("p",{}, "No operational " + name.toLowerCase() + " feed is connected for " + city.name + "."),
          h("p",{}, "Raise the test meter to its threshold to open exercise reports and crews."));
        return;
      }
      const row = reader.feeds[key];
      mount(node, JSON.stringify(row), () => [
        h("div",{class:"row-of two feed-row"},graph(row),context(row)),
        row.secondary && graph(row.secondary),
        h("small",{class:"feed-credits"}, "Public data · ",
          h("a",{href:"https://open-meteo.com/",target:"_blank",rel:"noopener"},"Open-Meteo"),
          " · ", h("a",{href:"https://global-flood.emergency.copernicus.eu/",target:"_blank",rel:"noopener"},"GloFAS"),
          " · ", h("a",{href:"https://earthquake.usgs.gov/",target:"_blank",rel:"noopener"},"USGS"),
          " · ", h("a",{href:"https://www.gdacs.org/",target:"_blank",rel:"noopener"},"GDACS")),
      ]);
    }};
  }
  return {select, stop, frame, draw, page, get feeds() { return reader.feeds; }};
}
