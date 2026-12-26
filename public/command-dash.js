// The numbers of the dashboard: how many people are still waiting, where every crew is on its way, how bad the
// reports are and where there is room. Every piece is made once and then only moved, so a change is seen as movement.
import { unseated } from "./command-runs.js";
import { h, mount } from "./dom.js";
import { calm, icon, picture } from "./command-art.js";
import { metres } from "./roads.js";
import { minutes } from "./ride.js";

/** Counts a number up or down to its new value. */
function roll(node, value) {
  const from = +(node.dataset.n ?? 0);
  if (node.dataset.n === String(value)) return;
  node.dataset.n = value;
  if (calm.matches || document.hidden) return void (node.textContent = value);
  const start = performance.now();
  (function step(now) {
    if (node.dataset.n !== String(value)) return;
    const k = Math.min(1, (now - start) / 700);
    node.textContent = Math.round(from + (value - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  })(start);
}

/** People, as one bar: nobody sent yet, a crew on its way, safe. */
export function people() {
  const total = h("strong"), words = h("span"), bar = h("div", { class: "bar", role: "img" }), key = h("ul", { class: "key" });
  const parts = ["none", "sent", "safe"].map((id) => ({ id, block: h("i", { class: id }), count: h("b"), name: h("span"), sign: h("i") }));
  bar.append(...parts.map((p) => p.block));
  key.append(...parts.map((p) => h("li", { class: p.id }, p.sign, h("span", {}, p.count, p.name))));
  const unknown = h("p", { class: "unknown", hidden: true });
  return { node: h("section", { class: "flow", "aria-label": "People" }, h("h1", { class: "hero" }, total, words), bar, key, unknown), update(cases, open, vehicle) {
    const active = cases.filter(open), sum = (list, of) => list.reduce((n, i) => n + of(i), 0), left = (i) => i.outstanding ?? 0;
    const n = { none: sum(active, unseated), sent: sum(active, (i) => left(i) - unseated(i)), safe: sum(cases, (i) => i.rescued) };
    roll(total, n.none + n.sent);
    words.textContent = n.none + n.sent === 1 ? "person needs help" : n.none + n.sent ? "people need help" : "Nobody is waiting";
    const text = { none: "no crew yet", sent: "crew sent", safe: "safe" }, sign = { none: "people", sent: vehicle, safe: "check" };
    for (const p of parts) {
      p.block.style.flexGrow = n[p.id];
      p.block.classList.toggle("zero", !n[p.id]);
      roll(p.count, n[p.id]);
      p.name.textContent = text[p.id];
      mount(p.sign, sign[p.id], () => [icon(sign[p.id], 18)]);
    }
    bar.setAttribute("aria-label", parts.map((p) => n[p.id] + " " + text[p.id]).join(", "));
    const lost = active.filter((i) => i.outstanding === null).length;
    unknown.hidden = !lost;
    unknown.textContent = lost === 1 ? "1 more report does not say how many" : lost + " more reports do not say how many";
  } };
}

const states = { assigned: "Asked", accepted: "Getting ready" };
export const distance = (m) => (m > 950 ? (m / 1000).toFixed(1) + " km" : Math.round(m / 50) * 50 + " m");
/** Metres a crew still has to go. Null when it is not moving. */
export function toGo(u, job, trip, there) {
  if (!job || job.status === "assigned" || there(job)) return null;
  const t = trip(job.key ?? job.id);
  return t ? t.track.left().metres : metres(u.point, job.verifiedPoint);
}
/** Crews on their way, how bad the reports are, and room for people. */
export function live() {
  const node = h("div", { class: "row-of three" }), rows = new Map();
  let shown = "", box = {};
  return { node, update({ shield, kavach, crews, cases, grade, places, trip, there, lost, place, inspect, visit, ride }) {
    if (shown !== shield + crews.map((c) => c.u.id)) {
      shown = shield + crews.map((c) => c.u.id);
      rows.clear();
      box = { free: h("small"), lanes: h("div", { class: "lanes" }), steps: h("div", { class: "steps" }), rooms: h("div", { class: "rooms" }) };
      node.replaceChildren(
        h("section", { class: "crews" }, h("h2", {}, kavach.fleet, box.free), box.lanes),
        h("section", { class: "grades" }, h("h2", {}, kavach.map.layer, h("small", {}, "people waiting")), box.steps),
        h("section", { class: "space" }, h("h2", {}, "Room for people"), box.rooms));
      for (const { u, name, ride } of crews) {
        const r = { goal: h("small"), state: h("em"), hint: h("span", { class: "crew-action", "aria-hidden": true }) };
        r.node = h("button", { type: "button", class: "lane" },
          h("span", { class: "crew-name" }, picture(ride, true), h("strong", {}, name)), r.goal, r.state, r.hint);
        rows.set(u.id, r);
        box.lanes.append(r.node);
      }
      box.steps.append(...kavach.map.steps.map((step, n) => h("div", { class: "step" }, h("b"), h("i", { class: "g" + (n + 1) }), h("span", {}, step))));
    }
    box.free.textContent = crews.filter((c) => !c.job && !c.u.paused && !c.u.onLoan).length + " of " + crews.length + " ready";
    for (const { u, name, job } of crews) {
      const r = rows.get(u.id), t = job && trip(job.key ?? job.id), arrived = job && there(job), offline = job && lost(job), follow = t && !arrived && !offline;
      const unit = u.kind === "boat" ? "seat" : "place";
      r.node.className = "lane" + (job ? " out" : "") + (arrived ? " there" : "") + (offline ? " lost" : "");
      r.node.dataset.mode = job ? "assigned" : u.paused || u.onLoan ? "paused" : "ready";
      r.goal.textContent = job ? place(job) : u.capacity + " " + unit + (u.capacity === 1 ? "" : "s");
      r.hint.textContent = follow ? "Follow" : job ? "View report" : "Show on map";
      if (!job) r.state.textContent = u.onLoan ? "On transfer" : u.paused ? "Paused" : "Ready";
      else if (offline) r.state.textContent = "Lost contact";
      else if (arrived) r.state.textContent = job.rescued + (job.report.people ? " of " + job.report.people : "") + " safe";
      else if (t) r.state.textContent = minutes(t.track.left().seconds) + " min away";
      else if (states[job.status]) r.state.textContent = states[job.status];
      else {
        const ahead = toGo(u, job, trip, there);
        r.state.textContent = ahead < 50 ? "Under 50 m away" : "≈ " + distance(ahead) + " away";
      }
      r.node.title = [name, r.goal.textContent, r.state.textContent, r.hint.textContent].join(", ");
      r.node.setAttribute("aria-label", r.node.title);
      r.node.onclick = () => {
        if (follow) return ride(u, job);
        if (job) return inspect(job.id);
        visit({ point: u.point });
        document.getElementById("desk").scrollTop = 0;
      };
    }
    const sums = kavach.map.steps.map((_, n) => { const l = cases.filter((i) => grade(i) === n + 1); return [l.reduce((x, i) => x + (i.outstanding ?? 0), 0), l.length]; }), most = Math.max(1, ...sums.map(([n]) => n));
    [...box.steps.children].forEach((step, n) => {
      const [waiting, reports] = sums[n];
      roll(step.firstChild, waiting);
      step.style.setProperty("--h", (waiting / most).toFixed(3));
      step.title = kavach.map.steps[n] + ": " + waiting + " people in " + reports + (reports === 1 ? " report" : " reports");
    });
    const room = places.filter((p) => p.capacity).sort((a, b) => b.capacity - b.taken - a.capacity + a.taken).slice(0, 4);
    node.classList.toggle("noroom", !room.length);
    mount(box.rooms, JSON.stringify([shield, room.map((p) => [p.id, p.taken])]), () => room.map((p) => h("button", { type: "button", class: "room" + (p.taken / p.capacity > 0.85 ? " tight" : ""), style: { "--full": p.taken / p.capacity }, title: p.taken + " of " + p.capacity + " places taken", onclick: () => visit(p) }, h("span", {}, p.name), h("b", {}, p.capacity - p.taken + " free"), h("i"))));
  } };
}
