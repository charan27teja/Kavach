// Who the Musi reaches first: public/geo/first.json for the "Do this now" list.
//   node scripts/hyderabad/first.mjs http://127.0.0.1:3215      (a running desk serves the tiles)
// Everything comes from files of this project: the height map (rise.pmtiles), the floods on record (rise.json) and the
// landmarks and halls of OpenStreetMap. The ground is known to about a metre, so the order is right and the metres are rough.
import { readFileSync, writeFileSync } from "node:fs";
import { PMTiles, rises } from "../../public/atlas/pm.js";

const desk = process.argv[2] ?? "http://127.0.0.1:3215", tiles = new PMTiles(desk + "/geo/rise.pmtiles"), cache = new Map();
async function riseAt(lat, lng) {
  const n = 2 ** 13, x = ((lng + 180) / 360) * n, y = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n, key = Math.floor(x) + "/" + Math.floor(y);
  if (!cache.has(key)) { const t = await tiles.getZxy(13, Math.floor(x), Math.floor(y)); cache.set(key, t && await rises(new Uint8Array(t.data))); }
  const v = cache.get(key)?.[Math.floor((y % 1) * 256) * 256 + Math.floor((x % 1) * 256)] ?? Infinity;
  return v > 12.6 ? Infinity : v;
}
const json = (name) => JSON.parse(readFileSync(new URL("../../" + name, import.meta.url), "utf8"));
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 106.2), five = (v) => Math.round(v * 1e5) / 1e5;
const file = json("data/landmarks-hyderabad.json"), marks = (Array.isArray(file) ? file : Object.values(file).find(Array.isArray)).map(([name, lat, lng, kind]) => ({ name, lat, lng, kind }));
const halls = json("public/pehara/places.json").hyderabad.hall.map(([name, lat, lng]) => ({ name, lat, lng })), DRY = 8.5;

// People who cannot leave on their own, and the bus station. The short names are what an officer would say.
const wanted = [["Fever Hospital", /FEVER HOSPITAL\)$/, "hospital"], ["Petla Burz maternity hospital", /^MG Govt Maternity Hospital/, "hospital"], ["Hyderabad Eye Hospital", /^Hyderabad Eye Hospital$/, "hospital"], ["Osmania General Hospital", /^Osmania General Hospital$/, "hospital"],
  ["Tilak Nagar health centre", /^Urban Primary Health Centre, Tilak Nagar$/, "hospital"], ["Central bus stand", /^TSRTC CBS BUS STAND$/i, "station"], ["Mahatma Gandhi Bus Station", /^Mahatma Gandhi Bus Station$/, "station"], ["Mumtaz High School", /^Mumtaz High School$/, "school"], ["Vivek Vardhini school", /^Vivek Vardhini Kanyashala School$/, "school"]];
const places = [];
for (const [name, is, kind] of wanted) {
  const m = marks.find((x) => is.test(x.name));
  if (!m) throw Error("Not on the map: " + name);
  places.push({ name, kind, lat: five(m.lat), lng: five(m.lng), rise: Math.round(await riseAt(m.lat, m.lng) * 10) / 10 });
}
// Areas that flooded before, joined where they lie side by side.
const areas = [];
const past = json("public/geo/rise.json").past.sort((a, b) => a.rise - b.rise);
for (const p of past.filter((x) => !/bridge/i.test(x.name))) {
  const same = areas.find((a) => km(a, p) < 0.6);
  if (same) { same.name += " and " + p.name; same.year = Math.max(same.year, p.year); } else areas.push({ name: p.name, lat: p.lat, lng: p.lng, rise: p.rise, year: p.year });
}
for (const a of areas) {
  // The nearest named place on dry ground, where a boat can wait beside the road.
  let wait = null;
  for (const m of marks.filter((x) => ["office", "study", "fuel", "health", "sight", "stay"].includes(x.kind) && /^[A-Z][\w .'&-]{5,42}$/.test(x.name) && !/Genernal|Functioun/.test(x.name)).map((x) => ({ ...x, away: km(a, x) })).filter((x) => x.away > 0.15 && x.away < 2).sort((x, y) => x.away - y.away)) if (await riseAt(m.lat, m.lng) >= DRY) { wait = m; break; }
  let hall = null;
  for (const m of halls.map((x) => ({ ...x, away: km(a, x) })).sort((x, y) => x.away - y.away)) if (await riseAt(m.lat, m.lng) >= DRY) { hall = m; break; }
  a.wait = wait && { name: wait.name, lat: five(wait.lat), lng: five(wait.lng) };
  a.hall = hall && { name: hall.name.replace(/\b[a-z]/g, (c) => c.toUpperCase()), lat: five(hall.lat), lng: five(hall.lng), km: Math.round(hall.away * 10) / 10 };
}
places.sort((a, b) => a.rise - b.rise);
// The two low crossings that were closed in 2025, see data/hyderabad.json.
const crossings = past.filter((x) => /bridge/i.test(x.name)).map(({ name, lat, lng, rise }) => ({ name, lat, lng, rise })).concat([{ name: "Chaderghat causeway", lat: 17.3802, lng: 78.4925, rise: null }]);
const out = { note: "Metres the Musi has to rise until it stands there. Made by scripts/hyderabad/first.mjs.", crossings, areas, places };
writeFileSync(new URL("../../public/geo/first.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
for (const a of areas) console.log(a.rise, a.name, a.year, "| boat waits at", a.wait?.name, "| hall", a.hall?.name, a.hall?.km, "km");
for (const p of places) console.log(p.rise, p.kind, p.name);
