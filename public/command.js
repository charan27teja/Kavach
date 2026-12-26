import { h, mount, s } from "./dom.js";
import { exerciseClient } from "./exercise-client.js";
import { brand, calm, ease, face, gauge, icon, picture, ping, relist, wear } from "./command-art.js";
import { kavachs, kit, layers, placeModel, priorities, shieldFor, shields, sources, unfit } from "./hazards.js";
import { cityOf } from "./command-cities.js";
import { scene } from "./practice.js";
import { distance, live, people as crowdBar, toGo } from "./command-dash.js";
import { load } from "./command-loader.js";
import { directory, finder } from "./command-directory.js";
import { markers, names } from "./command-map.js";
import { driven, forget, nextMove, send, tempo, trip, watch } from "./command-crew.js";
import { metres } from "./roads.js";
import { nextPace, pace } from "./tracks.js";
import { banner, eta, minutes as mins } from "./ride.js";
import { staff } from "./water-level.js";

const $ = (id) => document.getElementById(id), menus = () => [$("switch"), $("region"), $("layers")];
const clock = (at) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const minutes = (at) => Math.max(0, Math.floor((Date.now() - Date.parse(at)) / 60000));
const age = (at) => { const m = minutes(at); return m < 1 ? "Just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.floor(m / 60) + " hr ago" : Math.floor(m / 1440) + " d ago"; };
const ago = (at) => h("time", { "data-age": at, title: clock(at) }, age(at));
const button = (cls, name, text, onclick, props = {}) => h("button", { type: "button", class: cls, onclick, ...props }, name && icon(name, 18), text);
const people = (n) => n + (n === 1 ? " person" : " people");
const levels = Object.keys(priorities), LOST = 5 * 60000;
const progress = { delivered: "To review", acknowledged: "Needs a crew", assigned: "Crew asked", accepted: "Crew coming", in_progress: "Crew on the way", rescued: "Everyone safe" };
const tabs = { dashboard: ["Dashboard", "layers"], emergencies: ["Emergencies", "alarm"], messages: ["Messages", "sms"], fleet: ["Fleet", null], relief: ["Relief", "house"], activity: ["Activity", "log"] };

let token = "", data, map, places = {}, written = {}, facts = new Map(), shield = "jal", kavach = kavachs.jal, city = null, tab = "dashboard", swapping = false;
// The shield a city wore last. Without one it opens with the disaster that killed most people there.
const worn = JSON.parse(localStorage.kavachWorn || "{}"), wears = (id) => (kavachs[worn[id]] ? worn[id] : cityOf(id).kavach);
const wearing = (id, key) => { worn[id] = key; localStorage.kavachWorn = JSON.stringify(worn); };
let selected = "", sending = null, scope = "open", level = "", ring = "", via = "", only = "", term = "", on = new Set(), page = null;
let offline = false, busy = false, sequence = 0, drawn = "", heat = "", toastTimer, known = null, safeBefore = 0;
const declined = new Set(JSON.parse(sessionStorage.kavachDeclined || "[]")), landed = new Map();

// ---------- The desk's own connection ----------
const session = sessionStorage.kavachSession ||= crypto.randomUUID().replaceAll("-", "");
async function request(path, body, again = true) {
  const headers = { "x-session-id": session, "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) };
  const response = await fetch("/api/" + path, { method: body ? "POST" : "GET", headers, signal: AbortSignal.timeout(12000), body: body ? JSON.stringify(body) : undefined });
  const result = await response.json();
  if (response.ok) return result;
  if (response.status === 401 && again) { token = (await request("practice/open", {}, false)).token; return request(path, body, false); }
  throw Error(response.status === 409 && /stale/i.test(result.error) ? "This report changed a moment ago. Check it, then try again." : result.error || "That did not work. Try again.");
}
const api = exerciseClient({ request });

function say(text, bad = false, open) {
  const box = $("toast");
  clearTimeout(toastTimer);
  box.className = bad ? "bad" : open ? "news" : "";
  box.replaceChildren(open ? h("button", { type: "button", onclick: () => { box.hidden = true; open(); } }, text) : text);
  box.hidden = false;
  if (!calm.matches) box.animate([{ opacity: 0, transform: "translate(-50%,16px)" }, { opacity: 1, transform: "translate(-50%,0)" }], { duration: 420, easing: ease });
  toastTimer = setTimeout(() => (box.hidden = true), open ? 9000 : bad ? 6500 : 3200);
}
/** Runs one change, then shows the newest state whatever happened. */
async function act(run, done) {
  if (busy) return false;
  if (offline) return say("Offline. Changes wait until the desk is back.", true), false;
  busy = true;
  try { await run(); if (done) say(done); return true; }
  catch (error) { say(error.message, true); return false; }
  finally { busy = false; await sync(); }
}
async function sync() {
  const n = ++sequence;
  try {
    const next = await request("command");
    if (n !== sequence) return;
    const changed = !data || offline || next.version !== data.version || JSON.stringify([next.units, next.links]) !== JSON.stringify([data.units, data.links]);
    data = next;
    offline = false;
    if (changed) render();
    news();
  } catch (error) {
    if (n !== sequence) return;
    if (!data) throw error;
    if (!offline) { offline = true; render(); }
  }
  for (const node of document.querySelectorAll("[data-age]")) node.textContent = age(node.dataset.age);
  draw();
}

// ---------- What is on the desk ----------
const place = (i) => i.report.landmark || (i.verifiedPoint ? "Place set on the map" : "Location not given");
const point = (i) => i.verifiedPoint || i.report.point;
const linked = (id) => data.links.some((l) => l.witness === id);
const witnesses = (i) => data.links.filter((l) => l.parent === i.id).map((l) => data.incidents.find((j) => j.id === l.witness)).filter(Boolean);
/** Every way this report reached the desk. A joined report can have more than one. */
const cameBy = (i) => [...new Set([i, ...witnesses(i)].map((x) => x.report.channel))];
const here = () => data.incidents.filter((i) => i.report.region === city.id && i.report.hazard === kavach.hazard);
const cases = () => here().filter((i) => !linked(i.id));
const open = (i) => i.status !== "rescued";
const rank = (i) => levels.indexOf(i.report.priority);
const crews = () => data.units.filter((u) => u.region === city.id && u.equipment === kavach.crew);
const short = (u) => u.name.replace(city.name + " ", "");
const task = (u) => data.incidents.find((i) => i.unitId === u.id && open(i));
const chosen = () => data?.incidents.find((i) => i.id === selected);
const known4 = (i) => facts.get(i.report.clientReportId) ?? { grade: 0, facts: [] };
const there = (i) => i.status === "in_progress" && i.lastPosition && metres(i.lastPosition.point, i.verifiedPoint) < 25;
const isLost = (i) => i && open(i) && i.lastPosition && Date.now() - Date.parse(i.lastPosition.at) > LOST;
const scenes = () => scene(city, shield, places, written);
const scopes = { open: ["Open", open], alone: ["No crew", (i) => open(i) && !i.unitId], closed: ["Closed", (i) => !open(i)], all: ["All", () => true] };
const rings = {
  total: ["Total", "reports", "Every report received", () => true],
  reviewed: ["Reviewed", "check", "Checked by the officer", (i) => i.status !== "delivered"],
  fresh: ["To review", "ask", "Waiting for a check", (i) => i.status === "delivered"],
  located: ["Location", "pin", "Has a place on the map", (i) => !!point(i)],
  unlocated: ["No location", "nopin", "Still needs a place", (i) => !point(i)],
};
const byNeed = (a, b) => !open(a) - !open(b) || !!a.unitId - !!b.unitId || rank(a) - rank(b) || b.receivedAt.localeCompare(a.receivedAt);
function twins(i) {
  if (linked(i.id) || !open(i) || i.unitId || !i.report.landmark) return [];
  return cases().filter((j) => j.id !== i.id && j.report.landmark === i.report.landmark && open(j) && !j.unitId && !data.links.some((l) => l.parent === j.id) && !declined.has([i.id, j.id].sort().join()));
}
function queue() {
  const words = term.trim().toLowerCase();
  return cases().filter(scopes[scope][1]).filter((i) => !ring || rings[ring][3](i)).filter((i) => !level || i.report.priority === level).filter((i) => !via || cameBy(i).includes(via))
    .filter((i) => !words || [place(i), i.report.details, ...cameBy(i).map((k) => sources[k].label), priorities[i.report.priority].label, data.units.find((u) => u.id === i.unitId)?.name].join(" ").toLowerCase().includes(words)).sort(byNeed);
}

// ---------- Pieces that several pages share ----------
const tag = (i) => open(i) ? h("span", { class: "tag " + i.report.priority }, icon(priorities[i.report.priority].icon, 15), priorities[i.report.priority].label) : h("span", { class: "tag safe" }, icon("check", 15), "Safe");
const waiting = (i) => i.outstanding === null ? "Number not known" : open(i) ? i.outstanding + " waiting" : i.rescued + " safe";
function state(i) {
  if (!point(i)) return ["nopin", "No location"];
  if (isLost(i)) return ["warning", "Lost contact"];
  if (i.accessBlocked) return ["cone", "Road blocked"];
  if (there(i)) return ["people", "Crew is there"];
  return [open(i) ? (i.unitId ? kit[kavach.crew].icon : i.status === "delivered" ? "ask" : "people") : "check", progress[i.status]];
}
/** How a report came in, as an icon and a word. */
const origin = (i) => { const all = cameBy(i); return h("span", { class: "via", title: "Received " + all.map((k) => sources[k].by).join(" and ") }, all.map((k) => icon(sources[k].icon, 16)), sources[all[0]].label + (all.length > 1 ? " +" + (all.length - 1) : "")); };
/** A report in a list. On the dashboard the cards stand side by side, so the source and the state get a line of their own. */
function card(i, tall) {
  const [sign, words] = state(i), now = h("span", { class: "now" + (sign === "warning" || sign === "cone" || sign === "nopin" ? " odd" : "") }, icon(sign, 16), words), crowd = h("span", {}, icon("people", 16), waiting(i));
  return h("button", { type: "button", class: "card" + (tall ? " tall" : ""), "data-id": i.id, onclick: () => inspect(i.id) }, gauge(shield, known4(i).grade),
    h("span", { class: "about" }, h("span", { class: "line" }, tag(i), !tall && origin(i), ago(i.receivedAt)), h("strong", {}, place(i)), h("span", { class: "line quiet" }, crowd, !tall && now)),
    tall && h("span", { class: "strip" }, origin(i), now));
}
/** How reports came in. Pressing one shows only those. */
function origins(go, rows, pressed) {
  const n = (key) => rows.filter((i) => cameBy(i).includes(key)).length;
  return h("div", { class: "origins", role: "group", "aria-label": "Reports by how they came in" }, Object.entries(sources).map(([key, { label, icon: sign, by }]) =>
    h("button", { type: "button", class: "origin" + (n(key) ? "" : " empty"), title: "Received " + by, "data-k": "via-" + key, "aria-pressed": String(pressed === key), onclick: () => go(key) }, h("i", {}, icon(sign, 21)), h("strong", {}, String(n(key))), h("span", {}, label))));
}
const seen = new Map();
function dials(go) {
  const list = cases();
  return h("div", { class: "rings", role: "group", "aria-label": "Reports by check and location" }, Object.entries(rings).map(([key, [name, sign, hint, has]]) => {
    const n = list.filter(has).length, share = list.length ? Math.round((100 * n) / list.length) : 0, was = seen.get(key) ?? 0;
    seen.set(key, share);
    return h("button", { type: "button", class: "ring " + key + (n ? "" : " zero"), title: hint, "data-k": "ring-" + key, "aria-pressed": String(ring === key), style: { "--from": 100 - was, "--to": 100 - share }, onclick: () => go(key) },
      h("span", { class: "dial" }, s("svg", { viewBox: "0 0 60 60", "aria-hidden": "true" }, s("circle", { cx: 30, cy: 30, r: 26.5 }), s("circle", { class: "arc", cx: 30, cy: 30, r: 26.5, pathLength: 100 })), icon(sign, 14), h("strong", {}, String(n))), h("span", {}, name));
  }));
}
function tiles(go) {
  const list = cases().filter(open);
  return h("div", { class: "tiles", role: "group", "aria-label": "Open reports by priority" }, levels.map((key) =>
    h("button", { type: "button", class: "tile " + key, "data-k": "tile-" + key, "aria-pressed": String(level === key), onclick: () => go(key) }, ping(key, 24), h("span", {}, h("strong", {}, String(list.filter((i) => i.report.priority === key).length)), priorities[key].label))));
}
const nothing = (model, text, more) => h("div", { class: "nothing", "data-id": "nothing" }, picture(model), h("p", {}, text), more);
/** One list that only changes when what it shows changes. */
function lister(cls) {
  const node = h("div", { class: cls });
  let was;
  return { node, fill(rows, build, empty) {
    const key = JSON.stringify(rows);
    if (key === was) return;
    was = key;
    relist(node, rows.length ? rows.map(build) : [empty()], node.closest(".page") ?? node);
  } };
}
const stamp = (i) => [i.id, i.revision, i.status, i.outstanding, i.accessBlocked, isLost(i), !!point(i), cameBy(i).join()];
/** What happened, newest first. */
const events = () => cases().flatMap((i) => i.events.map((e, n) => ({ i, e, what: happened(i, e, n) }))).filter((x) => x.what).sort((a, b) => b.e.at.localeCompare(a.e.at));
const event = ({ i, e, what: [text, sign] }) => h("button", { type: "button", class: "event", "data-id": i.id + e.revision + e.at, onclick: () => inspect(i.id) }, h("i", {}, icon(sign, 18)), h("span", {}, h("strong", {}, text), h("small", {}, place(i))), ago(e.at));

// ---------- Pages ----------
const pages = {
  dashboard() {
    const flow = crowdBar(), urgent = h("section"), came = h("section"), head = h("div", { class: "title" }), list = lister("cards beside"), now = live(), checks = h("section", { class: "checks" }), latest = lister("events");
    const node = h("div", { class: "page dash" }, h("div", { class: "row-of three first" }, flow.node, urgent, came), h("section", { class: "top" }, head, list.node), now.node,
      h("div", { class: "row-of two" }, checks, h("section", {}, h("div", { class: "title" }, h("h2", {}, "Latest"), button("link", null, "All activity", () => { tab = "activity"; render(); })), latest.node)));
    return { node, live: now.update, update() {
      const active = cases().filter(open), rows = [...active].sort(byNeed).slice(0, 4), news = events().slice(0, 4);
      flow.update(cases(), open, kit[kavach.crew].icon);
      mount(urgent, "u" + sign(), () => [h("h2", {}, active.length + (active.length === 1 ? " open report" : " open reports")), tiles((key) => show({ level: key }))]);
      mount(came, "o" + sign(), () => [h("h2", {}, "How they reached us"), origins((key) => show({ via: key }), active)]);
      mount(head, city.id + active.length, () => [h("h2", {}, "Most urgent"), active.length > rows.length && button("link", null, "All " + active.length + " reports", () => show({}))]);
      list.fill(rows.map(stamp), (_, n) => card(rows[n], true), () => nothing(kavach.tale.at(-1), "Nobody is waiting for help."));
      mount(checks, "c" + sign(), () => [h("h2", {}, "Checked and located"), dials((key) => show({ ring: key === "total" ? "" : key, scope: "all" }))]);
      latest.fill(news.map((x) => [x.i.id, x.e.revision, x.e.at]), (_, n) => event(news[n]), () => nothing(kavach.tale.at(-1), "Nothing has happened yet."));
    } };
  },
  emergencies() {
    const top = h("div", { class: "stack" }), list = lister("cards"), more = h("div", { class: "more" });
    return { node: h("div", { class: "page" }, top, list.node, more), update() {
      const rows = queue();
      mount(top, sign() + JSON.stringify([scope, level, ring, via, term]), () => [
        h("div", { class: "title" }, h("h1", {}, "Emergencies"), ring ? h("button", { type: "button", class: "filter", "data-k": "ring", "aria-label": "Stop filtering by " + rings[ring][0], onclick: () => { ring = ""; scope = "open"; render(); } }, icon(rings[ring][1], 15), rings[ring][0], icon("close", 14)) : null),
        h("label", { class: "find" }, icon("search", 19), h("input", { id: "find", type: "search", "data-k": "find", value: term, placeholder: "Search place, message or crew", "aria-label": "Search reports", oninput: (e) => { term = e.target.value; render(); } })),
        !ring && h("div", { class: "scopes", role: "group", "aria-label": "Which reports" }, Object.entries(scopes).map(([key, [name, has]]) => h("button", { type: "button", "data-k": "scope-" + key, "aria-pressed": String(scope === key), onclick: () => { scope = key; render(); } }, name, h("b", {}, String(cases().filter(has).length))))),
        tiles((key) => { level = level === key ? "" : key; render(); }),
        origins((key) => { via = via === key ? "" : key; render(); }, cases().filter(scopes[scope][1]), via)]);
      list.fill(rows.map(stamp), (_, n) => card(rows[n]), () => nothing(kavach.tale.at(-1), term || level || ring || via ? "No report matches." : "Nobody is waiting for help.",
        (term || level || ring || via || scope !== "open") && button("soft", null, "Show open reports", () => show({}))));
      mount(more, String(left() > 0), () => left() > 0 ? [button("link", "add", "Let the next practice report come in", () => another())] : []);
    } };
  },
  messages() {
    const top = h("div", { class: "stack" }), list = lister("notes");
    return { node: h("div", { class: "page" }, top, list.node), update() {
      const all = here().sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)), rows = all.filter((i) => !via || i.report.channel === via), n = (key) => all.filter((i) => i.report.channel === key).length;
      mount(top, JSON.stringify([via, shield, all.map((i) => i.report.channel)]), () => [h("h1", {}, "Messages"), h("div", { class: "origins", role: "group", "aria-label": "Messages by how they came in" }, Object.entries(sources).map(([key, { label, icon: sign, by }]) =>
        h("button", { type: "button", class: "origin" + (n(key) ? "" : " empty"), title: "Received " + by, "data-k": "via-" + key, "aria-pressed": String(via === key), onclick: () => { via = via === key ? "" : key; render(); } }, h("i", {}, icon(sign, 21)), h("strong", {}, String(n(key))), h("span", {}, label))))]);
      list.fill(rows.map((i) => [i.id, i.status === "delivered", linked(i.id), twins(i).length]), (_, n) => {
        const i = rows[n], { icon: sign, label: name } = sources[i.report.channel], parent = data.links.find((l) => l.witness === i.id)?.parent;
        return h("button", { type: "button", class: "note" + (i.status === "delivered" && !parent ? " fresh" : ""), "data-id": i.id, onclick: () => inspect(parent ?? i.id) }, h("i", {}, icon(sign, 19)),
          h("span", {}, h("span", { class: "line" }, h("strong", {}, place(i)), ago(i.receivedAt)), h("q", {}, i.report.details),
            h("span", { class: "line quiet" }, h("span", {}, name), parent ? h("span", {}, icon("merge", 15), "Joined") : twins(i).length ? h("span", { class: "ask" }, icon("merge", 15), "Same people?") : null)));
      }, () => nothing(kavach.tale.at(-1), "No messages yet."));
    } };
  },
  fleet() {
    const list = lister("rows");
    return { node: h("div", { class: "page" }, h("div", { class: "title" }, h("h1", {}, "Fleet")), list.node), update() {
      const rows = crews();
      list.fill(rows.map((u) => [u.id, u.paused, task(u) && stamp(task(u))]), (_, n) => {
        const u = rows[n], job = task(u), text = job ? (isLost(job) ? "Lost contact" : progress[job.status]) : u.paused ? "Paused" : "Ready";
        return h("button", { type: "button", class: "row", "data-id": u.id, onclick: () => job ? inspect(job.id) : map?.focus(u.point, 16) }, picture(kit[u.equipment].model),
          h("span", { class: "about" }, h("strong", {}, short(u)), h("small", {}, job ? "To " + place(job) : kit[u.equipment].label + ", " + u.capacity + " places")), h("span", { class: "tag " + (job ? "busy" : u.paused ? "standard" : "safe") }, text));
      }, () => nothing(kit[kavach.crew].model, "No crews in this city yet."));
    } };
  },
  relief() {
    const list = lister("rows");
    return { node: h("div", { class: "page" }, h("div", { class: "title" }, h("h1", {}, "Relief")), list.node), update() {
      const rows = [...scenes().places].sort((a, b) => !b.capacity - !a.capacity || 0);
      list.fill(rows.map((p) => [p.id, p.taken]), (_, n) => {
        const p = rows[n], full = p.capacity ? p.taken / p.capacity : 0;
        return h("button", { type: "button", class: "row", "data-id": p.id, onclick: () => visit(p) }, picture(placeModel(p.kind)),
          h("span", { class: "about" }, h("strong", {}, p.name), p.capacity ? h("span", { class: "fill" + (full > 0.85 ? " tight" : ""), style: { "--full": full } }, h("i"), h("small", {}, p.capacity - p.taken + " of " + p.capacity + " places free")) : h("small", {}, { station: "Crews start here", hospital: "Hospital" }[p.kind] ?? "Open ground")));
      }, () => nothing("shelter", "No relief points in this city yet."));
    } };
  },
  activity() {
    const list = lister("events");
    return { node: h("div", { class: "page" }, h("div", { class: "title" }, h("h1", {}, "Activity")), list.node), update() {
      const rows = events().slice(0, 80);
      list.fill(rows.map((x) => [x.i.id, x.e.revision, x.e.at]), (_, n) => event(rows[n]), () => nothing(kavach.tale.at(-1), "Nothing has happened yet."));
    } };
  },
};
const sign = () => JSON.stringify([city.id, shield, cases().map((i) => [i.status, !!point(i), i.report.priority, i.unitId, cameBy(i)])]);
const left = () => data ? scenes().reports.filter((r) => !data.incidents.some((i) => i.report.clientReportId === r.report.clientReportId)).length : 0;
function happened(i, e, n) {
  if (data.links.some((l) => l.at === e.at && (l.parent === i.id || l.witness === i.id))) return ["Two reports joined", "merge"];
  if (e.status === "delivered") return ["Received " + sources[i.report.channel].by, sources[i.report.channel].icon];
  if (e.status === "acknowledged") return ["Report reviewed", "check"];
  if (e.status === "assigned") return ["Crew sent", "send"];
  if (e.status === "accepted") return ["Crew accepted", kit[kavach.crew].icon];
  if (e.accessBlocked) return ["Road blocked", "cone"];
  const more = e.rescued - (i.events[n - 1]?.rescued ?? 0);
  return more > 0 ? [people(more) + " safe", "people"] : i.events[n - 1]?.status === "accepted" ? ["Crew set off", kit[kavach.crew].icon] : null;
}

// ---------- One report ----------
const steps = [["Received", null], ["Reviewed", "eye"], ["Crew", null], ["Safe", "house"]];
const reached = { delivered: 1, acknowledged: 2, assigned: 2, accepted: 3, in_progress: 3, rescued: 4 };
function heading(i, back, text) {
  return [button("back", "prev", text, back), h("div", { class: "lead" }, ping(open(i) ? i.report.priority : "safe", 40), h("div", {}, h("h1", { tabindex: "-1" }, place(i)),
    h("div", { class: "tags" }, tag(i), origin(i), i.verifiedPoint ? h("span", { class: "mini sure" }, icon("pin", 15), "Place confirmed") : point(i) ? h("span", { class: "mini" }, icon("pin", 15), "Place not confirmed") : i.report.landmark && h("span", { class: "mini" }, icon("nopin", 15), "No location"))))];
}
function crowd(i) {
  const total = i.report.people;
  if (total === null) return h("div", { class: "crowd" }, h("strong", {}, i.rescued ? people(i.rescued) + " safe" : "Number of people not known"));
  return h("div", { class: "crowd" }, total <= 14 && h("div", { class: "heads", "aria-hidden": "true" }, Array.from({ length: total }, (_, n) => h("i", { class: n < i.rescued ? (n >= safeBefore ? "safe new" : "safe") : "", style: { "--n": Math.max(0, n - safeBefore) } }, head()))),
    h("strong", {}, i.outstanding === 0 ? "All " + total + " safe" : i.rescued ? i.rescued + " safe, " + i.outstanding + " waiting" : people(total) + " waiting"));
}
const head = () => s("svg", { viewBox: "0 0 24 34", fill: "currentColor" }, s("circle", { cx: 12, cy: 7, r: 5.6 }), s("path", { d: "M2.5 32V24a9.5 9.500 0 0 1 19 0v8a1.500 1.500 0 0 1-1.500 1.500H4A1.500 1.500 0 0 1 2.500 32Z" }));
/** One message, headed by the way it came in. */
const quote = (i) => h("div", { class: "quote" }, h("i", {}, icon(sources[i.report.channel].icon, 21)), h("div", {}, h("span", { class: "line" }, h("strong", {}, sources[i.report.channel].label), h("time", {}, clock(i.receivedAt))), h("q", {}, i.report.details)));
function match(a, b) {
  const [parent, witness] = !point(a) && point(b) ? [b, a] : a.receivedAt <= b.receivedAt ? [a, b] : [b, a]; // Keep the report that has a location.
  return h("div", { class: "match" }, h("strong", {}, icon("merge", 18), "Are these the same people?"), quote(a.id === b.id ? a : b),
    h("p", {}, a.report.people === b.report.people ? "Same place, and both say " + (a.report.people ?? "no number") + "." : "Same place, but " + (a.report.people ?? "?") + " and " + (b.report.people ?? "?") + " people."),
    h("div", { class: "pair" }, button("go", null, "Yes, join them", async () => { if (await act(() => request("command/link", { parent: parent.id, witness: witness.id, revision: parent.revision, otherRevision: witness.revision }), "Joined. They are counted once.")) inspect(parent.id); }),
      button("soft", null, "No", () => { declined.add([a.id, b.id].sort().join()); sessionStorage.kavachDeclined = JSON.stringify([...declined]); render(); })));
}
function casePage(id) {
  const node = h("div", { class: "page case" }), body = h("div", { class: "stack" }), foot = h("div", { class: "foot" });
  node.append(body, foot);
  return { node, update() {
    const i = chosen(), u = data.units.find((x) => x.id === i.unitId), pair = twins(i)[0], { grade, facts: more } = known4(i);
    const moving = u && open(i) && !there(i) && !!trip.get(i.id), key = JSON.stringify([stamp(i), pair?.id, witnesses(i).length, u?.name, moving]);
    mount(body, key, () => [heading(i, back, tabs[tab][0]), crowd(i),
      h("ol", { class: "track" }, steps.map(([name, sign], n) => h("li", { class: n < reached[i.status] ? "done" : n === reached[i.status] ? "now" : "" }, h("i", {}, icon(n < reached[i.status] ? "check" : n ? sign ?? kit[kavach.crew].icon : sources[i.report.channel].icon, 16)), name))),
      u && h("div", { class: "row still" }, picture(kit[u.equipment].model), h("span", { class: "about" }, h("strong", {}, short(u)), h("small", {}, i.status === "assigned" ? "Waiting for their answer" : !open(i) ? "Back at base" : there(i) ? "Bringing people out" : i.lastPosition ? "Position updated live" : "Getting ready")), moving ? button("soft follow", "follow", "Follow", () => rideWith(u, i)) : h("span", { class: "tag " + (open(i) ? "busy" : "safe") }, state(i)[1])),
      pair && match(i, pair),
      h("div", { class: "scenecard" }, gauge(shield, grade), h("dl", {}, [[kavach.map.key, grade ? kavach.map.steps[grade - 1] : "Not known"], ...more].map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]))),
      h("section", { class: "stack" }, h("h2", {}, "How it reached us", witnesses(i).length ? h("small", {}, witnesses(i).length + 1 + " reports, counted once") : null), [i, ...witnesses(i)].map(quote)),
      h("details", { class: "past" }, h("summary", {}, "History", icon("down", 15)), h("ul", {}, i.events.map((e, n) => [happened(i, e, n), e]).filter(([x]) => x).reverse().map(([[text], e]) => h("li", {}, text, ago(e.at)))))]);
    safeBefore = i.rescued;
    mount(foot, key, () => [i.status === "delivered" ? button("go wide", "check", "Review and choose a crew", async () => { if (await act(() => api.update(i, { action: "acknowledge" }))) plan(); })
      : i.status === "acknowledged" ? button("go wide", kit[kavach.crew].icon, "Choose a crew", plan) : null]);
    foot.hidden = !foot.firstChild;
  } };
}
function sendPage() {
  const node = h("div", { class: "page case" }), body = h("div", { class: "stack" }), foot = h("div", { class: "foot" });
  node.append(body, foot);
  return { node, update() {
    const i = chosen(), at = sending.point;
    const list = crews().map((u) => ({ u, no: unfit(i.report, i.outstanding, u, !!task(u)), far: at ? metres(u.point, at) / 1000 : 0 })).sort((a, b) => !!a.no - !!b.no || a.far - b.far);
    const best = list.find((x) => !x.no)?.u;
    sending.unit = list.find((x) => x.u.id === sending.unit && !x.no)?.u.id ?? (at && best?.id) ?? "";
    const unit = data.units.find((u) => u.id === sending.unit), key = JSON.stringify([stamp(i), sending, list.map((x) => [x.u.id, x.no])]);
    mount(body, key, () => [heading(i, () => { aim(false); sending = null; render(); }, "Back"),
      h("section", { class: "stack tight" }, h("h2", {}, h("b", { class: sending.sure ? "ok" : "" }, sending.sure ? icon("check", 14) : "1"), at ? "Is the pin on the right place?" : "Where is it?"),
        h("div", { class: "pair" }, at && button(sending.sure ? "soft chosen" : "soft", "check", sending.sure ? "Confirmed" : "Yes, it is", () => { sending.sure = !sending.sure; render(); }, { "data-k": "sure", "aria-pressed": String(sending.sure) }), button("soft", "center", at ? "Move the pin" : "Set it on the map", () => aim(true), { "data-k": "move" }))),
      h("section", { class: "stack tight" }, h("h2", {}, h("b", { class: sending.sure && unit ? "ok" : "" }, sending.sure && unit ? icon("check", 14) : "2"), "Who goes?"),
        list.map(({ u, no, far }) => h("button", { type: "button", class: "row pick", disabled: !!no, "data-k": u.id, "aria-pressed": String(sending.unit === u.id), onclick: () => { sending.unit = u.id; render(); } }, picture(kit[u.equipment].model),
          h("span", { class: "about" }, h("strong", {}, short(u)), h("small", {}, no || u.capacity + " places")), at && !no && u === best && h("span", { class: "tag safe" }, "Nearest"), at && h("span", { class: "far", title: "Straight line" }, far.toFixed(1) + " km"))))]);
    const missing = !at ? "Set the place on the map first." : !sending.sure ? "Confirm the place first." : !unit ? "No crew is free for this report." : "";
    mount(foot, key, () => [button("go wide", "send", unit ? "Send " + short(unit) : "Send a crew", async () => {
      const { point: verifiedPoint, unit: unitId } = sending;
      if (!(await act(() => api.update(i, { action: "dispatch", unitId, verifiedPoint }), short(unit) + " has been asked."))) return;
      sending = null; aim(false); render(); map?.fit([unit.point, verifiedPoint]);
    }, { disabled: !!missing }), missing && h("small", {}, missing)]);
  } };
}
function plan() { const i = chosen(); sending = { point: point(i) ?? null, sure: false, unit: "", picking: false }; render(); if (point(i)) map?.focus(point(i), 16.6); }
/** Choosing a point on the map. */
function aim(start) {
  if (sending) sending.picking = start;
  document.body.classList.toggle("picking", start);
  map?.select(start);
  $("picking").hidden = !start;
}
function inspect(id) {
  if (!data.incidents.some((i) => i.id === id)) return;
  if (id !== selected) { aim(false); sending = null; }
  selected = id;
  const i = chosen(), u = open(i) && data.units.find((x) => x.id === i.unitId), goal = point(i), at = u && (i.lastPosition?.point ?? u.point);
  safeBefore = i.rescued;
  document.body.classList.remove("wide");
  if (tab === "dashboard") tab = "emergencies";
  render();
  page.node.querySelector("h1")?.focus({ preventScroll: true });
  if (at && metres(at, goal) > 150) map?.fit([at, goal]); else if (goal) map?.focus(goal, 16.4);
}
function back() { const id = selected; selected = ""; sending = null; aim(false); render(); document.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true }); }
function show(next) { selected = ""; sending = null; tab = "emergencies"; scope = next.scope ?? "open"; level = next.level ?? ""; ring = next.ring ?? ""; via = next.via ?? ""; term = ""; render(); }
function visit(p) { document.body.classList.remove("wide"); map?.focus(p.point, 16.6); }

// ---------- Drawing the desk ----------
let depth = 0;
function render() {
  if (!data || !city) return;
  if (selected && !chosen()) selected = "";
  const key = selected ? (sending ? "2:send:" : "1:case:") + selected : "0:" + tab, box = $("panel");
  document.body.dataset.tab = tab;
  $("nav").replaceChildren(...Object.entries(tabs).map(([id, [name, sign]]) => { const urgent = id === "emergencies" && cases().filter(scopes.alone[1]).length;
    return h("button", { type: "button", "aria-current": tab === id ? "page" : null, "aria-label": name + (urgent ? ", " + urgent + " without a crew" : ""), title: name, onclick: () => { const same = tab === id && !selected; if (tab !== id) { level = ring = via = term = ""; scope = "open"; } tab = id; selected = ""; sending = null; aim(false); document.body.classList.remove("wide"); render(); menu(false); if (!same) requestAnimationFrame(frame); } }, icon(sign ?? kit[kavach.crew].icon, 21), h("span", {}, name), urgent ? h("b", { title: "Reports without a crew" }, String(urgent)) : null); }));
  if (page?.key !== key) {
    const next = +key[0], forward = next === depth ? 0 : next > depth ? 1 : -1;
    page = { key, ...(selected ? (sending ? sendPage() : casePage(selected)) : pages[tab]()) };
    box.replaceChildren(page.node);
    $("desk").scrollTop = 0;
    depth = next;
    if (!calm.matches) page.node.animate([{ opacity: 0, transform: forward ? `translateX(${forward * 34}px)` : "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: ease });
  }
  page.update();
  const list = cases(), fleet = crews(), ready = fleet.filter((u) => !task(u) && !u.paused).length;
  const desks = elsewhere(), alone = list.filter(scopes.alone[1]).length;
  $("handle").classList.toggle("hot", alone > 0 || desks.some((d) => d.urgent));
  $("link").hidden = !offline;
  mount($("others"), JSON.stringify(desks.map((d) => [d.city.id, d.key, d.n, d.urgent])), () => desks.length ? [h("h2", {}, "Also open"), ...desks.slice(0, 4).map((d) => h("button", { type: "button", "data-kavach": d.key, onclick: () => (d.city === city ? swap(d.key) : void travel(d.city.id, d.key)) },
    h("img", { src: face(d.key), alt: "" }), h("span", {}, h("strong", {}, d.city.name), h("small", {}, kavachs[d.key].danger)), h("b", { class: d.urgent ? "hot" : "", title: "Open reports" }, String(d.n))))] : []);
  switcher();
  // The totals, for when the numbers of the dashboard are not on screen.
  mount($("brief"), JSON.stringify([shield, ready, fleet.length, list.map((i) => [i.status, i.rescued, i.outstanding, i.report.priority])]), () => [
    h("span", {}, h("strong", {}, String(list.filter(open).reduce((n, i) => n + (i.outstanding ?? 0), 0))), "waiting"),
    h("span", {}, levels.map((k) => h("span", { title: priorities[k].label }, ping(k, 15), h("b", {}, String(list.filter((i) => open(i) && i.report.priority === k).length))))),
    h("span", {}, icon(kit[kavach.crew].icon, 20), h("strong", {}, ready + " of " + fleet.length), "ready"),
    h("span", { class: "ok" }, icon("check", 17), h("strong", {}, String(list.reduce((n, i) => n + i.rescued, 0))), "safe")]);
  draw();
}
/** Other cities and other Kavachs that still have open reports, the most urgent first. */
function elsewhere() {
  const all = new Map();
  for (const i of data.incidents) {
    const key = shieldFor(i.report.hazard), there = cityOf(i.report.region);
    if (!key || !there || (there === city && key === shield) || !open(i) || linked(i.id)) continue;
    const id = there.id + key, d = all.get(id) ?? { city: there, key, n: 0, urgent: 0 };
    d.n++;
    if (i.report.priority === "critical" && !i.unitId) d.urgent++;
    all.set(id, d);
  }
  return [...all.values()].sort((a, b) => (b.city === city) - (a.city === city) || b.urgent - a.urgent || b.n - a.n);
}
/** The name is the switch: any city can wear any Kavach. */
function switcher() {
  const counts = Object.fromEntries(shields.map((k) => { const l = data.incidents.filter((i) => i.report.region === city.id && i.report.hazard === kavachs[k].hazard && open(i) && !linked(i.id)); return [k, [l.length, l.some((i) => i.report.priority === "critical" && !i.unitId)]]; }));
  const hot = shields.some((k) => k !== shield && counts[k][1]), menu = $("switch");
  menu.classList.toggle("hot", hot);
  menu.querySelector("summary").setAttribute("aria-label", kavach.prefix + "Kavach. Change the Kavach" + (hot ? ". Another one has a critical report" : ""));
  mount(menu.querySelector(".drop"), JSON.stringify([shield, counts]), () => shields.map((k) => h("button", { type: "button", "data-kavach": k, "aria-current": String(k === shield), onclick: () => { menu.open = false; menu.querySelector("summary").focus(); void swap(k); } },
    h("img", { src: face(k), alt: "" }), h("span", {}, h("strong", {}, kavachs[k].prefix + "Kavach"), h("small", {}, kavachs[k].danger)), counts[k][0] ? h("b", { class: counts[k][1] && k !== shield ? "hot" : "", title: "Open reports" }, counts[k][0] + " open") : null)));
}
/** A report that came in while the officer was looking at something else. */
function news() {
  if (!city) return;
  const now = new Set(data.incidents.map((i) => i.id)), fresh = known && !swapping && data.incidents.filter((i) => i.report.region === city.id && shieldFor(i.report.hazard) && !known.has(i.id));
  known = now;
  if (!fresh?.length) return;
  const i = fresh.at(-1), key = shieldFor(i.report.hazard), own = key === shield;
  say([ping(i.report.priority, 24), h("span", {}, h("strong", {}, place(i)), h("small", {}, own ? "New report " + sources[i.report.channel].by + ", " + waiting(i).toLowerCase() : "New report for " + kavachs[key].prefix + "Kavach")), own ? icon("next", 18) : h("img", { class: "to", src: face(key), alt: "" })], false, () => own ? inspect(i.id) : void swap(key).then(() => inspect(i.id)));
}
const another = (key = shield) => act(() => request("practice/fill", { city: city.id, kavach: key, next: true }));

// ---------- Map ----------
function draw() {
  if (!data || !city) return;
  const map3d = !!$("map").dataset.fleet;
  if (tab === "dashboard") page?.live?.({ ride: rideWith, shield, kavach, crews: crews().map((u) => ({ u, name: short(u), job: task(u) })), cases: cases().filter(open), grade: (i) => known4(i).grade, places: scenes().places, trip: trip.get, there, lost: isLost, place, inspect, visit });
  if (!map || swapping) return;
  const scene = scenes(), shown = (key) => on.has(key), kinds = Object.entries(layers).filter(([k, l]) => l.kind && shown(k)).map(([, l]) => l.kind);
  const reports = [], units = [], convoy = [];
  for (const i of cases()) {
    if (!point(i) || !(open(i) || i.id === selected || Date.now() - Date.parse(i.events.at(-1).at) < 90000)) continue;
    const u = open(i) && data.units.find((x) => x.id === i.unitId), at = i.lastPosition?.point;
    if (u && at && metres(at, i.verifiedPoint) < 25 && !landed.has(i.id)) landed.set(i.id, Date.now());
    const arrived = u && home(i);
    reports.push({ item: i, point: point(i), place: place(i), crew: arrived ? u : null, coming: u && !arrived ? u.equipment : null, via: cameBy(i), grade: known4(i).grade, state: state(i), waiting: waiting(i), ago });
  }
  for (const u of crews()) {
    const job = task(u), track = job && job.status !== "assigned" ? trip.get(job.id)?.track : null, key = "unit:" + u.id, arrived = job && home(job);
    if (!job && !shown("crews")) continue;
    const point = track ? track.where() : job?.lastPosition?.point ?? u.point;
    if (track || !arrived) convoy.push({ id: key, kind: u.equipment, point, track, parked: arrived });
    if (arrived && riding?.key !== key) continue; // its picture stands beside the report
    units.push({ unit: u, task: job, point, live: track ? (now) => track.where(now) : null, leg: arrived || !track ? null : way(key, track, job.verifiedPoint, map3d) });
  }
  const { list, legs } = markers({ shield, reports, units, selected, riding: riding?.key, draft: sending?.point && sending.picking === false && !sending.sure ? null : sending?.point, color: getComputedStyle(document.body).getPropertyValue("--hue").trim(),
    places: scene.places.filter((p) => kinds.includes(p.kind)), closures: shown("closures") ? scene.closures : [], quakes: shown("quakes") ? scene.quakes : [],
    short, under: river.wet, act: { report: (i) => inspect(i.id), unit: (u, job) => job && trip.get(job.id) && !there(job) ? rideWith(u, job) : job ? inspect(job.id) : (tab = "fleet", selected = "", render()), place: visit } });
  if (river.open) void river.look();
  const signature = JSON.stringify([city.id, shield, list.map((p) => [p.key, p.signature, p.live ? "live" : p.point]), legs, [...trips()]]);
  if (signature !== drawn) { drawn = signature; map.pins(list, legs); map.convoy?.(convoy); }
  for (const { unit: u, task: job } of units) if (job) { const node = $("map").querySelector(`[data-unit="${CSS.escape(u.id)}"] .name small`), m = toGo(u, job, trip.get, there), t = trip.get(job.id); if (node) node.textContent = m === null ? "" : t ? mins(t.track.left().seconds) + " min" : distance(m); }
  // What the desk is filtered to stands out, everything else steps back.
  const match = tab === "emergencies" && !selected && (level || ring || via || term) ? new Set(queue().map((i) => i.id)) : null;
  for (const node of $("map").querySelectorAll(".pin.report")) { const i = data.incidents.find((x) => x.id === node.dataset.case); node.classList.toggle("dim", !!i && ((only && i.report.priority !== only) || (!!match && !match.has(i.id)))); }
  tidy();
  const cells = shown("heat") ? cases().filter((i) => open(i) && point(i) && known4(i).grade).map((i) => ({ ...point(i), id: i.id, level: known4(i).grade, count: 1, size: Math.min(1, (i.outstanding ?? 4) / 12) })).sort((a, b) => a.level - b.level) : [];
  const danger = JSON.stringify([city.id, shield, cells, shown("quakes")]);
  if (heat !== danger) { heat = danger; if (!map.danger?.(cells, shield, shown("quakes") ? scene.quakes.map((q) => q.point) : [])) map.heat(cells, cells.length ? "depth" : "off", 44); }
}
/** Whether a crew stands at its report: it said so, and its vehicle has finished the last stretch on the map. */
function home(i) {
  const at = landed.get(i.id);
  return at !== undefined && (Date.now() - at > 7000 || (trip.get(i.id)?.track.read().done ?? true));
}
/** Which trips are on the map, so a new way is drawn at once. */
let numbers = new WeakMap(), number = 0;
const trips = () => cases().map((i) => trip.get(i.id)?.track).filter(Boolean).map((t) => numbers.get(t) ?? (numbers.set(t, ++number), number));
/** The line of a trip for a map that cannot draw it on the street, and the dotted last steps from the street to the people. */
function way(key, track, goal, solid) {
  const { trip: t } = track, n = t.s.length, at = (i) => ({ lat: t.lat[i], lng: t.lng[i] });
  if (t.straight) return { key, points: [at(0), goal] };
  if (solid) return t.gap.to > 14 ? { color: "#1966fa", points: [at(n - 1), goal] } : null;
  return { key, points: [...Array.from({ length: Math.ceil(n / 5) }, (_, i) => at(i * 5)), goal] };
}

// ---------- The river ----------
const river = staff({
  set: (level) => map?.water(level),
  things: () => ({ reports: data && city ? cases().filter((i) => open(i) && point(i)).map((i) => ({ id: i.id, point: point(i) })) : [], relief: city ? scenes().places.filter((p) => p.kind === "shelter") : [] }),
  show: () => draw(),
  arrive: (past) => { const at = map?.center?.(); if (at && Math.min(...past.map((p) => metres(at, p))) > 5000) map.river(); },
  reduced: calm.matches,
});
/** Only the ground of Hyderabad is known well enough, and only JalKavach asks for it. */
const gauged = () => city?.id === "hyderabad" && shield === "jal";

// ---------- Riding along ----------
let riding = null;
const turn = banner(), left_ = eta(), who = h("button", { type: "button", class: "who", title: "Open the report" }), speed = h("button", { type: "button", class: "tool", title: "Speed of the practice", onclick: () => { nextPace(); tempo(); rideTick(); } });
const card_ = h("div", { class: "trip" }, who, left_.node, speed,
  h("button", { type: "button", class: "tool", title: "Open the driver's screen", "aria-label": "Open the driver's screen", onclick: () => { const u = data.units.find((x) => x.id === riding?.unit); if (u) window.open("/drive.html#" + encodeURIComponent(u.name), "kavach-drive", "popup,width=430,height=860"); } }, icon("wheel", 23)),
  h("button", { type: "button", class: "tool quiet", title: "Stop following", "aria-label": "Stop following", onclick: () => leave() }, icon("close", 19)));
const backTo = h("button", { type: "button", class: "back-to", hidden: true, onclick: () => { const u = data.units.find((x) => x.id === riding?.unit), i = data.incidents.find((x) => x.id === riding?.job); if (u && i) rideWith(u, i); } }, icon("follow", 18), h("span"));
const rideBox = h("div", { id: "ride", hidden: true }, turn.node, backTo, card_);
/** The camera rides behind a crew, the way a passenger watches a ride arrive. */
function rideWith(u, i) {
  const t = trip.get(i.id);
  if (!map || !t || !$("map").dataset.fleet) {
    $("desk").scrollTop = 0;
    return void map?.focus(t?.track.where() ?? u.point, 16.4);
  }
  riding = { key: "unit:" + u.id, unit: u.id, job: i.id };
  document.body.classList.add("riding");
  document.body.classList.remove("loose");
  $("desk").scrollTop = 0;
  who.replaceChildren(picture(kit[u.equipment].model), h("span", {}, h("strong", {}, short(u)), h("small")));
  who.onclick = () => { const id = riding.job; leave(true); inspect(id); };
  backTo.lastChild.textContent = "Back to " + short(u);
  rideBox.hidden = false;
  drawn = "";
  draw();
  map.follow(riding.key, { loose() { document.body.classList.add("loose"); rideTick(); } });
  rideTick();
}
function rideTick() {
  if (!riding) return;
  const i = data.incidents.find((x) => x.id === riding.job), t = trip.get(riding.job);
  if (!i || !t || i.unitId !== riding.unit || !open(i)) return leave();
  const loose = document.body.classList.contains("loose"), now = performance.now();
  turn.update(t.track, now);
  left_.update(t.track, now);
  backTo.hidden = !loose;
  speed.textContent = pace() + "×";
  const line = who.querySelector("small"), text = i.accessBlocked ? "Road blocked, taking another way" : there(i) ? waiting(i) : "To " + place(i);
  if (line.textContent !== text) line.textContent = text;
}
function leave(quiet) {
  if (!riding) return;
  riding = null;
  rideBox.hidden = true;
  document.body.classList.remove("riding", "loose");
  map?.follow(null);
  drawn = "";
  draw();
  if (!quiet) frame();
}
setInterval(rideTick, 350);
document.addEventListener("trip", () => render());
let tidying;
/** Chooses which names are written on the map, once everything has found its place. */
function tidy() {
  clearTimeout(tidying);
  tidying = setTimeout(() => names($("map"), $("atlas").querySelectorAll(":scope > :is(details, div:not(#map), button)")), 90);
}
function frame() {
  if (!map || !data) return;
  map.pad({ top: 62, bottom: 66 }); // markers stand up from their point, names hang below it
  const spots = [...cases().filter(open).map(point), ...crews().map((u) => task(u)?.lastPosition?.point ?? u.point)].filter(Boolean);
  if (spots.length < 2) return map.home();
  // As close as the reports and crews allow, with room for their signs and names.
  const span = (key) => { const l = spots.map((p) => p[key]), a = Math.min(...l), b = Math.max(...l); return [(a + b) / 2, Math.max(0.004, b - a)]; };
  const [lat, tall] = span("lat"), [lng, wide] = span("lng"), box = $("map"), scale = (pixels, degrees) => Math.log2((Math.max(90, pixels) * 360) / (512 * degrees));
  const zoom = Math.min(15, scale(box.clientWidth - 200, wide), scale((box.clientHeight - 62 - 66 - 76) * Math.cos((lat * Math.PI) / 180), tall));
  if (Number.isFinite(zoom)) map.focus({ lat, lng }, zoom); else map.fit(spots);
}
function overlays() {
  const { map: m, layers: own } = kavach, menu = $("layers"), shut = (d) => { d.open = false; d.querySelector("summary").focus(); };
  const items = [["heat", m.layer, m.icon], ["crews", kavach.fleet, kit[kavach.crew].icon], ...own.filter((k) => k !== "crews").map((k) => [k, layers[k].label, layers[k].icon])];
  menu.replaceChildren(h("summary", {}, icon(m.icon, 20), m.name, icon("down", 15)), h("div", { class: "drop" }, items.map(([key, name, sign]) => h("button", { type: "button", "aria-pressed": String(on.has(key)), onclick: (e) => { on.has(key) ? on.delete(key) : on.add(key); e.currentTarget.setAttribute("aria-pressed", String(on.has(key))); $("legend").classList.toggle("nokey", !on.has("heat")); draw(); } }, icon(sign, 19), name, h("i", {}, icon("check", 14))))));
  $("region").replaceChildren(h("summary", { "aria-label": "Change city. Now " + city.name }, icon("pin", 20), city.name, icon("down", 15)), h("div", { class: "drop cities" }));
  $("region").ontoggle = () => { if ($("region").open) { const list = finder({ wears, current: city.id, open: (id) => { shut($("region")); void travel(id); } }); $("region").lastChild.replaceChildren(list.node); list.focus(); } };
  $("legend").replaceChildren(h("span", { class: "chip" }, icon("info", 15), "Simulated reports"), h("span", { class: "grade", role: "group", "aria-label": "Show one level on the map" }, levels.map((k) => h("button", { type: "button", "aria-pressed": "false", title: "Show only " + priorities[k].label, onclick: (e) => { only = only === k ? "" : k; for (const b of e.currentTarget.parentNode.children) b.setAttribute("aria-pressed", String(b === e.currentTarget && !!only)); draw(); } }, ping(k, 14), priorities[k].label))), h("span", { class: "key" }, h("strong", {}, m.key), m.steps.map((x, n) => h("span", {}, h("i", { class: "g" + (n + 1) }), x))));
  $("legend").classList.remove("nokey");
}
let starting;
/** Starts the map once. It is heavy, so it waits until the first loading screen is over and works while a city is chosen. */
const openMap = () => starting ??= makeMap().catch((error) => { console.error(error); $("map").append(h("p", { class: "nomap" }, "The map did not load. Everything else still works.")); });
async function makeMap() {
  const { createMap } = await import("./map.js");
  map = await createMap($("map"), { mode() {}, select() {}, pick(p) { if (sending?.picking) { Object.assign(sending, { point: p, sure: true }); aim(false); render(); } } });
  map.settled(tidy);
}

// ---------- Cities ----------
/** Makes sure the desk holds the practice of this city and Kavach before anybody sees it. */
async function prepare(id, key) {
  const there = cityOf(id);
  for (const k of shields) for (const r of scene(there, k, places, written).reports) facts.set(r.report.clientReportId, r);
  if (!data.incidents.some((i) => i.report.region === id && i.report.hazard === kavachs[key].hazard) || !data.units.some((u) => u.region === id && u.equipment === kavachs[key].crew)) {
    await request("practice/fill", { city: id, kavach: key });
    data = await request("command");
  }
  known = new Set(data.incidents.map((i) => i.id));
}
/** Changes the Kavach of the open city. The map stays where it is; everything on it changes sides. */
async function swap(key) {
  if (!city || key === shield || swapping) return;
  swapping = true;
  aim(false);
  const before = shield, from = performance.now(), body = document.body;
  body.classList.add("swapping");
  body.dataset.kavach = key;
  wear($("top").querySelector(".brand"), key);
  try {
    await prepare(city.id, key);
    await new Promise((done) => setTimeout(done, Math.max(0, 280 - performance.now() + from)));
    swapping = false;
    enter(city.id, key);
  } catch (error) {
    body.dataset.kavach = before;
    wear($("top").querySelector(".brand"), before);
    say(error.message, true);
  } finally { swapping = false; body.classList.remove("swapping"); }
}
let drill;
/** While a desk is open its next practice report comes in, and later one for the Kavach that often follows. */
function rehearse() {
  clearTimeout(drill);
  const [at, key] = [city, shield], still = () => city === at && shield === key && !document.hidden;
  drill = setTimeout(() => {
    if (still() && left() > 1) void another();
    drill = setTimeout(() => { const next = kavachs[key].follows; if (still() && next && !data.incidents.some((i) => i.report.region === at.id && i.report.hazard === kavachs[next].hazard)) void another(next); }, 45000);
  }, 50000);
}
/** Puts a city on the desk, wearing one of the Kavachs. */
function enter(id, key) {
  const moved = city?.id !== id;
  leave(true);
  city = cityOf(id);
  shield = key;
  kavach = kavachs[key];
  wearing(id, key);
  sessionStorage.kavachCity = id;
  document.body.dataset.kavach = key;
  document.body.dataset.view = "desk";
  document.body.dataset.city = id;
  document.title = kavach.prefix + "Kavach, " + city.name;
  document.querySelector("link[rel=icon]").href = face(key);
  $("directory").replaceChildren();
  $("workspace").textContent = city.name + " control room";
  if (moved) set($("top").querySelector(".brand"), key);
  selected = ""; sending = null; tab = "dashboard"; scope = "open"; level = ring = via = only = term = ""; page = null; depth = 0; drawn = heat = ""; seen.clear();
  on = new Set(["heat", ...kavach.layers]);
  river.close(true);
  river.button.hidden = !gauged();
  overlays();
  if (moved) { map?.setCity({ center: city.center, radiusKm: 45, name: city.name }); map?.home(true); }
  render();
  frame();
  rehearse();
  if (moved && !sessionStorage.kavachMenu) { sessionStorage.kavachMenu = "seen"; menu(true); closing = setTimeout(() => menu(false), 1900); } // once, so everybody sees where the menu lives
}
function set(node, key) { node.dataset.key = key; node.querySelector("img").src = face(key); node.querySelector(".prefix").replaceChildren(kavachs[key]?.prefix ?? ""); }
async function travel(id, key = wears(id)) {
  if (document.body.dataset.view === "desk" && city?.id === id) return swap(key);
  const next = cityOf(id);
  await load({ begin: $("top").querySelector(".brand").dataset.key, tale: kavachs[key].tale.slice(0, 2).map((m) => [key, m]), ready: async () => { await Promise.all([openMap(), prepare(id, key)]); enter(id, key); }, text: "Opening " + next.name + "…", target: $("top").querySelector(".brand") });
}
function choose() {
  leave(true);
  aim(false);
  clearTimeout(drill);
  delete sessionStorage.kavachCity;
  document.body.dataset.view = "directory";
  document.title = "Kavach control room";
  document.querySelector("link[rel=icon]").href = "/kavach/marks/kavach.svg";
  $("workspace").textContent = "Control room";
  $("directory").replaceChildren(directory(city?.id ?? "hyderabad", { wears, wearing, open: (id) => void travel(id) }));
  wear($("top").querySelector(".brand"), "kavach");
  selected = ""; city = null;
}
function restart() {
  const box = $("modal"), version = data.version;
  const form = h("form", { method: "dialog" }, h("h2", { id: "ask" }, "Restart the practice?"), h("p", {}, "Every practice report in every city goes back to the beginning."), h("div", { class: "pair" }, h("button", { class: "soft" }, "Keep going"), h("button", { class: "go", value: "yes" }, "Restart")));
  form.onsubmit = (e) => { if (e.submitter?.value === "yes") void act(async () => { await request("command/clear", { confirm: "CLEAR", version }); forget(); landed.clear(); known = null; selected = ""; await request("practice/fill", { city: city.id, kavach: shield }); }, "The practice starts again.").then(() => { render(); frame(); rehearse(); }); };
  box.replaceChildren(form);
  box.showModal();
}

// ---------- Start ----------
$("top").prepend(h("details", { id: "switch" }, h("summary", {}, brand(), icon("down", 17)), h("div", { class: "drop shields" })));
$("switch").querySelector("summary").onclick = (e) => { if (document.body.dataset.view !== "desk") e.preventDefault(); };
// The menu lives behind the left edge. It comes when the mouse touches the edge and leaves with it.
const narrow = matchMedia("(max-width:760px)");
let closing;
function menu(open) {
  clearTimeout(closing);
  closing = 0;
  document.body.classList.toggle("menu", open);
  $("handle").setAttribute("aria-expanded", String(open));
  $("drawer").inert = !open && !narrow.matches; // on a phone it is the bar at the bottom
}
$("handle").append(icon("next", 17));
$("handle").setAttribute("aria-label", "Open the menu");
$("handle").onclick = () => { menu(true); $("nav").querySelector("[aria-current]")?.focus({ preventScroll: true }); };
$("handle").onpointermove = (e) => { if (e.pointerType === "mouse" && !e.buttons && (e.movementX || e.movementY)) menu(true); }; // not when it slides back under a mouse at rest
$("drawer").onfocusout = (e) => { if (e.relatedTarget && !$("drawer").contains(e.relatedTarget)) menu(false); };
narrow.onchange = () => menu(false);
menu(false);
document.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || narrow.matches || document.body.dataset.view !== "desk") return;
  const shown = document.body.classList.contains("menu"), box = $("drawer").getBoundingClientRect();
  if (!shown) { if (e.clientX <= 6 && !e.buttons && e.clientY > box.top) menu(true); return; }
  if (e.clientX < box.width + 18) { clearTimeout(closing); closing = 0; } else closing ||= setTimeout(() => menu(false), 260);
});
document.documentElement.addEventListener("pointerleave", () => { if (document.body.classList.contains("menu") && !narrow.matches) closing ||= setTimeout(() => menu(false), 900); });
$("link").append(icon("warning", 16), "Offline, last saved view");
$("citiesButton").append(icon("cities", 19), h("span", {}, "All cities"));
$("citiesButton").onclick = choose;
$("again").append(icon("again", 18), h("span", {}, "Restart practice"));
$("again").onclick = restart;
$("mapTools").append(...[["expand", "Full map", () => { document.body.classList.toggle("wide"); $("desk").scrollTop = 0; setTimeout(frame, 60); }], ["add", "Zoom in", () => map?.zoom(1)], ["minus", "Zoom out", () => map?.zoom(-1)], ["center", "Show everything", frame]].map(([sign, name, run]) => h("button", { type: "button", title: name, "aria-label": name, onclick: run }, sign === "minus" ? h("span", { class: "minus" }) : icon(sign, 20))));
$("atlas").append(rideBox, river.button, river.node);
$("picking").append("Tap the place on the map", button("soft", null, "Cancel", () => { aim(false); render(); }));
document.addEventListener("pointerdown", (e) => { if (!$("drawer").contains(e.target) && !$("handle").contains(e.target)) menu(false); for (const d of menus()) if (!d.contains(e.target)) d.open = false; });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || $("modal").open || !city) return;
  const list = menus().find((d) => d.open);
  if (list) { list.open = false; list.querySelector("summary").focus(); } else if (riding) leave(); else if (river.open) { river.close(); river.button.focus(); } else if (document.body.classList.contains("menu")) { menu(false); $("handle").focus(); } else if (sending?.picking) { aim(false); render(); } else if (sending) { sending = null; render(); } else if (selected) back(); else document.body.classList.remove("wide");
});

const saved = cityOf(sessionStorage.kavachCity), first = saved && wears(saved.id);
async function connect() {
  const file = (name) => fetch("/kavach/" + name).then((r) => r.json());
  [places, written] = await Promise.all([file("places.json"), file("practice.json").then((f) => f.cities)]);
  token = (await request("practice/open", {})).token;
  data = await request("command");
  known = new Set(data.incidents.map((i) => i.id));
  if (!saved) return choose();
  await Promise.all([openMap(), prepare(saved.id, first)]);
  enter(saved.id, first);
}
if (saved) set($("top").querySelector(".brand"), first);
await load({ tale: saved ? kavachs[first].tale.slice(0, 2).map((m) => [first, m]) : shields.map((k) => [k, kavachs[k].ride]), ready: connect, text: "Opening the control room…", last: first ?? "kavach", target: $("top").querySelector(".brand") });
if (data) void openMap();
setInterval(() => { if (data && city && !document.hidden && !busy) void sync(); }, 3000);
/** The made-up crews of the city on screen take their next step. One step per state of a report, never two at once. */
const stepped = new Map();
let stepping = false;
setInterval(async () => {
  if (!data || !city || !map || document.hidden || offline || stepping) return;
  stepping = true;
  try {
    const at = city, ours = new Set(shields.flatMap((k) => scene(at, k, places, written).crews.map((c) => c.name)));
    for (const i of data.incidents.filter((x) => x.report.region === at.id && open(x) && x.unitId)) { // also those of a Kavach that is not on screen
      const u = data.units.find((x) => x.id === i.unitId);
      if (!u) continue;
      if (!ours.has(u.name) || driven(u.name)) { if (i.status !== "assigned") watch(i, u); continue; } // somebody else drives, the desk watches
      if (stepped.get(i.id) === i.revision) continue;
      const move = nextMove(i, u, known4(i).blocked);
      if (move && (await send(i, u, move).catch((error) => console.warn(error.message)))) stepped.set(i.id, i.revision);
    }
  } finally {
    stepping = false;
  }
}, 3500);

