import { h, mount } from "./dom.js";
import { day, feedReader, quakeName } from "./live-series.js";
import { chart, stamp } from "./live-chart.js";
import { groundTrace } from "./live-trace.js";
import { plainWords } from "./plain-words.js";

// The desk owns the map, city and pages. This module only reads public feeds and never adds a report.
export function commandMonitor({ read, render, locate }) {
  let city, key;
  const reader = feedReader(read, render, () => document.hidden);
  document.addEventListener("visibilitychange", reader.refresh);
  function stop() {
    city = null;
    reader.stop();
  }
  function select(next, hazard) {
    key = hazard;
    city = next;
    void reader.start(city);
  }
  const every = ["jal", "bhu", "cyclone", "landslide"];
  /** Where the readings on screen come from, for the map. */
  const pins = () => key === "all" ? ["jal", "bhu"].flatMap(pinsOf) : pinsOf(key);
  function pinsOf(key) {
    const row = reader.feeds[key], list = [];
    function pin(id, point, label) {
      if (!point) return;
      list.push({ key: "source:" + id, point, signature: label,
        build: () => h("div", { class: "feed-pin" }, h("span", {}, label)) });
    }
    if (key === "bhu") {
      row.events?.forEach((e, i) => pin("event" + i, e.point, quakeName(e)));
      if (row.last && !row.events.length) pin("last", row.last.point, quakeName(row.last) + " · " + day.format(row.last.time));
    } else if (row) {
      pin("grid", row.point, row.value);
      row.points?.forEach((p, i) => pin("storm" + i, p, p.name));
    }
    return list;
  }
  function graph(row) {
    return h("section", {class:"feed-chart"},
      h("h2",{},row.title + " (" + row.unit + ")"),
      h("small",{},row.range + " · IST"), chart(row),
      h("small",{},row.source, row.feed.at ? " · " + stamp(row.feed.at) : "",
        row.feed.status === "cached" ? " · Cached" : ""));
  }
  /** The ground sensor. It stands far away, so it is never compared with a limit for this city. */
  function groundSection() {
    return h("section", {class:"feed-chart"},
      h("h2",{},"Live ground movement"), h("small",{},"Last 2 minutes · real sensor"), groundTrace("large", h("div",{class:"empty-plot"},"Waiting for the sensor")),
      h("small",{},"This sensor is about 1,150 km from Hyderabad. It shows live ground movement there and never raises an alert here."));
  }
  function context(row) {
    const words = plainWords(key, row);
    const info = h("section",{class:"feed-context"},
      h("h2",{},row.label), h("strong",{},row.value), words && h("b",{class:"in-words l"+words.level},words.text), h("p",{},row.note));
    if (key === "cyclone") {
      info.append(h("b",{},"GDACS · " + row.bulletin));
      if (row.bulletinAt) info.append(h("small",{},"Checked " + stamp(row.bulletinAt)));
    }
    if (key === "landslide" && row.archive != null)
      info.append(h("b",{},row.archive + " historical records within 100 km"), h("small",{},"NASA Global Landslide Catalog archive"));
    if (key === "bhu" && row.events) {
      if (!row.events.length) info.append(h("b",{},row.last ? "None in the past 24 hours. Last nearby:" : "None in the past 30 days"));
      for (const e of row.events.length ? row.events : row.last ? [row.last] : []) info.append(h("button", { class:"link", onclick: () => locate(e.point) },
        quakeName(e) + " · " + (e.place ?? "Location unnamed") + " · " + e.km + " km · " + stamp(e.time)));
    }
    return info;
  }
  const link = (href, name) => h("a", {href, target:"_blank", rel:"noopener"}, name);
  const credits = () => h("small",{class:"feed-credits"}, "Public data · ", link("https://open-meteo.com/","Open-Meteo"),
    " · ", link("https://pae-paha.pacioos.hawaii.edu/erddap/info/ncep_global/index.html","NOAA GFS via PacIOOS"),
    " · ", link("https://global-flood.emergency.copernicus.eu/","GloFAS"),
    " · ", link("https://www.seismicportal.eu/","EMSC-CSEM SeismicPortal (CC BY 4.0)"),
    " · ", link("https://doi.org/10.7914/SN/II","Global Seismograph Network via EarthScope"),
    " · ", link("https://www.gdacs.org/","GDACS"));
  /** The charts under the reports. They stay connected whether or not a test runs. */
  function readings() {
    const node = h("section", {class:"feeds"});
    return {node, update() {
      if (key === "all") return void mount(node, "all" + JSON.stringify(every.map((k) => reader.feeds[k])), () => [
        h("div",{class:"title"},h("h2",{},"Live readings")),
        h("div",{class:"row-of two feed-row"},graph(reader.feeds.jal), groundSection()),
        h("div",{class:"row-of two feed-row"},every.slice(2).map((k) => graph(reader.feeds[k]))), credits()]);
      const row = reader.feeds[key];
      node.hidden = !row;
      if (row) mount(node, key + JSON.stringify(row), () => [
        h("div",{class:"title"},h("h2",{},"Live readings")),
        h("div",{class:"row-of two feed-row"},graph(row),context(row)),
        key === "bhu" && groundSection(), row.secondary && graph(row.secondary), credits(),
      ]);
    }};
  }
  return {select, stop, refresh: () => reader.refresh(), pins, readings, get feeds() { return reader.feeds; }};
}
