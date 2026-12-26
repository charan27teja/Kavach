// One line under the monitoring map: what is live, how old the picture of the clouds is, and the wind of the next hours in the city.
import { h, mount } from "./dom.js";

const clock = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
/** The wind and rain of the city, now and in up to eight steps of the next 24 hours. Null without a forecast. */
export function coming({ cyclone, landslide }) {
  if (!["fresh", "cached"].includes(cyclone?.feed?.status) || !Number.isFinite(cyclone.amount) || !cyclone.times?.length) return null;
  const every = Math.max(1, Math.round(cyclone.times.length / 8)), steps = [];
  for (let i = every - 1; i < cyclone.times.length; i += every) {
    const rain = (landslide?.values ?? []).slice(i - every + 1, i + 1);
    if (!Number.isFinite(cyclone.values[i])) continue;
    steps.push({ at: cyclone.times[i], wind: Math.round(cyclone.values[i]), rain: rain.length && rain.every(Number.isFinite) ? Math.round(rain.reduce((a, b) => a + b, 0) * 10) / 10 : null });
  }
  return { wind: Math.round(cyclone.amount), saved: cyclone.feed.status === "cached", steps };
}

export function liveStrip() {
  const node = h("section", { id: "livestrip", hidden: true, "aria-label": "Live conditions" });
  return { node, show(on, city, feeds, clouds) {
    if (node.hidden !== !on) node.hidden = !on;
    if (!on) return;
    const now = coming(feeds);
    mount(node, JSON.stringify([city, now, clouds]), () => [
      h("div", { class: "live" }, h("i", { "aria-hidden": "true" }), h("strong", {}, now?.saved || !now ? "Last received" : "Live")),
      h("div", {}, h("strong", {}, clouds ? clock.format(clouds) : "—"), h("small", {}, clouds ? "Clouds seen by satellite" : "Waiting for the satellite")),
      h("div", {}, h("strong", {}, now ? now.wind + " km/h" : "—"), h("small", {}, now ? "Wind in " + city + ", NOAA".repeat(feeds.cyclone.source === "NOAA GFS") : "No wind reading")),
      now && h("ol", { "aria-label": "Wind in the next hours, in km/h" }, now.steps.map((s) => h("li", {}, h("small", {}, clock.format(s.at)), h("b", {}, String(s.wind)), s.rain > 0 && h("em", {}, s.rain + " mm")))),
      now && h("small", { class: "unit" }, "km/h")]);
  } };
}
