// What a warning says, in the same words on the desk, on the residents' page and on the map of the app.
import { kmBetween } from "./crew-plan.js";

export const keyOf = { flood: "jal", earthquake: "bhu", cyclone: "cyclone", landslide: "landslide" };
export const hazardOf = { jal: "flood", bhu: "earthquake", cyclone: "cyclone", landslide: "landslide" };
export const levelWords = ["It is over", "Be ready", "Danger, act now"];
const clock = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
export const untilText = (at, now = Date.now()) => "until " + (at - now < 18 * 36e5 ? clock : day).format(at);
export const kmText = (km) => km < 1 ? Math.max(50, Math.round(km * 20) * 50) + " m" : km < 10 ? (Math.round(km * 10) / 10) + " km" : Math.round(km) + " km";

/** How strong it is, or nothing when nobody said. */
export function strength({ hazard, value }) {
  if (!value) return "";
  return { flood: "River " + value + " m above normal", earthquake: "Shaking of " + value + " mg", cyclone: "Gusts up to " + Math.round(value) + " km/h", landslide: "Slopes move " + value + " mm/h" }[hazard];
}
/** Whether a place lies in the area of a warning, and how far it is from its edge. */
export function placed(alert, point) {
  if (!point) return null;
  const km = kmBetween(alert.center, point) - alert.km;
  return { inside: km <= 0, km: Math.abs(km) };
}
/** One sentence about a person and the warnings that run. Without a place it asks for one and never says "safe". */
export function verdict(alerts, point) {
  const running = alerts.filter((a) => a.level > 0);
  if (!running.length) return { level: 0, title: "No warning right now", detail: "This page tells you as soon as the desk sends one." };
  const worst = [...running].sort((a, b) => b.level - a.level)[0];
  if (!point) return { level: worst.level, title: "Are you in the danger area?", detail: "Share your location to find out.", ask: true, alert: worst };
  const near = running.map((a) => ({ a, at: placed(a, point) })).sort((x, y) => Number(y.at.inside) - Number(x.at.inside) || y.a.level - x.a.level || x.at.km - y.at.km)[0];
  if (near.at.inside) return { level: near.a.level, inside: true, alert: near.a, title: "You are inside the danger area", detail: near.a.level === 2 ? "Act now. " + kmText(near.at.km) + " to its edge." : "Get ready. " + kmText(near.at.km) + " to its edge." };
  return { level: 0, alert: near.a, title: "You are outside the danger area", detail: kmText(near.at.km) + " from its edge. Stay out of it." };
}
/** Shortened from the leaflets of the India Meteorological Department and the National Disaster Management Authority. */
export const steps = {
  flood: { 1: ["Charge your phone and a torch.", "Put medicine, papers and water in one bag.", "Know the way to higher ground."], 2: ["Go to a higher floor or higher ground now.", "Do not walk or drive through the water.", "Stay away from drains and fallen wires.", "Call for help if the water reaches you."] },
  cyclone: { 1: ["Charge your phone and a torch.", "Bring in or tie down loose things.", "Know the nearest strong building."], 2: ["Stay indoors, away from windows.", "Go to a strong building if yours is weak.", "Do not go out if the wind stops suddenly. It comes back.", "Stay away from broken poles and wires."] },
  earthquake: { 1: ["Expect more shaking.", "Keep the way out clear.", "Stay away from cracked walls."], 2: ["Drop, cover and hold on.", "Stay away from windows and outer walls.", "Use the stairs, never the lift.", "Expect more shaking."] },
  landslide: { 1: ["Watch slopes for new cracks.", "Know a way that leads off the slope.", "Stay away from streams below hills."], 2: ["Leave the slope and the foot of the hill now.", "Stay away from streams and valleys.", "Listen for cracking trees or rolling stones.", "Do not go back for things."] },
};
/** A ring of points in longitude and latitude around a place. */
export function ring({ lat, lng }, km, n = 72) {
  return Array.from({ length: n + 1 }, (_, i) => { const a = i / n * 2 * Math.PI; return { lng: lng + km / 111.32 / Math.cos(lat * Math.PI / 180) * Math.cos(a), lat: lat + km / 110.57 * Math.sin(a) }; });
}
