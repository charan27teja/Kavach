// Only provider samples enter this view. Missing values must survive as gaps.
export const hazards = {
  jal: { name: "Floods", color: "#1164be", path: "M3 7q3-3 6 0t6 0t6 0 M3 12q3-3 6 0t6 0t6 0 M3 17q3-3 6 0t6 0t6 0" },
  bhu: { name: "Earthquakes", color: "#b14d19", path: "M2 12h5l2-5 3 13 3-17 2 9h5" },
  cyclone: { name: "Cyclones", color: "#7051ba", path: "M18 2C4 2 3 18 12 18a6 6 0 1 0 0-12c9 0 8 16-6 16 M12 10a2 2 0 1 0 .01 0" },
  landslide: { name: "Landslides", color: "#087768", path: "M2 19 10 5l5 8 2-4 5 10H2 M7 11l3 1 2-3" },
};
const hour = 3600000;
export const metric = (v, unit) => Number.isFinite(v) ? v + " " + unit : "—";
const point = grid => grid && ({ lat: grid.latitude, lng: grid.longitude });
export function series(snapshot) {
  const missing = { status: snapshot === undefined ? "loading" : "unavailable" };
  const { weather = missing, river = missing, quakes = missing } = snapshot?.feeds ?? {};
  const storms = snapshot?.storms;
  const rain = weather.data, flow = river.data, catalog = quakes.data;
  const rainfall = {
    source: "Open-Meteo", title: "Hourly precipitation", feed: weather, unit: "mm", bars: true,
    value: metric(rain?.forecastMm, "mm"), label: "24-hour rain forecast", point: point(rain?.grid),
    times: rain?.times, values: rain?.rainMm, range: "Next 24 hourly totals",
  };
  // Bins are anchored to the catalogue's generation time, including the newest endpoint.
  const times = catalog && Array.from({ length: 24 }, (_, i) => quakes.at - (23 - i) * hour);
  const counts = times?.map((end, i) => catalog.events.filter(e =>
    (e.time > end - hour || (i === 0 && e.time === end - hour)) && e.time <= end).length);
  return {
    jal: {
      source: "Open-Meteo · GloFAS", title: "Modelled river discharge", feed: river, unit: "m³/s",
      value: metric(flow?.dischargeM3s[0], "m³/s"), label: "Daily model estimate", point: point(flow?.grid),
      times: flow?.times, values: flow?.flow, range: "7 past days · today · 2 forecast days", secondary: rainfall,
      map: "River model grid", note: "Daily mean flow at the model grid. This does not measure water height or show inundation.",
    },
    bhu: {
      source: "USGS", title: "Earthquakes per hour", feed: quakes, unit: "events", bars: true,
      value: metric(catalog?.count, catalog?.count === 1 ? "event" : "events"), label: "Within 250 km · past 24h",
      times, values: counts, range: "Past 24 hours", events: catalog?.events,
      map: "Earthquake catalogue · 250 km", note: "USGS reports earthquake events. A station waveform requires a separate seismic feed.",
    },
    cyclone: {
      source: "Open-Meteo", title: "Local wind at 10 m", feed: weather, unit: "km/h",
      value: metric(rain?.windKmh, "km/h"), label: "Current model wind", point: point(rain?.grid),
      times: rain?.times, values: rain?.windSeries, range: "Next 24 hours", points: storms?.points,
      map: "Wind grid · GDACS locations", note: "Local wind is a weather forecast. GDACS reports cyclones affecting India separately.",
      bulletin: storms ? (storms.names.length ? storms.names.join(", ") : "No current India entries") : "India bulletin unavailable",
    },
    landslide: {
      ...rainfall, map: "Precipitation grid", note: "Rainfall is context only. No live ground movement or slope sensors are connected.",
      archive: snapshot?.landslideHistory,
    },
  };
}
