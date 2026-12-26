// Runs one flood through the same crews with different ways of reading the calls, and counts what happens to people.
// It is a simulation with made-up calls. Every assumption stands in `rules`, and all ways are treated the same.
import { haversineKm } from "../geo.ts";
import type { Call } from "./families.ts";

type Point = { lat: number; lng: number };
export type Home = { family: string; size: number; point: Point };
export type Crew = { id: string; base: Point; seats: number };
export const rules = {
  kmPerHour: 8, // a rescue boat in flooded streets, with turns and things in the water
  askMinutes: 2, // a call has to be taken and a crew told
  findMinutes: { pin: 4, area: 14, nothing: 25 }, // looking for the right door, by how well the place is known
  boardMinutes: 1.5, landMinutes: 5, // for each person getting in, and at the relief point
  nobodyMinutes: 8, // knocking and asking around before a crew gives up
  sameSpotKm: 0.06, // a second family this close is noticed by the crew
  callBackMinutes: 10, // after a rescue every caller of the case is asked whether everybody is safe
};
export type Trip = { crew: string; case: string; from: Point; to: Point; leaves: number; arrives: number; ends: number; found: string[]; people: number };
export type Outcome = { trips: Trip[]; reached: Map<string, number>; wasted: number; wastedMinutes: number; missed: string[] };
/** Groups the calls known so far. It gets them in the order they came in. */
export type Reader = (known: Call[]) => string[][];

export function drill(calls: Call[], truth: Map<string, string>, homes: Map<string, Home>, crews: Crew[], shelters: Point[], read: Reader, known: (c: Call) => "pin" | "area" | "nothing", callBack = false): Outcome {
  const minute = (c: Call) => (c.at - calls[0].at) / 60_000, list = [...calls].sort((a, b) => a.at - b.at), left = new Map([...homes].map(([f, h]) => [f, h.size]));
  const free = crews.map((c) => ({ ...c, at: c.base, from: 0 })), closed = new Set<string>(), trips: Trip[] = [], reached = new Map<string, number>(), byId = new Map(list.map((c) => [c.id, c]));
  const best = (ids: string[]) => ids.map((id) => known(byId.get(id)!)).sort((a, b) => rules.findMinutes[a] - rules.findMinutes[b])[0], severe = (ids: string[]) => ids.some((id) => { const c = byId.get(id)!; return c.depth === "chest" || c.vulnerable; });
  const near = (p: Point, all: Point[]) => all.reduce((a, b) => (haversineKm(p, b) < haversineKm(p, a) ? b : a)), drive = (a: Point, b: Point) => (haversineKm(a, b) * 1.35 / rules.kmPerHour) * 60;
  // Callers who say "no, we are still here" get a case of their own, whatever the reading thought.
  const asked = new Map<string, number>(), alone = new Set<string>();
  let last = "", groups: string[][] = [];
  for (let t = 0; t < 60 * 24 * 4; ) {
    for (const [id, at] of asked) if (at <= t) { asked.delete(id); if (left.get(truth.get(id)!)! > 0) { alone.add(id); closed.delete(id); } }
    const heard = list.filter((c) => minute(c) + rules.askMinutes <= t), key = heard.length + ":" + closed.size + ":" + alone.size;
    // A late call about people who are already safe belongs to their finished case, if the reading notices it.
    if (key !== last) { last = key; groups = [];
      for (const g of heard.length ? read(heard.filter((c) => !alone.has(c.id))) : []) {
        if (!g.some((id) => closed.has(id))) groups.push(g);
        else if (callBack) for (const id of g) if (!closed.has(id)) { closed.add(id); asked.set(id, t + rules.callBackMinutes); }
      }
      // Several callers of one family who all say no are still one case.
      for (const f of new Set([...alone].filter((id) => !closed.has(id)).map((id) => truth.get(id)!))) groups.push([...alone].filter((id) => !closed.has(id) && truth.get(id) === f)); }
    const crew = free.filter((c) => c.from <= t).sort((a, b) => a.from - b.from)[0], open = groups.map((g) => g.filter((id) => !closed.has(id))).filter((g) => g.length);
    if (!crew || !open.length) {
      const next = [...list.map((c) => minute(c) + rules.askMinutes), ...free.map((c) => c.from), ...asked.values()].filter((x) => x > t);
      if (!next.length) break;
      t = Math.min(...next);
      if (!open.length && !asked.size && !list.some((c) => minute(c) + rules.askMinutes >= t)) break;
      continue;
    }
    // The most urgent and longest waiting first, a near one before a far one. Every way of reading uses this same rule.
    const home = (ids: string[]) => homes.get(truth.get(ids[0])!)!, value = (ids: string[]) => (t - Math.min(...ids.map((id) => minute(byId.get(id)!)))) + (severe(ids) ? 45 : 0) - 1.5 * drive(crew.at, home(ids).point);
    const job = open.sort((a, b) => value(b) - value(a))[0], target = home(job), arrives = t + drive(crew.at, target.point) + rules.findMinutes[best(job)];
    // Everybody in this case who is still there and close enough to be noticed.
    const here = [...new Set(job.map((id) => truth.get(id)!))].filter((f) => (left.get(f) ?? 0) > 0 && haversineKm(homes.get(f)!.point, target.point) <= rules.sameSpotKm), found: string[] = [];
    let people = 0;
    for (const f of here) { const n = Math.min(left.get(f)!, crew.seats - people); if (n <= 0) continue; if (!reached.has(f)) reached.set(f, arrives); left.set(f, left.get(f)! - n); people += n; found.push(f); }
    const shelter = near(target.point, shelters), ends = people ? arrives + people * rules.boardMinutes + drive(target.point, shelter) + rules.landMinutes : arrives + rules.nobodyMinutes;
    trips.push({ crew: crew.id, case: job[0], from: crew.at, to: target.point, leaves: t, arrives, ends, found, people });
    // The case is closed when the crew has everybody it found. If some had to stay behind, it goes again.
    if (!here.some((f) => left.get(f)! > 0)) for (const id of job) { closed.add(id); if (callBack) asked.set(id, ends + rules.callBackMinutes); }
    crew.at = people ? shelter : target.point; crew.from = ends;
  }
  const empty = trips.filter((x) => !x.people);
  return { trips, reached, wasted: empty.length, wastedMinutes: empty.reduce((n, x) => n + x.ends - x.leaves, 0), missed: [...homes.keys()].filter((f) => [...truth.values()].includes(f) && !reached.has(f)) };
}
/** What matters: how long people waited and who was reached in the first hour after calling. */
export function summary(o: Outcome, calls: Call[], truth: Map<string, string>, homes: Map<string, Home>) {
  const start = calls[0].at, first = new Map<string, number>();
  for (const c of calls) { const f = truth.get(c.id)!, m = (c.at - start) / 60_000; if (!first.has(f) || m < first.get(f)!) first.set(f, m); }
  const waits = [...first].map(([f, m]) => ({ f, wait: (o.reached.get(f) ?? Infinity) - m, size: homes.get(f)!.size })), sorted = waits.map((w) => w.wait).sort((a, b) => a - b), all = [...o.reached.values()];
  return { trips: o.trips.length, wasted: o.wasted, wastedHours: o.wastedMinutes / 60, hour: waits.filter((w) => w.wait <= 60).reduce((n, w) => n + w.size, 0), people: waits.reduce((n, w) => n + w.size, 0), middle: sorted[Math.floor(sorted.length / 2)], last: Math.max(...all), missed: o.missed.length };
}
