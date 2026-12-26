// Builds public/pehara/places.json: real neighbourhoods, fire stations, parks, halls and hospitals of every city in
// public/command-cities.js. The practice scenes stand on them. Source: OpenStreetMap (ODbL) through the Overpass API.
//   node scripts/pehara-places.mjs         uses what is in tmp/pehara-places and asks only for what is missing
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cities } from "../public/command-cities.js";

const host = "https://maps.mail.ru/osm/tools/overpass/api/interpreter", dir = new URL("../tmp/pehara-places/", import.meta.url), enough = 12;
mkdirSync(dir, { recursive: true });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function ask(query) {
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(host, { method: "POST", body: "data=" + encodeURIComponent("[out:json][timeout:60];" + query), headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "practice-map-data/1.0" }, signal: AbortSignal.timeout(70000) });
      const data = r.ok && (await r.json());
      if (data && !data.remark) return data.elements;
    } catch { /* The server is busy. Ask again. */ }
    await wait(3000 + i * 4000);
  }
  throw Error("no answer");
}
const parts = (list) => list.reduce((all, e) => (e.type === "count" ? all.push([]) : all.at(-1).push(e), all), [[]]);
const latin = (t = {}) => { const n = (t["name:en"] || t.name || "").replace(/\s+/g, " ").trim(); return /^[\x20-\x7e]{3,34}$/.test(n) ? n : ""; };
const far = (x, y) => Math.hypot((x.lat - y.lat) * 110574, (x.lng - y.lng) * 111320 * Math.cos((x.lat * Math.PI) / 180));
const spot = (e) => ({ name: latin(e.tags), lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon });

async function read(city, wide) {
  const c = city.center, d = wide ? 0.11 : 0.058, box = [c.lat - d, c.lng - d, c.lat + d, c.lng + d].join();
  const homes = wide ? `nwr["place"~"^(suburb|neighbourhood|quarter|locality|village|town|hamlet)$"]["name"](${box});way["landuse"="residential"]["name"](${box});` : `node["place"~"^(suburb|neighbourhood|quarter|locality)$"]["name"](${box});`;
  const [places, wet, fire, hosp, park, hall] = parts(await ask(`(${homes})->.p;.p out center 400;out count;(way["waterway"~"^(river|canal|stream|drain)$"](${box});way["natural"="water"](${box});)->.w;nwr.p(around.w:420);out ids 400;out count;nwr["amenity"="fire_station"](${box});out center tags 14;out count;nwr["amenity"="hospital"]["name"](${box});out center tags 40;out count;way["leisure"~"^(park|stadium|pitch|sports_centre)$"]["name"](${box});out center tags 60;out count;nwr["amenity"~"^(community_centre|college|school)$"]["name"](${box});out center tags 60;`));
  const beside = new Set((wet ?? []).map((e) => e.type + e.id));
  const hoods = (places ?? []).map((e) => ({ ...spot(e), wet: beside.has(e.type + e.id) })).filter((x) => x.name && x.lat).sort((x, y) => far(x, c) - far(y, c));
  const pick = [];
  for (const x of hoods) if (pick.length < 26 && pick.every((y) => far(x, y) > 650 && y.name !== x.name)) pick.push(x);
  const all = [...pick, ...hoods.filter((x) => x.wet && !pick.includes(x)).slice(0, 8)];
  await wait(1000);
  // Every spot moves onto a real street, so no practice report ever stands in a lake or a field.
  const roads = all.length ? parts(await ask(all.map((x) => `way(around:${wide ? 420 : 260},${x.lat.toFixed(5)},${x.lng.toFixed(5)})["highway"~"^(residential|tertiary|secondary|living_street|unclassified)$"];out geom 6;out count;`).join(""))) : [];
  all.forEach((x, i) => {
    let near = Infinity;
    for (const r of roads[i] ?? []) for (const g of r.geometry ?? []) { const q = { lat: g.lat, lng: g.lon }, m = far(q, x); if (m < near) { near = m; x.road = { ...q, street: latin(r.tags) || undefined }; } }
  });
  const named = (list) => (list ?? []).map(spot).filter((x) => x.lat && x.name);
  return { hoods: all.filter((x) => x.road), fire: (fire ?? []).map(spot).filter((x) => x.lat), hosp: named(hosp), park: named(park), hall: named(hall) };
}

// These stand in a lake or a river on our map (checked with queryRenderedFeatures on 23 December 2026), so they are left out.
const drowned = {
  chennai: ["hoods:Pudupet", "hoods:Officers Colony"],
  kolkata: ["park:College Square Park", "park:Millennium Park", "park:Eden Gardens Park", "park:Minto Park"],
  pune: ["hoods:Ganeshnagar"],
  surat: ["park:Gopi Talav Park", "park:Lake Center Park"],
  kanpur: ["hoods:Panki Power House Officer's Colony"],
  nagpur: ["park:Bhauji Page Udyan"],
  kochi: ["hoods:Ponjikkara", "hoods:Jew Town"],
  bhopal: ["hoods:CI Villa"],
  nashik: ["hoods:Saraf Bazaar", "hoods:Gangawadi"],
  vijayawada: ["hoods:Mahanadu"],
  madurai: ["hoods:Athikulam"],
  varanasi: ["park:Benia Bagh Park", "park:Machodari Park"],
  faridabad: ["hoods:Sector 13"],
  jamshedpur: ["hoods:Beldih Lake Flats"],
  srinagar: ["hoods:Babapore", "hoods:Nalband pora", "hoods:Kulfakeer colony"],
  jabalpur: ["hoods:Kosamghat"],
  vasai: ["hoods:Waliv", "park:Achole Garden", "hoods:Jesal Park"],
  dhanbad: ["hoods:Tisra"],
  bhilai: ["park:Thagda Dam Durg"],
  tiruchirappalli: ["hoods:Ponneripuram"],
  guwahati: ["park:Silpukhuri Park"],
  bhubaneswar: ["hoods:Old Town"],
};

const raw = (city) => new URL(city.id + ".json", dir), todo = [...cities];
const held = (city) => existsSync(raw(city)) ? JSON.parse(readFileSync(raw(city), "utf8")) : null;
await Promise.all([0, 1, 2].map(async () => {
  for (let city; (city = todo.shift()); ) {
    const have = held(city), thin = !have || have.hoods.length < enough || have.hall.length < 4 || have.park.length < 4;
    if (have && (!thin || have.wide)) continue;
    try {
      let next = have ?? (await read(city, false));
      if (next.hoods.length < enough || next.hall.length < 4 || next.park.length < 4) next = { ...(await read(city, true)), wide: true };
      writeFileSync(raw(city), JSON.stringify(next));
      console.log(city.id, next.wide ? "wide" : "", next.hoods.length, "streets", next.fire.length, "fire stations", next.hosp.length, "hospitals", next.park.length, "parks", next.hall.length, "halls");
    } catch (error) { console.log("FAILED", city.id, error.message); }
    await wait(1000);
  }
}));
const flat = (p) => [p.name, +p.lat.toFixed(5), +p.lng.toFixed(5)], near = (city, list, n) => [...list].sort((a, b) => far(a, city.center) - far(b, city.center)).slice(0, n).map(flat);
const out = {};
for (const city of cities) {
  const c = held(city);
  if (!c?.hoods.length) { console.log("MISSING", city.id); continue; }
  const all = { hoods: c.hoods.map((x) => [x.name, +x.road.lat.toFixed(5), +x.road.lng.toFixed(5), x.road.street ?? "", x.wet ? 1 : 0]), fire: near(city, c.fire, 5), hosp: near(city, c.hosp, 3), park: near(city, c.park, 14), hall: near(city, c.hall, 14) };
  out[city.id] = Object.fromEntries(Object.entries(all).map(([kind, list]) => [kind, list.filter(([name]) => !drowned[city.id]?.includes(kind + ":" + name))]));
}
const text = "{\n" + Object.entries(out).map(([id, c]) => JSON.stringify(id) + ":" + JSON.stringify(c)).join(",\n") + "\n}\n";
writeFileSync(new URL("../public/pehara/places.json", import.meta.url), text);
console.log(Object.keys(out).length, "cities,", Math.round(text.length / 1024), "KB");
