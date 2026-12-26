// What a reading means, in words an officer can say out loud. The limits are fixed. These words are not warnings.
const pick = (bands, v) => bands.find(([limit]) => v < limit) ?? bands.at(-1);
const real = (list) => (list ?? []).filter(Number.isFinite);

// India Meteorological Department, rainfall in 24 hours.
const rain = [[0.1, "No rain", 0], [2.5, "Very light rain", 0], [15.6, "Light rain", 0], [64.5, "Moderate rain", 1], [115.6, "Heavy rain", 2], [204.5, "Very heavy rain", 2], [Infinity, "Extremely heavy rain", 2]];
// 62 and 89 km/h are where the department's cyclonic storm and severe cyclonic storm begin. The rest is everyday language.
const wind = [[20, "Calm", 0], [39, "Breezy", 0], [62, "Strong wind", 1], [89, "Cyclonic storm strength", 2], [Infinity, "Severe storm strength", 2]];
// Michigan Tech magnitude table. It describes the place right above the earthquake, not a city far away.
const quake = [[2.5, "too small to feel", 0], [5.5, "can be felt near its centre", 1], [6.1, "slight damage near its centre", 2], [7, "damage likely near its centre", 2], [Infinity, "serious damage near its centre", 2]];

/** Water flowing now, and where the next two days go compared with the last seven. The flood model changed its scale on
 *  9 December 2026, so a day is never called normal or unusual for its season here. */
function river(row) {
  const now = row.values?.[7];
  if (!Number.isFinite(now)) return null;
  const before = real(row.values.slice(0, 7)).sort((a, b) => a - b), usual = before[Math.floor(before.length / 2)], most = Math.max(...real(row.values.slice(7)));
  const amount = now < 1 ? "Almost no flow" : now < 20 ? "Low flow" : now < 100 ? "Strong flow" : "Very strong flow";
  const [trend, level] = usual === undefined ? ["", 0] : most >= 5 && most >= usual * 3 ? ["rising fast", 2] : most >= 2 && most >= usual * 1.5 ? ["rising", 1] : now >= 1 && now <= usual / 2 ? ["falling", 0] : ["steady", 0];
  return { text: [amount, trend].filter(Boolean).join(" · "), level: Math.max(level, now >= 100 ? 2 : now >= 20 ? 1 : 0) };
}
const rainWords = (mm) => { if (!Number.isFinite(mm)) return null; const [, text, level] = pick(rain, mm); return { text: text + " expected", level }; };

/** Null when there is no reading. Missing data is never called calm. */
export function plainWords(key, row) {
  if (!["fresh", "cached"].includes(row?.feed?.status)) return null;
  if (key === "jal") return river(row);
  if (key === "landslide") return rainWords(row.amount);
  if (key === "cyclone") {
    if (!Number.isFinite(row.amount)) return null;
    const now = pick(wind, row.amount), later = pick(wind, Math.max(row.amount, ...real(row.values)));
    return { text: now[1] + (later !== now ? " now · " + later[1].toLowerCase() + " expected" : ""), level: later[2] };
  }
  if (key === "bhu") {
    if (!row.events) return null;
    if (!row.events.length) return { text: "Quiet · none nearby today", level: 0 };
    const sizes = real(row.events.map((e) => e.magnitude));
    if (!sizes.length) return { text: "Size not known yet", level: 1 };
    const [, text, level] = pick(quake, Math.max(...sizes));
    return { text: "Strongest M " + Math.max(...sizes) + ", " + text, level };
  }
  return null;
}
