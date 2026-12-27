// The boats that were told to wait near the river, and the ticks of the "Do this now" list, as the desk keeps them.
// The made-up boats follow the streets like every other crew. This window reports where they are, so other windows and a
// reload find them at the same place.
import { kmTo, THERE_KM } from "./do-now.js";
import { pace, plan as route, Track } from "./tracks.js";

const EVERY = 5000, none = () => ({ live: {}, test: {}, boats: [] });
export function standby({ request, changed, boat, drives = true }) {
  let city = null, state = none(), facts = null, last = 0, asking = false;
  const tracks = new Map(), times = new Map();
  const key = (from, to) => [from.lat, from.lng, to.lat, to.lng].map((v) => v.toFixed(4)).join(",");
  async function load() {
    if (facts) return;
    facts = await fetch("/geo/first.json", { signal: AbortSignal.timeout(9000) }).then((r) => r.ok ? r.json() : null).catch(() => null);
    if (facts) changed();
  }
  function take(next) {
    const before = JSON.stringify(state);
    state = next;
    for (const [unit, t] of tracks) if (t.step !== state.boats.find((o) => o.unit === unit)?.step) tracks.delete(unit);
    for (const o of state.boats) if (!tracks.has(o.unit) && !arrived(o)) {
      const t = { step: o.step, to: o.to, track: null }, from = boat(o.unit)?.point;
      if (!from) continue;
      tracks.set(o.unit, t);
      void route(from, o.to).then((way) => { t.track = new Track(way); t.track.tempo(pace()); changed(); });
    }
    if (before !== JSON.stringify(state)) changed();
  }
  const arrived = (o) => { const b = boat(o.unit); return !!b && kmTo(b.point, o.to) <= THERE_KM; };
  async function ask(path, body) {
    const of = city, next = await request("command/plan" + path, body && { city: of, ...body });
    if (of === city) take(next);
  }
  const quiet = (run) => run.catch((error) => console.warn("The list of steps did not answer. " + error.message));
  setInterval(() => {
    if (!city || !drives || document.hidden) return;
    const at = [];
    for (const o of state.boats) {
      const t = tracks.get(o.unit)?.track;
      if (!t) continue;
      t.tempo(pace());
      if (arrived(o)) { tracks.delete(o.unit); changed(); continue; }
      const here = t.where();
      at.push({ unit: o.unit, point: t.read().done ? o.to : { lat: here.lat, lng: here.lng } });
    }
    if (at.length) void quiet(ask("/at", { boats: at }));
  }, EVERY);
  return {
    get first() { return facts; },
    /** Steps with a tick, in reality or in the test. */
    done: (run) => new Map(Object.entries(state[run])),
    /** Unit to step, for the boats still on their way and those that arrived. */
    get moving() { return new Map(state.boats.map((o) => [o.unit, o.step])); },
    order: (unit) => state.boats.find((o) => o.unit === unit) ?? null,
    track: (unit) => tracks.get(unit)?.track ?? null,
    /** Asked with every look at the desk, and answered from the desk at most every nine seconds. */
    look(id) {
      if (id !== city) { city = id; state = none(); tracks.clear(); last = 0; }
      if (!city || asking || Date.now() - last < 9000) return;
      asking = true; last = Date.now();
      void load().then(() => quiet(ask("/" + city))).finally(() => { asking = false; });
    },
    send: (run, steps) => ask("/boats", { run, boats: steps.map((s) => ({ unit: s.unit, step: s.id })) }),
    tick: (run, step, done) => ask("", { run, step, done }),
    /** A test starts and ends with an empty list. */
    fresh: () => city ? quiet(ask("/fresh", { run: "test" })) : null,
    /** The same for the slopes, whose list has no boats. */
    freshSlopes: () => city ? quiet(ask("/fresh", { run: "test", only: "slope" })) : null,
    /** The real alarm is over: the boats go back. */
    back: () => ask("/fresh", { run: "live" }),
    /** Boats of a real alarm. */
    get out() { return state.boats.filter((o) => o.run === "live").length; },
    /** Minutes along the streets. Null until the way is known. */
    minutes(step) {
      const t = tracks.get(step.unit)?.track;
      if (t) return Math.max(1, Math.round(t.left().seconds / 60));
      const id = key(step.from, step.to);
      if (!times.has(id)) { times.set(id, null); void route(step.from, step.to).then((way) => { times.set(id, Math.max(1, Math.round(way.seconds / 60))); changed(); }); }
      return times.get(id);
    },
  };
}
