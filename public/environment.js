import { h } from "./dom.js";

const stamp = ms => new Date(ms).toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
}) + " IST";
const utcDate = ms => new Date(ms).toLocaleDateString("en-IN", { timeZone: "UTC", month: "short", day: "numeric" });
function reading(title, feed, render) {
  const { status, received, at, data } = feed;
  const card = h("article", { class: "reading " + status },
    h("div", { class: "bar" }, h("strong", {}, title), h("small", {}, status)));
  if (!data) card.append(h("p", {}, status === "loading" ? "Checking source…" : "Data unavailable"));
  else card.append(...render(data, at), h("small", {}, "Fetched " + stamp(received)));
  return card;
}
export function showEnvironment(api, region) {
  const root = document.getElementById("conditions"), readings = document.getElementById("readings");
  root.hidden = false;
  let request = 0, timer;
  async function refresh() {
    const id = ++request;
    clearTimeout(timer);
    document.getElementById("location").textContent = region.selectedOptions[0].text + " conditions";
    let delay = 60000;
    try {
      const { feeds } = await api.request("v1/environment/" + region.value);
      if (id !== request) return;
      if (Object.values(feeds).some(f => f.status === "loading")) delay = 2500;
      readings.replaceChildren(
        reading("Weather model", feeds.weather, (d, at) => [
          h("b", {}, d.temperatureC + " °C"),
          h("p", {}, d.humidityPct + "% humidity · " + d.windKmh + " km/h wind"),
          h("p", {}, d.forecastMm + " mm precipitation forecast over 24 h ending " + stamp(d.forecastEnd)),
          h("small", {}, "Model time " + stamp(at)),
        ]),
        reading("River model", feeds.river, (d, at) => [
          h("b", {}, d.dischargeM3s[0] + " m³/s"),
          h("p", {}, "Estimated flow for " + utcDate(at) + " UTC. Next two dates in m³/s"),
          h("p", {}, d.dischargeM3s.slice(1).map((n, i) => utcDate(at + (i + 1) * 86400000) + " · " + (n ?? "unavailable")).join(" / ")),
          h("small", {}, "Approximate grid. No measured water level or flood confirmation."),
        ]),
        reading("EMSC earthquakes", feeds.quakes, ({ count, latest, withinKm }, at) => [
          h("b", {}, count + " reported"),
          h("p", {}, "Within " + withinKm + " km over 24 h ending " + stamp(at)),
          h("p", {}, latest ? (latest.magnitude === null ? "Magnitude unknown" : "M " + latest.magnitude)
            + " · " + latest.km + " km away · " + stamp(latest.time) : "No matching entries in this catalog."),
          latest?.place ? h("small", {}, latest.place) : "",
        ]),
      );
    } catch {
      if (id === request) readings.textContent = "Could not refresh conditions. Retrying automatically.";
    } finally {
      if (id === request) timer = setTimeout(refresh, delay);
    }
  }
  region.addEventListener("change", () => {
    readings.textContent = "Checking conditions…";
    void refresh();
  });
  document.getElementById("report").addEventListener("reset", () => queueMicrotask(() => {
    readings.textContent = "Checking conditions…";
    void refresh();
  }));
  void refresh();
}
