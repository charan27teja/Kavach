// Practice only. The made-up crews answer on their own: they accept, follow the streets, and bring people out.
// They use the same sign-in and the same crew actions as a real crew's device. When a driver's screen is open for a
// crew, that screen drives and the desk only watches the positions it reports.
import { exerciseClient } from "./exercise-client.js";
import { metres } from "./roads.js";
import { pace, plan, Track } from "./tracks.js";

const sessions = new Map(), trips = new Map(), wheel = new Map();
const air = globalThis.document && new BroadcastChannel("kavach-drive");
if (air) air.onmessage = ({ data }) => { if (data?.crew) data.bye ? wheel.delete(data.crew) : wheel.set(data.crew, Date.now()); };
/** Whether somebody sits at the wheel of this crew in another window. */
export const driven = (name) => Date.now() - (wheel.get(name) ?? 0) < 7000;

/** A connection signed in as one crew. */
export async function link(name) {
  if (sessions.has(name)) return sessions.get(name);
  const session = crypto.randomUUID().replaceAll("-", "");
  let token = "";
  const request = async (path, body) => {
    const response = await fetch("/api/" + path, { method: body ? "POST" : "GET", body: body && JSON.stringify(body), signal: AbortSignal.timeout(9000),
      headers: { "content-type": "application/json", "x-session-id": session, ...(token ? { authorization: "Bearer " + token } : {}) } });
    const result = await response.json();
    if (!response.ok) throw Object.assign(Error(result.error || "The crew could not answer."), { status: response.status });
    return result;
  };
  token = (await request("practice/open", { crew: name })).token;
  const client = exerciseClient({ request });
  sessions.set(name, client);
  return client;
}
export const unlink = (name) => sessions.delete(name); // The desk restarted. The next request signs in again.

export const forget = () => trips.clear();
/** Everybody drives at the chosen speed of practice at once. */
export const tempo = () => { for (const t of trips.values()) t.track?.tempo(pace()); };
const ready = () => document.dispatchEvent(new Event("trip")); // a new way is known, so the map can show it at once
/** The trip of a crew to its report. It is planned once, and again when a road is blocked or the crew took another way. */
export function trip(item, crew) {
  const goal = item.verifiedPoint, from = item.lastPosition?.point ?? crew.point;
  const key = item.key ?? item.id; // one report can have several crews, each on a way of its own
  if (!goal || trips.has(key)) return trips.get(key);
  const t = { track: null, held: 0 };
  trips.set(key, t);
  void plan(from, goal).then((way) => { t.track = new Track(way); t.track.tempo(pace()); ready(); });
  return t;
}
trip.get = (id) => { const t = trips.get(id); return t?.track ? t : null; };
const detour = (item, t, from, avoid, driven) => { t.planning = true; void plan(from, item.verifiedPoint, avoid).then((way) => { t.track = new Track(way, { driven }); t.track.tempo(pace()); t.planning = false; ready(); }); };

/** Keeps the trip true to the positions the crew itself reports. */
export function watch(item, crew) {
  const t = trip(item, crew), at = item.lastPosition;
  if (!t?.track || t.planning) return;
  if (t.track.driven) t.track = new Track(t.track.trip, { from: t.track.read().s, driven: false });
  if (at && !t.track.fix(at.point, Date.parse(at.at)) && metres(at.point, item.verifiedPoint) > 60) detour(item, t, at.point, item.accessBlocked ? [t.track.where()] : [], false);
}

/** What this crew does next. Null means it is waiting. */
export function nextMove(item, crew, blockedOnce) {
  const report = (rescued, position, accessBlocked = false) => ({ action: "progress", rescued, accessBlocked, position });
  if (item.status === "assigned") return { action: "accept" };
  if (item.status !== "accepted" && item.status !== "in_progress") return null;
  if (item.lastPosition && metres(item.lastPosition.point, item.verifiedPoint) < 25) {
    if (item.report.people === null) return item.rescued ? null : report(1, item.verifiedPoint);
    const left = item.report.people - item.rescued;
    return left ? report(item.rescued + Math.min(left, Math.max(1, Math.ceil(item.report.people / 3))), item.verifiedPoint) : null;
  }
  const t = trip(item, crew);
  if (!t?.track || t.planning) return null;
  if (!t.track.driven) t.track = new Track(t.track.trip, { from: t.track.read().s }); // the driver's screen was closed
  t.track.tempo(pace());
  const { s, done } = t.track.read(), here = t.track.where();
  if (blockedOnce && s > t.track.trip.total * 0.45 && !done && !item.events.some((e) => e.accessBlocked)) {
    t.track.hold();
    t.held = 0;
    detour(item, t, here, [pointAhead(t.track, 45)], true);
    return report(item.rescued, here, true);
  }
  if (item.accessBlocked && t.held++ < 1) return null;
  return report(item.rescued, done ? item.verifiedPoint : { lat: here.lat, lng: here.lng });
}
/** The spot some metres further along the trip. */
export function pointAhead(track, m) { const { trip } = track, { s } = track.read(), i = trip.s.findIndex((d) => d >= Math.min(trip.total, s + m)); return { lat: trip.lat[i], lng: trip.lng[i] }; }
export async function send(item, crew, command) {
  try {
    return await (await link(crew.name)).update(item, command);
  } catch (error) {
    if (error.status === 401) unlink(crew.name);
    if (error.status === 409) return true; // Another window already moved this crew. The next look at the desk shows it.
    if (error.status !== 401) throw error;
  }
}
