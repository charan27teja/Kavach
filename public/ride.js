// What a rider sees: the next turn, and how long it still takes. Shared by the control room and the driver's screen.
import { h, s } from "./dom.js";
import { ahead, words } from "./roads.js";

const line = (d, more = {}) => s("path", { d, fill: "none", stroke: "currentColor", "stroke-width": 2.6, "stroke-linecap": "round", "stroke-linejoin": "round", ...more });
// Drawn for a turn to the left. A turn to the right is the mirror image.
const signs = {
  straight: () => [line("M12 21V4M6 10l6-6 6 6")],
  slight: () => [line("M15.500 21v-6.200a5 5 0 0 0-1.500-3.600L6.500 4M6 10.500V3.500h7")],
  turn: () => [line("M18.500 21v-8.500a4 4 0 0 0-4-4H4.500M10 3 4.500 8.500 10 14")],
  sharp: () => [line("M18 21V6.800a2.600 2.600 0 0 0-4.500-1.800L5.500 14M5 6.800V14.500h7.700")],
  uturn: () => [line("M6.500 21V9.500a5.300 5.300 0 0 1 10.600 0V17M12.300 12.500l4.800 4.800 4.800-4.800")], // India drives on the left, so a U-turn goes right
  arrive: () => [s("path", { d: "M12 22c-4.400-4.600-7-8.300-7-12a7 7 0 1 1 14 0c0 3.700-2.600 7.400-7 12Z", fill: "currentColor" }), s("circle", { cx: 12, cy: 10, r: 2.800, fill: "var(--hole,#fff)" })],
};
/** The arrow of a turn. */
export function turnSign(kind, size = 30) {
  const base = kind.startsWith("slight") ? "slight" : kind.startsWith("sharp") ? "sharp" : kind === "left" || kind === "right" ? "turn" : kind in signs ? kind : "straight";
  return s("svg", { viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true" }, s("g", kind.endsWith("right") ? { transform: "translate(24 0) scale(-1 1)" } : {}, ...signs[base]()));
}
/** Metres the way a driver says them. */
export const far = (m) => (m >= 950 ? (m / 1000).toFixed(m < 9950 ? 1 : 0) + " km" : m >= 95 ? Math.round(m / 50) * 50 + " m" : Math.max(10, Math.round(m / 10) * 10) + " m");
export const minutes = (seconds) => Math.max(1, Math.round(seconds / 60));

/** The banner with the next turn. It only touches the page when what it says has changed. */
export function banner() {
  const sign = h("i"), metres = h("strong"), text = h("span"), then = h("em"), node = h("div", { class: "next", role: "status" }, sign, h("div", {}, metres, text), then);
  let was = "";
  return { node, update(track, now) {
    const { s: gone, done } = track.read(now), { step, metres: m, then: after } = ahead(track.trip, gone), calm = step.kind !== "arrive" && m > 700, show = [calm ? "straight" : step.kind, far(m), step.kind === "arrive" ? (done ? "You are there" : "Arrive") : step.name || words(step), after && after.at - step.at < 160 && m < 400 && after.kind !== "arrive" ? after.kind : "", done].join("|");
    if (show === was) return;
    was = show;
    const kind = calm ? "straight" : step.kind;
    if (sign.dataset.kind !== kind) { sign.dataset.kind = kind; sign.replaceChildren(turnSign(kind, 34)); }
    metres.textContent = done ? "" : far(m);
    text.textContent = step.kind === "arrive" ? (done ? "Arrived" : "Arrive") : step.name || words(step);
    node.setAttribute("aria-label", done ? "Arrived" : "In " + far(m) + ": " + words(step) + (step.name ? ", " + step.name : ""));
    then.replaceChildren(...(after && after.at - step.at < 160 && m < 400 && after.kind !== "arrive" ? ["then", turnSign(after.kind, 20)] : []));
    node.classList.toggle("soon", m < 130 && step.kind !== "arrive");
  } };
}
/** Minutes and distance that are left. */
export function eta() {
  const min = h("strong"), rest = h("small"), node = h("div", { class: "eta" }, h("span", {}, min, " min"), rest);
  return { node, update(track, now) {
    const { metres, seconds } = track.left(now), a = String(minutes(seconds)), b = far(metres);
    if (min.textContent !== a) min.textContent = a;
    if (rest.textContent !== b) rest.textContent = b;
    node.parentElement?.style.setProperty("--p", (1 - metres / track.trip.total).toFixed(4));
  } };
}
