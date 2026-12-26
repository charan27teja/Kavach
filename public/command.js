import { h, mount, s } from "./dom.js";
import { exerciseClient } from "./exercise-client.js";
import { brand, calm, ease, face, gauge, icon, picture, ping, relist, wear } from "./command-art.js";
import { commandMonitor } from "./command-monitor.js";
import { watchPanel } from "./watch.js";
import { peharas as original, kit, layers, placeModel, priorities, sources, unfit } from "./hazards.js";
import { cityOf } from "./command-cities.js";
import { scene } from "./practice.js";
import { distance, live, people as crowdBar, toGo } from "./command-dash.js";
import { load } from "./command-loader.js";
import { directory, finder } from "./command-directory.js";
import { markers, names } from "./command-map.js";
import { bundle } from "./pins.js";
import { corner, silent } from "./silence.js";
import { kin as kinship } from "./command-families.js";
import { driven, forget, nextMove, send, tempo, trip, watch } from "./command-crew.js";
import { metres } from "./roads.js";
import { nextPace, pace } from "./tracks.js";
import { banner, eta, minutes as mins } from "./ride.js";
import { staff } from "./water-level.js";
import { modelReader } from "./command-reader.js";
import { talks } from "./command-talk.js";

const ground = (hazard, name, steps) => ({ ...original.bhu, hazard, prefix: name, danger: name,
  layers: ["crews", "grounds", "closures"],
  map: { ...original.bhu.map, name: name + " map", key: "Impact", layer: "Reported impact", steps } });
const peharas = { jal: original.jal, bhu: original.bhu, agni: original.agni,
  cyclone: ground("cyclone", "Cyclone", ["Debris", "Trees down", "Road blocked", "Roof damage"]),
  landslide: ground("landslide", "Landslide", ["Cracks", "Movement", "Road blocked", "Trapped"]) };
// Keep pre-existing fire reports reachable via Also open, without a fire monitor or switch.
const shields = Object.keys(peharas);
const shieldFor = hazard => shields.find(k => peharas[k].hazard === hazard);
const $ = (id) => document.getElementById(id), menus = () => [$("region"), $("layers")];
const clock = (at) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const minutes = (at) => Math.max(0, Math.floor((Date.now() - Date.parse(at)) / 60000));
const age = (at) => { const m = minutes(at); return m < 1 ? "Just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.floor(m / 60) + " hr ago" : Math.floor(m / 1440) + " d ago"; };
const ago = (at) => h("time", { "data-age": at, title: clock(at) }, age(at));
const button = (cls, name, text, onclick, props = {}) => h("button", { type: "button", class: cls, onclick, ...props }, name && icon(name, 18), text);
const people = (n) => n + (n === 1 ? " person" : " people");
const levels = Object.keys(priorities), LOST = 5 * 60000;
const progress = { delivered: "To review", acknowledged: "Needs a crew", assigned: "Crew asked", accepted: "Crew coming", in_progress: "Crew on the way", rescued: "Everyone safe" };
const tabs = { dashboard: ["Dashboard", "layers"], emergencies: ["Emergencies", "alarm"], messages: ["Messages", "sms"], fleet: ["Fleet", null], relief: ["Relief", "house"], activity: ["Activity", "log"] };

let simulation = false, switching = false, modeEpoch = 0;
const emptyDesk = () => ({ incidents: [], links: [], units: [] });
let token = "", data, map, places = {}, written = {}, facts = new Map(), shield = "jal", pehara = peharas.jal, city = null, tab = "dashboard", swapping = false;
const wears = () => "jal";
let selected = "", sending = null, scope = "open", level = "", ring = "", via = "", only = "", term = "", on = new Set(), page = null;
let offline = false, busy = false, sequence = 0, drawn = "", heat = "", toastTimer, known = null, safeBefore = 0;
const declined = new Set(JSON.parse(sessionStorage.peharaDeclined || "[]")), landed = new Map();

// ---------- The desk's own connection ----------
const session = sessionStorage.peharaSession ||= crypto.randomUUID().replaceAll("-", "");
const monitor = commandMonitor({
  render, getMap: () => map,
  async read(id, signal) {
    const response = await fetch("/api/v1/environment/" + id, {
      headers: { "x-session-id": session }, cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    });
    if (!response.ok) throw Error("Environmental data unavailable.");
    return response.json();
  },
});
async function request(path, body, again = true) {
  if (!simulation && !switching) throw Error("Practice is off.");
  const epoch = modeEpoch;
  const headers = { "x-session-id": session, "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) };
  const response = await fetch("/api/" + path, { method: body ? "POST" : "GET", headers, signal: AbortSignal.timeout(12000), body: body ? JSON.stringify(body) : undefined });
  const result = await response.json();
  if (epoch !== modeEpoch) throw Error("The desk changed mode.");
  if (response.ok) return result;
  if (response.status === 401 && again) { token = (await request("practice/open", {}, false)).token; return request(path, body, false); }
  throw Error(response.status === 409 && /stale/i.test(result.error) ? "This report changed a moment ago. Check it, then try again." : result.error || "That did not work. Try again.");
}
const api = exerciseClient({ request });
const reads = modelReader({ request, say, changed: () => render() });
const talk = talks({ request, say, changed: () => render() });
const kin = kinship({ request, changed: () => render(), act: (run, done) => act(run, done), quote: (i) => quote(i), inspect: (id) => inspect(id),
  report: (id) => { const i = data?.incidents.find((x) => x.id === id); return i && open(i) && !linked(id) ? i : null; } });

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
  if (!simulation || switching || busy) return false;
  if (offline) return say("Offline. Changes wait until the desk is back.", true), false;
  busy = true;
  try { await run(); if (done) say(done); return true; }
  catch (error) { say(error.message, true); return false; }
  finally { busy = false; await sync(); }
}
async function sync() {
  if (!simulation || switching) return;
  const n = ++sequence;
  try {
    const next = await request("command");
    if (n !== sequence) return;
    const changed = !data || offline || next.version !== data.version || JSON.stringify([next.units, next.links]) !== JSON.stringify([data.units, data.links]);
    data = next;
    offline = false;
    if (changed) render();
    void reads.sync();
    void talk.sync();
    void kin.sync(city.id, pehara.hazard, next.version + next.links.length);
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
const point = (i) => i.verifiedPoint || i.report.point || i.resident?.addedPoint;
const linked = (id) => data.links.some((l) => l.witness === id);
const witnesses = (i) => data.links.filter((l) => l.parent === i.id).map((l) => data.incidents.find((j) => j.id === l.witness)).filter(Boolean);
/** Every way this report reached the desk. A joined report can have more than one. */
const cameBy = (i) => [...new Set([i, ...witnesses(i)].map((x) => x.report.channel))];
const here = () => data.incidents.filter((i) => i.report.region === city.id && i.report.hazard === pehara.hazard);
const cases = () => here().filter((i) => !linked(i.id));
const open = (i) => i.status !== "rescued";
const rank = (i) => levels.indexOf(i.report.priority);
const crews = () => data.units.filter((u) => u.region === city.id && u.equipment === pehara.crew);
const short = (u) => u.name.replace(city.name + " ", "");
const task = (u) => data.incidents.find((i) => i.unitId === u.id && open(i));
const chosen = () => data?.incidents.find((i) => i.id === selected);
const spots = { roof: "Roof", upstairs: "Upstairs", ground: "Ground floor", street: "Street", vehicle: "In a vehicle", tree: "In a tree" };
const known4 = (i) => i.sos ? { grade: i.resident?.grade ?? 0, facts: [spots[i.sos.where] && ["Where they are", spots[i.sos.where]], i.sos.vulnerable && ["Needs help to move", "Yes"]].filter(Boolean) } : i.resident ? { grade: i.resident.grade, facts: [] } : facts.get(i.report.clientReportId) ?? { grade: 0, facts: [] };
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
  if (kin.ready()) return kin.others(i.id);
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
  return [open(i) ? (i.unitId ? kit[pehara.crew].icon : i.status === "delivered" ? "ask" : "people") : "check", progress[i.status]];
}
/** What makes an offline SOS different: it can be old when it arrives, and other phones may have carried it. */
const journey = (i) => i.sos && ["Written at " + clock(i.sos.writtenAt), i.sos.ways.map((w) => ({ bluetooth: "by Bluetooth", internet: "through a phone with internet", sms: "by SMS" })[w]).join(" and "), i.sos.hops ? "passed on by " + i.sos.hops + (i.sos.hops === 1 ? " phone" : " phones") : null].filter(Boolean).join(" · ");
/** When the person called for help. For an offline SOS that is before it arrived. */
const since = (i) => i.sos && i.sos.writtenAt < i.receivedAt ? i.sos.writtenAt : i.receivedAt;
/** How a report came in, as an icon and a word. */
const origin = (i) => { const all = cameBy(i); return h("span", { class: "via", title: "Received " + all.map((k) => sources[k].by).join(" and ") }, all.map((k) => icon(sources[k].icon, 16)), sources[all[0]].label + (all.length > 1 ? " +" + (all.length - 1) : "")); };
/** A report in a list. On the dashboard the cards stand side by side, so the source and the state get a line of their own. */
function card(i, tall) {
  const [sign, words] = state(i), now = h("span", { class: "now" + (sign === "warning" || sign === "cone" || sign === "nopin" ? " odd" : "") }, icon(sign, 16), words), crowd = h("span", {}, icon("people", 16), waiting(i));
  return h("button", { type: "button", class: "card" + (tall ? " tall" : ""), "data-id": i.id, onclick: () => inspect(i.id) }, gauge(shield, known4(i).grade),
    h("span", { class: "about" }, h("span", { class: "line" }, tag(i), !tall && origin(i), ago(since(i))), h("strong", {}, place(i)), h("span", { class: "line quiet" }, crowd, !tall && now)),
    tall && h("span", { class: "strip" }, origin(i), now));
}
/** How reports came in. Pressing one shows only those. */
function origins(go, rows, pressed) {
  const n = (key) => rows.filter((i) => cameBy(i).includes(key)).length;
  return h("div", { class: "origins", role: "group", "aria-label": "Reports by how they came in" }, Object.entries(sources).map(([key, { label, icon: sign, by }]) =>
    h("button", { type: "button", class: "origin" + (n(key) ? "" : " empty"), title: "Received " + by, "data-k": "via-" + key, "aria-pressed": String(pressed === key), onclick: () => go(key) }, h("i", {}, icon(sign, 21)), h("strong", {}, String(n(key))), h("span", {}, label))));
}

function reportChecks() {
  const list = cases();
  const openList = (ring) => show({ ring, scope: "all" });
  const labels = {
    reviewed: "Reviewed", fresh: "Awaiting review",
    located: "Location provided", unlocated: "No location",
  };
  const marks = {
    reviewed: "M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9Z M8 12l3 3 5-6",
    fresh: "M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9Z M12 7v5l3 2",
    located: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
    unlocated: "M4.5 7.2A8 8 0 0 0 4 10c0 5 8 12 8 12s2.2-2 4.4-4.8 M8 3a8 8 0 0 1 10.8 11.2 M2 2l20 20",
  };
  const status = (key) => {
    const [, , hint, has] = rings[key];
    const n = list.filter(has).length;
    const mark = s("svg", {width:20, height:20, viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
      "stroke-width":1.75, "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":true},
      s("path", {d: marks[key]}));
    return h("button", {type:"button", class:"check-filter " + key, "data-k": "ring-"+key,
      title:hint, onclick:()=>openList(key)}, mark, h("span",{},labels[key]),h("b",{},n),icon("next",14));
  };
  return [
    h("div",{class:"title"},h("h2",{},"Checked and located"),
      button("link",null,"All "+list.length+(list.length===1?" report":" reports"),()=>openList(""),{"data-k":"ring-total"})),
    h("div",{class:"check-list"},
      h("div",{role:"group","aria-label":"Officer review"},status("reviewed"),status("fresh")),
      h("div",{role:"group","aria-label":"Report location"},status("located"),status("unlocated"))),
  ];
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

/** The English of a message in another language, once our model has read it. */
const translated = (i) => { const r = reads.of(i.id); return r && !/^english$/i.test(r.language) ? h("small", { class: "english" }, r.english) : null; };

// ---------- Pages ----------
const pages = {
  dashboard() {
    const flow = crowdBar(), urgent = h("section"), came = h("section"), head = h("div", { class: "title" }), list = lister("cards beside"), now = live(), checks = h("section", { class: "checks" }), latest = lister("events");
    const node = h("div", { class: "page dash" }, h("div", { class: "row-of three first" }, flow.node, urgent, came), h("section", { class: "top" }, head, list.node), now.node,
      h("div", { class: "row-of two" }, checks, h("section", {}, h("div", { class: "title" }, h("h2", {}, "Latest"), button("link", null, "All activity", () => { tab = "activity"; render(); })), latest.node)));
    return { node, live: now.update, update() {
      const active = cases().filter(open), rows = [...active].sort(byNeed).slice(0, 4), news = events().slice(0, 4);
      flow.update(cases(), open, kit[pehara.crew].icon);
      mount(urgent, "u" + sign() + kin.key(), () => [h("h2", {}, active.length + (active.length === 1 ? " open report" : " open reports"), kin.behind() && h("small", {}, "about " + kin.behind() + " families")), tiles((key) => show({ level: key }))]);
      mount(came, "o" + sign(), () => [h("h2", {}, "How they reached us"), origins((key) => show({ via: key }), active)]);
      mount(head, city.id + active.length, () => [h("h2", {}, "Most urgent"), active.length > rows.length && button("link", null, "All " + active.length + " reports", () => show({}))]);
      list.fill(rows.map(stamp), (_, n) => card(rows[n], true), () => nothing(pehara.tale.at(-1), "Nobody is waiting for help."));
      mount(checks, "c" + sign(), reportChecks);
      latest.fill(news.map((x) => [x.i.id, x.e.revision, x.e.at]), (_, n) => event(news[n]), () => nothing(pehara.tale.at(-1), "Nothing has happened yet."));
    } };
  },
  emergencies() {
    const top = h("div", { class: "stack" }), list = lister("cards"), more = h("div", { class: "more" });
    return { node: h("div", { class: "page" }, top, list.node, more), update() {
      const rows = queue();
      mount(top, sign() + JSON.stringify([scope, level, ring, via, term, reads.key(), kin.key()]), () => [
        h("div", { class: "title" }, h("h1", {}, "Emergencies"), ring ? h("button", { type: "button", class: "filter", "data-k": "ring", "aria-label": "Stop filtering by " + rings[ring][0], onclick: () => { ring = ""; scope = "open"; render(); } }, icon(rings[ring][1], 15), rings[ring][0], icon("close", 14)) : reads.badge()),
        h("label", { class: "find" }, icon("search", 19), h("input", { id: "find", type: "search", "data-k": "find", value: term, placeholder: "Search place, message or crew", "aria-label": "Search reports", oninput: (e) => { term = e.target.value; render(); } })),
        kin.strip(),
        !ring && h("div", { class: "scopes", role: "group", "aria-label": "Which reports" }, Object.entries(scopes).map(([key, [name, has]]) => h("button", { type: "button", "data-k": "scope-" + key, "aria-pressed": String(scope === key), onclick: () => { scope = key; render(); } }, name, h("b", {}, String(cases().filter(has).length))))),
        tiles((key) => { level = level === key ? "" : key; render(); }),
        origins((key) => { via = via === key ? "" : key; render(); }, cases().filter(scopes[scope][1]), via)]);
      list.fill(rows.map(stamp), (_, n) => card(rows[n]), () => nothing(pehara.tale.at(-1), term || level || ring || via ? "No report matches." : "Nobody is waiting for help.",
        (term || level || ring || via || scope !== "open") && button("soft", null, "Show open reports", () => show({}))));
      mount(more, String(left() > 0), () => left() > 0 ? [button("link", "add", "Let the next practice report come in", () => another())] : []);
    } };
  },
  messages() {
    const top = h("div", { class: "stack" }), list = lister("notes");
    return { node: h("div", { class: "page" }, top, list.node), update() {
      const all = here().sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)), rows = all.filter((i) => !via || i.report.channel === via), n = (key) => all.filter((i) => i.report.channel === key).length;
      mount(top, JSON.stringify([via, shield, all.map((i) => i.report.channel), reads.key(), talk.key()]), () => [h("div", { class: "title" }, h("h1", {}, "Messages"), reads.badge()), talk.lines(), talk.waiting(), h("div", { class: "origins", role: "group", "aria-label": "Messages by how they came in" }, Object.entries(sources).map(([key, { label, icon: sign, by }]) =>
        h("button", { type: "button", class: "origin" + (n(key) ? "" : " empty"), title: "Received " + by, "data-k": "via-" + key, "aria-pressed": String(via === key), onclick: () => { via = via === key ? "" : key; render(); } }, h("i", {}, icon(sign, 21)), h("strong", {}, String(n(key))), h("span", {}, label))))]);
      list.fill(rows.map((i) => [i.id, i.status === "delivered", linked(i.id), twins(i).length, reads.of(i.id)?.english]), (_, n) => {
        const i = rows[n], { icon: sign, label: name } = sources[i.report.channel], parent = data.links.find((l) => l.witness === i.id)?.parent;
        return h("button", { type: "button", class: "note" + (i.status === "delivered" && !parent ? " fresh" : ""), "data-id": i.id, onclick: () => inspect(parent ?? i.id) }, h("i", {}, icon(sign, 19)),
          h("span", {}, h("span", { class: "line" }, h("strong", {}, place(i)), ago(i.receivedAt)), h("q", {}, i.report.details), translated(i),
            h("span", { class: "line quiet" }, h("span", {}, name), parent ? h("span", {}, icon("merge", 15), "Joined") : twins(i).length ? h("span", { class: "ask" }, icon("merge", 15), "Same people?") : null)));
      }, () => nothing(pehara.tale.at(-1), "No messages yet."));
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
      }, () => nothing(kit[pehara.crew].model, "No crews in this city yet."));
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
      list.fill(rows.map((x) => [x.i.id, x.e.revision, x.e.at]), (_, n) => event(rows[n]), () => nothing(pehara.tale.at(-1), "Nothing has happened yet."));
    } };
  },
};
const sign = () => JSON.stringify([city.id, shield, cases().map((i) => [i.status, !!point(i), i.report.priority, i.unitId, cameBy(i)])]);
const left = () => data ? scenes().reports.filter((r) => !data.incidents.some((i) => i.report.clientReportId === r.report.clientReportId)).length : 0;
function happened(i, e, n) {
  if (e.actor === "resident" && n > 0) return [e.at === i.resident?.remindedAt ? "Resident still needs help" : "Resident updated the report", "update"];
  if (!n && i.resident?.recording) return ["Voice recording received", "microphone"];
  if (data.links.some((l) => l.at === e.at && (l.parent === i.id || l.witness === i.id))) return ["Two reports joined", "merge"];
  if (e.status === "delivered") return ["Received " + sources[i.report.channel].by, sources[i.report.channel].icon];
  if (e.status === "acknowledged") return ["Report reviewed", "check"];
  if (e.status === "assigned") return ["Crew sent", "send"];
  if (e.status === "accepted") return ["Crew accepted", kit[pehara.crew].icon];
  if (e.accessBlocked) return ["Road blocked", "cone"];
  const more = e.rescued - (i.events[n - 1]?.rescued ?? 0);
  return more > 0 ? [people(more) + " safe", "people"] : i.events[n - 1]?.status === "accepted" ? ["Crew set off", kit[pehara.crew].icon] : null;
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
const quote = (i) => h("div", { class: "quote" }, h("i", {}, icon(i.resident?.recording ? "microphone" : sources[i.report.channel].icon, 21)),
  h("div", {}, h("span", { class: "line" }, h("strong", {}, i.resident?.recording ? "Voice report" : sources[i.report.channel].label), h("time", {}, clock(i.receivedAt))),
    h("q", {}, talk.first(i.id) ?? i.report.details),
    !reads.of(i.id) && talk.english(i.id) && h("p", { class: "meaning" }, talk.english(i.id)),
    i.sos && h("small", {}, journey(i)),
    i.resident?.phone && h("small", {}, "Contact · " + i.resident.phone),
    i.resident?.recording && button("link", "play", "Listen to recording", async (event) => {
      const target = event.currentTarget;
      target.disabled = true;
      try {
        const response = await fetch("/api/v1/resident/" + i.id + "/audio", { headers: { "x-session-id": session, authorization: "Bearer " + token } });
        if (!response.ok) throw Error();
        const reader = new FileReader();
        reader.onload = () => target.replaceWith(h("audio", { controls: true, src: reader.result, "aria-label": "Resident recording", style: { width: "100%" } }));
        reader.readAsDataURL(await response.blob());
      } catch { target.disabled = false; say("Could not load the recording.", true); }
    })));
function match(a, b) {
  const [parent, witness] = !point(a) && point(b) ? [b, a] : a.receivedAt <= b.receivedAt ? [a, b] : [b, a]; // Keep the report that has a location.
  return h("div", { class: "match" }, h("strong", {}, icon("merge", 18), "Are these the same people?"), quote(a.id === b.id ? a : b),
    h("p", {}, a.report.people === b.report.people ? "Same place, and both say " + (a.report.people ?? "no number") + "." : "Same place, but " + (a.report.people ?? "?") + " and " + (b.report.people ?? "?") + " people."),
    h("div", { class: "pair" }, button("go", null, "Yes, join them", async () => { if (await act(() => request("command/link", { parent: parent.id, witness: witness.id, revision: parent.revision, otherRevision: witness.revision }), "Joined. They are counted once.")) inspect(parent.id); }),
      button("soft", null, "No", () => { declined.add([a.id, b.id].sort().join()); sessionStorage.peharaDeclined = JSON.stringify([...declined]); render(); })));
}
function casePage(id) {
  const node = h("div", { class: "page case" }), body = h("div", { class: "stack" }), foot = h("div", { class: "foot" });
  node.append(body, foot);
  return { node, update() {
    const i = chosen(), u = data.units.find((x) => x.id === i.unitId), pair = twins(i)[0], { grade, facts: more } = known4(i);
    const moving = u && open(i) && !there(i) && !!trip.get(i.id), key = JSON.stringify([stamp(i), twins(i).map((x) => x.id), kin.late(i) ? 1 : 0, witnesses(i).length, u?.name, moving, reads.key(i.id), [i, ...witnesses(i)].map((x) => talk.key(x.id))]);
    mount(body, key, () => [heading(i, back, tabs[tab][0]), crowd(i),
      h("ol", { class: "track" }, steps.map(([name, sign], n) => h("li", { class: n < reached[i.status] ? "done" : n === reached[i.status] ? "now" : "" }, h("i", {}, icon(n < reached[i.status] ? "check" : n ? sign ?? kit[pehara.crew].icon : sources[i.report.channel].icon, 16)), name))),
      u && h("div", { class: "row still" }, picture(kit[u.equipment].model), h("span", { class: "about" }, h("strong", {}, short(u)), h("small", {}, i.status === "assigned" ? "Waiting for their answer" : !open(i) ? "Back at base" : there(i) ? "Bringing people out" : i.lastPosition ? "Position updated live" : "Getting ready")), moving ? button("soft follow", "follow", "Follow", () => rideWith(u, i)) : h("span", { class: "tag " + (open(i) ? "busy" : "safe") }, state(i)[1])),
      i.sos?.safe && open(i) && h("strong", {}, "They say they are safe now. Check before you close it."),
      i.sos?.again && open(i) && h("div", { class: "alarm-note" }, icon("alarm", 20), h("span", {}, h("strong", {}, "Still there after the rescue"), h("small", {}, "This phone's people were marked as safe. Somebody may have been left behind.")), button("link", null, "Earlier case", () => inspect(i.sos.again))),
      i.sos && !open(i) && h("div", { class: "alarm-note " + (i.sos.safe ? "fine" : "wait") }, icon(i.sos.safe ? "check" : "ask", 20), h("span", {}, h("strong", {}, i.sos.safe ? "They confirmed that they are safe" : "Not confirmed by them yet"), !i.sos.safe && h("small", {}, "Their phone asks: are all of you safe?"))),
      open(i) && kin.late(i),
      kin.ask(i) ?? (pair && match(i, pair)),
      i.resident?.remindedAt && h("strong", {}, "Still unresolved · reminder at " + clock(i.resident.remindedAt)),
      h("div", { class: "scenecard" }, gauge(shield, grade), h("dl", {}, [[pehara.map.key, grade ? pehara.map.steps[grade - 1] : "Not known"], ...more].map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]))),
      h("section", { class: "stack" }, h("h2", {}, "How it reached us", witnesses(i).length ? h("small", {}, witnesses(i).length + 1 + " reports, counted once") : null), [i, ...witnesses(i)].map((x) => [quote(x), talk.card(x.id)]), reads.card(i)),
      h("details", { class: "past" }, h("summary", {}, "History", icon("down", 15)), h("ul", {}, i.events.map((e, n) => [happened(i, e, n), e]).filter(([x]) => x).reverse().map(([[text], e]) => h("li", {}, text, ago(e.at)))))]);
    safeBefore = i.rescued;
    mount(foot, key, () => [i.status === "delivered" ? button("go wide", "check", "Review and choose a crew", async () => { if (await act(() => api.update(i, { action: "acknowledge" }))) plan(); })
      : i.status === "acknowledged" ? button("go wide", kit[pehara.crew].icon, "Choose a crew", plan) : null]);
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
  setWide(false);
  if (tab === "dashboard") tab = "emergencies";
  render();
  page.node.querySelector("h1")?.focus({ preventScroll: true });
  if (at && metres(at, goal) > 150) map?.fit([at, goal]); else if (goal) map?.focus(goal, 16.4);
}
function back() { const id = selected; selected = ""; sending = null; aim(false); render(); document.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true }); }
function show(next) { selected = ""; sending = null; tab = "emergencies"; scope = next.scope ?? "open"; level = next.level ?? ""; ring = next.ring ?? ""; via = next.via ?? ""; term = ""; render(); }
function visit(p) { setWide(false); map?.focus(p.point, 16.6); }

// ---------- Drawing the desk ----------
let depth = 0;
function render() {
  if (!data || !city) return;
  if (selected && !chosen()) selected = "";
  const key = selected ? (sending ? "2:send:" : "1:case:") + selected : "0:" + tab, box = $("panel");
  document.body.dataset.tab = tab;
  $("nav").replaceChildren(...Object.entries(tabs).map(([id, [name, sign]]) => { const urgent = id === "emergencies" && cases().filter(scopes.alone[1]).length;
    return h("button", { type: "button", "aria-current": tab === id ? "page" : null, "aria-label": name + (urgent ? ", " + urgent + " without a crew" : ""), title: name, onclick: () => { const same = tab === id && !selected; if (tab !== id) { level = ring = via = term = ""; scope = "open"; } tab = id; selected = ""; sending = null; aim(false); setWide(false); render(); menu(false); if (!same) requestAnimationFrame(frame); } }, icon(sign ?? kit[pehara.crew].icon, 21), h("span", {}, name), urgent ? h("b", { title: "Reports without a crew" }, String(urgent)) : null); }));
  if (page?.key !== key) {
    const next = +key[0], forward = next === depth ? 0 : next > depth ? 1 : -1;
    page = { key, ...(!simulation ? monitor.page(tab, tabs[tab][0]) : selected ? (sending ? sendPage() : casePage(selected)) : pages[tab]()) };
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
  mount($("others"), JSON.stringify(desks.map((d) => [d.city.id, d.key, d.n, d.urgent])), () => desks.length ? [h("h2", {}, "Also open"), ...desks.slice(0, 4).map((d) => h("button", { type: "button", "data-pehara": d.key, onclick: () => (d.city === city ? swap(d.key) : void travel(d.city.id, d.key)) },
    h("img", { src: face(original[d.key] ? d.key : "bhu"), alt: "" }), h("span", {}, h("strong", {}, d.city.name), h("small", {}, peharas[d.key].danger)), h("b", { class: d.urgent ? "hot" : "", title: "Open reports" }, String(d.n))))] : []);
  if (!simulation) {
    watches.update(city, shield, {}, monitor.feeds);
    monitor.draw();
    return;
  }
  watches.update(city, shield, Object.fromEntries(shields.map(k => [k, data.incidents.filter(i =>
    i.report.region === city.id && i.report.hazard === peharas[k].hazard && open(i) && !linked(i.id))
    .map(i => ({name: place(i), point: point(i), priority: i.report.priority}))])));
  // The totals, for when the numbers of the dashboard are not on screen.
  mount($("brief"), JSON.stringify([shield, ready, fleet.length, list.map((i) => [i.status, i.rescued, i.outstanding, i.report.priority])]), () => [
    h("span", {}, h("strong", {}, String(list.filter(open).reduce((n, i) => n + (i.outstanding ?? 0), 0))), "waiting"),
    h("span", {}, levels.map((k) => h("span", { title: priorities[k].label }, ping(k, 15), h("b", {}, String(list.filter((i) => open(i) && i.report.priority === k).length))))),
    h("span", {}, icon(kit[pehara.crew].icon, 20), h("strong", {}, ready + " of " + fleet.length), "ready"),
    h("span", { class: "ok" }, icon("check", 17), h("strong", {}, String(list.reduce((n, i) => n + i.rescued, 0))), "safe")]);
  draw();
}
/** Other cities and other Peharas that still have open reports, the most urgent first. */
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
/** A report that came in while the officer was looking at something else. */
function news() {
  if (!city) return;
  const now = new Set(data.incidents.map((i) => i.id)), fresh = known && !swapping && data.incidents.filter((i) => i.report.region === city.id && shieldFor(i.report.hazard) && !known.has(i.id));
  known = now;
  if (!fresh?.length) return;
  const i = fresh.at(-1), key = shieldFor(i.report.hazard), own = key === shield;
  say([ping(i.report.priority, 24), h("span", {}, h("strong", {}, place(i)), h("small", {}, own ? "New report " + sources[i.report.channel].by + ", " + waiting(i).toLowerCase() : "New report · " + peharas[key].danger)), own ? icon("next", 18) : h("img", { class: "to", src: face(original[key] ? key : "bhu"), alt: "" })], false, () => own ? inspect(i.id) : void swap(key).then(() => inspect(i.id)));
}
const another = (key = shield) => act(() => request("practice/fill", { city: city.id, pehara: key, next: true }));

// ---------- Map ----------
function draw() {
  if (!data || !city || !simulation) return;
  const map3d = !!$("map").dataset.fleet;
  if (tab === "dashboard") page?.live?.({ ride: rideWith, shield, pehara, crews: crews().map((u) => ({ u, name: short(u), job: task(u) })), cases: cases().filter(open), grade: (i) => known4(i).grade, places: scenes().places, trip: trip.get, there, lost: isLost, place, inspect, visit });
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
  const packed = bundle(reports, Math.round((map.zoomed?.() ?? 12) * 4) / 4, selected);
  const { list, legs } = markers({ shield, reports: packed.single, groups: packed.groups, quiet: hushed, units, selected, riding: riding?.key, draft: sending?.point && sending.picking === false && !sending.sure ? null : sending?.point, color: getComputedStyle(document.body).getPropertyValue("--hue").trim(),
    places: scene.places.filter((p) => kinds.includes(p.kind)), closures: shown("closures") ? scene.closures : [], quakes: shown("quakes") ? scene.quakes : [],
    short, under: river.wet, act: { report: (i) => inspect(i.id), group: closer, look: lookAt, unit: (u, job) => job && trip.get(job.id) && !there(job) ? rideWith(u, job) : job ? inspect(job.id) : (tab = "fleet", selected = "", render()), place: visit } });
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
  if (heat !== danger) { heat = danger; if (!map.danger?.(cells, original[shield] ? shield : "bhu", shown("quakes") ? scene.quakes.map((q) => q.point) : [])) map.heat(cells, cells.length ? "depth" : "off", 44); }
}
/** Opens a group of pins: nearer until they part. Reports from one and the same house open the most urgent one. */
function closer(g) {
  const wide = Math.max(...g.of.map((r) => metres(r.point, g.point)));
  if (wide < 12 || map.zoomed() > 17.4) return inspect(g.of[0].item.id);
  map.focus(g.point, Math.min(18, Math.max(map.zoomed() + 1.2, 23.2 - Math.log2(wide))));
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

// ---------- Silent areas ----------
let blocks = null, hushed = [];
/** Finds where nobody calls although homes stand in the water. Every call counts, also the joined ones. Null while the blocks are loading. */
function listen(level) {
  if (!blocks) { blocks = { blocks: [] }; void fetch("/geo/blocks.json").then((r) => r.json()).then((b) => { blocks = b; void river.look(); }, () => { blocks = null; }); }
  if (!blocks?.blocks.length || !gauged() || !data) return null;
  const calls = here().filter((i) => point(i) && !/^Silent area/.test(i.report.landmark ?? "") && Date.now() - Date.parse(i.receivedAt) < 24 * 3600_000).map(point), sent = here().filter((i) => open(i) && /^Silent area/.test(i.report.landmark ?? "")).map(point), next = level > 0 ? silent(blocks, level, calls).filter((a) => !sent.some((p) => metres(p, a.point) < 400)) : [];
  if (JSON.stringify(next.map((a) => a.blocks)) !== JSON.stringify(hushed.map((a) => a.blocks))) {
    hushed = next;
    map?.quiet(next.flatMap((a) => a.blocks.map(([x, y]) => [corner(x, y), corner(x + 1, y), corner(x + 1, y + 1), corner(x, y + 1)])));
    drawn = "";
    draw();
  }
  return next.length;
}
/** Turns a silent area into a case, so that a crew can go and look. */
async function lookAt(a) {
  const { homes, expected } = a, { lat, lng } = a.point;
  let made;
  if (await act(async () => { made = await request("command/silent", { point: { lat, lng }, homes, expected, level: river.level }); }, "Added as a case. Now choose a crew.") && made) inspect(made.id);
}

// ---------- The river ----------
const river = staff({
  set: (level) => map?.water(level),
  things: () => ({ reports: data && city ? cases().filter((i) => open(i) && point(i)).map((i) => ({ id: i.id, point: point(i) })) : [], relief: city ? scenes().places.filter((p) => p.kind === "shelter") : [] }),
  show: () => draw(),
  hush: listen,
  quietest: () => hushed[0] && map?.focus(hushed[0].point, 15),
  arrive: (past) => { const at = map?.center?.(); if (at && Math.min(...past.map((p) => metres(at, p))) > 5000) map.river(); },
  reduced: calm.matches,
});
/** Only the ground of Hyderabad is known well enough, and only JalPehara asks for it. */
const gauged = () => city?.id === "hyderabad" && shield === "jal";

// ---------- Riding along ----------
let riding = null;
const turn = banner(), left_ = eta(), who = h("button", { type: "button", class: "who", title: "Open the report" }), speed = h("button", { type: "button", class: "tool", title: "Speed of the practice", onclick: () => { nextPace(); tempo(); rideTick(); } });
const card_ = h("div", { class: "trip" }, who, left_.node, speed,
  h("button", { type: "button", class: "tool", title: "Open the driver's screen", "aria-label": "Open the driver's screen", onclick: () => { const u = data.units.find((x) => x.id === riding?.unit); if (u) window.open("/drive.html#" + encodeURIComponent(u.name), "pehara-drive", "popup,width=430,height=860"); } }, icon("wheel", 23)),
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
  if (!simulation) return monitor.frame();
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
  const { map: m, layers: own } = pehara, menu = $("layers"), shut = (d) => { d.open = false; d.querySelector("summary").focus(); };
  $("region").replaceChildren(h("summary", { "aria-label": "Change city. Now " + city.name }, icon("map-city", 21), city.name, icon("map-chevron", 16)), h("div", { class: "drop cities" }));
  $("region").ontoggle = () => { if ($("region").open) { const list = finder({ plain: true, wears, current: city.id, open: (id) => { shut($("region")); void travel(id); } }); $("region").lastChild.replaceChildren(list.node); list.focus(); } };
  if (!simulation) return;
  const items = [["heat", m.layer, m.icon], ["crews", pehara.fleet, kit[pehara.crew].icon], ...own.filter((k) => k !== "crews").map((k) => [k, layers[k].label, layers[k].icon])];
  menu.replaceChildren(h("summary", {}, icon(m.icon, 21), m.name, icon("map-chevron", 16)), h("div", { class: "drop" }, items.map(([key, name, sign]) => h("button", { type: "button", "aria-pressed": String(on.has(key)), onclick: (e) => { on.has(key) ? on.delete(key) : on.add(key); e.currentTarget.setAttribute("aria-pressed", String(on.has(key))); $("legend").classList.toggle("nokey", !on.has("heat")); draw(); } }, icon(sign, 21), name, h("i", {}, icon("check", 14))))));
  $("legend").replaceChildren(h("span", { class: "chip" }, icon("info", 15), "Simulated reports"), h("span", { class: "grade", role: "group", "aria-label": "Show one level on the map" }, levels.map((k) => h("button", { type: "button", "aria-pressed": "false", title: "Show only " + priorities[k].label, onclick: (e) => { only = only === k ? "" : k; for (const b of e.currentTarget.parentNode.children) b.setAttribute("aria-pressed", String(b === e.currentTarget && !!only)); draw(); } }, ping(k, 14), priorities[k].label))),
    h("span", { class: "key" },
      h("strong", {}, icon(m.icon, 19), m.key),
      m.steps.map((label, n) => h("span", {},
        h("span", { class: "level-symbol" }, icon(m.stepIcons[n], 20), h("i", { class: "g" + (n + 1) })),
        label))));
  $("legend").classList.remove("nokey");
}
let starting;
/** Starts the map once. It is heavy, so it waits until the first loading screen is over and works while a city is chosen. */
const openMap = () => starting ??= makeMap().catch((error) => { console.error(error); $("map").append(h("p", { class: "nomap" }, "The map did not load. Everything else still works.")); });
async function makeMap() {
  const { createMap } = await import("./map.js");
  map = await createMap($("map"), { mode() {}, select() {}, zoomed() { draw(); }, pick(p) { if (sending?.picking) { Object.assign(sending, { point: p, sure: true }); aim(false); render(); } } });
  map.settled(tidy);
}

// ---------- Cities ----------
/** Makes sure the desk holds the practice of this city and Pehara before anybody sees it. */
async function prepare(id, key) {
  if (!simulation && !switching) return;
  const there = cityOf(id);
  for (const k of shields) for (const r of scene(there, k, places, written).reports) facts.set(r.report.clientReportId, r);
  if (!data.incidents.some((i) => i.report.region === id && i.report.hazard === peharas[key].hazard) || !data.units.some((u) => u.region === id && u.equipment === peharas[key].crew)) {
    await request("practice/fill", { city: id, pehara: key });
    data = await request("command");
  }
  known = new Set(data.incidents.map((i) => i.id));
}
/** Changes the Pehara of the open city. The map stays where it is; everything on it changes sides. */
async function swap(key) {
  if (!city || !peharas[key] || key === shield || swapping || switching) return;
  swapping = true;
  aim(false);
  const before = shield, from = performance.now(), body = document.body;
  body.classList.add("swapping");
  body.dataset.pehara = key;

  try {
    await prepare(city.id, key);
    await new Promise((done) => setTimeout(done, Math.max(0, 280 - performance.now() + from)));
    swapping = false;
    enter(city.id, key);
  } catch (error) {
    body.dataset.pehara = before;

    say(error.message, true);
  } finally { swapping = false; body.classList.remove("swapping"); }
}
let drill;
/** While a desk is open its next practice report comes in, and later one for the Pehara that often follows. */
function rehearse() {
  clearTimeout(drill);
  const [at, key] = [city, shield], still = () => simulation && city === at && shield === key && !document.hidden;
  drill = setTimeout(() => {
    if (still() && left() > 1) void another();
    drill = setTimeout(() => { const next = peharas[key].follows; if (still() && next !== "agni" && peharas[next] && !data.incidents.some((i) => i.report.region === at.id && i.report.hazard === peharas[next].hazard)) void another(next); }, 45000);
  }, 50000);
}
/** Puts a city on the desk, wearing one of the Peharas. */
function enter(id, key) {
  const moved = city?.id !== id;
  leave(true);
  city = cityOf(id);
  shield = key;
  pehara = peharas[key];

  sessionStorage.peharaCity = id;
  if (!simulation) monitor.select(city, key);
  $("simulation").setAttribute("aria-checked", String(simulation));
  $("again").hidden = !simulation;
  document.body.dataset.mode = simulation ? "simulation" : "live";
  fitMap.setAttribute("aria-label", simulation ? "Fit reports and crews" : "Fit monitoring area");
  const url = new URL(location.href);
  url.searchParams.delete("practice");
  url.searchParams.set("city", id);
  url.searchParams.set("hazard", key);
  history.replaceState(null, "", url);
  $("support").href = "/support" + url.search;
  document.body.dataset.pehara = key;
  document.body.dataset.view = "desk";
  document.body.dataset.city = id;
  document.title = (simulation ? "Simulation · " : "") + pehara.danger + " · " + city.name + " | Pehara";
  document.querySelector("link[rel=icon]").href = face(original[key] ? key : "bhu");
  $("directory").replaceChildren();
  $("workspace").textContent = city.name + " · " + pehara.danger;

  selected = ""; sending = null; tab = "dashboard"; scope = "open"; level = ring = via = only = term = ""; page = null; depth = 0; drawn = heat = "";
  on = new Set(["heat", ...pehara.layers]);
  river.close(true);
  river.button.hidden = !gauged();
  overlays();
  if (moved) { map?.setCity({ center: city.center, radiusKm: 45, name: city.name }); map?.home(true); }
  render();
  if (simulation) { frame(); rehearse(); }
  if (moved && !sessionStorage.peharaMenu) { sessionStorage.peharaMenu = "seen"; menu(true); closing = setTimeout(() => menu(false), 1900); } // once, so everybody sees where the menu lives
}
async function travel(id, key = shield) {
  if (document.body.dataset.view === "desk" && city?.id === id) return swap(key);
  const next = cityOf(id);
  const art = original[key] ? key : "bhu";
  await load({ begin: $("top").querySelector(".brand").dataset.key, tale: peharas[key].tale.slice(0, 2).map((m) => [art, m]), ready: async () => { await Promise.all([openMap(), prepare(id, key)]); enter(id, key); }, text: "Opening " + next.name + "…", target: $("top").querySelector(".brand") });
}
function choose() {
  leave(true);
  aim(false);
  clearTimeout(drill);
  watches.leave();
  monitor.stop();
  delete sessionStorage.peharaCity;
  document.body.dataset.view = "directory";
  document.title = "Pehara control room";
  document.querySelector("link[rel=icon]").href = "/pehara/marks/pehara.svg";
  $("workspace").textContent = "Control room";
  $("directory").replaceChildren(directory(city?.id ?? "hyderabad", { wears, open: (id) => void travel(id) }));
  wear($("top").querySelector(".brand"), "pehara");
  selected = ""; city = null;
}
function restart() {
  const box = $("modal"), version = data.version;
  const form = h("form", { method: "dialog" }, h("h2", { id: "ask" }, "Restart the practice?"), h("p", {}, "Every practice report in every city goes back to the beginning."), h("div", { class: "pair" }, h("button", { class: "soft" }, "Keep going"), h("button", { class: "go", value: "yes" }, "Restart")));
  form.onsubmit = (e) => { if (e.submitter?.value === "yes") void act(async () => { await request("command/clear", { confirm: "CLEAR", version }); forget(); landed.clear(); known = null; selected = ""; await request("practice/fill", { city: city.id, pehara: shield }); }, "The practice starts again.").then(() => { render(); frame(); rehearse(); }); };
  box.replaceChildren(form);
  box.showModal();
}

// ---------- Start ----------
$("top").prepend(brand());
const watches = watchPanel({
  request, say,
  switchTo: async key => {
    if (swapping || switching || busy || !city) return false;
    if (!simulation) {
      setWide(false);
      menu(false);
      if (key === shield) {
        tab = "dashboard";
        render();
        frame();
      }
      $("desk").scrollTop = 0;
    }
    if (key !== shield) await swap(key);
    return shield === key;
  },
  locate: point => { map?.focus(point, 15); },
  reports: () => { selected = ""; sending = null; aim(false); setWide(false);
    level = ring = via = term = ""; scope = "open"; tab = "emergencies"; render(); },
});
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
const mapTool = (sign, name, onclick) => h("button", {
  type: "button", "aria-label": name, onclick,
}, icon(sign, 22));
const fullMap = mapTool("map-expand", "Full map", () => {
  setWide(!document.body.classList.contains("wide"));
  $("desk").scrollTop = 0;
  setTimeout(frame, 60);
});
function setWide(wide) {
  if (document.body.classList.contains("wide") === wide) return;
  document.body.classList.toggle("wide", wide);
  fullMap.setAttribute("aria-label", wide ? "Exit full map" : "Full map");
  fullMap.replaceChildren(icon(wide ? "map-collapse" : "map-expand", 22));
}
const fitMap = mapTool("map-fit", "Fit monitoring area", frame);
$("mapTools").append(
  fullMap,
  mapTool("map-plus", "Zoom in", () => map?.zoom(1)),
  mapTool("map-minus", "Zoom out", () => map?.zoom(-1)),
  fitMap,
);
$("atlas").querySelector(".credits summary").replaceChildren(icon("map-info", 21));
$("atlas").append(rideBox, river.button, river.node);
$("picking").append("Tap the place on the map", button("soft", null, "Cancel", () => { aim(false); render(); }));
document.addEventListener("pointerdown", (e) => { if (!$("drawer").contains(e.target) && !$("handle").contains(e.target)) menu(false); for (const d of menus()) if (!d.contains(e.target)) d.open = false; });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || $("modal").open || !city) return;
  const list = menus().find((d) => d.open);
  if (list) { list.open = false; list.querySelector("summary").focus(); } else if (riding) leave(); else if (river.open) { river.close(); river.button.focus(); } else if (document.body.classList.contains("menu")) { menu(false); $("handle").focus(); } else if (sending?.picking) { aim(false); render(); } else if (sending) { sending = null; render(); } else if (selected) back(); else setWide(false);
});

const params = new URLSearchParams(location.search);
const saved = cityOf(params.get("city")) || cityOf(sessionStorage.peharaCity) || cityOf("hyderabad");
const first = ["jal","bhu","cyclone","landslide"].includes(params.get("hazard")) ? params.get("hazard") : wears(saved.id);
const artwork = original[first] ? first : "bhu";
async function connect() {
  data = emptyDesk();
  await openMap();
  enter(saved.id, first);
}

// Keep a single desk and map. Only explicit opt-in opens the practice database.
$("simulation").onclick = async () => {
  if (busy || swapping || switching || !city) return;
  const next = !simulation, id = city.id;
  const hazard = shield === "agni" ? "jal" : shield;
  switching = true;
  $("simulation").disabled = $("citiesButton").disabled = true;
  $("stage").inert = true;
  $("simulation").setAttribute("aria-busy", "true");
  leave(true);
  modeEpoch++;
  sequence++;
  clearTimeout(drill);
  monitor.stop();
  watches.leave();
  menu(false);
  aim(false);
  setWide(false);
  for (const d of menus()) d.open = false;
  $("toast").hidden = true;
  $("toast").replaceChildren();
  if (simulation) {
    map?.pins([]);
    map?.convoy?.([]);
    forget(); // the ways are planned again from the last reported positions
    if (heat && !map?.danger?.([], shield === "jal" ? "bhu" : "jal", [])) map?.heat([], "off");
  }
  try {
    if (next) {
      const file = name => fetch("/pehara/" + name, {signal: AbortSignal.timeout(12000)}).then(r => r.json());
      [places, written] = await Promise.all([file("places.json"), file("practice.json").then(f => f.cities)]);
      token = (await request("practice/open", {})).token;
      data = await request("command");
      await prepare(id, hazard);
    }
    simulation = next;
  } catch (error) {
    simulation = false;
    say("Simulation could not start. " + error.message, true);
  } finally {
    if (!simulation) {
      data = emptyDesk();
      reads.clear();
      talk.clear();
      kin.clear();
      token = "";
      known = null;
      landed.clear();
      facts.clear();
    }
    offline = switching = false;
    $("stage").inert = false;
    $("simulation").disabled = $("citiesButton").disabled = false;
    $("simulation").removeAttribute("aria-busy");
    enter(id, hazard);
  }
};

await load({ tale: peharas[first].tale.slice(0, 2).map((m) => [artwork, m]), ready: connect, text: "Opening the control room…", last: artwork, target: $("top").querySelector(".brand") });
if (data) void openMap();
setInterval(() => { if (simulation && !switching && data && city && !document.hidden && !busy) void sync(); }, 3000);
/** The made-up crews of the city on screen take their next step. One step per state of a report, never two at once. */
const stepped = new Map();
let stepping = false;
setInterval(async () => {
  if (!simulation || switching || !data || !city || !map || document.hidden || offline || stepping) return;
  stepping = true;
  const epoch = modeEpoch;
  try {
    const at = city, ours = new Set(shields.flatMap((k) => scene(at, k, places, written).crews.map((c) => c.name)));
    for (const i of data.incidents.filter((x) => x.report.region === at.id && open(x) && x.unitId)) { // also those of a Pehara that is not on screen
      if (epoch !== modeEpoch) break;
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
