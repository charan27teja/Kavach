// Practice only. The made-up crews answer on their own: they accept, follow the streets, and bring people out.
// They use the same sign-in and the same crew actions as a real crew's device.
import { exerciseClient } from "./exercise-client.js";
import { along, length, metres, route } from "./command-route.js";

const sessions = new Map(), trips = new Map();
async function link(name) {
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

export const forget = () => trips.clear();
/** The road a crew takes to its report, worked out once. */
export function trip(item, crew, streets) {
  const goal = item.verifiedPoint, from = item.lastPosition?.point ?? crew.point;
  const key = item.key ?? item.id;
  let t = trips.get(key);
  if (t || !goal) return t;
  const path = metres(from, goal) > 30 && route(streets(), from, goal);
  trips.set(key, (t = { path: path || [from, goal], onRoads: !!path, gone: 0, was: 0, held: 0 }));
  return t;
}
trip.get = (id) => trips.get(id);
/** What is still ahead, from the last place the map drew. */
export const ahead = (t) => along(t.path, t.was).rest;

const HOPS = 6;
/** What this crew does next. Null means it is waiting. */
export function nextMove(item, crew, t, blockedOnce) {
  const report = (rescued, position, accessBlocked = false) => ({ action: "progress", rescued, accessBlocked, position });
  if (item.status === "assigned") return { action: "accept" };
  if (item.status !== "accepted" && item.status !== "in_progress") return null;
  const total = length(t.path);
  if (item.lastPosition && metres(item.lastPosition.point, item.verifiedPoint) < 25) {
    if (item.report.people === null) return item.rescued ? null : report(1, item.verifiedPoint);
    const left = item.report.people - item.rescued;
    return left ? report(item.rescued + Math.min(left, Math.max(1, Math.ceil(item.report.people / 3))), item.verifiedPoint) : null;
  }
  if (blockedOnce && t.gone > total * 0.45 && !item.events.some((e) => e.accessBlocked)) return report(item.rescued, along(t.path, t.gone).point, true);
  if (item.accessBlocked && t.held++ < 2) return null;
  t.was = t.gone;
  t.gone = Math.min(total, t.gone + Math.max(120, total / HOPS));
  return report(item.rescued, t.gone >= total ? item.verifiedPoint : along(t.path, t.gone).point);
}
export async function send(item, crew, command) {
  try {
    return await (await link(crew.name)).update(item, command);
  } catch (error) {
    if (error.status === 401) sessions.delete(crew.name); // The desk restarted. The next round signs in again.
    if (error.status !== 409 && error.status !== 401) throw error; // 409: another window already moved this crew.
  }
}
