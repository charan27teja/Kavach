import { h } from "./dom.js";
import { gauge, icon, picture, ping } from "./command-art.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { feet, kit, placeModel, priorities, sources } from "./hazards.js";

const label = (text, small) => h("span", { class: "label" }, text, small && h("small", {}, small));
/** A marker. The element has no size of its own: its corner is the exact place. A 3D model stands on it, a ping has its centre there. */
function pin(cls, model, name, onclick, props, ...rest) {
  const [x, y] = feet[model] ?? [0.5, 0.5];
  return h("div", { class: "spot" }, h("button", { type: "button", class: "pin " + cls, "aria-label": name, onclick, style: { "--x": x, "--y": y }, ...props },
    h("span", { class: "body" }, typeof model === "string" ? picture(model) : model), ...rest));
}
// Vehicles face lower left. Mirror them when they travel right.
const turned = (el, angle) => el.firstChild.classList.toggle("mirror", ((angle % 360) + 360) % 360 < 180);
/** The card of a report opens towards the side of the map that has room for it. */
function aside(e) {
  const at = e.currentTarget, tip = at.querySelector(".tip"), box = at.closest("#map").getBoundingClientRect(), { left: x, top: y } = at.getBoundingClientRect(), half = tip.offsetWidth / 2 + 10;
  at.classList.toggle("up", box.bottom - y < tip.offsetHeight + 60);
  tip.style.setProperty("--shift", Math.max(box.left + half - x, Math.min(0, box.right - half - x)) + "px");
}

/** Everything the map shows, from what the desk has already filtered. */
export function markers({ mixed, reports, groups = [], quiet = [], units, places, closures, quakes, selected, draft, color, act, short, riding, under = () => false, priorityIcon = ping }) {
  const list = [], legs = [];
  for (const p of places) {
    const free = p.capacity ? p.capacity - p.taken + " free" : "";
    const wet = under(p.id);
    list.push({ key: "place:" + p.id, signature: p.name + free + wet, point: p.point,
      build: () => pin("small" + (wet ? " wet" : ""), placeModel(p.kind), p.name + (free && ", " + free) + (wet ? ", in the water" : ""), () => act.place(p), {}, free && h("span", { class: "free" + (p.taken / p.capacity > 0.85 ? " tight" : "") }, free), label(p.name, free)) });
  }
  for (const c of closures) list.push({ key: "closure:" + c.id, signature: c.id, point: c.point, build: () => pin("small", "closure", c.name + ". " + c.why, () => act.place(c), {}, label(c.name, c.why)) });
  for (const q of quakes) list.push({ key: "quake:" + q.id, signature: q.id, point: q.point, build: () => pin("tremor", "epicentre", q.name + ", magnitude " + q.magnitude, () => act.place(q), {}, label("M " + q.magnitude, q.depthKm + " km deep")) });
  for (const { item, kind, point, place, crew, coming, via, grade, state: [sign, state], waiting, ago } of reports) {
    const chosen = item.id === selected, safe = item.status === "rescued", level = safe ? "safe" : item.report.priority, left = item.outstanding, word = safe ? "Safe" : priorities[level].label;
    const alone = !safe && !item.unitId, part = !safe && item.rescued && item.report.people ? item.rescued / item.report.people : 0;
    list.push({ key: "case:" + item.id, signature: JSON.stringify([chosen, level, left, state, place, crew?.name, coming, via, grade]), point, fit: true, chosen,
      build: () => pin(["report", level, chosen && "chosen", alone && "alone"].filter(Boolean).join(" "), priorityIcon(level, 24),
        [mixed && signs[kind].name, place, safe ? "everyone safe" : word, !safe && waiting, sources[via[0]].by, state].filter(Boolean).join(", "), () => act.report(item), { "data-case": item.id, onpointerenter: aside, onfocus: aside },
        part > 0 && h("i", { class: "gain", style: { "--g": part } }), crew && h("span", { class: "beside" }, picture(kit[crew.equipment].model)), coming && h("span", { class: "with" }, icon(kit[coming].icon, 15)),
        mixed && h("span", { class: "kind", style: { "--ink": signs[kind].hue } }, hazardSign(kind, 14)),
        !safe && h("span", { class: "count" }, left === null ? "?" : String(left)), h("span", { class: "name" }, place),
        h("span", { class: "tip" }, gauge(kind, grade, 58), h("span", { class: "about" }, h("strong", {}, place),
          h("span", { class: "quiet" }, h("span", {}, icon("people", 16), waiting), h("span", {}, icon(sign, 16), state)),
          h("span", { class: "quiet" }, h("span", {}, icon(sources[via[0]].icon, 15), sources[via[0]].label + (via.length > 1 ? " and " + (via.length - 1) + " more" : "")), ago(item.receivedAt))))) });
  }
  for (const g of groups) {
    const people = g.people + (g.unknown ? "+" : ""), name = g.of.length + " reports";
    list.push({ key: "group:" + g.of[0].item.id, signature: JSON.stringify([g.level, people, name]), point: g.point, fit: true,
      build: () => pin("report group alone " + g.level, ping(g.level, 26), name + " close together, " + people + " people waiting, " + priorities[g.level].label.toLowerCase() + ". Zoom in", () => act.group(g), {},
        h("span", { class: "count" }, people), h("span", { class: "name" }, name)) });
  }
  for (const a of quiet) {
    const about = Math.round(a.homes / 10) * 10, name = "Silent: about " + about + " buildings in the water, " + (a.calls || "no") + (a.calls === 1 ? " call" : " calls");
    list.push({ key: "quiet:" + a.id, signature: JSON.stringify([about, a.calls, Math.round(a.expected)]), point: a.point,
      build: () => pin("hush", h("span", { class: "ping silent" }, icon("eye", 24)), name + ". Send a crew to look", () => act.look(a), { onpointerenter: aside, onfocus: aside },
        h("span", { class: "tip" }, h("span", { class: "about" }, h("strong", {}, a.calls ? "Hardly anybody calls from here" : "Nobody calls from here"),
          h("span", { class: "quiet" }, h("span", {}, icon("apartment", 16), "About " + about + " buildings in the water")), h("span", { class: "quiet" }, h("span", {}, "About " + Math.round(a.expected) + " calls expected. The network may be down.")), h("b", {}, "Send a crew to look")))) });
  }
  for (const { unit, point, task, live, leg } of units) {
    list.push({ key: "unit:" + unit.id, signature: JSON.stringify([unit.name, !!task, "unit:" + unit.id === riding]), point, live, glide: true, turned, fit: true,
      build: () => pin("crew" + (task ? " out" : "") + ("unit:" + unit.id === riding ? " mine" : ""), kit[unit.equipment].model, short(unit), () => act.unit(unit, task), { "data-unit": unit.id }, task ? h("span", { class: "name" }, short(unit), h("small")) : label(short(unit), "ready")) });
    if (leg) legs.push({ color, ...leg });
  }
  if (draft) list.push({ key: "aim", signature: "aim", point: draft, build: () => h("div", { class: "spot" }, h("div", { class: "aim" })) });
  return { list, legs };
}

const order = [".chosen", ".critical", ".urgent", ".out", ".standard", ".safe"];
/** Writes the names on the map, the most urgent first, and leaves out every name that would cover something. */
export function names(box, controls) {
  const all = box.getBoundingClientRect(), rect = (n) => n.getBoundingClientRect(), hit = (a, b) => a.left < b.right + 3 && a.right > b.left - 3 && a.top < b.bottom + 1 && a.bottom > b.top - 1;
  const pins = [...box.querySelectorAll(".pin:is(.report,.out)")], taken = [...pins.flatMap((p) => [p.querySelector(".body"), p.querySelector(".count")]), ...controls].filter((n) => n?.offsetWidth).map(rect);
  const rank = (p) => order.findIndex((o) => p.matches(o));
  const wanted = pins.sort((a, b) => rank(a) - rank(b)).map((p) => [p, rect(p.querySelector(".name"))]);
  for (const [p, r] of wanted) {
    const fits = r.left > all.left + 4 && r.right < all.right - 4 && r.top > all.top && r.bottom < all.bottom - 4 && !taken.some((t) => hit(r, t));
    p.classList.toggle("named", fits);
    if (fits) taken.push(r);
  }
}
