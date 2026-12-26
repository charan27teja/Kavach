// The resident's view of the same forecast the control room uses: is it safe, what is coming, what to do.
// The advice is shortened from India Meteorological Department (floods) and National Disaster Management Authority (cyclones).
import { h, mount } from "./dom.js";
import { series } from "./live-series.js";
import { outlook, whenText } from "./outlook.js";

export const advice = {
  ready: ["Keep your phone charged.", "Keep an emergency kit and your documents ready.", "Know the safe way to the nearest shelter."],
  water: ["Don't walk or drive through flood water.", "Stay away from drains, culverts and fallen power lines.", "If water rises, move to higher ground. Don't wait."],
  wind: ["Keep doors and windows shut.", "Bring small, loose things inside.", "Stay away from broken poles and hanging wires."],
};
const sources = { water: ["India Meteorological Department", "https://mausam.imd.gov.in/raipur/docs/flood.pdf"], wind: ["National Disaster Management Authority", "https://revenue.py.gov.in/downloads/dm/NDMA%20-%20Cyclone%20-%20Does%20and%20Donts.pdf"] };

/** What to tell a resident. Missing data never becomes "calm". */
export function safety(feeds, now = Date.now()) {
  const view = outlook(feeds, now), { rain, wind, river, temperature } = view, topics = [], coming = [];
  if (!rain && !wind && !river) return { level: null, title: "No forecast right now", coming, facts: [], topics: ["water"], missing: true };
  if (rain?.level) { topics.push("water"); coming.push(rain.words + ", " + rain.value + " mm in 24 hours" + (rain.detail ? ". " + rain.detail : "")); }
  if (river?.level) { if (!topics.includes("water")) topics.push("water"); coming.push("River " + river.words.split(" · ").at(-1)); }
  if (wind?.level) { topics.push("wind"); coming.push(wind.words + ", up to " + Math.round(wind.value) + " km/h " + whenText(wind.at, now)); }
  const missing = !rain || !wind || !river;
  const facts = [["Rain", rain ? rain.value + " mm" : "Unknown"], ["Wind", wind ? "Up to " + Math.round(wind.value) + " km/h" : "Unknown"],
    ["Temperature", temperature ? Math.round(temperature.low) + "–" + Math.round(temperature.value) + " °C" : "Unknown"]];
  return { level: view.level, title: view.level === 2 ? "Danger possible in the next 24 hours" : view.level === 1 ? "Be ready in the next 24 hours" : missing ? "Calm so far, but part of the forecast is missing" : "Calm for the next 24 hours",
    coming, facts, topics: topics.length ? topics : ["ready"], missing };
}

export function safetyCard() {
  const node = h("section", { class: "safety", "aria-label": "Safety for the next 24 hours" });
  let place = "", answer, running = [], open = false;
  function draw() {
    const s = answer ?? { level: null, title: "Checking the forecast…", coming: [], facts: [], topics: [] };
    node.className = "safety l" + (s.level ?? "x");
    mount(node, JSON.stringify([place, s, running]), () => {
      const tips = s.topics.flatMap((t) => advice[t]), from = s.topics.map((t) => sources[t]).filter(Boolean);
      const more = tips.length > 0 && h("details", { ontoggle: (e) => { open = e.currentTarget.open; } }, h("summary", {}, s.level ? "What to do" : "How to be ready"),
        h("ul", {}, tips.map((t) => h("li", {}, t))), h("p", {}, "In an emergency call ", h("a", { href: "tel:112" }, "112"), "."),
        from.length > 0 && h("small", {}, "Advice from ", from.map(([name, href], n) => [n ? " and " : "", h("a", { href, target: "_blank", rel: "noopener" }, name)])));
      if (more && (open || s.level > 0)) more.open = true;
      return [h("div", { class: "safety-head" }, h("i", { "aria-hidden": "true" }), h("div", {}, h("strong", { role: s.level ? "alert" : null }, s.title), h("small", {}, place))),
        s.coming.length > 0 && h("ul", { class: "coming" }, s.coming.map((t) => h("li", {}, t))),
        s.facts.length > 0 && h("dl", {}, s.facts.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v)))), more,
        running.length > 0 && h("p", { class: "practice" }, "Practice test running: " + running.join(", ") + ". The markers on the map are not real.")];
    });
  }
  draw();
  return { node, clear(name) { place = name; answer = undefined; draw(); }, test(names) { running = names; draw(); },
    update(snapshot, name) { place = name; answer = safety(series(snapshot)); draw(); } };
}
