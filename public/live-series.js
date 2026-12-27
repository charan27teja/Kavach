// Only provider samples enter this view. Missing values must survive as gaps.
const hour = 3600000;
export const metric = (v, unit) => Number.isFinite(v) ? v + " " + unit : "—";
export const format = options => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Asia/Kolkata" });
export const day = format({ day: "numeric", month: "short" });
export const quakeName = e => "M " + (e.magnitude ?? "?");
const point = grid => grid && ({ lat: grid.latitude, lng: grid.longitude });
// The v1 weather and river slots are reserved for external forecasts. Older
// servers omit provider. A local estimate must never replace or fill a sample.
const names = { "open-meteo": "Open-Meteo", "noaa-gfs": "NOAA GFS", glofas: "GloFAS" };
function externalForecast(feed, ...providers) {
  if (feed?.status === "loading") return { status: "loading" };
  if (!["fresh", "cached"].includes(feed?.status) || !feed.data ||
      (feed.provider !== undefined && !providers.includes(feed.provider))) {
    return { status: "unavailable", checked: feed?.checked, ...(feed?.reason ? { reason: feed.reason } : {}) };
  }
  return feed;
}
export function series(snapshot) {
  const missing = { status: snapshot === undefined ? "loading" : "unavailable" };
  const { quakes = missing } = snapshot?.feeds ?? {};
  const weather = externalForecast(snapshot?.feeds?.weather ?? missing, "open-meteo", "noaa-gfs"), forecaster = names[weather.provider] ?? names["open-meteo"];
  const river = externalForecast(snapshot?.feeds?.river ?? missing, "glofas");
  const storms = snapshot?.storms;
  const rain = weather.data, flow = river.data, catalog = quakes.data;
  const rainfall = {
    source: forecaster, title: rain?.stepHours > 1 ? "Precipitation" : "Hourly precipitation", feed: weather, unit: "mm", bars: true,
    value: metric(rain?.forecastMm, "mm"), amount: rain?.forecastMm, label: "24-hour rain forecast", point: point(rain?.grid),
    times: rain?.times, values: rain?.rainMm, range: rain?.stepHours > 1 ? "Next 24 hours, totals of " + rain.stepHours + " hours" : "Next 24 hourly totals",
  };
  // Bins are anchored to the catalogue's generation time, including the newest endpoint.
  const times = catalog && Array.from({ length: 24 }, (_, i) => quakes.at - (23 - i) * hour);
  const counts = times?.map((end, i) => catalog.events.filter(e =>
    (e.time > end - hour || (i === 0 && e.time === end - hour)) && e.time <= end).length);
  // Everything the next 24 hours are expected to bring, from the same samples as the charts.
  const ahead = rain && { source: forecaster, step: rain.stepHours ?? 1, times: rain.times, rain: rain.rainMm, chance: rain.rainChance, wind: rain.windSeries, gusts: rain.gusts, temperature: rain.temperatures, received: weather.received, status: weather.status };
  return {
    ahead: { feed: weather, ...ahead },
    jal: {
      source: "Open-Meteo · GloFAS", title: "Modelled river discharge", feed: river, unit: "m³/s",
      value: metric(flow?.dischargeM3s[0], "m³/s"), label: "Daily model estimate", point: point(flow?.grid),
      times: flow?.times, values: flow?.flow, range: "7 past days · today · 2 forecast days", secondary: rainfall,
      musi: snapshot?.musi ?? null, // measured heights, only for Hyderabad
      map: "River model grid", note: "Daily mean flow at the model grid. This does not measure water height or show inundation. The model changed on 9 December 2026, so numbers from before that date use another scale.",
    },
    bhu: {
      source: "EMSC", title: "Earthquakes per hour", feed: quakes, unit: "events", bars: true,
      value: metric(catalog?.count, catalog?.count === 1 ? "event" : "events"), label: (catalog ? "Within " + catalog.withinKm + " km" : "Nearby") + " · past 24h",
      times, values: counts, range: "Past 24 hours", events: catalog?.events, last: catalog?.last,
      // Most days are quiet. The last listed quake shows that the feed is working.
      recent: catalog && (catalog.last ? "Last " + quakeName(catalog.last) + ", " + catalog.last.km + " km, " + day.format(catalog.last.time) : "None in 30 days"),
      map: "Earthquake catalogue" + (catalog ? " · " + catalog.withinKm + " km" : ""),
      note: "EMSC lists earthquakes after they are located, including reports from India's national network. Early entries can be revised.",
    },
    cyclone: {
      source: forecaster, title: "Local wind at 10 m", feed: weather, unit: "km/h",
      value: metric(rain?.windKmh, "km/h"), amount: rain?.windKmh, label: "Current model wind", point: point(rain?.grid),
      times: rain?.times, values: rain?.windSeries, range: "Next 24 hours", points: storms?.points, tracks: storms?.tracks ?? [], before: snapshot?.stormBefore ?? null,
      map: "Wind grid · GDACS locations", note: "Local wind is a weather forecast. GDACS reports cyclones affecting India separately.",
      bulletinAt: storms?.at, bulletin: storms ? (storms.names.length ? storms.names.join(", ") : "No current India entries") : "India bulletin unavailable",
    },
    landslide: {
      ...rainfall, map: "Precipitation grid", note: "Wetness of the ground and rain. No sensor stands on the slopes.",
      soil: snapshot?.soil ?? null, // how wet the ground is, only for Hyderabad
      archive: snapshot?.landslideHistory, around: snapshot?.around ?? [],
    },
  };
}

// Cancel both the timer and pending read on mode or city changes. Some clients
// can finish parsing a response after abort, so also check the request identity.
export function feedReader(read, render, hidden) {
  let city, request, timer, feeds = series();
  function stop() {
    clearTimeout(timer);
    request?.abort();
    request = city = null;
    feeds = series();
  }
  async function refresh() {
    if (!city || hidden() || request) return;
    clearTimeout(timer);
    const current = request = new AbortController();
    let snapshot;
    try {
      snapshot = await read(city.id, current.signal);
    } catch { snapshot = null; }
    if (request !== current) return;
    request = null;
    const next = series(snapshot);
    const pending = Object.values(next).some(row => row.feed.status === "loading");
    timer = setTimeout(refresh, pending ? 3000 : 60000);
    if (JSON.stringify(next) !== JSON.stringify(feeds)) {
      feeds = next;
      render();
    }
  }
  return {
    get feeds() { return feeds; },
    start(next) {
      if (city === next) return;
      stop();
      city = next;
      return refresh();
    },
    refresh, stop,
  };
}
