// The "Do this now" list as the officer sees it. The rules are in do-now.js and slopes.js, the memory in standby.js.
import { h, s } from "./dom.js";
import { checked, kmTo } from "./do-now.js";

const press = (cls, run, ...kids) => h("button", { type: "button", class: cls, onclick: run }, ...kids);
/** What belongs together, in the order in which it is done, and how many of each are in view before somebody asks for more. */
const kinds = { close: ["Close the road", 2], stop: ["Stop the work", 1], boats: ["Send the boats", 1], clear: ["Move people out", 4], check: ["Check walls and drains", 3], warn: ["Warn", 3] };
/** One entry for each thing to do. All boats are one entry, because the officer sends them together. */
export function entries(plan) {
  const boats = plan.steps.filter((x) => x.kind === "boat"), waiting = boats.filter((b) => !b.done && !b.moving), out = [];
  for (const x of plan.steps) if (x.kind !== "boat") out.push(x);
  if (boats.length) out.push({ id: "boats", kind: "boats", boats, order: -1, done: boats.every((b) => b.done), moving: !waiting.length, waiting, points: boats.flatMap((b) => b.points),
    title: waiting.length ? (waiting.length === 1 ? "Move 1 boat" : "Move " + waiting.length + " boats") + " to the river" : boats.every((b) => b.done) ? (boats.length === 1 ? "The boat waits" : "All " + boats.length + " boats wait") + " near the river" : "Boats are on their way to the river" });
  return out.sort((a, b) => !!a.done - !!b.done || a.order - b.order);
}
/** How many things are left, for the one line of a closed hazard. */
export const left = (plan) => entries(plan).filter((e) => !e.done && !e.moving).length;
/** The list as it stands on the page: groups with numbers that do not change when something is ticked off. */
export function groups(plan) {
  const all = entries(plan).sort((a, b) => a.order - b.order);
  let n = 0;
  return Object.entries(kinds).map(([key, [title, shown]]) => {
    const rows = all.filter((e) => e.kind === key).map((e) => ({ ...e, n: ++n }));
    // As many open ones as fit, and whatever was done before them.
    let open = 0;
    const cut = rows.findIndex((r) => !r.done && ++open > shown);
    return { key, title, rows, shown: cut < 0 ? rows.length : cut };
  }).filter((g) => g.rows.length);
}

const mark = () => s("svg", { viewBox: "0 0 20 20", width: 18, height: 18, "aria-hidden": "true" }, s("path", { d: "M4.5 10.6 8.4 14.4 15.6 6.4", fill: "none", stroke: "currentColor", "stroke-width": 2.4, "stroke-linecap": "round", "stroke-linejoin": "round" }));
/**
 * `act`: send(steps), back(), tick(id, done), go(points), minutes(step), reports(). `out` boats still wait after an alarm.
 * `unfolded` keeps what somebody opened. `words` are those of another hazard: { check, calm, chip, foot }.
 */
export function doNowList(plan, { gauge = null, boats = 0, out = 0, act, unfolded, words = {} }) {
  const check = words.check ?? checked(plan, gauge);
  if (!plan.level) return h("section", { class: "do-now calm" }, h("p", {}, h("strong", {}, plan.level === null ? words.unknown ?? "No fresh reading of the river, so no list. " : "Nothing to do now. "), plan.level === null ? "" : words.calm ?? (boats ? (boats === 1 ? "1 boat is" : boats + " boats are") + " ready." : "")),
    out && plan.level === 0 ? h("p", {}, out === 1 ? "1 boat still waits near the river." : out + " boats still wait near the river.", press("do-link", act.back, "Send " + (out === 1 ? "it" : "them") + " back")) : "",
    check ? press("do-check", act.reports, check) : "");
  const list = groups(plan), all = list.flatMap((g) => g.rows), done = all.filter((e) => e.done).length;
  const row = (e) => h("li", { class: "do-step" + (e.done ? " done" : "") + (e.wet ? " wet" : ""), "data-step": e.id }, h("i", { "aria-hidden": "true" }, String(e.n)),
    press("do-what", () => act.go(e.points), h("strong", {}, e.short ?? e.title), h("small", {}, e.note ?? e.why, e.km ? ", " + e.km + " km" : "")),
    h("span", { class: "do-chips" }, e.calls ? h("em", { class: "called" }, e.calls + (e.calls === 1 ? " report" : " reports")) : "", e.wet && !e.done ? h("em", {}, words.chip ?? "Water now") : ""),
    h("button", { type: "button", class: "do-tick", "data-focus": "do-" + e.id, title: e.done ? "Not done yet" : "Mark as done", "aria-pressed": String(!!e.done), "aria-label": "Done: " + e.title, onclick: () => act.tick(e.id, !e.done) }, mark()));
  const fleet = (e) => h("div", { class: "do-fleet" + (e.done ? " done" : "") }, h("ul", {}, e.boats.map((b) => {
    const m = b.done ? null : act.minutes(b), [name, area] = b.title.split(/ to | waits near /);
    return h("li", {}, press("do-boat", () => act.go(b.points), h("img", { src: "/pehara/models/boat.webp", alt: "", decoding: "async", draggable: "false" }), h("span", {}, h("strong", {}, name), h("small", {}, area)), h("b", {}, b.done ? "There" : m ? m + " min" : "")));
  })), e.waiting.length ? h("button", { type: "button", class: "do-send", "data-focus": "do-send", onclick: () => act.send(e.waiting) }, "Approve", h("span", {}, e.waiting.length === 1 ? "send 1 boat" : "send " + e.waiting.length + " boats")) : h("p", {}, e.title + "."));
  const more = (g) => { const box = h("details", { class: "do-more", open: unfolded.has(g.key) }, h("summary", {}, g.rows.length - g.shown + " more"), h("ol", {}, g.rows.slice(g.shown).map(row))); box.addEventListener("toggle", () => { if (box.open) unfolded.add(g.key); else unfolded.delete(g.key); }); return box; };
  return h("section", { class: "do-now l" + plan.level, "aria-label": "What to do now" },
    h("header", {}, h("h3", {}, done === all.length ? "All done" : plan.level === 2 ? "Do this now" : "Get ready"), h("span", {}, done + " of " + all.length + " done"), h("i", { style: { "--part": done / all.length * 100 + "%" } })),
    h("p", { class: "do-check" }, check, plan.confirmed ? press("do-link", act.reports, plan.confirmed === 1 ? "See it" : "See them") : ""),
    ...list.map((g) => h("section", { class: "do-group", "data-kind": g.key }, h("h4", {}, g.title), g.key === "boats" ? fleet(g.rows[0]) : h("ol", {}, g.rows.slice(0, g.shown).map(row)), g.rows.length > g.shown ? more(g) : "")),
    h("small", { class: "do-foot" }, words.foot ?? "Lowest ground first, from our height map (right to about a metre)." + (plan.test ? "" : " The gauge stands 58 km downstream, so nobody can say how deep the water will be in the city.")));
}
/** Numbers that would lie on top of each other become one: "1, 3". `apart` is in kilometres. */
export function together(pins, apart) {
  const out = [];
  for (const p of pins) {
    const near = out.find((q) => kmTo(q.point, p.point) < apart);
    if (!near) out.push({ ...p, ns: [p.n] });
    else { if (!near.ns.includes(p.n)) near.ns.push(p.n); near.title += ". " + p.title; near.wet ||= p.wet; }
  }
  return out;
}
/** The numbers of the list on the map: { n, point, title, wet } for what is in view and still open. Boats have their own picture there. */
export const numbered = (plan) => groups(plan).flatMap((g) => g.rows.slice(0, g.shown)).filter((e) => !e.done).flatMap((e) => ["boats", "stop"].includes(e.kind) ? [] : e.points.map((point, k) => ({ n: e.n, id: e.id + k, point, title: e.title, wet: !!e.wet })));
