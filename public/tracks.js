// Trips of the crews: the way there, and where a vehicle is at any moment.
import { headingAt, locate, metresAt, pointAt, straight, timeAt } from "./roads.js";

let worker, count = 0;
const waiting = new Map();
/** The way along the streets. Without streets, or without an answer, a straight line that says so. */
export function plan(from, to, avoid = []) {
  worker ??= (() => {
    const w = new Worker("/roads-worker.js", { type: "module" }), all = (value) => { for (const done of waiting.values()) done(value); waiting.clear(); };
    w.onmessage = ({ data }) => { if (data.error) console.warn("No way along the streets:", data.error); waiting.get(data.id)?.(data.trip ?? null); waiting.delete(data.id); };
    w.onerror = (e) => { console.warn("The route planner stopped.", e.message); worker = null; all(null); };
    return w;
  })();
  const id = ++count;
  return new Promise((done) => {
    const late = setTimeout(() => { waiting.delete(id); done(null); }, 25000);
    waiting.set(id, (trip) => { clearTimeout(late); done(trip); });
    worker.postMessage({ id, from, to, avoid });
  }).then((trip) => trip ?? straight(from, to));
}

// Practice runs faster than life, so a trip of ten minutes can be watched. Every window uses the same speed.
export const paces = [1, 3, 6, 12];
export const pace = () => (paces.includes(+localStorage.kavachPace) ? +localStorage.kavachPace : 3);
export const nextPace = () => (localStorage.kavachPace = paces[(paces.indexOf(pace()) + 1) % paces.length]);

/** Where one vehicle is on its trip. It either drives by itself, or follows the positions that its crew reports. */
export class Track {
  #at; #time; #rate = 1; #fix = null; #held = false;
  constructor(trip, { from = 0, driven = true, now = performance.now() } = {}) {
    this.trip = trip;
    this.driven = driven;
    this.#at = now;
    this.#time = timeAt(trip, from);
  }
  #clock(now) {
    const gone = Math.max(0, now - this.#at) / 1000;
    if (this.#held) return this.#time;
    if (this.driven) return Math.min(this.trip.seconds, this.#time + gone * this.#rate);
    // Without news it keeps going for a moment, then it waits for the next position.
    return Math.min(this.trip.seconds, this.#time + Math.min(gone, 1.5 * (this.#fix?.every ?? 0)) * this.#rate);
  }
  #set(now, time, rate) { this.#time = time; this.#at = now; this.#rate = rate; }
  /** The speed of practice. */
  tempo(rate, now = performance.now()) { if (this.driven && rate !== this.#rate) this.#set(now, this.#clock(now), rate); }
  hold(on = true, now = performance.now()) { if (on !== this.#held) { const t = this.#clock(now); this.#held = on; this.#set(now, t, this.#rate); } }
  /** A position the crew reported. Returns false when it is not on this trip. */
  fix(point, at, now = performance.now()) {
    if (this.#fix?.at === at) return true;
    const here = this.#clock(now), { s, off } = locate(this.trip, point, metresAt(this.trip, here));
    if (off > 60) return false;
    const time = timeAt(this.trip, s), was = this.#fix, every = was ? Math.min(12, Math.max(1, (at - was.at) / 1000)) : 3.2;
    const rate = was ? Math.max(0, (time - was.time) / every) : 0;
    this.#fix = { at, time, every };
    if (Math.abs(metresAt(this.trip, here) - s) > 400) this.#set(now, time, rate); // too far behind to catch up
    else this.#set(now, here, Math.max(0, time + rate * every - here) / every);
    return true;
  }
  /** Metres driven, and whether it is moving. */
  read(now = performance.now()) {
    const time = this.#clock(now), s = metresAt(this.trip, time), done = this.trip.total - s < 0.5;
    return { s, time, done, moving: !done && !this.#held && this.#rate > 0 };
  }
  where(now) { const { s } = this.read(now); return { ...pointAt(this.trip, s), heading: headingAt(this.trip, s, 7) }; }
  /** Metres and seconds that are left, at real speed. */
  left(now) { const { s, time } = this.read(now); return { metres: this.trip.total - s, seconds: this.trip.seconds - time }; }
}
