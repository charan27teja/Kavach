import { unseated } from "./command-runs.js";

/** Nobody was sent, or some of the people have no place on any crew yet. */
const alone = row => !row.unitId || unseated(row) > 0;
// Navigation commands are local-only. Every action comes from this allowlist.
export const destinations = {
  queue: "dashboard", reports: "emergencies", crews: "fleet", relief: "relief",
  messages: "messages", activity: "activity", monitor: "monitoring", analysis: "analysis",
};
export const hazards = { all: "all", flood: "jal", earthquake: "bhu", cyclone: "cyclone", landslide: "landslide" };

export function commands(input, reports, hasDepth) {
  const text = input.trim().toLowerCase().replace(/\s+/g, " ");
  const choices = [];
  const offer = (label, caption, type, value) => {
    if (label.startsWith(text) || caption.toLowerCase().includes(text)) choices.push({ label, caption, type, value });
  };
  const coords = /^go (-?\d+(?:\.\d+)?)(?:, ?| )(-?\d+(?:\.\d+)?)$/.exec(text);
  if (coords && Math.abs(+coords[1]) <= 85 && Math.abs(+coords[2]) <= 180) {
    offer(text, "Centre map · latitude, longitude", "go", { lat: +coords[1], lng: +coords[2] });
  }
  if (text && ("go".startsWith(text) || text.startsWith("go "))) {
    if (!coords || !choices.length) choices.push({ label: "go", caption: "Enter latitude (±85), longitude (±180)", type: "prompt" });
    return choices;
  }
  offer("fit", "Fit reports and crews", "fit");
  offer("map plan", "Street plan · north up", "map", "plan");
  if (hasDepth) {
    offer("map 3d", "3D Terrain · inspect elevation and buildings", "map", "3d");
    offer("map network", "Street network · paths, landmarks and pin distances", "map", "network");
  }
  for (const [name, page] of Object.entries(destinations)) {
    offer(name, page === "dashboard" ? "Open incident queue" : "Open " + name, "page", page);
  }
  for (const [name, key] of Object.entries(hazards)) offer("hazard " + name, "Switch hazard", "hazard", key);
  const query = text.replace(/^case(?: |$)/, "");
  for (const row of reports) {
    if (!text || [row.id, row.place].some(value => value.toLowerCase().includes(query))) {
      choices.push({ label: "case " + row.id, caption: row.place, type: "case", value: row.id });
    }
  }
  return choices.sort((a,b) => Number(b.label.toLowerCase() === text) - Number(a.label.toLowerCase() === text));
}

// Missing headcounts must stay distinguishable from nobody waiting.
export function totals(rows) {
  const byLevel = { critical: 0, urgent: 0, standard: 0 };
  let people = 0, unknown = 0, unassigned = 0;
  for (const row of rows) {
    if (row.outstanding == null) unknown++;
    else people += row.outstanding;
    if (alone(row)) unassigned++;
    byLevel[row.report.priority]++;
  }
  return { byLevel, people, unknown, unassigned };
}

export function queueMatches(row, filter, query, name) {
  if (filter === "critical" && row.report.priority !== "critical") return false;
  if (filter === "alone" && !alone(row)) return false;
  return !query || [row.id, name, row.report.details, row.report.hazard].join(" ").toLowerCase().includes(query.trim().toLowerCase());
}

// Counts reflect the current queue, not historical arrivals or an estimated trend.
export function ageBands(rows, now) {
  const groups = [
    { label: "Under 15 min", until: 15 },
    { label: "15–29 min", until: 30 },
    { label: "30–59 min", until: 60 },
    { label: "60–119 min", until: 120 },
    { label: "2 hours or more", until: Infinity },
  ].map(band => ({ ...band, rows: [] }));
  for (const row of rows) {
    const minutes = (now - Date.parse(row.receivedAt)) / 60000;
    groups.find(band => minutes < band.until)?.rows.push(row);
  }
  return groups.map(({label, rows}) => ({ label, count: rows.length, ...totals(rows) }));
}

// Map ruler only. No pathfinding or assumptions about the passability of a street.
export function offsetToPin(from, to) {
  const radians = Math.PI / 180;
  const lat = from.lat * radians, end = to.lat * radians, delta = (to.lng - from.lng) * radians;
  const a = Math.sin((end-lat)/2) ** 2 + Math.cos(lat) * Math.cos(end) * Math.sin(delta/2) ** 2;
  const metres = Math.round(12742000 * Math.asin(Math.sqrt(Math.min(1,a))));
  const y = Math.sin(delta) * Math.cos(end);
  const x = Math.cos(lat)*Math.sin(end) - Math.sin(lat)*Math.cos(end)*Math.cos(delta);
  return { metres, bearing: metres ? Math.round(Math.atan2(y,x) / radians + 360) % 360 : null };
}

// Notifications are a per-window reading list. Hiding them never writes to a report.
export function arrivalLog() {
  const cities = new Map();
  return (city, incidents, simulated) => {
    const old = cities.get(city);
    const open = new Map(incidents.filter(i=>i.status !== "rescued").map(i=>[i.id,i]));
    const fresh = old ? [...open.keys()].filter(id => !old.known.has(id)) : [];
    const pending = new Set([...fresh, ...(old?.pending ?? [])].filter(id=>open.has(id)));
    cities.set(city, {known:new Set(incidents.map(i=>i.id)),pending});
    const order = {critical:0, urgent:1, standard:2};
    const rows = [...pending].map(id=>open.get(id)).sort((a,b)=>
      Number(simulated(a))-Number(simulated(b)) ||
      order[a.report.priority]-order[b.report.priority] ||
      b.receivedAt.localeCompare(a.receivedAt));
    return { rows, fresh, read(id) { pending.delete(id); } };
  };
}

export function navigationMatches(input, items) {
  const words = input.toLowerCase().trim().split(/\s+/);
  return items.filter(item=>{
    const text = [item.label,item.caption,item.group,item.aliases].join(" ").toLowerCase();
    return words.every(word=>text.includes(word));
  });
}
