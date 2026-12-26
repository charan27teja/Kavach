// Plans trips away from the page, so the map never stutters. Streets come from the same tiles the map shows.
// Without internet, Hyderabad still works from the archive of the 3D city.
import { EXTENT, ZOOM, planTrip, project, readTile, streetsOf, unit } from "./roads.js";

const LIMIT = 110, tiles = new Map();
let world, archive;
async function online(x, y) {
  world ??= fetch("https://tiles.openfreemap.org/planet", { signal: AbortSignal.timeout(7000) }).then((r) => { if (!r.ok) throw Error("No street tiles"); return r.json(); }).catch((e) => { world = null; throw e; });
  const url = (await world).tiles[0].replace("{z}", ZOOM).replace("{x}", x).replace("{y}", y), r = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (r.status === 404 || r.status === 204) return { lines: [], names: [] };
  if (!r.ok) throw Error("Street tile " + r.status);
  return streetsOf(readTile(new Uint8Array(await r.arrayBuffer()), ["transportation", "transportation_name"]), x, y);
}
async function bundled(x, y) {
  archive ??= import("./atlas/pm.js").then(({ Protocol }) => new Protocol());
  const { data } = await (await archive).tile({ url: "pmtiles://" + location.origin + "/geo/transportation.pmtiles/" + ZOOM + "/" + x + "/" + y, type: "arrayBuffer" }, new AbortController());
  return data ? streetsOf(readTile(new Uint8Array(data), ["segment"]), x, y) : { lines: [], names: [] };
}
function tile(from, x, y) {
  const key = from.name + x + "/" + y;
  if (!tiles.has(key)) { const t = from(x, y); tiles.set(key, t); t.catch(() => tiles.delete(key)); if (tiles.size > 260) tiles.delete(tiles.keys().next().value); }
  return tiles.get(key);
}
async function plan({ from, to, avoid }) {
  const a = project(from), b = project(to), list = (margin) => {
    const m = margin / unit(from.lat), out = [];
    for (let x = Math.floor((Math.min(a.x, b.x) - m) / EXTENT); x <= Math.floor((Math.max(a.x, b.x) + m) / EXTENT); x++) for (let y = Math.floor((Math.min(a.y, b.y) - m) / EXTENT); y <= Math.floor((Math.max(a.y, b.y) + m) / EXTENT); y++) out.push([x, y]);
    return out;
  };
  // Look close by first. A detour that leaves the area needs a wider look.
  let error;
  for (const margin of [1300, 4200]) {
    const wanted = list(margin);
    if (wanted.length > LIMIT) break;
    for (const source of [online, bundled]) {
      try {
        const parts = await Promise.all(wanted.map(([x, y]) => tile(source, x, y))), trip = planTrip({ lines: parts.flatMap((p) => p.lines), names: parts.flatMap((p) => p.names) }, from, to, avoid);
        if (trip) return trip;
        break; // the streets are there but do not connect: only a wider look can help
      } catch (e) { error = e; }
    }
  }
  if (error) throw error;
  return null;
}
onmessage = async ({ data: { id, ...ask } }) => {
  try {
    const trip = await plan(ask);
    postMessage({ id, trip }, trip ? [trip.lng.buffer, trip.lat.buffer, trip.s.buffer, trip.time.buffer, trip.bridge.buffer] : []);
  } catch (e) { postMessage({ id, error: e.message }); }
};
