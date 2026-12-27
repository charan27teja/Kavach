// What an officer should do now when the Musi is on watch or in danger, in the order in which the water arrives.
// It proposes, the officer decides. Pure arithmetic, without a map or a page, so it can be tested on its own.
const KM = 111.2;
export const kmTo = (a, b) => Math.hypot((a.lng - b.lng) * Math.cos((a.lat + b.lat) / 2 * Math.PI / 180), a.lat - b.lat) * KM;
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
/** A boat this near to its waiting place has arrived. */
export const THERE_KM = 0.12;
/** Reports this near to an area speak for it. */
const NEAR_KM = 1;
// Without a test nobody knows how high the river will stand in the city: the gauge is 58 km away. In 2025 it reached 4.6 m
// at the bus station. A watch prepares for a little less than that, danger for a little more.
const REACH = { 1: 4, 2: 5 };
const people = { hospital: "patients", school: "children", station: "passengers" };

/** Which free boat waits at which area, so that all of them together drive the shortest way. At most seven boats are tried in every order. */
export function pair(boats, areas) {
  const n = Math.min(boats.length, 7, areas.length);
  let best = null;
  const go = (at, used, sum, picked) => {
    if (best && sum >= best.sum) return;
    if (at === n) { best = { sum, picked }; return; }
    boats.slice(0, 7).forEach((b, i) => { if (!used.has(i)) go(at + 1, new Set([...used, i]), sum + kmTo(b.point, areas[at].wait), [...picked, [b, areas[at]]]); });
  };
  go(0, new Set(), 0, []);
  return best?.picked ?? [];
}

/**
 * `level` is 0 calm, 1 watch, 2 danger, and null when nothing fresh is measured. `rise` is the height of a test in metres, null in reality. `first` is geo/first.json.
 * `boats`: free ones, { id, name, point }. `moving`: unit id to the id of the step it carries out. `done`: step id to a time.
 * `reports`: open flood reports, { point, who }.
 * Returns the steps, the open ones first in the order of the water, and how many reports there are beside the river.
 */
export function plan({ level, rise = null, first, boats = [], moving = new Map(), done = new Map(), reports = [] }) {
  if (!first) return { level: null, steps: [], confirmed: 0 };
  // A report speaks for the nearest area only, and ten posts of one account count once.
  const speaks = reports.map((r) => ({ who: r.who, ...first.areas.map((a) => ({ a, km: kmTo(r.point, a) })).sort((x, y) => x.km - y.km)[0] })).filter((r) => r.km <= NEAR_KM);
  const from = (area) => new Set(speaks.filter((r) => r.a.name === area.name).map((r) => r.who)).size, confirmed = new Set(speaks.map((r) => r.who)).size;
  if (!level) return { level, steps: [], confirmed };
  const reach = rise === null ? REACH[level] : rise + 1, wet = (r) => rise !== null && r <= rise, steps = [];
  const areas = first.areas.filter((a) => a.rise <= reach).map((a) => ({ ...a, id: slug(a.name), calls: from(a) })), places = first.places.filter((p) => p.rise <= reach).map((p) => ({ ...p, id: slug(p.name) }));
  const at = (metres) => "The water gets there when the river rises " + metres.toFixed(1) + " m.", said = (n) => n ? n + (n === 1 ? " report" : " reports") + " of water from there." : "";
  const spot = ({ lat, lng }) => ({ lat, lng }), add = (step) => steps.push({ done: done.get(step.id) ?? null, wet: false, calls: 0, ...step });

  if (level === 2) add({ id: "close:crossings", kind: "close", order: -2, title: "Close " + first.crossings.map((c) => c.name).join(" and "), why: "Both are low and were closed in 2025.", short: first.crossings.map((c) => c.name).join(" and "), note: "Low, and closed in 2025", points: first.crossings.map(spot) });
  // Boats that already wait or drive stay with their area. The free ones go where people call and where the water comes first.
  const taken = new Map();
  for (const a of areas) { const b = boats.find((x) => !taken.has(x.id) && moving.get(x.id) === "boat:" + a.id) ?? boats.find((x) => !taken.has(x.id) && !moving.has(x.id) && kmTo(x.point, a.wait) <= THERE_KM); if (b) taken.set(b.id, a); }
  const empty = areas.filter((a) => ![...taken.values()].includes(a)).sort((a, b) => b.calls - a.calls || a.rise - b.rise), free = boats.filter((b) => !taken.has(b.id) && !moving.has(b.id));
  for (const [b, a] of [...[...taken].map(([id, a]) => [boats.find((x) => x.id === id), a]), ...pair(free, empty.slice(0, free.length))]) {
    const there = kmTo(b.point, a.wait) <= THERE_KM;
    steps.push({ id: "boat:" + a.id, kind: "boat", order: -1 + a.rise / 100, title: b.name + (there ? " waits near " : " to ") + a.name, why: "Waits at " + a.wait.name + ", on dry ground.",
      unit: b.id, from: b.point, to: spot(a.wait), moving: !there && moving.has(b.id), done: there || null, wet: wet(a.rise), calls: a.calls, points: [spot(a.wait)] });
  }
  for (const p of places) {
    // The sick need the longest time to move, so a hospital comes before everything that lies 0.6 m lower.
    const order = p.rise - (p.kind === "hospital" ? 0.6 : 0), rest = { order, why: at(p.rise), wet: wet(p.rise), points: [spot(p)], short: p.name, note: "Water comes at " + p.rise.toFixed(1) + " m" };
    if (level === 2 && p.kind !== "school") add({ id: "clear:" + p.id, kind: "clear", title: "Move " + people[p.kind] + " out of " + p.name, ...rest });
    else add({ id: "warn:" + p.id, kind: "warn", title: "Warn " + p.name, ...rest });
  }
  if (level === 2) for (const a of areas) if (a.name !== places.find((p) => p.name === a.name)?.name) add({ id: "clear:" + a.id, kind: "clear", order: a.rise - 0.3 - Math.min(1, a.calls / 5), title: "Move people out of " + a.name,
    why: (a.calls ? said(a.calls) + " " : "") + "Take them to " + a.hall.name + ", " + a.hall.km + " km away on dry ground.", short: a.name, note: "To " + a.hall.name, km: a.hall.km, wet: wet(a.rise), calls: a.calls, points: [spot(a)] });
  steps.sort((a, b) => !!a.done - !!b.done || a.order - b.order);
  return { level, test: rise !== null, steps, confirmed };
}

/** Whether people beside the river and the gauge agree. `gauge` is gaugeNow() of river-height.js, and null in a test. */
export function checked({ level, confirmed }, gauge = null) {
  const reports = confirmed + (confirmed === 1 ? " report" : " reports") + " of water near the river";
  if (level === null) return confirmed ? reports + "." : "";
  if (!level) return confirmed ? reports + ", but the gauge is calm. Look at " + (confirmed === 1 ? "it" : "them") + " first." : "";
  const said = confirmed > 1 ? reports + " confirm this." : confirmed === 1 ? reports + ". A second one would confirm it." : level === 2 ? "Nobody near the river has reported water yet. Call the areas before you move people." : "Nobody near the river has reported water yet.";
  const far = !gauge || gauge.old ? "" : gauge.level ? " The gauge downstream is rising too." : " The gauge 58 km downstream has not risen yet.";
  return said + far;
}
