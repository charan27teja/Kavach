import { h, mount, s } from "./dom.js";
import { arrivalsPanel } from "./arrivals.js";
import { clay, pigments } from "./pehara/clay.js";
import { ageChart, glyph, incidentQueue, operatorShell } from "./pehara.js";
import { queueMatches, totals } from "./desk-tools.js";
import { networkStyle } from "./network-map.js";
import { exerciseClient } from "./exercise-client.js";
import { calm, ease, gauge, icon, missingLocation, picture, ping, relist } from "./command-art.js";
import { commandMonitor } from "./command-monitor.js";
import { practiceSync } from "./practice-sync.js";
import { breakdown, explanation, reconcile, reviewFields } from "./rescue-review.js";
import { testMeters, exerciseDesk, openByHazard, profiles } from "./test-meters.js";
import { riverView } from "./musi-water.js";
import { watchPanel } from "./watch.js";
import { effect, loadCityGround, risk, shapes, slopesOf, underWaterAt, wetAfter } from "./city-maps.js";
import { loose, slopePlan, slopesChecked, slopeState } from "./slopes.js";
import { liveStrip } from "./live-strip.js";
import { lakesNow, riverHeight } from "./river-height.js";
import { plan as planNow } from "./do-now.js";
import { doNowList, entries, left as stepsLeft, numbered, together } from "./do-now-list.js";
import { standby } from "./standby.js";
import { affectedCard } from "./affected.js";
import { warnPhones } from "./warn-phones.js";
import { follow } from "./live-trace.js";
import { outlook, outlookSection } from "./outlook.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { artOf, carded, commandKey, desks, keyFor } from "./hazard-desks.js";
import { kit, layers, placeModel, priorities, sources, unfit } from "./hazards.js";
import { cityOf } from "./command-cities.js";
import { scene } from "./practice.js";
import { distance, live, people as crowdBar, toGo } from "./command-dash.js";
import { advicePanel } from "./command-advice.js";
import { newReports, reportPopups } from "./command-alerts.js";
import { allRuns, runsOf, unseated } from "./command-runs.js";
import { kmBetween, listed, pickCrews } from "./crew-plan.js";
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
import { doors, story } from "./home.js";
import { connectionBoard } from "./connections.js";
import { talks } from "./command-talk.js";

const peharas = desks;
// The main desk. It holds every hazard at once, so it has no hazard, crew or scene of its own.
const everything = { hazard: null, prefix: "", danger: "All disasters", crew: null, fleet: "Crews", tale: ["boat", "truck", "shelter"], ride: "truck",
  map: { name: "All disasters", icon: "map-layers", key: "Severity", layer: "How bad it is", steps: ["Minor", "Serious", "Severe", "Extreme"] },
  layers: ["crews", "shelters", "grounds", "hospitals", "closures", "quakes"] };
const deskOf = (key) => key === "all" ? everything : peharas[key];
const meters = testMeters();
const $ = (id) => document.getElementById(id), menus = () => [$("region"), $("layers")];
const clock = (at) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const minutes = (at) => Math.max(0, Math.floor((Date.now() - Date.parse(at)) / 60000));
const age = (at) => { const m = minutes(at); return m < 1 ? "Just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.floor(m / 60) + " hr ago" : Math.floor(m / 1440) + " d ago"; };
const ago = (at) => h("time", { "data-age": at, title: clock(at) }, age(at));
const button = (cls, name, text, onclick, props = {}) => h("button", { type: "button", class: cls, onclick, ...props }, name && icon(name, 18), text);
const people = (n) => n + (n === 1 ? " person" : " people");
const levels = Object.keys(priorities), LOST = 5 * 60000;
const progress = { delivered: "To review", acknowledged: "Needs a crew", assigned: "Crew asked", accepted: "Crew coming", in_progress: "Crew on the way", rescued: "Everyone safe" };
const tabs = { dashboard: ["Queue"], emergencies: ["Reports"], fleet: ["Crews"], relief: ["Relief"],
  messages: ["Messages"], activity: ["Activity"], monitoring: ["Monitoring"], analysis: ["Analysis"] };
const filters = { scope:"open", query:"" };
function rankedQueue() {
  const all = cases().filter(open).sort(byNeed);
  return { all, matches: all.filter(i => queueMatches(i,filters.scope,filters.query,title(i))) };
}

let switching = false, modeEpoch = 0;
const emptyDesk = () => ({ incidents: [], links: [], units: [], tests: [] });
// Every report of this city, and which of them were written for tests.
let inCity = [], counts = {}, madeUp = new Set();
let token = "", data, map, places = {}, written = {}, facts = new Map(), shield = "jal", pehara = peharas.jal, city = null, tab = "dashboard";
const wears = () => "jal";
let selected = "", sending = null, scope = "open", level = "", ring = "", via = "", only = "", term = "", on = new Set(), page = null;
let offline = false, busy = false, sequence = 0, drawn = "", heat = "", toastTimer, known = null, safeBefore = 0;
const declined = new Set(JSON.parse(sessionStorage.peharaDeclined || "[]")), landed = new Map();

// ---------- The desk's own connection ----------
const session = sessionStorage.peharaSession ||= crypto.randomUUID().replaceAll("-", "");
const team = document.body.dataset.team === "true";
const localMaps = document.body.dataset.offline === "true";
const deskLinks = $("teamLinks");
if (team) deskLinks.querySelector("nav").append($("support"));
document.addEventListener("click", e => {
  if (!deskLinks.contains(e.target) || e.target.closest("a")) deskLinks.open = false;
});
deskLinks.onkeydown = e => {
  if(e.key==="Escape") { deskLinks.open=false; deskLinks.querySelector("summary").focus(); }
};
function updateLinks(id, key) {
  deskLinks.open = false;
  deskLinks.hidden = !team;
  if (deskLinks.hidden) return;
  $("dutyDesk").href = id === "hyderabad" ? "/coordination.html" : "/coordination.html?region="+encodeURIComponent(id);
  $("dutyDesk").textContent = id === "hyderabad" ? "Duty & dispatch" : "Officer alerts";
  $("supportDesk").href = "/coordination?" + new URLSearchParams({ city:id, hazard:key });
  const link = $("reportDesk");
  link.hidden = true;
  const epoch = modeEpoch;
  request("command/team-entry").then(({origin}) => {
    if (!origin || epoch !== modeEpoch || city?.id !== id || key !== shield) return;
    const quick = key === "cyclone" || key === "landslide";
    link.href = origin + (quick ? "/quick?" : "/resident?") + new URLSearchParams({ city:id, ...(quick ? {hazard:key} : {pehara:key==="all" ? "jal" : key}) });
    link.hidden = false;
  }).catch(() => { /* A missing phone listener must not block the exercise. */ });
}
const monitor = commandMonitor({
  render, locate(point) { on.add("live"); overlays(); draw(); setWide(false); map?.focus(point, 9); },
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
  const epoch = modeEpoch;
  const headers = { "x-session-id": session, "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) };
  const response = await fetch("/api/" + path, { method: body ? "POST" : "GET", headers, signal: AbortSignal.timeout(12000), body: body ? JSON.stringify(body) : undefined });
  const result = await response.json();
  if (epoch !== modeEpoch) throw Error("The desk changed mode.");
  if (response.ok) return result;
  if (response.status === 401 && again && !body) { token = (await request("practice/open", {}, false)).token; return request(path, body, false); }
  throw Error(response.status === 409 && /stale/i.test(result.error) ? "This report changed a moment ago. Check it, then try again." : result.error || "That did not work. Try again.");
}
const api = exerciseClient({ request });
const reads = modelReader({ request, say, changed: () => render() });
const talk = talks({ request, say, changed: () => render() });
/** What Pehara is connected to. One for the whole session, so its lines go on while other pages are open. */
const board = connectionBoard({ request, go: (r) => navigate(r.group === "data" ? "monitoring" : r.group === "people" ? "messages" : "analysis") });
const kin = kinship({ request, changed: () => render(), act: (run, done) => act(run, done), quote: (i) => quote(i), inspect: (id) => inspect(id),
  report: (id) => { const i = data?.incidents.find((x) => x.id === id); return i && open(i) && !linked(id) ? i : null; } });

/** `held` stays until somebody opens it or something else happens. Test news never replaces it. */
function say(text, bad = false, open, held = false) {
  const box = $("toast");
  if (open && !held && !box.hidden && box.classList.contains("held")) return;
  clearTimeout(toastTimer);
  box.className = bad ? "bad" : open ? (held ? "news held" : "news") : "";
  box.replaceChildren(open ? h("button", { type: "button", onclick: () => { box.hidden = true; open(); } }, text) : text);
  box.hidden = false;
  if (!calm.matches) box.animate([{ opacity: 0, transform: "translate(-50%,16px)" }, { opacity: 1, transform: "translate(-50%,0)" }], { duration: 420, easing: ease });
  if (!held) toastTimer = setTimeout(() => (box.hidden = true), open ? 9000 : bad ? 6500 : 3200);
}
/** Runs one change, then shows the newest state whatever happened. */
async function act(run, done) {
  if (switching || busy) return false;
  if (offline) return say("Offline. Changes wait until the desk is back.", true), false;
  busy = true;
  try { await run(); if (done) say(done); return true; }
  catch (error) { say(error.message, true); return false; }
  finally { busy = false; await sync(); }
}
const asked = new Map(), started = new Map();
/** Another window went live, so the test this window was running is over too. */
function stopHere(id, key) {
  if (!meters.get(id, key).active) return;
  meters.set(id, key, 0);
  asked.delete(id + key);
  if (city?.id === id) { render(); say(signs[key].name + " test ended in another window"); }
}
/** A made-up report means danger only while somebody runs its test. When the test is over it leaves the desk for the
 *  list of past tests. The server keeps it if another window still runs that test. Residents' reports always stay. */
async function endTests(id, incidents) {
  const over = new Set();
  for (const k of Object.keys(peharas)) if (!meters.get(id, k).active) {
    // An idle observer must not end a drill loaded by a support desk.
    if (team && !started.has(id + k)) continue;
    const theirs = new Set(scene(cityOf(id), k, places, written).reports.map((r) => r.report.clientReportId));
    if (incidents.some((i) => i.report.region === id && theirs.has(i.report.clientReportId))) over.add(k);
  }
  let ended = false;
  for (const k of over) {
    if (Date.now() - (asked.get(id + k) ?? 0) < 10000) continue;
    asked.set(id + k, Date.now());
    if ((await request("practice/end", { city: id, pehara: k })).ended) ended = true;
    started.delete(id + k);
  }
  return ended;
}
/** The newest reports and crews. The crews of a desk take their places the first time it opens. */
async function fetchDesk(id, key) {
  token ||= (await request("practice/open", {})).token;
  let snapshot = await request("command"), added = await endTests(id, snapshot.incidents);
  const crewed = new Set(snapshot.units.filter((u) => u.region === id).map((u) => u.equipment));
  for (const k of key !== "all" ? [key] : carded) if (!crewed.has(peharas[k].crew)) {
    await request("practice/fill", { city: id, pehara: k, only: "crews" });
    crewed.add(peharas[k].crew);
    added = true;
  }
  return added ? request("command") : snapshot;
}
function take(snapshot, id, key) {
  inCity = snapshot.incidents.filter((i) => i.report.region === id);
  counts = openByHazard(snapshot, id);
  return exerciseDesk(snapshot, id, deskOf(key).hazard);
}
async function sync() {
  if (switching || !city) return;
  const n = ++sequence;
  try {
    const snapshot = await fetchDesk(city.id, shield);
    if (n !== sequence) return;
    const next = take(snapshot, city.id, shield);
    const changed = !data || offline || next.version !== data.version ||
      JSON.stringify([next.units, next.links, next.processing, next.recommendations]) !==
      JSON.stringify([data.units, data.links, data.processing, data.recommendations]);
    data = next;
    offline = false;
    if (changed) render();
    void reads.sync();
    void talk.sync();
    void kin.sync(city.id, pehara.hazard ?? "all", next.version + next.links.length);
    news();
    void advise();
    if (!localMaps) waiters.look(city.id === "hyderabad" ? city.id : null);
  } catch (error) {
    if (n !== sequence) return;
    if (!data) throw error;
    if (!offline) { offline = true; render(); }
  }
  for (const node of document.querySelectorAll("[data-age]")) node.textContent = age(node.dataset.age);
  draw();
}

// ---------- What is on the desk ----------
const needs = { walk: "Cannot walk", medicine: "Needs medicine", pregnant: "Pregnant", child: "With a small child", senses: "Cannot see or hear well" };
/** Who calls, as far as they told the app. Null for reports without a name. */
const caller = (i) => { const w = i.sos?.who; return !w || !w.name && !w.age ? null : [w.name ?? "Name not given", w.age].filter(Boolean).join(", "); };
/** Name and place in one line, for lists that have only one. */
const title = (i) => caller(i) ? caller(i) + " · " + place(i) : place(i);
const place = (i) => i.report.landmark || (i.verifiedPoint ? "Place set on the map" : "Location not given");
const point = (i) => i.verifiedPoint || i.report.point || i.resident?.addedPoint;
const linked = (id) => data.links.some((l) => l.witness === id);
const witnesses = (i) => data.links.filter((l) => l.parent === i.id).map((l) => data.incidents.find((j) => j.id === l.witness)).filter(Boolean);
/** Every way this report reached the desk. A joined report can have more than one. */
const cameBy = (i) => [...new Set([i, ...witnesses(i)].map((x) => x.report.channel))];
const here = () => data.incidents.filter((i) => i.report.region === city.id && (shield === "all" || i.report.hazard === pehara.hazard));
const keyOf = (i) => keyFor(i.report.hazard);
/** The crew, picture and words that belong to one report. Hazards without a desk go to the ground teams. */
const kindOf = (i) => peharas[keyOf(i)] ?? peharas.bhu;
const inView = () => shield !== "all" ? [shield] : carded;
const cases = () => here().filter((i) => !linked(i.id));
const open = (i) => i.status !== "rescued";
const rank = (i) => levels.indexOf(i.report.priority);
let ranked = new Map();
const crews = () => { const kinds = new Set(inView().map((k) => peharas[k].crew)); return data.units.filter((u) => u.region === city.id && kinds.has(u.equipment)); };
const short = (u) => u.name.replace(city.name + " ", "");
const task = (u) => data.incidents.flatMap(runsOf).find((job) => job.unitId === u.id);
const chosen = () => data?.incidents.find((i) => i.id === selected);
/** A test runs while its meter is past the limit. Its reports, closed roads and epicentre stay until they are cleared. */
const testing = (key) => meters.get(city.id, key).active;
const isMadeUp = (i) => madeUp.has(i.report.clientReportId);
const staged = () => inView().filter((k) => testing(k) || inCity.some((i) => isMadeUp(i) && keyOf(i) === k));
const spots = { roof: "Roof", upstairs: "Upstairs", ground: "Ground floor", street: "Street", vehicle: "In a vehicle", tree: "In a tree" };
const known4 = (i) => i.sos ? { grade: i.resident?.grade ?? 0, facts: [spots[i.sos.where] && ["Where they are", spots[i.sos.where]], i.sos.vulnerable && ["Needs help to move", "Yes"]].filter(Boolean) } : i.resident ? { grade: i.resident.grade, facts: [] } : facts.get(i.report.clientReportId) ?? { grade: 0, facts: [] };
const there = (i) => i.status === "in_progress" && i.lastPosition && metres(i.lastPosition.point, i.verifiedPoint) < 25;
const isLost = (i) => i && open(i) && i.lastPosition && Date.now() - Date.parse(i.lastPosition.at) > LOST;
const sceneOf = (key) => scene(city, key, places, written);
/** Hospitals stand in the scene of every hazard, so places with the same name are drawn once. */
const allPlaces = () => { const seen = new Set(); return inView().flatMap((k) => sceneOf(k).places).filter((p) => !seen.has(p.kind + p.name) && seen.add(p.kind + p.name)); };
const scopes = { open: ["Open", open], alone: ["No crew", (i) => open(i) && (!i.unitId || unseated(i) > 0)], closed: ["Closed", (i) => !open(i)], all: ["All", () => true] };
const rings = {
  total: ["Total", "reports", "Every report received", () => true],
  reviewed: ["Reviewed", "check", "Checked by the officer", (i) => i.status !== "delivered"],
  fresh: ["To review", "ask", "Waiting for a check", (i) => i.status === "delivered"],
  located: ["Location", "pin", "Has a place on the map", (i) => !!point(i)],
  unlocated: ["No location", "nopin", "Still needs a place", (i) => !point(i)],
};
const byNeed = (a, b) => !open(a) - !open(b) || !!a.unitId - !!b.unitId ||
  (ranked.get(a.id)?.order ?? Infinity) - (ranked.get(b.id)?.order ?? Infinity) ||
  rank(a) - rank(b) || a.receivedAt.localeCompare(b.receivedAt);
function twins(i) {
  if (kin.ready()) return kin.others(i.id);
  if (linked(i.id) || !open(i) || i.unitId || !i.report.landmark) return [];
  return cases().filter((j) => j.id !== i.id && j.report.hazard === i.report.hazard && j.report.landmark === i.report.landmark && open(j) && !j.unitId && !data.links.some((l) => l.parent === j.id) && !declined.has([i.id, j.id].sort().join()));
}
function queue() {
  const words = term.trim().toLowerCase();
  return cases().filter(scopes[scope][1]).filter((i) => !ring || rings[ring][3](i)).filter((i) => !level || i.report.priority === level).filter((i) => !via || cameBy(i).includes(via))
    .filter((i) => !words || [title(i), i.report.details, ...cameBy(i).map((k) => sources[k].label), priorities[i.report.priority].label, ...allRuns(i).map((job) => data.units.find((u) => u.id === job.unitId)?.name)].join(" ").toLowerCase().includes(words)).sort(byNeed);
}

// ---------- Pieces that several pages share ----------
const priorityIcon = (level, size) => level === "safe" ? ping(level, size) :
  h("span", { class:"ping severity " + level }, clay(level, size));
const tag = (i) => open(i) ? h("span", { class: "tag " + i.report.priority }, clay(i.report.priority, 17), priorities[i.report.priority].label) : h("span", { class: "tag safe" }, icon("check", 15), "Safe");
const waiting = (i) => i.outstanding === null ? "Number not known" : open(i) ? i.outstanding + " waiting" : i.rescued + " safe";
function state(i) {
  if (!point(i)) return ["nopin", "No location"];
  if (isLost(i)) return ["warning", "Lost contact"];
  if (i.accessBlocked) return ["cone", "Road blocked"];
  if (open(i) && i.runs && unseated(i)) return ["people", unseated(i) + (unseated(i) === 1 ? " needs a crew" : " need a crew")];
  if (there(i)) return ["people", "Crew is there"];
  return [open(i) ? (i.unitId ? kit[kindOf(i).crew].icon : i.status === "delivered" ? "ask" : "people") : "check", progress[i.status]];
}
/** What makes an offline SOS different: it can be old when it arrives, and other phones may have carried it. */
const journey = (i) => i.sos && ["Written at " + clock(i.sos.writtenAt), i.sos.ways.map((w) => ({ bluetooth: "by Bluetooth", internet: "through a phone with internet", sms: "by SMS" })[w]).join(" and "), i.sos.hops ? "passed on by " + i.sos.hops + (i.sos.hops === 1 ? " phone" : " phones") : null].filter(Boolean).join(" · ");
/** When the person called for help. For an offline SOS that is before it arrived. */
const since = (i) => i.sos && i.sos.writtenAt < i.receivedAt ? i.sos.writtenAt : i.receivedAt;
/** How a report came in, as an icon and a word. */
const origin = (i) => { const all = cameBy(i); return h("span", { class: "via", title: "Received " + all.map((k) => sources[k].by).join(" and ") }, all.map((k) => icon(sources[k].icon, 16)), sources[all[0]].label + (all.length > 1 ? " +" + (all.length - 1) : "")); };
const kindTag = (i) => h("span", { class: "kind-tag", style: { "--ink": signs[keyOf(i)].hue } }, hazardSign(keyOf(i), 15), signs[keyOf(i)].name);
const fleetIcon = () => kit[pehara.crew]?.icon ?? "truck";
/** A report in a list. On the dashboard the cards stand side by side, so the source and the state get a line of their own. */
function card(i, tall) {
  const [sign, words] = state(i), now = h("span", { class: "now" + (sign === "warning" || sign === "cone" || sign === "nopin" ? " odd" : "") }, icon(sign, 16), words), crowd = h("span", {}, icon("people", 16), waiting(i));
  const grade = known4(i).grade;
  const illustration = !grade && !point(i) ? missingLocation() : gauge(keyOf(i), grade);
  return h("button", { type: "button", class: "card" + (tall ? " tall" : ""), "data-id": i.id, onclick: () => inspect(i.id) }, illustration,
    h("span", { class: "about" }, h("span", { class: "line" }, tag(i), !tall && origin(i), ago(since(i))), h("strong", {}, caller(i) ?? place(i)), caller(i) && h("span", { class: "line quiet" }, icon("pin", 15), place(i)), h("span", { class: "line quiet" }, shield === "all" && kindTag(i), crowd, !tall && now, isMadeUp(i) && h("span", { class: "made" }, "Test"))),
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
  };
  const status = (key) => {
    const [, , hint, has] = rings[key];
    const n = list.filter(has).length;
    const mark = key === "unlocated" ? icon("nopin",20) : s("svg", {width:20, height:20, viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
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

const parentOf = (i) => data.links.find((l) => l.witness === i.id)?.parent;
/** The newest messages, also those that were joined to an older report. Without them a new call could go unnoticed. */
const RECENT = 10, latestAt = (i) => i.events.findLast((e) => e.actor === "resident")?.at ?? i.receivedAt;
function recent() {
  const words = term.trim().toLowerCase();
  return here().filter((i) => scopes[scope][1](data.incidents.find((j) => j.id === parentOf(i)) ?? i)).filter((i) => !via || i.report.channel === via)
    .filter((i) => !words || [place(i), i.report.details, sources[i.report.channel].label].join(" ").toLowerCase().includes(words)).sort((a, b) => latestAt(b).localeCompare(latestAt(a))).slice(0, RECENT);
}
/** One message in a list. `newest` shows what came last and says what became of it. */
function note(i, newest) {
  const { icon: sign, label: name } = sources[i.report.channel], parent = parentOf(i), added = newest && i.events.some((e) => e.action === "update");
  return h("button", { type: "button", class: "note" + (i.status === "delivered" && !parent ? " fresh" : ""), "data-id": i.id, onclick: () => inspect(parent ?? i.id) }, h("i", {}, icon(sign, 19)),
    h("span", {}, h("span", { class: "line" }, h("strong", {}, title(i)), ago(newest ? latestAt(i) : i.receivedAt)), h("q", {}, added ? i.report.details.split("\n").at(-1) : i.report.details), translated(i),
      h("span", { class: "line quiet" }, h("span", {}, i.post?.private ? "Direct message" : name), parent ? h("span", {}, icon("merge", 15), newest ? "Merged with an earlier report" : "Joined")
        : twins(i).length ? h("span", { class: "ask" }, icon("merge", 15), "Same people?") : added ? h("span", {}, icon("update", 15), "Added to this report") : null)));
}

function tiles(go, latest) {
  const list = cases().filter(open);
  return h("div", { class: "tiles", role: "group", "aria-label": "Open reports by priority" }, levels.map((key) =>
    h("button", { type: "button", class: "tile " + key, "data-k": "tile-" + key, "aria-pressed": String(level === key), onclick: () => go(key) }, priorityIcon(key, 24), h("span", {}, h("strong", {}, String(list.filter((i) => i.report.priority === key).length)), h("em", {}, priorities[key].label)))),
    latest && h("button", { type: "button", class: "tile recent", "data-k": "tile-recent", title: "The latest " + RECENT + " messages, newest first", "aria-pressed": String(level === "recent"), onclick: () => go("recent") }, h("span", { class: "ping severity" }, clay("activity", 24)), h("span", {}, h("strong", {}, String(latest)), h("em", {}, "Recent"))));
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
const day = (at) => new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
/** A finished test. Its reports are a record: they are not on the map and nobody in them is waiting. */
function pastTest(t) {
  const key = keyFor(t.hazard);
  return h("details", { class: "past" }, h("summary", { style: { "--ink": signs[key].hue } }, hazardSign(key, 20), h("span", {}, h("strong", {}, signs[key].name + " test"),
    h("small", {}, [day(t.endedAt) + ", " + clock(t.endedAt), t.reports + (t.reports === 1 ? " report" : " reports"), people(t.people), t.rescued + " safe"].join(" · "))), icon("down", 15)),
    h("ul", {}, t.items.map((i) => h("li", {}, h("span", {}, i.place ?? "Location not given"), h("small", {}, (i.people === null ? "Number not known" : people(i.people)) + " · " + (i.status === "rescued" ? "Safe" : i.rescued ? i.rescued + " safe" : priorities[i.priority].label))))));
}
const event = ({ i, e, what: [text, sign] }) => h("button", { type: "button", class: "event", "data-id": i.id + e.revision + e.at, onclick: () => inspect(i.id) }, h("i", {}, icon(sign, 18)), h("span", {}, h("strong", {}, text), h("small", {}, place(i))), ago(e.at));

/** The English of a message in another language, once our model has read it. */
const translated = (i) => { const r = reads.of(i.id); return r && !/^english$/i.test(r.language) ? h("small", { class: "english" }, r.english) : null; };

/** The state of the city in a sentence or two. */
function summary(active) {
  const all = crews(), free = all.filter((u) => !task(u) && !u.paused && !u.onLoan).length, ready = free + " of " + all.length + " crews free";
  if (!active.length) return "No open reports in " + city.name + ". " + ready + ".";
  const oldest = active.filter((i) => !i.unitId).map((i) => i.receivedAt).sort()[0], families = kin.behind();
  return active.length + (active.length === 1 ? " open report" : " open reports") + (families ? ", about " + families + " families" : "") + ". " + ready + "." + (oldest ? " The longest wait without a crew is " + waited(minutes(oldest)) + "." : "");
}
const waited = (m) => m < 1 ? "under a minute" : m < 60 ? m + " min" : m < 1440 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : Math.floor(m / 1440) + " d";

// ---------- Pages ----------
const pages = {
  dashboard() {
    return incidentQueue({ rows:rankedQueue, filters, refresh:render, place, caller, came: (i) => sources[cameBy(i)[0]].label, status:i=>state(i)[1], open:inspect,
      ago, waiting, preview:highlightRow, offline:()=>offline, monitor:()=>navigate("monitoring") });
  },
  monitoring() {
    return { node:h("div"), update() {} };
  },
  analysis() {
    const flow = crowdBar(), urgent = h("section"), came = h("section"), ages = ageChart(), now = live(), course = story(), gist = h("p", { class: "gist" }),
      checks = h("section", { class:"checks" }), latest = lister("events"), feeds = monitor.readings(), ahead = outlookSection();
    flow.node.querySelector(".hero").after(gist);
    const node = h("div", {class:"page dash analysis-page"},
      flow.node, course.node, h("div", {class:"analysis-grid"}, urgent, came, ages.node),
      board.node, now.node, h("div", { class:"row-of two" }, checks, h("section", {},
        h("div", {class:"title"}, h("h2", {}, "Latest activity"), button("link", null, "All activity", ()=>navigate("activity"))), latest.node)),
      ahead.node, feeds.node);
    void board.look();
    return { node, live: now.update, tick: () => ages.update(cases().filter(open)), update() {
      feeds.update();
      ahead.update(monitor.feeds, city.name);
      const active = cases().filter(open);
      ages.update(active);
      const news = events().slice(0,4);
      flow.update(cases(), open, fleetIcon());
      node.classList.toggle("calm-day", !active.length);
      gist.textContent = summary(active);
      course.update(cases());
      mount(urgent, "u" + sign() + kin.key(), () => [h("h2", {}, active.length + (active.length === 1 ? " open report" : " open reports"), kin.behind() && h("small", {}, "about " + kin.behind() + " families")), tiles((key) => show({ level: key }))]);
      mount(came, "o" + sign(), () => [h("h2", {}, "How they reached us"), origins((key) => show({ via: key }), active)]);
      mount(checks, "c" + sign(), reportChecks);
      latest.fill(news.map((x) => [x.i.id, x.e.revision, x.e.at]), (_, n) => event(news[n]), () => nothing(pehara.tale.at(-1), "Nothing has happened yet."));
    } };
  },
  emergencies() {
    const top = h("div", { class: "stack" }), list = lister("cards"), latest = lister("notes"), next_ = h("div"), more = h("div", { class: "more" });
    return { node: h("div", { class: "page" }, top, next_, list.node, latest.node, more), update() {
      const newest = level === "recent", rows = newest ? recent() : queue(), fresh = Math.min(RECENT, here().filter((i) => open(data.incidents.find((j) => j.id === parentOf(i)) ?? i)).length);
      list.node.hidden = newest;
      next_.hidden = newest || !!ring || scope === "closed";
      if (!next_.hidden) mount(next_, ...adviceBox());
      latest.node.hidden = !newest;
      mount(top, sign() + JSON.stringify([scope, level, ring, via, term, fresh, reads.key(), kin.key()]), () => [
        h("div", { class: "title" }, h("h1", {}, "Emergencies"), ring ? h("button", { type: "button", class: "filter", "data-k": "ring", "aria-label": "Stop filtering by " + rings[ring][0], onclick: () => { ring = ""; scope = "open"; render(); } }, icon(rings[ring][1], 15), rings[ring][0], icon("close", 14)) : reads.badge()),
        h("label", { class: "find" }, icon("search", 19), h("input", { id: "find", type: "search", "data-k": "find", value: term, placeholder: "Search place, message or crew", "aria-label": "Search reports", oninput: (e) => { term = e.target.value; render(); } })),
        kin.strip(),
        !ring && h("div", { class: "scopes", role: "group", "aria-label": "Which reports" }, Object.entries(scopes).map(([key, [name, has]]) => h("button", { type: "button", "data-k": "scope-" + key, "aria-pressed": String(scope === key), onclick: () => { scope = key; render(); } }, name, h("b", {}, String(cases().filter(has).length))))),
        tiles((key) => { level = level === key ? "" : key; render(); }, String(fresh)),
        origins((key) => { via = via === key ? "" : key; render(); }, cases().filter(scopes[scope][1]), via)]);
      if (newest) latest.fill(rows.map((i) => [...stamp(i), latestAt(i), linked(i.id), twins(i).length]), (_, n) => note(rows[n], true), () => nothing(pehara.tale.at(-1), "No message matches."));
      else list.fill(rows.map(stamp), (_, n) => card(rows[n]), () => nothing(pehara.tale.at(-1), term || level || ring || via ? "No report matches." : "Nobody is waiting for help.",
        (term || level || ring || via || scope !== "open") && button("soft", null, "Show open reports", () => show({}))));
      const next = arrivals().length > 0;
      mount(more, JSON.stringify([next, data.incidents.length > 0]), () => [next && button("link", "add", "Let the next report come in", () => void another()),
        !team && data.incidents.length > 0 && button("link", null, "Clear all reports", clearReports)]);
    } };
  },
  messages() {
    const top = h("div", { class: "stack" }), list = lister("notes");
    return { node: h("div", { class: "page" }, top, list.node), update() {
      const all = here().sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)), rows = all.filter((i) => !via || i.report.channel === via), n = (key) => all.filter((i) => i.report.channel === key).length;
      mount(top, JSON.stringify([via, shield, all.map((i) => i.report.channel), reads.key(), talk.key()]), () => [h("div", { class: "title" }, h("h1", {}, "Messages"), reads.badge()), talk.lines(), talk.waiting(), h("div", { class: "origins", role: "group", "aria-label": "Messages by how they came in" }, Object.entries(sources).map(([key, { label, icon: sign, by }]) =>
        h("button", { type: "button", class: "origin" + (n(key) ? "" : " empty"), title: "Received " + by, "data-k": "via-" + key, "aria-pressed": String(via === key), onclick: () => { via = via === key ? "" : key; render(); } }, h("i", {}, icon(sign, 21)), h("strong", {}, String(n(key))), h("span", {}, label))))]);
      list.fill(rows.map((i) => [i.id, i.status === "delivered", linked(i.id), twins(i).length, reads.of(i.id)?.english]), (_, n) => note(rows[n]), () => nothing(pehara.tale.at(-1), "No messages yet."));
    } };
  },
  fleet() {
    const list = lister("rows");
    return { node: h("div", { class: "page" }, h("div", { class: "title" }, h("h1", {}, "Fleet")), list.node), update() {
      const rows = crews();
      list.fill(rows.map((u) => [u.id, u.paused, u.onLoan, task(u) && stamp(task(u))]), (_, n) => {
        const u = rows[n], job = task(u), text = job ? (isLost(job) ? "Lost contact" : progress[job.status]) : u.onLoan ? "On transfer" : u.paused ? "Paused" : "Ready";
        return h("button", { type: "button", class: "row", "data-id": u.id, onclick: () => job ? inspect(job.id) : map?.focus(u.point, 16) }, picture(kit[u.equipment].model),
          h("span", { class: "about" }, h("strong", {}, short(u)), h("small", {}, job ? "To " + place(job) : kit[u.equipment].label + ", " + u.capacity + " places")), h("span", { class: "tag " + (job ? "busy" : u.paused ? "standard" : "safe") }, text));
      }, () => nothing(kit[pehara.crew]?.model ?? "truck", "No crews in this city yet."));
    } };
  },
  relief() {
    const list = lister("rows");
    return { node: h("div", { class: "page" }, h("div", { class: "title" }, h("h1", {}, "Relief")), list.node), update() {
      const rows = allPlaces().sort((a, b) => !b.capacity - !a.capacity || 0);
      list.fill(rows.map((p) => [p.id, p.taken]), (_, n) => {
        const p = rows[n], full = p.capacity ? p.taken / p.capacity : 0;
        return h("button", { type: "button", class: "row", "data-id": p.id, onclick: () => visit(p) }, picture(placeModel(p.kind)),
          h("span", { class: "about" }, h("strong", {}, p.name), p.capacity ? h("span", { class: "fill" + (full > 0.85 ? " tight" : ""), style: { "--full": full } }, h("i"), h("small", {}, p.capacity - p.taken + " of " + p.capacity + " places free")) : h("small", {}, { station: "Crews start here", hospital: "Hospital" }[p.kind] ?? "Open ground")));
      }, () => nothing("shelter", "No relief points in this city yet."));
    } };
  },
  activity() {
    const list = lister("events"), past = h("section", { class: "stack past-tests" });
    return { node: h("div", { class: "page" }, h("div", { class: "title" }, h("h1", {}, "Activity")), list.node, past), update() {
      const tests = data.tests.filter((t) => t.region === city.id && (shield === "all" || t.hazard === pehara.hazard));
      past.hidden = !tests.length;
      mount(past, JSON.stringify(tests.map((t) => t.id)), () => [h("h2", {}, "Past tests"), ...tests.map(pastTest)]);
      const rows = events().slice(0, 80);
      list.fill(rows.map((x) => [x.i.id, x.e.revision, x.e.at]), (_, n) => event(rows[n]), () => nothing(pehara.tale.at(-1), "Nothing has happened yet."));
    } };
  },
};
const sign = () => JSON.stringify([city.id, shield, cases().map((i) => [i.status, !!point(i), i.report.priority, i.unitId, cameBy(i)])]);
/** The tests on screen that are past their limit and still have made-up reports to send. */
const arrivals = () => inView().filter((k) => testing(k) && sceneOf(k).reports.some((r) => !inCity.some((i) => i.report.clientReportId === r.report.clientReportId)));
function happened(i, e, n) {
  if (i.sos?.voice?.at === e.at) return ["Voice message received", "microphone"];
  if (i.sos?.who?.at === e.at) return ["Name received: " + (caller(i) ?? "about the caller"), "people"];
  if (e.actor === "resident" && n > 0) return [e.at === i.resident?.remindedAt ? "Resident still needs help" : "Resident updated the report", "update"];
  if (!n && i.resident?.recording) return ["Voice recording received", "microphone"];
  if (!n && i.resident?.spoken) return ["Voice report received", "microphone"];
  if (data.links.some((l) => l.at === e.at && (l.parent === i.id || l.witness === i.id))) return ["Two reports joined", "merge"];
  if (e.status === "delivered" && i.sos) return ["SOS received " + ({ bluetooth: "by Bluetooth", internet: "over the internet", sms: "by SMS" })[i.sos.ways[0]], sources.relay.icon];
  if (e.status === "delivered") return ["Received " + sources[i.report.channel].by, sources[i.report.channel].icon];
  if (e.status === "acknowledged") return ["Report reviewed", "check"];
  if (e.status === "assigned") return ["Crew sent", "send"];
  if (e.status === "accepted") return ["Crew accepted", kit[kindOf(i).crew].icon];
  if (e.accessBlocked) return ["Road blocked", "cone"];
  const more = e.rescued - (i.events[n - 1]?.rescued ?? 0);
  return more > 0 ? [people(more) + " safe", "people"] : i.events[n - 1]?.status === "accepted" ? ["Crew set off", kit[kindOf(i).crew].icon] : null;
}

// ---------- One report ----------
const steps = [["Received", null], ["Reviewed", "eye"], ["Crew", null], ["Safe", "house"]];
const reached = { delivered: 1, acknowledged: 2, assigned: 2, accepted: 3, in_progress: 3, rescued: 4 };
function heading(i, back, text) {
  return [button("back", "prev", text, back), h("div", { class: "lead" }, priorityIcon(open(i) ? i.report.priority : "safe", 40), h("div", {}, h("h1", { tabindex: "-1" }, caller(i) ?? place(i)), caller(i) && h("p", { class: "caller-place" }, icon("pin", 16), place(i)),
    h("div", { class: "tags" }, tag(i), shield === "all" && kindTag(i), origin(i), isMadeUp(i) && h("span", { class: "mini" }, "Test"), i.verifiedPoint ? h("span", { class: "mini sure" }, icon("pin", 15), "Place confirmed") : point(i) ? h("span", { class: "mini" }, icon("pin", 15), "Place not confirmed") : i.report.landmark && h("span", { class: "mini" }, icon("nopin", 15), "No location"))))];
}
function crowd(i) {
  const total = i.report.people;
  if (total === null) return h("div", { class: "crowd" }, h("strong", {}, i.rescued ? people(i.rescued) + " safe" : "Number of people not known"));
  return h("div", { class: "crowd" }, total <= 14 && h("div", { class: "heads", "aria-hidden": "true" }, Array.from({ length: total }, (_, n) => h("i", { class: n < i.rescued ? (n >= safeBefore ? "safe new" : "safe") : "", style: { "--n": Math.max(0, n - safeBefore) } }, head()))),
    h("strong", {}, i.outstanding === 0 ? "All " + total + " safe" : i.rescued ? i.rescued + " safe, " + i.outstanding + " waiting" : people(total) + " waiting"));
}
const head = () => s("svg", { viewBox: "0 0 24 34", fill: "currentColor" }, s("circle", { cx: 12, cy: 7, r: 5.6 }), s("path", { d: "M2.5 32V24a9.5 9.500 0 0 1 19 0v8a1.500 1.500 0 0 1-1.500 1.500H4A1.500 1.500 0 0 1 2.500 32Z" }));
/** One message, headed by the way it came in. */
const quote = (i) => h("div", { class: "quote" }, h("i", {}, icon(i.resident?.recording || i.resident?.spoken ? "microphone" : sources[i.report.channel].icon, 21)),
  h("div", {}, h("span", { class: "line" }, h("strong", {}, i.sos ? sources[i.report.channel].label + (i.sos.voice ? " with voice" : "") : i.resident?.recording || i.resident?.spoken ? "Voice report" : sources[i.report.channel].label), h("time", {}, clock(i.receivedAt))),
    h("q", {}, talk.first(i.id) ?? i.report.details),
    data.processing?.[i.id]?.status==="manual" && h("small", {}, "Original saved · Manual review"),
    !reads.of(i.id) && talk.english(i.id) && h("p", { class: "meaning" }, talk.english(i.id)),
    i.sos && h("small", {}, journey(i)),
    i.resident?.phone && i.id !== selected && h("small", {}, "Phone · " + spaced(i.resident.phone)),
    i.post?.author && h("small", {}, i.post.url ? h("a", { href: i.post.url, target: "_blank", rel: "noopener noreferrer" }, "Open the post by @" + i.post.author + " on " + i.post.network) : (i.post.private ? "Direct message from @" : "Test post by @") + i.post.author),
    i.sos?.voice && h("small", {}, "Voice message · " + clock(i.sos.voice.at) + (i.sos.voice.way === "bluetooth" ? " · by Bluetooth" : " · by internet")),
    i.resident?.recording && button(i.sos ? "soft" : "link", "play", i.sos ? "Listen to the voice message" : "Listen to recording", async (event) => {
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
const spaced = (n) => n.replace(/^\+91[ -]?(\d{5})[ -]?(\d{5})$/, "+91 $1 $2");
/** The number of whoever reported it, so that the officer can call back and check. */
function reach(i) {
  const all = [i, ...witnesses(i)].filter((x) => x.resident?.phone), numbers = [...new Map(all.map((x) => [x.resident.phone, x])).values()];
  return numbers.map((x) => h("div", { class: "reach" }, h("i", {}, icon("call", 20)),
    h("span", {}, h("strong", {}, spaced(x.resident.phone)), h("small", {}, { sms: "Sent the text", telegram: "Given on Telegram", voice: "Called from this number", relay: "Sent the SOS" }[x.report.channel] ?? "Given with the report")),
    h("button", { type: "button", class: "link", "data-k": "copy-" + x.id, onclick: () => navigator.clipboard.writeText(x.resident.phone).then(() => say("Number copied."), () => say("Could not copy the number.", true)) }, "Copy"),
    h("a", { class: "ring", "data-k": "ring-" + x.id, href: "tel:" + x.resident.phone.replace(/[^+\d]/g, "") }, "Call back")));
}
function match(a, b) {
  const [parent, witness] = !point(a) && point(b) ? [b, a] : a.receivedAt <= b.receivedAt ? [a, b] : [b, a]; // Keep the report that has a location.
  return h("div", { class: "match" }, h("strong", {}, icon("merge", 18), "Are these the same people?"), quote(a.id === b.id ? a : b),
    h("p", {}, a.report.people === b.report.people ? "Same place, and both say " + (a.report.people ?? "no number") + "." : "Same place, but " + (a.report.people ?? "?") + " and " + (b.report.people ?? "?") + " people."),
    h("div", { class: "pair" }, button("go", null, "Yes, join them", async () => { if (await act(() => request("command/link", { parent: parent.id, witness: witness.id, revision: parent.revision, otherRevision: witness.revision }), "Joined. They are counted once.")) inspect(parent.id); }),
      button("soft", null, "No", () => { declined.add([a.id, b.id].sort().join()); sessionStorage.peharaDeclined = JSON.stringify([...declined]); render(); })));
}
const supports = { strong: "Strong", moderate: "Moderate", weak: "Weak, verify first" };
/** How well a report is supported. It stands beside the danger and never changes it. */
function support(i) {
  const e = advice?.evidence?.[i.id];
  if (!e) return null;
  return h("details", { class: "past support " + e.tier }, h("summary", {}, h("i"), "How well supported", h("strong", {}, supports[e.tier] + " · " + e.score + " of 100"), icon("down", 15)),
    h("ul", {}, e.factors.map((f) => h("li", { class: f.points ? "" : "none" }, f.label, h("b", {}, f.points + " of " + f.max)))),
    e.sources > 1 && h("p", {}, e.sources + " separate people reported it."), e.notes.map((n) => h("p", {}, n)),
    h("small", {}, "Points for evidence, not a probability. The danger is shown separately."));
}
/** What makes it urgent, point by point: also how many people, and how close it is to ground that is known to be dangerous. */
function urgency(i) {
  const u = advice?.evidence?.[i.id]?.urgency;
  if (!u) return null;
  return h("details", { class: "past support " + (u.score >= 70 ? "weak" : u.score >= 45 ? "moderate" : "calm") }, h("summary", {}, h("i"), "How urgent", h("strong", {}, u.score + " of 100"), icon("down", 15)),
    h("ul", {}, u.factors.map((f) => h("li", { class: f.points ? "" : "none" }, f.label, h("b", {}, f.points + " of " + f.max)))),
    u.near && h("p", {}, u.near), h("small", {}, "Life in danger always goes first. Within each level the higher score goes first."));
}
function casePage(id) {
  const node = h("div", { class: "page case" }), body = h("div", { class: "stack" }), foot = h("div", { class: "foot" });
  node.append(body, foot);
  return { node, update() {
    const i = chosen(), jobs = allRuns(i).map((job) => ({ job, u: data.units.find((x) => x.id === job.unitId) })).filter((x) => x.u), pair = twins(i)[0], { grade, facts: more } = known4(i);
    const moving = (job) => open(job) && !there(job) && !!trip.get(job.key), key = JSON.stringify([stamp(i), twins(i).map((x) => x.id), kin.late(i) ? 1 : 0, witnesses(i).length, jobs.map(({ job, u }) => [u.name, state(job), moving(job)]), data.processing?.[i.id], reads.key(i.id), [i, ...witnesses(i)].map((x) => talk.key(x.id)), advice?.evidence?.[i.id]]);
    mount(body, key, () => [heading(i, back, tabs[tab][0]), crowd(i),
      reach(i),
      point(i) && map && shell.ruler(point(i)),
      h("ol", { class: "track" }, steps.map(([name, sign], n) => h("li", { class: n < reached[i.status] ? "done" : n === reached[i.status] ? "now" : "" }, h("i", {}, icon(n < reached[i.status] ? "check" : n ? sign ?? kit[kindOf(i).crew].icon : sources[i.report.channel].icon, 16)), name))),
      jobs.map(({ job, u }) => h("div", { class: "row still" }, picture(kit[u.equipment].model), h("span", { class: "about" }, h("strong", {}, short(u)), h("small", {}, i.runs ? "Takes " + people(job.report.people) : job.status === "assigned" ? "Waiting for their answer" : !open(job) ? "Back at base" : there(job) ? "Bringing people out" : job.lastPosition ? "Position updated live" : "Getting ready")), moving(job) ? button("soft follow", "follow", "Follow", () => rideWith(u, job)) : h("span", { class: "tag " + (open(job) ? "busy" : "safe") }, open(job) ? state({ ...job, runs: undefined })[1] : job.rescued + " safe"))),
      i.sos?.who?.needs.length > 0 && h("div", { class: "caller" }, h("i", {}, icon("care", 22)), h("span", {}, h("strong", {}, i.sos.who.needs.map((n) => needs[n]).join(", ")), h("small", {}, (i.sos.who.name ?? "The caller") + " wrote this in the app"))),
      i.sos?.safe && open(i) && h("strong", {}, "They say they are safe now. Check before you close it."),
      i.sos?.again && open(i) && h("div", { class: "alarm-note" }, icon("alarm", 20), h("span", {}, h("strong", {}, "Still there after the rescue"), h("small", {}, "This phone's people were marked as safe. Somebody may have been left behind.")), button("link", null, "Earlier case", () => inspect(i.sos.again))),
      i.sos && !open(i) && h("div", { class: "alarm-note " + (i.sos.safe ? "fine" : "wait") }, icon(i.sos.safe ? "check" : "ask", 20), h("span", {}, h("strong", {}, i.sos.safe ? "They confirmed that they are safe" : "Not confirmed by them yet"), !i.sos.safe && h("small", {}, "Their phone asks: are all of you safe?"))),
      open(i) && kin.late(i),
      kin.ask(i) ?? (pair && match(i, pair)),
      i.resident?.remindedAt && h("strong", {}, "Still unresolved · reminder at " + clock(i.resident.remindedAt)),
      h("div", { class: "scenecard" }, gauge(keyOf(i), grade), h("dl", {}, [[kindOf(i).map.key, grade ? kindOf(i).map.steps[grade - 1] : "Not known"], ...more].map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]))),
      h("section", { class: "stack" }, h("h2", {}, "How it reached us", witnesses(i).length ? h("small", {}, witnesses(i).length + 1 + " reports, counted once") : null), [i, ...witnesses(i)].map((x) => [quote(x), talk.card(x.id)]), reads.card(i)),
      urgency(i),
      support(i),
      h("details", { class: "past" }, h("summary", {}, "History", icon("down", 15)), h("ul", {}, i.events.map((e, n) => [happened(i, e, n), e]).filter(([x]) => x).reverse().map(([[text], e]) => h("li", {}, text, ago(e.at)))))]);
    safeBefore = i.rescued;
    mount(foot, key, () => [i.status === "delivered" ? button("go wide", "check", "Review and choose a crew", async () => { if (await act(() => api.update(i, { action: "acknowledge" }))) plan(); })
      : i.status === "acknowledged" ? button("go wide", kit[kindOf(i).crew].icon, "Choose a crew", () => plan())
      : unseated(i) ? button("go wide", kit[kindOf(i).crew].icon, "Send another crew for " + people(unseated(i)), () => plan()) : null]);
    foot.hidden = !foot.firstChild;
  } };
}
// Reuse the existing dialog and crew chooser. No dispatch happens on review,
// rejection or change of selection. Only the final officer action can book a unit.
function reviewCrew(item, unit) {
  const box = $("modal");
  const flags = { mobility:"Mobility assistance", rising:"Conditions worsening", blocked:"Access blocked" };
  const checks = Object.keys(flags).map(k => h("input", {type:"checkbox", checked:item.flags?.[k]}));
  const write = (action, fields) => {
    box.close();
    void act(() => request("command/reports/"+item.id+"/"+action, {...reviewFields(item),...fields}),
      action === "reject" ? "Crew rejected. Review the remaining choices." : "Assessment saved.");
  };
  const canReject = (item.together.length ? item.team : item.choices).some(u => u.id === unit?.id);
  const form = h("form", {method:"dialog"},
    h("h2", {id:"ask"}, "Rescue review"),
    h("p", {}, breakdown(item)), h("p", {}, explanation(item)),
    h("p", {}, "Mark only confirmed factors. Map distances are straight lines. Verify the access route separately."),
    Object.entries(flags).map(([,label],index) => h("label",{},checks[index]," ",label)),
    canReject && button("soft",null,"Reject "+short(unit),() => write("reject",{unit:unit.id})),
    h("div", {class:"pair"}, button("soft",null,"Back",() => box.close()),
      button("go",null,"Save assessment",() => write("assessment",
        Object.fromEntries(Object.keys(flags).map((key,index)=>[key,checks[index].checked]))))));
  box.replaceChildren(form);
  box.showModal();
}
function sendPage() {
  const node = h("div", { class: "page case" }), body = h("div", { class: "stack" }), foot = h("div", { class: "foot" });
  node.append(body, foot);
  return { node, update() {
    const i = chosen(), item = ranked.get(i.id)?.item, more = i.status !== "acknowledged", waits = i.outstanding === null ? null : unseated(i);
    if (item && item.reviewId !== sending.reviewId) {
      if (sending.picking) aim(false);
      const first = sending.reviewId == null, asked = sending.units;
      sending = { ...reconcile(sending, item, point(i) ?? null), units: first ? asked : [] };
      if (sending.changed) say("Options changed. Select the crews and confirm access again.", true);
    }
    const at = sending.point, order_ = new Map((item?.choices ?? []).map((u, n) => [u.id, n])), allowed = item && new Set(item.team.map((u) => u.id));
    const list = crews().filter((u) => u.equipment === kindOf(i).crew).map((u) => {
      const no = u.onLoan ? "On transfer" : unfit(i.report, null, u, !!task(u)) || (item?.rejected.includes(u.id) ? "Rejected" : item && !allowed.has(u.id) ? "Unavailable" : "");
      return { u, no, far: at ? kmBetween(u.point, at) : 0 };
    }).sort((a, b) => !!a.no - !!b.no || (order_.get(a.u.id) ?? Infinity) - (order_.get(b.u.id) ?? Infinity) || a.far - b.far);
    const able = list.filter((x) => !x.no), best = able[0]?.u;
    // One crew that can take everybody comes first. For a bigger group the desk offers the fewest that can. The officer can change them.
    const offer = () => item?.choices.length ? [item.choices[0].id] : pickCrews(able.map(({ u, far }) => ({ id: u.id, capacity: u.capacity, km: far })), waits).map((c) => c.id);
    sending.units = at ? (sending.units ?? offer()).filter((id) => able.some((x) => x.u.id === id)) : null;
    const going = (sending.units ?? []).map((id) => data.units.find((u) => u.id === id)), places = going.reduce((n, u) => n + u.capacity, 0), short_ = waits === null || !going.length ? 0 : Math.max(0, waits - places), names = listed(going.map(short));
    const pick = (id) => { const now = sending.units ?? []; if (item) sending.sure = false; sending.units = now.includes(id) ? now.filter((x) => x !== id) : waits === null ? [id] : [...now, id]; render(); };
    const key = JSON.stringify([stamp(i), sending, item?.score, item?.reason, list.map((x) => [x.u.id, x.no, x.far])]);
    mount(body, key, () => [heading(i, () => { aim(false); sending = null; render(); }, "Back"),
      !more && h("section", { class: "stack tight" }, h("h2", {}, h("b", { class: sending.sure ? "ok" : "" }, sending.sure ? icon("check", 14) : "1"), at ? "Is the pin on the right place?" : "Where is it?"),
        h("div", { class: "pair" }, at && button(sending.sure ? "soft chosen" : "soft", "check", sending.sure ? "Confirmed" : item ? "Confirm pin and access" : "Yes, it is", () => { sending.sure = !sending.sure; render(); }, { "data-k": "sure", "aria-pressed": String(sending.sure) }), button("soft", "center", at ? "Move the pin" : "Set it on the map", () => aim(true), { "data-k": "move" }))),
      h("section", { class: "stack tight" }, h("h2", {}, !more && h("b", { class: sending.sure && going.length ? "ok" : "" }, sending.sure && going.length ? icon("check", 14) : "2"),
        item ? button("link", null, ["Who goes?", icon("down", 15)], () => reviewCrew(item, going.length === 1 ? going[0] : null),
          { "aria-haspopup": "dialog", "aria-label": "Who goes? Review score, access and crew choice" }) : "Who goes?", waits !== null && going.length ? h("small", {}, places + " places for " + people(waits)) : null),
        list.map(({ u, no, far }) => { const on = going.includes(u); return h("button", { type: "button", class: "row pick", disabled: !!no, "data-k": u.id, "aria-pressed": String(on), onclick: () => pick(u.id) }, picture(kit[u.equipment].model),
          h("span", { class: "about" }, h("strong", {}, short(u)), h("small", {}, no || u.capacity + " places")), on ? h("span", { class: "tag safe" }, icon("check", 14), "Going") : at && !no && u === best && h("span", { class: "tag", title: item && explanation(item) }, order_.size ? "Suggested" : "Nearest"), at && h("span", { class: "far", title: "Straight line" }, far.toFixed(1) + " km")); }))]);
    const missing = item && !able.length ? item.reason || "No available crew." : !at ? "Set the place on the map first." : !able.length ? (list.length ? "Every crew is busy or paused." : "This city has no crew for this kind of report.")
      : !going.length ? "Choose at least one crew." : !more && !sending.sure ? "Confirm the place" + (item ? " and access" : "") + " first." : "";
    mount(foot, key, () => [button("go wide", "send", going.length ? "Send " + names : "Send a crew", async () => {
      if (!sending || sending.reviewId !== item?.reviewId || (!more && !sending.sure)) return;
      const { point: verifiedPoint, units } = sending;
      if (!(await act(() => order(i, units, verifiedPoint, item), names + (going.length > 1 ? " have" : " has") + " been asked."))) return;
      sending = null; aim(false); render(); map?.fit([...going.map((u) => u.point), verifiedPoint]);
    }, { disabled: !!missing }), (missing || short_) && h("small", {}, missing || people(short_) + " will still wait. Choose another crew if one is free.")]);
  } };
}
/** Asks one or more crews to go. The server works out how many people each one takes. */
async function order(i, units, verifiedPoint, item) {
  let now = i;
  if (now.status === "delivered") now = await api.update(now, { action: "acknowledge" });
  if (now.status !== "acknowledged") return api.update(now, { action: "reinforce", units });
  const places = units.reduce((n, id) => n + data.units.find((u) => u.id === id).capacity, 0), [unitId, ...more] = units;
  return api.update(now, { action: "dispatch", unitId, verifiedPoint, ...(item ? { review: { id: item.reviewId, accessConfirmed: true } } : {}), ...(more.length || (now.outstanding ?? 0) > places ? { more } : {}) });
}
function plan(units = null) { const i = chosen(); sending = { point: point(i) ?? null, sure: !!i.verifiedPoint, units, picking: false }; render(); if (point(i)) map?.focus(point(i), 16.6); }

// ---------- Who could go next ----------
let advice = null, adviceAll = false;
/** Asks for the newest suggestions. The server only thinks again when the reports or crews have changed. */
async function advise() {
  const id = city?.id;
  if (!id || switching || offline) return;
  const got = await request("command/advice/" + id).catch(() => null), plain = (a) => JSON.stringify({ ...a, at: 0 });
  if (!got || city?.id !== id) return;
  const changed = plain(got) !== plain(advice ?? {});
  advice = got;
  if (changed && (selected || tab === "emergencies")) render();
}
/** Only what still holds: the people still wait, and the crews are still free. */
const suggested = () => (advice?.suggestions ?? []).filter((s) => {
  const i = here().find((x) => x.id === s.incident);
  return i && open(i) && !linked(i.id) && (s.people === null ? !i.unitId : unseated(i) === s.people) && s.crews.every((c) => { const u = data.units.find((x) => x.id === c.unit); return u && !u.paused && !task(u); });
});
/** A place that somebody only wrote in a public post is confirmed by the officer first. */
const placeSure = (i) => !!i.verifiedPoint || (i.report.channel !== "social" && !i.resident?.approx && !!point(i));
async function sendMove(s) {
  const i = data.incidents.find((x) => x.id === s.incident), units = s.crews.map((c) => c.unit), crew = units.map((id) => data.units.find((u) => u.id === id));
  if (!placeSure(i)) {
    inspect(i.id);
    if (i.status !== "delivered" || await act(() => api.update(i, { action: "acknowledge" }))) plan(units);
    return;
  }
  if (await act(() => order(i, units, point(i)), listed(crew.map(short)) + (crew.length > 1 ? " have" : " has") + " been asked.")) map?.fit([...crew.map((u) => u.point), point(i)]);
}
async function sendMoves(list) {
  let done = 0;
  await act(async () => { for (const s of list) { const i = data.incidents.find((x) => x.id === s.incident); try { await order(i, s.crews.map((c) => c.unit), point(i)); done++; } catch { /* Something changed. The next look shows what is left. */ } } });
  say(done === list.length ? "Crews for " + done + " reports have been asked." : done + " of " + list.length + " were sent. Check the others.", done < list.length);
}
function adviceBox() {
  const list = suggested();
  return [JSON.stringify([city.id, advice && { ...advice, at: 0, suggestions: 0 }, list, adviceAll, list.map((s) => stamp(data.incidents.find((i) => i.id === s.incident)))]), () => advicePanel(advice ?? { on: false, down: false, pending: true, checks: [] }, list, {
    report: (id) => data.incidents.find((i) => i.id === id), unit: (id) => data.units.find((u) => u.id === id), place, short, sure: placeSure, send: sendMove, sendAll: sendMoves, inspect,
    all: adviceAll, showAll: () => { adviceAll = !adviceAll; render(); }, folded: sessionStorage.peharaAdvice === "folded", fold: (shut) => { sessionStorage.peharaAdvice = shut ? "folded" : ""; } })];
}
/** Choosing a point on the map. */
function aim(start) {
  if (sending) sending.picking = start;
  document.body.classList.toggle("picking", start);
  map?.select(start);
  $("picking").hidden = !start;
}
function inspect(id) {
  if (!data.incidents.some((i) => i.id === id)) return;
  inbox.read(id);
  inbox.close();
  highlightRow();
  if (id !== selected) { shell.measure(false); aim(false); sending = null; }
  selected = id;
  popups.seen(id);
  const i = chosen(), u = open(i) && data.units.find((x) => x.id === i.unitId), goal = point(i), at = u && (i.lastPosition?.point ?? u.point);
  safeBefore = i.rescued;
  setWide(false);
  const look = () => {
    page.node.querySelector("h1")?.focus({ preventScroll: true });
    if (goal && at && metres(at, goal) > 150) map?.fit([at, goal]); else if (goal) map?.focus(goal, 16.4);
  };
  if (area(tab) !== "operations") pass(area(tab), "operations", () => { tab = "dashboard"; fold(false, false); render(); }, look);
  else { fold(false); render(); look(); }
}
function back() { const id = selected; selected = ""; sending = null; aim(false); render(); document.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true }); }
function show(next) { const from = area(tab); selected = ""; sending = null; fold(false, false); scope = next.scope ?? "open"; level = next.level ?? ""; ring = next.ring ?? ""; via = next.via ?? ""; term = ""; pass(from, "operations", () => { tab = "emergencies"; render(); }); }
function visit(p) { const look = () => map?.focus(p.point, 16.6); if (tab === "analysis") return navigate("dashboard", look); setWide(false); look(); }

/** `then` runs once the new screen stands. Without it the map shows all reports and crews. */
function navigate(next, then) {
  if (!city || switching || busy || !Object.hasOwn(tabs,next)) return;
  if (riding) leave();
  const from = area(tab);
  if (tab !== next) { level = ring = via = term = ""; scope = "open"; }
  highlightRow();
  selected = "";
  sending = null;
  aim(false);
  pass(from, area(next), () => { tab = next; setWide(false); if (area(next) === "operations") fold(false, false); render(); }, then);
}
const area = (name) => name === "analysis" || name === "monitoring" ? name : "operations";
/** Lets the live map grow out of its card on the first screen, and shrink back into it. */
function pass(from, to, change, then) {
  const land = () => { change(); map?.fitBox?.(); };
  const settled = () => { tidy(); if (then) then(); else if (from !== to && to !== "monitoring") frame(); };
  if (from === to || calm.matches || document.hidden || !document.startViewTransition) { land(); requestAnimationFrame(settled); return; }
  document.documentElement.dataset.pass = from + "-" + to;
  const move = document.startViewTransition(land);
  move.ready.then(settled, settled);
  move.finished.finally(() => { delete document.documentElement.dataset.pass; });
}
// ---------- The list beside the map ----------
const foldButton = h("button", { type: "button", id: "fold", onclick: () => fold(!document.body.classList.contains("folded")) });
/** Closes the list to give the map its room, or opens it again. The map keeps showing the same place. */
function fold(shut, moving = true) {
  const body = document.body, was = body.classList.contains("folded"), panel = $("panel"), atlas = $("atlas");
  foldButton.replaceChildren(glyph("arrow", 18), h("span", {}, shut ? "Open the list" : "Close the list"));
  foldButton.setAttribute("aria-expanded", String(!shut));
  foldButton.setAttribute("aria-controls", "panel");
  foldButton.title = shut ? "Open the list" : "Close the list";
  if (was === shut) return;
  const before = atlas.offsetLeft, records = panel.offsetWidth;
  body.classList.toggle("folded", shut);
  const shift = atlas.offsetLeft - before;
  map?.fitBox?.(shift / 2);
  if (!moving || calm.matches || !panel.animate) return tidy();
  const run = { duration: 380, easing: ease };
  if (shut) {
    const ghost = panel.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${-records - 20}px)`, opacity: 0.4 }], run);
    body.classList.add("folding");
    ghost.finished.finally(() => body.classList.remove("folding"));
    atlas.animate([{ clipPath: `inset(0 0 0 ${-shift}px round 24px)` }, { clipPath: "inset(0 0 0 0 round 24px)" }], run);
  } else panel.animate([{ transform: `translateX(${-records - 20}px)`, opacity: 0.4 }, { transform: "none", opacity: 1 }], run);
  setTimeout(tidy, 400);
}
// Only existing desk controls and authorized records are reachable. No input becomes a URL.
function shortcuts() {
  const items = [];
  function add(group, label, caption, icon, run, aliases = "") {
    items.push({group,label,caption,icon,aliases,type:"shortcut",run});
  }
  const mapAction = fn => () => {
    if (area(tab) !== "operations") navigate("dashboard", fn); else fn();
  };
  const menu = node => {
    node.open = true;
    node.querySelector("summary")?.focus();
  };
  add("Desks","Report notifications","New arrivals in this city","bell",()=>inbox.show(),"inbox notifications alerts");
  for (const [id,alias] of [["dutyDesk","duty dispatch approve alerts officer"],["supportDesk","transfers regional city state national"],
      ["reportDesk","resident report public user website"],["support","support requests resources"]]) {
    const link = $(id);
    if (!link || link.closest("[hidden]") || !link.getAttribute("href")) continue;
    add("Desks",link.textContent,link.target ? "Open desk in new tab" : "Open support", "external",()=>link.click(),alias);
  }
  add("Desks","Change city",city.name,"pin",()=>menu($("region")),"switch region Hyderabad");
  for (const [key,label] of [["alone","Unassigned reports"],["closed","Closed reports"],["all","Report archive"]])
    add("Reports",label,"Open filtered reports","emergencies",()=>{ setWide(false); show({scope:key}); });
  for (const [key,{label}] of Object.entries(priorities))
    add("Reports",label+" priority","Open matching incidents","dashboard",()=>{setWide(false); show({level:key});});
  for (const key of ["unlocated","fresh"])
    add("Reports",rings[key][0],rings[key][2],"search",()=>{setWide(false);show({ring:key});});
  if (!map) return items;
  add("Map","Map layers","Choose visible overlays","layers",mapAction(()=>menu($("layers"))));
  add("Map","Full map",document.body.classList.contains("wide") ? "Exit full map" : "Expand the map","plan",mapAction(()=>fullMap.click()),"fullscreen");
  add("Map","Go to coordinates","Enter latitude, longitude","target",null,"coordinates gps");
  items.at(-1).type="prompt";
  const explore = $("atlas").querySelector(".urban-menu");
  if (explore?.offsetWidth && city.id==="hyderabad") add("Map","Explore city","Find landmarks and schools","pin",mapAction(()=>menu(explore)));
  if (!river.button.hidden) add("Map","Water level","Flood depth tool","jal",mapAction(()=>river.button.click()),"gauge");
  const musi = $("atlas").querySelector(".musi-key");
  if (musi && !musi.hidden) add("Map","Musi river","Centre on Chaderghat","jal",mapAction(()=>musi.click()));
  for (const button of $("layers").querySelectorAll("button[aria-pressed]")) {
    const visible = button.getAttribute("aria-pressed")==="true";
    add("Map",button.textContent.trim(),visible ? "Hide layer" : "Show layer","layers",mapAction(()=>button.click()),"layers");
  }
  for (const crew of crews()) {
    if (task(crew)?.lastPosition?.point || crew.point) add("Crews",short(crew),"Locate on map","fleet",mapAction(()=>{
      const current = crews().find(u=>u.id===crew.id);
      if (!current) return say("Crew is no longer listed on this desk.",true);
      if (!on.has("crews")) { on.add("crews"); overlays(); draw(); }
      map.focus(task(current)?.lastPosition?.point ?? current.point,16.6);
    }),"crew unit team");
    if (team) add("Desks","Crew view · "+short(crew),"Open sign-in in new tab","external",
      ()=>window.open("/crew-practice.html?name="+encodeURIComponent(crew.name),"_blank","noopener"),"team field");
  }
  for (const p of allPlaces()) if (p.point) {
    add("Places",p.name,"Locate "+p.kind,"pin",mapAction(()=>{
      const key = Object.keys(layers).find(k=>layers[k].kind===p.kind);
      if (key && !on.has(key)) {on.add(key);overlays();draw();}
      visit(p);
    }),p.kind);
  }
  return items;
}
// Keep a network reference fixed across refreshes. A different case must never silently take its place.
let networkCase = "";
function execute({type,value,run}) {
  if (!city || busy || switching || sending?.picking || riding) return;
  if (type === "shortcut") return run();
  if (type === "page") return navigate(value);
  if (type === "alert") {
    if (shield === "all") opened = value;
    if (["all",value].includes(shield)) return navigate("monitoring");
    void selectDesk(city.id,value).then(ok => { if (ok) navigate("monitoring"); });
    return;
  }
  if (type === "hazard") {
    const previous = tab;
    if (value !== shield) void selectDesk(city.id,value).then(ok => {
      if (ok && ["analysis","monitoring"].includes(previous)) navigate(previous);
    });
    return;
  }
  if (!map) return say("Map unavailable.", true);
  if (area(tab) !== "operations") return navigate("dashboard", () => execute({ type, value, run }));
  if (type === "go") map.focus(value, 17);
  if (type === "fit") fitReports();
  if (type === "map") {
    const rows = tab === "emergencies" ? queue() : rankedQueue().matches;
    const reference = chosen() ?? rows.find(i => open(i) && point(i) && (!only || only === i.report.priority));
    const focus = reference && point(reference);
    if (!map.setView(value, focus ?? map.center())) say("This view is unavailable while the camera is in use.", true);
    else {
      networkCase = value === "network" && focus && open(reference) && !sending &&
        (!only || only === reference.report.priority) ? reference.id : "";
      map.networkPin(networkCase ? focus : null);
    }
    shell.mapChanged();
  }
}

// ---------- Drawing the desk ----------
let depth = 0;
function render() {
  if (switching || !data || !city) return;
  ranked = new Map(data.recommendations?.map((item,order) => [item.id,{item,order}]));
  if (selected && !chosen()) selected = "";
  if (sending && (!chosen() || (chosen().status !== "acknowledged" && !(reached[chosen().status] > 1 && unseated(chosen()))) || linked(selected))) {
    aim(false);
    sending = null;
    if (linked(selected)) selected = "";
  }
  const key = selected ? (sending ? "2:send:" : "1:case:") + selected : "0:" + tab, box = $("panel");
  const display = selected ? "case" : tab;
  document.body.dataset.tab = display;
  mount($("nav"), tab, () => Object.entries(tabs).map(([id,[name]]) =>
    h("button", { type:"button", "data-k":id, "aria-current":tab === id ? "page" : null,
      onclick:()=>navigate(id) }, clay(id), h("span",{},name))));
  const hazards = ["all",...carded];
  const pending = profiles.filter(({ key }) => {
    const meter = meters.get(city.id,key);
    return meter.active && !meter.acknowledged;
  });
  const waitingHere = inCity.filter((i) => open(i) && !linked(i.id));
  shell.update(display, shield, hazards, team, staged().length > 0, pending, (h) => h === "all" ? waitingHere.length : waitingHere.filter((i) => keyOf(i) === h).length);
  const announcement = $("queueCount");
  if (announcement) {
    const active = cases().filter(open), summary = totals(active);
    const text = city.name + ", " + signs[shield].name + ". " + active.length + " open. " +
      people(summary.people) + " waiting." + (summary.unknown ? " Headcount missing on " + summary.unknown + "." : "");
    if (announcement.textContent !== text) announcement.textContent = text;
  }
  if (page?.key !== key) {
    const next = +key[0], forward = next === depth ? 0 : next > depth ? 1 : -1;
    page = { key, ...(selected ? (sending ? sendPage() : casePage(selected)) : pages[tab]()) };
    box.replaceChildren(page.node);
    $("desk").scrollTop = 0;
    depth = next;
    if (!calm.matches) page.node.animate([{ opacity: 0, transform: forward ? `translateX(${forward * 12}px)` : "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 200, easing: ease });
  }
  page.update();
  showMode();
  document.title = (unseen ? "(" + unseen + " new) " : "") + pehara.danger + " · " + city.name + " | Pehara";
  $("link").hidden = !offline;
  entrance.update({ rows: rankedQueue().all, feeds: monitor.feeds, crews: crews(), free: (u) => !task(u) && !u.paused && !u.onLoan, tests: profiles.filter((p) => testing(p.key)), offline });
  if (tab === "monitoring") future.update(monitor.feeds, city.name);
  watches.update(city, seen(), monitor.feeds,
    Object.fromEntries(Object.entries(peharas).map(([k, v]) => [k, counts[v.hazard]])), tab === "monitoring" ? { jal: stepList(), landslide: slopeList() } : {});
  draw();
}
/** Any new report in this city reaches the officer, whichever hazard is on screen. The first look at a city is only the start. */
function news() {
  if (!city || offline) return;
  inbox.update(city.id, inCity); // the bell keeps every unread report
  const fresh = known ? newReports(inCity, known, isMadeUp) : [], real = fresh.filter((i) => !isMadeUp(i)).length;
  known = new Set(inCity.map((i) => i.id));
  if (document.hidden && real) { unseen += real; document.title = "(" + unseen + " new) " + document.title.replace(/^\(\d+ new\) /, ""); }
  popups.update(fresh.map((i) => i.id));
}
const popups = reportPopups({
  icon: (name, size) => levels.includes(name) ? clay(name, size) : icon(name, size),
  describe(id) {
    const i = inCity.find((x) => x.id === id);
    if (!i || (!open(i) && !linked(id))) return null;
    const { label } = priorities[i.report.priority], added = i.events.some((e) => e.action === "update"), from = i.post?.private ? "Direct message" : i.resident?.spoken || i.resident?.recording ? "Voice report" : sources[i.report.channel].label;
    return { priority: i.report.priority, sign: i.report.priority, label, kind: (linked(id) ? "New message" : added ? "Report updated" : "New report") + " · " + from, title: caller(i) ? caller(i) + " · " + place(i) : point(i) || i.report.landmark ? place(i) : "Location needed", held: !isMadeUp(i) && i.report.priority === "critical",
      meta: [signs[keyOf(i)].name, i.report.people === null ? "Number not known" : people(i.report.people), i.report.depth && i.report.depth !== "unknown" && "Water: " + i.report.depth, isMadeUp(i) && "Test", "#" + id.slice(0, 6).toUpperCase()], detail: added ? i.report.details.split("\n").at(-1) : i.report.details };
  },
  open(id) { const i = inCity.find((x) => x.id === id); if (i) void openReport(data.links.find((l) => l.witness === id)?.parent ?? id, keyOf(i)); },
});
async function openReport(id, key) {
  for (let n = 0; busy && n < 20; n++) await new Promise((done) => setTimeout(done, 150));
  if (key !== shield && shield !== "all" && !await selectDesk(city.id, commandKey(key))) return false;
  if (!data.incidents.some(i=>i.id===id)) return false;
  inspect(id);
  return true;
}
let arriving = false, arrivalIndex = 0, unseen = 0;
/** Lets one made-up report come in, from each running test in turn. It never blocks what the officer is doing. */
async function another() {
  const from = arrivals();
  if (arriving || switching || !from.length) return;
  arriving = true;
  const id = city.id, key = from[arrivalIndex++ % from.length];
  try {
    if ((await request("practice/fill", { city: id, pehara: key, next: true, since: started.get(id + key) })).stopped) stopHere(id, key);
    await sync();
  }
  catch (error) { console.warn(error.message); }
  finally { arriving = false; }
}
function clearReports() {
  const box = $("modal");
  clearInterval(drill);
  box.onclose = rehearse;
  const form = h("form", { method: "dialog" }, h("h2", { id: "ask" }, "Clear all reports?"), h("p", {}, "This deletes every report in every city, including the ones residents sent, and the list of past tests. The desk starts again from zero."),
    h("div", { class: "pair" }, h("button", { class: "soft" }, "Keep them"), h("button", { class: "go", value: "yes" }, "Clear all")));
  form.onsubmit = (e) => {
    if (e.submitter?.value !== "yes") return;
    for (const { key } of profiles) meters.set(city.id, key, 0);
    void act(async () => { await request("command/clear", { confirm: "CLEAR", version: data.version }); landed.clear(); selected = ""; sending = null; }, "All reports cleared.")
      .then(() => { render(); frame(); });
  };
  box.replaceChildren(form);
  box.showModal();
}

// ---------- Map ----------
let previewRise = null;
function updateRiver(focus = false) {
  if (!map?.musi || !city) return;
  const visible = city.id === "hyderabad" && (shield === "jal" || shield === "all");
  const rise = previewRise ?? meters.get(city.id, "jal").value;
  map.musi.update(visible, rise, monitor.feeds.jal.feed);
  if (visible && focus && !sending?.picking && !watching()) map.musi.focus();
}
/** Boats that wait near the river before anybody calls. */
const waiters = standby({ request, drives: !team, changed: () => { if (data && city && !switching) render(); }, boat: (id) => data?.units.find((u) => u.id === id) });
const unfoldedSteps = new Set();
/** What to do now about the river, worked out from the gauge and the lakes, or from the slider while a test runs. */
function stepsNow() {
  if (city?.id !== "hyderabad" || !waiters.first || !data) return null;
  const test = meters.get(city.id, "jal"), run = test.value > 0 ? "test" : "live";
  const level = run === "test" ? (test.active ? 2 : test.level === "Watch" ? 1 : 0) : riverHeight(monitor.feeds.jal.musi)?.level ?? null;
  return { run, ...planNow({ level, rise: run === "test" ? test.value : null, first: waiters.first, moving: waiters.moving, done: waiters.done(run),
    boats: data.units.filter((u) => u.region === city.id && u.equipment === "boat" && !task(u) && !u.paused && !u.onLoan).map((u) => ({ id: u.id, name: short(u), point: u.point })),
    reports: voices("jal", run) }) };
}
/** Where a line of a list leads: down between the standing houses of one place, or to all of its places at once. */
const lead = (points) => points.length > 1 ? map?.fit(points, 1200) : map?.dive ? dive(points[0]) : map?.focus(points[0], 16, 1600);
/** Reports of one hazard for a list: where, and who sent it. In reality made-up ones do not count. */
const voices = (key, run) => inCity.filter((i) => keyOf(i) === key && open(i) && point(i) && (run === "test" || !isMadeUp(i))).map((i) => ({ point: point(i), who: i.post?.author ?? i.simulation?.sender ?? i.id }));
/** What to do now about the slopes, from the wetness of the ground and the rain, or from the slider. */
function slopeSteps() {
  const slopes = slopesOf(city), row = monitor.feeds.landslide, test = meters.get(city.id, "landslide"), run = test.value > 0 ? "test" : "live";
  if (!slopes) return null;
  const now = slopeState(row.soil, Number.isFinite(row.amount) ? row.amount : null), level = run === "test" ? (test.active ? 2 : test.level === "Watch" ? 1 : 0) : now?.level ?? null, wet = now?.ground.old ? null : now?.ground.wet ?? null;
  return { run, wet, mm: run === "test" ? test.value : now?.mm ?? 0, slopes, ...slopePlan({ level, wet, mm: run === "test" ? test.value : now?.mm ?? 0, slopes, test: run === "test", done: waiters.done(run), reports: voices("landslide", run) }) };
}
function slopeList() {
  const plan = slopeSteps();
  if (!plan) return null;
  const percent = (v) => Math.round(v * 100) + "%";
  return { slopes: plan.slopes, go: (p) => lead([p]), left: stepsLeft(plan), level: plan.level, preview: (mm) => effect("landslide", monitor.feeds.landslide, city, mm).replace(/^Test: /, ""),
    key: JSON.stringify([plan.run, plan.level, plan.confirmed, plan.after, plan.steps.map((e) => [e.id, e.done, e.calls])]),
    node: () => doNowList(plan, { unfolded: unfoldedSteps, words: { check: slopesChecked(plan), unknown: "No fresh reading of the ground, so no list. ", calm: "The slopes hold.", chip: "Can slide",
      foot: "After this rain the ground is about " + percent(plan.after ?? 0) + " wet. Steepest slopes first, from our height map. Our estimate, no sensor stands there." },
    act: { minutes: () => null, reports: () => watches.reports("landslide"), go: lead, tick: (id, done) => void act(() => waiters.tick(plan.run, id, done)) } }) };
}
/** The same for the list beside the map. `key` changes only when something on it has to be drawn again. */
function stepList() {
  const plan = stepsNow();
  if (!plan) return null;
  const gauge = plan.run === "live" ? riverHeight(monitor.feeds.jal.musi)?.gauge ?? null : null, free = data.units.filter((u) => u.equipment === "boat" && u.region === city.id && !task(u) && !u.paused && !u.onLoan).length;
  const minutes = (b) => waiters.minutes(b), send = (ok, run) => act(run, ok);
  return { left: stepsLeft(plan), level: plan.level, key: JSON.stringify([plan.run, plan.level, plan.confirmed, free, waiters.out, gauge?.level, entries(plan).map((e) => [e.title, e.why, e.done, e.wet, e.boats?.map((b) => [b.title, b.done, b.moving, minutes(b)])])]),
    node: () => doNowList(plan, { gauge, boats: free, out: plan.run === "live" ? waiters.out : 0, unfolded: unfoldedSteps, act: {
      back: () => void send("The boats are back", () => waiters.back()),
      minutes, reports: () => watches.reports("jal"), go: lead,
      send: (boats) => void send(boats.length === 1 ? "1 boat is on its way" : boats.length + " boats are on their way", () => waiters.send(plan.run, boats)),
      tick: (id, done) => void send(null, () => waiters.tick(plan.run, id, done)) } }) };
}
/** The monitoring page has one large map. It shows the whole region, or how the chosen hazard reaches this city. */
let affecting = "", grounded = false, trying = null; // the test value while its slider is still being moved
let opened = "all"; // the hazard opened in the list of readings while the desk shows all of them
const seen = () => shield === "all" ? opened : shield;
const watching = () => tab === "monitoring" && !selected;
/** The camera is down in the city, not over the region. */
const inside = () => (map?.zoomLevel?.() ?? 0) >= (watching() && inTown() ? 14 : 12);
/** The river and the slopes are looked at from over the city, everything else from over the country. */
const inTown = () => seen() === "jal" || (seen() === "landslide" && !!slopesOf(city));
const distant = () => watching() && !inTown() && !inside();
const diveButton = h("button", { type: "button", id: "dive", hidden: true, onclick: () => inside() ? surface() : dive() });
let dived = false, far = null;
/** The places the watched disaster reaches. Hidden while it reaches none. */
const reachedBy = affectedCard({
  go: (p, near) => map?.focus(p, near ? 13.4 : 8.2, 2200),
  look: () => map?.focus(city.center, 9.4, 2200),
});
const epicentre = () => sceneOf("bhu").quakes[0]?.point ?? null;
const spread = (key, row, value) => shapes(key, row, city, value, { epicentre: key === "bhu" ? epicentre() : null, water: key === "jal" && city.id === "hyderabad" ? underWaterAt(value, showEffect) : null });
/** One flight from the storm over the sea to the streets of the city. In Hyderabad it ends beside the Musi. */
function dive(point = city?.id === "hyderabad" ? { lng: 78.49225, lat: 17.3798 } : city?.center) {
  if (!city || !map?.dive?.(point)) return;
  dived = true;
  shell.mapChanged();
}
function surface() {
  dived = false;
  map.rise(drawing().focus);
}
/** From the Arabian Sea to the Bay of Bengal, with the city in between. */
const REGION = [{ lat: 7.6, lng: 67.4 }, { lat: 26.4, lng: 95 }], SEA = [{ lat: 8.6, lng: 73 }, { lat: 21.5, lng: 92.5 }];
/** The two lakes above the city, from OpenStreetMap. */
const LAKES = { "Osman Sagar": { lat: 17.3747, lng: 78.2878 }, "Himayat Sagar": { lat: 17.3135, lng: 78.3536 } };
const lastDay = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
/** What the monitoring map draws over the ground, and what should be in view. */
function drawing() {
  const key = seen(), at = (k) => k === key && trying !== null ? trying : meters.get(city.id, k).value;
  if (key !== "all") {
    const spec = spread(key, monitor.feeds[key], at(key));
    if (key === "jal") spec.focus = city.id === "hyderabad" ? [{ lat: 17.338, lng: 78.43 }, { lat: 17.418, lng: 78.55 }] : [{ lat: city.center.lat - 0.07, lng: city.center.lng - 0.1 }, { lat: city.center.lat + 0.07, lng: city.center.lng + 0.1 }];
    // While nothing is tested, the two lakes above the city are in view with the room they have left.
    const lakes = key === "jal" && city.id === "hyderabad" && !at(key) ? lakesNow(monitor.feeds.jal.musi) : null;
    if (lakes) {
      spec.focus = [{ lat: 17.3, lng: 78.268 }, { lat: 17.43, lng: 78.55 }];
      for (const l of lakes.list) spec.dots.push({ point: LAKES[l.name], r: 6, near: true, color: ["#0b7a6f", "#d9741a", "#c2222d"][l.level] ?? "#5b6f78", large: l.name + "\n" + (l.room < 0.05 ? "full" : l.room + " m below full") });
    }
    // Without a storm the sea stays in view, and the track of the last one is only a thin line with its name.
    const calm = key === "cyclone" && !at(key) && !monitor.feeds.cyclone.tracks?.length;
    if (calm) Object.assign(spec, { quiet: true, focus: SEA, lines: spec.lines.filter((l) => !l.note && l.points.at(-1) !== city.center), dots: spec.dots.map((d, i, all) => ({ ...d, r: 2, color: "#e9f7f4", label: i === all.length - 1 ? monitor.feeds.cyclone.before?.name + ", the last cyclone, " + lastDay.format(monitor.feeds.cyclone.before?.path.at(-1).at) : null })) });
    if (calm) for (const l of spec.lines) Object.assign(l, { color: "#e9f7f4", width: 1.2 });
    // On the photo of the ground the distance rings are white, and a city without rain needs no mark.
    for (const l of spec.lines) if (l.ring) Object.assign(l, { color: "#eefaf7", faint: false, width: 0.8, dash: true });
    if (key === "landslide" && !at(key)) spec.dots = spec.dots.filter((d) => !/ · 0 mm/.test(d.tip ?? ""));
    return { ...spec, value: at(key) };
  }
  // The overview marks what is there now: storms, earthquakes and whatever a test has set off.
  const parts = [(monitor.feeds.cyclone.tracks?.length || at("cyclone")) && "cyclone", (monitor.feeds.bhu.events?.length || at("bhu")) && "bhu"].filter(Boolean).map((k) => spread(k, monitor.feeds[k], at(k)));
  return { areas: parts.flatMap((p) => p.areas), lines: parts.flatMap((p) => p.lines).filter((l) => !l.ring && !l.note), dots: parts.flatMap((p) => p.dots), focus: REGION, reached: null, value: Math.max(at("cyclone"), at("bhu")) };
}
/** How much of the sky each hazard needs. The ground stays the same for all of them. */
const skies = { all: { clouds: 1, wind: 0.9 }, cyclone: { clouds: 0.92, wind: 1 }, landslide: { clouds: 0.8, wind: 0 }, bhu: { clouds: 0, wind: 0 }, jal: { clouds: 0, wind: 0 } };
let sky = null, skyAsked = false, flooded = 0;
const strip = liveStrip();
/** Only the strip. The sky calls this when it has something new, so it must not touch the sky again. */
function showStrip() {
  strip.show(watching() && !!sky && !localMaps && !inside() && !inTown() && ["all", "cyclone", "landslide"].includes(seen()), city?.name, monitor.feeds, sky?.clouds() ?? null);
}
function showSky() {
  const on = watching() && !!map?.scenery, key = seen();
  if (on && !skyAsked) { skyAsked = true; map.scenery()?.then((next) => { sky = next; sky.changed(showStrip); draw(); }).catch((error) => console.warn("The satellite ground did not load. " + error.message)); }
  sky?.show(on, skies[key], city.id === "hyderabad");
  showStrip();
  const level = on && key === "jal" && city.id === "hyderabad" ? trying ?? meters.get(city.id, "jal").value : 0;
  if (level !== flooded) { flooded = level; map.water(level); }
}
function showDive() {
  diveButton.hidden = !watching() || !map?.dive || map.viewMode() === "network";
  if (diveButton.hidden) return;
  const down = inside(), text = down ? "Back to the wide map" : "Zoom into " + city.name + " 3D";
  if (diveButton.textContent !== text) diveButton.replaceChildren(glyph(down ? "plan" : "3d", 19), text);
}
function showEffect() {
  if (!map?.affect) return;
  showDive();
  showSky();
  const on = watching(), key0 = seen(), spec = on ? drawing() : null, value = spec?.value ?? 0;
  if (on) void loadCityGround(city).then((fresh) => { if (fresh && !grounded) { grounded = true; affecting = seen() === "landslide" ? "" : affecting.replace("[", "[ "); render(); } });
  reachedBy.show(spec?.reached ?? null);
  const next = spec ? city.id + key0 + (value > 0) : "", key = JSON.stringify([next, value, spec && [spec.areas.length, spec.lines.length, spec.dots.map((d) => [d.point, d.r, d.large])]]);
  if (key === affecting) return;
  const before = affecting && JSON.parse(affecting)[0];
  affecting = key;
  if (spec && key0 === "cyclone" && !spec.quiet) for (const d of spec.dots) if (d.time) d.large = d.label ? d.label + "\n" + d.time : d.time;
  if (spec) spec.dots.push({ point: city.center, r: 5.4, color: "#0a3d62", label: city.name, home: true });
  map.affect(spec);
  if (!next && before && dived) { dived = false; map.rise([city.center, ...cases().filter(open).map(point).filter(Boolean)]); }
  const focus = spec?.focus;
  if (!next || next === before) return;
  const again = before && inside() ? 1400 : 260; // a test that starts while the camera is down in the city does not pull it up
  if (before && dived && inside() && before.replace(/true|false/, "") === next.replace(/true|false/, "")) return;
  dived = false;
  map.lay?.();
  setTimeout(() => { if (affecting && JSON.parse(affecting)[0] === next) { map.pad({ top: 0, bottom: strip.node.hidden ? 0 : 76, left: spec.reached ? 230 : 0, right: 56 }); map.fit(focus, again === 260 && !before ? 0 : 1500); } }, 260);
}
// ---------- Warnings for all phones ----------
/** Where a danger would strike, as one circle: the places it reaches, or the whole city. */
function areaOf(key, value) {
  const whole = { center: { ...city.center }, km: 45, place: "All of " + city.name };
  if (!value || key === "cyclone") return whole;
  const steep = key === "landslide" ? slopesOf(city) : null;
  const hit = steep ? loose(steep, wetAfter(monitor.feeds.landslide, value)).slice(0, 6).map((p) => ({ name: p.name, point: p })) : (spread(key, monitor.feeds[key], value).reached?.groups ?? []).filter((g) => g.inside).flatMap((g) => g.rows).slice(0, 6);
  if (!hit.length) return whole;
  const mid = key === "bhu" ? epicentre() ?? city.center : { lat: hit.reduce((a, r) => a + r.point.lat, 0) / hit.length, lng: hit.reduce((a, r) => a + r.point.lng, 0) / hit.length }, names = hit.slice(0, 3).map((r) => r.name);
  return { center: { lat: mid.lat, lng: mid.lng }, km: Math.min(45, Math.max(1, Math.ceil((Math.max(...hit.map((r) => kmBetween(mid, r.point))) + 0.6) * 10) / 10)), place: names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names.at(-1) : names[0] };
}
/** What the readings and the tests show now, the worst first. Nothing is sent from here: an officer decides. */
function signals() {
  if (!city) return [];
  const ahead = outlook(monitor.feeds), list = [];
  for (const { key } of profiles) {
    const test = meters.get(city.id, key), real = risk(key, monitor.feeds[key], city, ahead).level ?? 0;
    if (test.active) list.push({ key, test: true, level: test.level === "Emergency" ? 2 : 1, value: key === "landslide" ? null : test.value /* the app calls this number a moving slope, and here it is rain */, ...areaOf(key, test.value) });
    else if (real > 0) list.push({ key, test: false, level: real, value: key === "cyclone" && ahead.wind ? Math.round(ahead.wind.value) : null, ...areaOf(key, 0) });
  }
  return list.sort((a, b) => b.level - a.level);
}
const phones = warnPhones({ request, say, signals, zones: (list) => map?.zones?.(list), look: (points) => { map?.pad({ top: 0, bottom: 0, left: 340, right: 0 }); map?.fit(points, 900); } });
setInterval(() => { if (city && !document.hidden) void phones.sync(); }, 4000);
function draw() {
  if (!data || !city) return;
  showEffect();
  phones.update();
  if (tab === "analysis") page?.live?.({ ride: (u,i) => navigate('fleet', () => rideWith(u,i)), shield, pehara, crews: crews().map((u) => ({ u, name: short(u), ride: kit[u.equipment].model, job: task(u) })), cases: cases().filter(open), grade: (i) => known4(i).grade, places: allPlaces(), trip: trip.get, there, lost: isLost, place, inspect, visit });
  if (!map || switching) return;
  const map3d = !!$("map").dataset.fleet;
  updateRiver();
  // Closed roads and the epicentre are part of a made-up disaster. A quiet city shows neither.
  const staging = staged().map(sceneOf), closures = on.has("closures") ? staging.flatMap((s) => s.closures) : [], quakes = on.has("quakes") ? staging.flatMap((s) => s.quakes) : [];
  const shown = (key) => on.has(key), kinds = Object.entries(layers).filter(([k, l]) => l.kind && shown(k)).map(([, l]) => l.kind);
  const reports = [], units = [], convoy = [], country = distant(); // from this far the city is one point
  const mine = watching() && seen() !== "all" ? peharas[seen()].hazard : null; // the monitoring map shows the reports of its own hazard
  for (const i of country ? [] : cases()) {
    if (mine && i.report.hazard !== mine) continue;
    if (!point(i) || !(open(i) || i.id === selected || Date.now() - Date.parse(i.events.at(-1).at) < 90000)) continue;
    const jobs = open(i) ? runsOf(i) : [], job = jobs[0], u = job && data.units.find((x) => x.id === job.unitId);
    for (const { key, lastPosition } of jobs) if (lastPosition && metres(lastPosition.point, i.verifiedPoint) < 25 && !landed.has(key)) landed.set(key, Date.now());
    const arrived = u && atPickup(job);
    reports.push({ item: i, kind: keyOf(i), point: point(i), place: place(i), crew: arrived ? u : null, coming: u && !arrived ? u.equipment : null, via: cameBy(i), grade: known4(i).grade, state: state(i), waiting: waiting(i), ago });
  }
  const steps = !watching() ? null : seen() === "jal" ? stepsNow() : seen() === "landslide" ? slopeSteps() : null; // the list beside the map puts its numbers and its boats on it
  for (const u of country ? [] : crews()) {
    const job = task(u), order = job ? null : waiters.order(u.id);
    if (watching() && !inside() && !(steps?.level && seen() === "jal" && u.equipment === "boat")) continue;
    const track = job && job.status !== "assigned" ? trip.get(job.key)?.track : order ? waiters.track(u.id) : null, key = "unit:" + u.id, arrived = job && atPickup(job);
    if (!job && !shown("crews")) continue;
    const point = track ? track.where() : job?.lastPosition?.point ?? u.point;
    if (track || !arrived) convoy.push({ id: key, kind: u.equipment, point, track, parked: arrived });
    if (arrived && riding?.key !== key) continue; // its picture stands beside the report
    units.push({ unit: u, task: job, point, live: track ? (now) => track.where(now) : null, leg: arrived || !track ? null : way(key, track, job ? job.verifiedPoint : order.to, map3d) });
  }
  const packed = bundle(reports, Math.round((map.zoomed?.() ?? 12) * 4) / 4, selected);
  const { list, legs } = markers({ mixed: shield === "all", reports: packed.single, groups: packed.groups, quiet: hushed, units, selected, riding: riding?.key, draft: sending?.point && sending.picking === false && !sending.sure ? null : sending?.point, color: getComputedStyle(document.body).getPropertyValue("--hue").trim(),
    places: country ? [] : allPlaces().filter(p => kinds.includes(p.kind)), closures, quakes, priorityIcon,
    short, under: river.wet, act: { report: (i) => inspect(i.id), group: closer, look: lookAt, unit: (u, job) => job && trip.get(job.key) && !there(job) ? rideWith(u, job) : job ? inspect(job.id) : (tab = "fleet", selected = "", render()), place: visit } });
  if (shown("live")) list.push(...monitor.pins());
  if (steps?.level) for (const p of together(numbered(steps), 2400 / 2 ** Math.round(map.zoomed?.() ?? 12))) list.push({ key: "do:" + p.id, signature: "do" + p.ns + p.wet, point: p.point, build: () => h("div", { class: "spot" }, h("b", { class: "do-pin" + (p.wet ? " wet" : ""), title: p.title }, p.ns.join(", "))) });
  if (steps?.slopes && !steps.level) steps.slopes.places.slice(0, 5).forEach((p, i) => list.push({ key: "do:slope" + i, signature: "slope" + i, point: p, build: () => h("div", { class: "spot" }, h("b", { class: "do-pin", title: p.name + ", " + Math.round(p.deg) + "° slope" }, String(i + 1))) }));
  if (river.open) void river.look();
  const signature = JSON.stringify([city.id, shield, list.map((p) => [p.key, p.signature, p.live ? "live" : p.point]), legs, [...trips()]]);
  if (signature !== drawn) { drawn = signature; map.pins(list, legs); map.convoy?.(convoy); }
  for (const { unit: u, task: job } of units) if (job) { const node = $("map").querySelector(`[data-unit="${CSS.escape(u.id)}"] .name small`), m = toGo(u, job, trip.get, there), t = trip.get(job.key); if (node) node.textContent = m === null ? "" : t ? mins(t.track.left().seconds) + " min" : distance(m); }
  // What the desk is filtered to stands out, everything else steps back.
  const match = tab === "dashboard" && !selected && (filters.scope !== "open" || filters.query) ? new Set(rankedQueue().matches.map(i=>i.id)) :
    tab === "emergencies" && !selected && (level || ring || via || term) ? new Set(queue().map((i) => i.id)) : null;
  for (const node of $("map").querySelectorAll(".pin.report")) { const i = data.incidents.find((x) => x.id === node.dataset.case); node.classList.toggle("dim", !!i && ((only && i.report.priority !== only) || (!!match && !match.has(i.id)))); }
  if (map.viewMode() === "network") {
    if (selected) networkCase = selected;
    const ref = reports.find(r => r.item.id === networkCase && open(r.item));
    const visible = ref && !sending && !riding && (!match || match.has(networkCase)) && (!only || ref.item.report.priority === only);
    map.networkPin(visible ? ref.point : null);
  }
  tidy();
  const cells = shown("heat") ? cases().filter((i) => open(i) && point(i) && known4(i).grade).map((i) => ({ ...point(i), id: i.id, level: known4(i).grade, count: 1, size: Math.min(1, (i.outstanding ?? 4) / 12) })).sort((a, b) => a.level - b.level) : [];
  const danger = JSON.stringify([city.id, shield, cells, quakes.length]);
  if (heat !== danger) { heat = danger; if (!map.danger?.(cells, shield === "all" ? "jal" : artOf(shield), quakes.map((q) => q.point))) map.heat(cells, cells.length ? "depth" : "off", 44); }
}
/** Opens a group of pins: nearer until they part. Reports from one and the same house open the most urgent one. */
function closer(g) {
  const wide = Math.max(...g.of.map((r) => metres(r.point, g.point)));
  if (wide < 12 || map.zoomed() > 17.4) return inspect(g.of[0].item.id);
  map.focus(g.point, Math.min(18, Math.max(map.zoomed() + 1.2, 23.2 - Math.log2(wide))));
}
/** Whether a crew stands at its report: it said so, and its vehicle has finished the last stretch on the map. */
function atPickup(job) {
  const at = landed.get(job.key);
  return at !== undefined && (Date.now() - at > 7000 || (trip.get(job.key)?.track.read().done ?? true));
}
/** Which trips are on the map, so a new way is drawn at once. */
let numbers = new WeakMap(), number = 0;
const trips = () => cases().flatMap(runsOf).map((job) => trip.get(job.key)?.track).filter(Boolean).map((t) => numbers.get(t) ?? (numbers.set(t, ++number), number));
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
// Use desk artwork only on the operations map. Shared maps keep their own icons.
const mapIcon = (name, size) => clay(name === "map-shelter" ? "relief" : name, size) ?? icon(name, size);

// ---------- The river ----------
const river = staff({
  buttonIcon: mapIcon("map-staff", 20),
  set: (level) => map?.water(level),
  things: () => ({ reports: data && city ? cases().filter((i) => open(i) && point(i)).map((i) => ({ id: i.id, point: point(i) })) : [], relief: city ? allPlaces().filter((p) => p.kind === "shelter") : [] }),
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
const turn = banner(), left_ = eta(), who = h("button", { type: "button", class: "who", title: "Open the report" }), speed = h("button", { type: "button", class: "tool", title: "Speed", onclick: () => { nextPace(); tempo(); rideTick(); } });
const card_ = h("div", { class: "trip" }, who, left_.node, speed,
  h("button", { type: "button", class: "tool", title: "Open the driver's screen", "aria-label": "Open the driver's screen", onclick: () => { const u = data.units.find((x) => x.id === riding?.unit); if (u) window.open("/drive.html#" + encodeURIComponent(u.name), "pehara-drive", "popup,width=430,height=860"); } }, icon("wheel", 23)),
  h("button", { type: "button", class: "tool quiet", title: "Stop following", "aria-label": "Stop following", onclick: () => leave() }, icon("close", 19)));
const backTo = h("button", { type: "button", class: "back-to", hidden: true, onclick: () => { const u = data.units.find((x) => x.id === riding?.unit), i = u && task(u); if (i) rideWith(u, i); } }, icon("follow", 18), h("span"));
const rideBox = h("div", { id: "ride", hidden: true }, turn.node, backTo, card_);
/** The camera rides behind a crew, the way a passenger watches a ride arrive. */
function rideWith(u, i) {
  const t = trip.get(i.key);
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
  const i = data.incidents.flatMap(runsOf).find((job) => job.id === riding.job && job.unitId === riding.unit), t = i && trip.get(i.key);
  if (!t) return leave();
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
  // Start with reports and crew positions. River detail is available on the map.
  fitReports();
}
function fitReports() {
  if (!map || !data) return;
  // Markers stand up from their point, names hang below it. In the card on the first screen its title and its list cover the edges.
  const small = tab === "analysis", top = small ? 92 : 66, bottom = small ? 152 : 66;
  map.pad({ top, bottom });
  const spots = [...cases().filter(open).map(point), ...crews().map((u) => task(u)?.lastPosition?.point ?? u.point)].filter(Boolean);
  if (spots.length < 2) return map.home();
  // As close as the reports and crews allow, with room for their signs and names.
  const span = (key) => { const l = spots.map((p) => p[key]), a = Math.min(...l), b = Math.max(...l); return [(a + b) / 2, Math.max(0.004, b - a)]; };
  const [lat, tall] = span("lat"), [lng, wide] = span("lng"), box = $("map"), scale = (pixels, degrees) => Math.log2((Math.max(90, pixels) * 360) / (512 * degrees));
  const zoom = Math.min(15, scale(box.clientWidth - (small ? 90 : 200), wide), scale((box.clientHeight - top - bottom - (small ? 30 : 72)) * Math.cos((lat * Math.PI) / 180), tall));
  if (Number.isFinite(zoom)) map.focus({ lat, lng }, zoom); else map.fit(spots);
}
function overlays() {
  const { map: m, layers: own } = pehara, menu = $("layers"), shut = (d) => { d.open = false; d.querySelector("summary").focus(); };
  $("region").replaceChildren(h("summary", { "aria-label": "Change city. Now " + city.name }, icon("map-city", 21), city.name, icon("map-chevron", 16)), h("div", { class: "drop cities" }));
  $("region").ontoggle = () => { if ($("region").open) { const list = finder({ plain: true, wears, current: city.id, open: (id) => { shut($("region")); void travel(id); } }); $("region").lastChild.replaceChildren(list.node); list.focus(); } };
  const impactIcon = shield === "all" ? m.icon : shield;
  const crewIcon = shield === "jal" ? "map-boat" : "fleet";
  const items = [["heat", shield === "all" ? "Reported severity" : m.layer, impactIcon],
    ["crews", pehara.fleet, crewIcon],
    ...own.filter((k) => k !== "crews").map((k) => [k, layers[k].label, layers[k].icon]),
    ...(localMaps ? [] : [["live", "Live readings", "monitoring"]])];
  menu.replaceChildren(h("summary", { "aria-label": "Map layers" }, clay("map-layers",20), h("span",{},"Layers"), glyph("down",15)), h("div", { class: "drop" },
    h("small", { class: "drop-title" }, "Show on the map"), items.map(([key, name, sign]) => h("button", { type: "button", "aria-pressed": String(on.has(key)), onclick: (e) => { on.has(key) ? on.delete(key) : on.add(key); e.currentTarget.setAttribute("aria-pressed", String(on.has(key))); $("legend").classList.toggle("nokey", !on.has("heat")); draw();
    const spots = key === "live" && on.has(key) ? monitor.pins().map((p) => p.point) : [];
    if (spots.length) map?.fit([city.center, ...spots]); } }, mapIcon(sign, 21), name, h("i", {}, icon("check", 14))))));
  $("legend").replaceChildren(h("span", { class: "chip" }, icon("info", 15), "Reports"), h("span", { class: "grade", role: "group", "aria-label": "Show one level on the map" }, levels.map((k) => h("button", { type: "button", "data-level": k, "aria-pressed": "false", title: "Show only " + priorities[k].label, onclick: (e) => { only = only === k ? "" : k; for (const b of e.currentTarget.parentNode.children) b.setAttribute("aria-pressed", String(b === e.currentTarget && !!only)); draw(); } }, clay(k, 20), priorities[k].label))),
    // Steps such as knee or waist only mean something for one hazard.
    m.stepIcons ? h("span", { class: "key" },
      h("strong", {}, icon(m.icon, 19), m.key),
      m.steps.map((label, n) => h("span", {},
        h("span", { class: "level-symbol" }, icon(m.stepIcons[n], 20), h("i", { class: "g" + (n + 1) })),
        label))) : "");
  $("legend").classList.remove("nokey");
}
function highlightRow(id) {
  const previous = $("map").querySelector(".pin.preview");
  previous?.classList.remove("preview");
  if (id) $("map").querySelector('[data-case="' + CSS.escape(id) + '"]')?.classList.add("preview");
}
let starting;
/** Starts the map once. It is heavy, so it waits until the first loading screen is over and works while a city is chosen. */
const openMap = () => starting ??= makeMap().catch((error) => { console.error(error); $("map").append(h("p", { class: "nomap" }, "The map did not load. Everything else still works.")); });
async function makeMap() {
  const { createMap } = await import("./map.js");
  map = await createMap($("map"), { plan:true, networkStyle, mapIcon, position:()=>shell.positionChanged(), riverView, localOnly: localMaps, mode() {}, select() {}, zoomed() { draw(); }, pick(p) { if (sending?.picking) { Object.assign(sending, { point: p, sure: !sending.reviewId }); aim(false); render(); } } });
  map.settled(() => { tidy(); shell.mapChanged(); if (far !== distant()) { far = distant(); draw(); } showDive(); });
  shell.mapChanged();
}

// ---------- Cities ----------
const ARRIVAL_MS = 5000;
let drill;
/** While a test on screen is past its limit, its made-up reports come in one at a time until there are none left. */
function rehearse() {
  clearInterval(drill);
  const step = () => {
    if (!city || switching) return;
    if (!arrivals().length) return clearInterval(drill);
    if (!offline && !document.hidden) void another();
  };
  if (city && arrivals().length) { drill = setInterval(step, ARRIVAL_MS); step(); }
}

// A test follows its city and hazard. Switching hazards never changes another meter.
async function selectDesk(id, key) {
  if (busy || switching) return false;
  switching = true;
  modeEpoch++;
  sequence++;
  clearInterval(drill);
  $("citiesButton").disabled = true;
  $("stage").inert = true;
  $("stage").setAttribute("aria-busy","true");
  $("toast").hidden = true;
  $("toast").replaceChildren();
  aim(false);
  setWide(false);
  for (const d of menus()) d.open = false;
  let error;
  try {
    data = take(await fetchDesk(id,key), id, key);
  } catch (e) {
    error = e;
    data = emptyDesk();
    inCity = []; counts = {};
    token = "";
  } finally {
    switching = false;
    $("citiesButton").disabled = $("stage").inert = false;
    $("stage").removeAttribute("aria-busy");
  }
  if (map && heat) {
    map.pins([]);
    if (!map.danger?.([], shield === "jal" || shield === "all" ? "bhu" : "jal", [])) map.heat([], "off");
  }
  // The timer below tries again until the desk answers.
  offline = !!error;
  inbox.close();
  known = error ? null : new Set(inCity.map(i => i.id));
  popups.reset();
  landed.clear();
  enter(id,key);
  if (!error) news();
  if (error) say("Could not load the reports. Trying again. " + error.message, true);
  return !error;
}

async function setMeter(key, value) {
  trying = null;
  const dragged = previewRise !== null;
  if (key === "jal") previewRise = null;
  if (!city || switching) return false;
  const before = meters.get(city.id,key), crossed = value >= profiles.find(p => p.key === key).threshold && !before.active;
  const shown = inView().includes(key);
  if (crossed && !shown && busy) return false;
  if (crossed) started.set(city.id + key, Date.now());
  meters.set(city.id,key,value);
  if (key === "jal" && !before.value !== !value) void waiters.fresh()?.then(sync); // a test starts and ends with an empty list
  if (key === "landslide" && !before.value !== !value) void waiters.freshSlopes();
  if (key === "jal") updateRiver(!dragged && !before.value && value > 0);
  // The main desk already shows every hazard. From another one, passing a limit opens the hazard that did.
  if (crossed && !shown && !await selectDesk(city.id,key)) { meters.set(city.id,key,before.value); return false; }
  render();
  const active = meters.get(city.id,key).active;
  if (shown && before.active !== active) { draw(); rehearse(); }
  if (before.active && !active) {
    while (arriving) await new Promise((done) => setTimeout(done, 60));
    asked.delete(city.id + key);
    const last = data.tests[0]?.id;
    await sync();
    say(signs[key].name + (data.tests[0]?.id === last ? " test stopped" : " test ended · Saved under Activity"));
  }
  if (crossed) say("Test threshold reached · " + city.name + " · " + signs[key].name);
  return true;
}
/** Live means only real data. A slider above zero is already a test, even before it reaches its limit. */
function showMode(moving = false) {
  const now = !moving && meters.idle(city.id) && !inCity.some(isMadeUp);
  document.body.dataset.mode = now ? "monitor" : "test";
}
/** The dashboard of the desk on screen, from the top. */
function home() {
  setWide(false);
  aim(false);
  selected = "";
  sending = null;
  tab = "dashboard";
  render();
  frame();
  $("desk").scrollTop = 0;
}
/** One press back to live monitoring: every test of this city ends and the whole city shows its public feeds.
 *  The feeds never stopped. Reports from residents stay. */
async function goLive() {
  if (!city || switching) return;
  for (let n = 0; busy && n < 20; n++) await new Promise((done) => setTimeout(done, 150));
  const touched = !meters.idle(city.id), running = Object.keys(peharas).filter((k) => testing(k) || inCity.some((i) => isMadeUp(i) && keyOf(i) === k)), id = city.id;
  if (meters.get(id, "jal").value) void waiters.fresh()?.then(sync);
  if (meters.get(id, "landslide").value) void waiters.freshSlopes();
  for (const { key } of profiles) meters.set(id, key, 0);
  previewRise = null;
  updateRiver();
  clearInterval(drill);
  while (arriving) await new Promise((done) => setTimeout(done, 60));
  try {
    for (const pehara of running) {
      await request("practice/end", { city: id, pehara, all: true });
      started.delete(id + pehara);
    }
  }
  catch (error) { return say("Could not end the test. " + error.message, true); }
  void monitor.refresh();
  if (shield === "all") { await sync(); home(); } else if (!await selectDesk(city.id, "all")) return;
  navigate("monitoring");
  say((localMaps ? "Feeds off" : "Live monitoring") + (running.length || touched ? " · The test has ended" : ""));
}
/** Puts a city on the desk, wearing one of the Peharas. */
function enter(id, key) {
  trying = null;
  previewRise = null;
  const moved = city?.id !== id;
  leave(true);
  city = cityOf(id);
  shield = key;
  pehara = deskOf(key);

  sessionStorage.peharaCity = id;
  monitor.select(city,key);
  const inScene = (k) => scene(city, k, places, written).reports.map((r) => [r.report.clientReportId, r]);
  facts = new Map(Object.keys(peharas).flatMap(inScene));
  madeUp = new Set(facts.keys());
  updateLinks(id,key);
  const url = new URL(location.href);
  url.searchParams.delete("practice");
  url.searchParams.set("city", id);
  url.searchParams.set("hazard", key);
  history.replaceState(null, "", url);
  $("support").href = "/support" + url.search;
  document.body.dataset.pehara = key === "all" ? "pehara" : key;
  document.body.dataset.view = "desk";
  // One hazard has its monitoring above the map. All of them together have it beside the map.
  document.body.dataset.one = String(key !== "all");
  document.body.dataset.city = id;
  $("directory").replaceChildren();
  $("workspace").textContent = localMaps ? "Feeds off" : "";

  opened = "all";
  selected = ""; sending = null; tab = moved ? "analysis" : "dashboard"; scope = "open"; level = ring = via = only = term = ""; page = null; depth = 0; drawn = heat = "";
  networkCase = "";
  filters.scope = "open"; filters.query = "";
  on = new Set(pehara.layers.filter(key => ["crews","closures","quakes"].includes(key)));
  river.close(true);
  river.button.hidden = !gauged();
  overlays();
  if (moved) { map?.setCity({ center: city.center, radiusKm: 45, name: city.name }); map?.home(true); }
  render();
  draw();
  frame();
  if (!localMaps) waiters.look(id === "hyderabad" ? id : null);
  setTimeout(() => { if (!selected && !switching && id===city?.id && key===shield) frame(); }, 90);
  rehearse();
}
async function travel(id, key = shield) {
  if (document.body.dataset.view === "desk" && city?.id === id) return;
  const next = cityOf(id);
  await load({ ready: async () => { await openMap(); await selectDesk(id,key); }, text: "Opening " + next.name + "…" });
}
function choose() {
  leave(true);
  aim(false);
  clearInterval(drill);
  $("toast").hidden = true;
  watches.leave();
  monitor.stop();
  delete sessionStorage.peharaCity;
  document.body.dataset.view = "directory";
  document.title = "Pehara control room";
  $("workspace").textContent = "Control room";
  $("directory").replaceChildren(directory(city?.id ?? "hyderabad", { wears, open: (id) => void travel(id) }));
  selected = ""; city = null;
}
// ---------- Start ----------
document.body.prepend(pigments());
document.querySelector("link[rel=icon]").href = "/pehara/icon.svg";
$("top").prepend(h("button", {type:"button", class:"brand", "aria-label":"Pehara · Home", onclick:()=>navigate("analysis")},
  h("img", {src:"/pehara/wordmark.svg", alt:"Pehara",width:129,height:36})));
const available = ()=>!!city && !busy && !switching && !sending?.picking && !riding;
const shell = operatorShell({
  navigate, execute, map:()=>map, available, shortcuts,
  goal:()=>selected && !sending && !riding && chosen() ? point(chosen()) : null,
  reports:()=>inCity.filter(i=>!linked(i.id)).sort(byNeed).map(i=>({id:i.id,place:title(i),key:keyOf(i)})),
  openReport,
});
const entrance = doors({ go: navigate, place: title, waiting, status: (i) => state(i)[1] }), future = outlookSection();
$("desk").append(entrance.operations, entrance.monitoring, foldButton);
fold(false, false);
const inbox = arrivalsPanel({open:openReport, place: title, waiting, keyOf, simulated:isMadeUp, ago, available, popup:false});
const watches = watchPanel({ after: future.node,
  say, meters, setMeter, localMaps, acknowledged:render, endTests: goLive, moving(value, key) {
    showMode(value > 0);
    trying = key === seen() ? value : null;
    showEffect();
    if (key !== "jal" || !city) return;
    const focus = !(previewRise ?? meters.get(city.id,key).value) && value > 0;
    previewRise = value;
    updateRiver(focus);
  },
  switchTo: async key => {
    for (let n = 0; (busy || switching) && n < 24; n++) await new Promise((done) => setTimeout(done, 150)); // a press during a change waits its turn
    if (switching || busy || !city) return false;
    if (shield === "all") opened = key;
    else if (key !== shield && !await selectDesk(city.id,key)) return false;
    navigate("monitoring");
    return true;
  },
  reports: async (key) => { if (key !== shield && !(await selectDesk(city.id, key))) return; selected = ""; sending = null; aim(false); setWide(false);
    level = ring = via = term = ""; scope = "open"; tab = "emergencies"; render(); },
});
$("link").append(icon("warning", 16), "Offline, last saved view");
$("citiesButton").append(icon("cities", 19), h("span", {}, "All cities"));
$("citiesButton").onclick = choose;
const mapTool = (sign, name, onclick) => h("button", {
  type: "button", "aria-label": name, onclick,
}, mapIcon(sign, 22));
const fullMap = mapTool("map-expand", "Full map", () => {
  setWide(!document.body.classList.contains("wide"));
  $("desk").scrollTop = 0;
  setTimeout(frame, 60);
});
function setWide(wide) {
  if (document.body.classList.contains("wide") === wide) return;
  document.body.classList.toggle("wide", wide);
  fullMap.setAttribute("aria-label", wide ? "Exit full map" : "Full map");
  fullMap.replaceChildren(mapIcon(wide ? "map-collapse" : "map-expand", 22));
}
const fitMap = mapTool("map-fit", "Fit reports and crews", fitReports);
$("mapTools").append(
  fullMap,
  mapTool("map-plus", "Zoom in", () => map?.zoom(1)),
  mapTool("map-minus", "Zoom out", () => map?.zoom(-1)),
  fitMap,
);
$("atlas").querySelector(".credits summary").replaceChildren(mapIcon("map-info", 21));
$("atlas").append(rideBox, river.button, river.node, diveButton, reachedBy.node, strip.node, phones.bar, phones.box);
$("picking").append("Tap the place on the map", button("soft", null, "Cancel", () => { aim(false); render(); }));
document.addEventListener("pointerdown", (e) => { for (const d of menus()) if (!d.contains(e.target)) d.open = false; });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || document.querySelector("dialog[open]") || e.defaultPrevented || !city) return;
  const list = menus().find((d) => d.open);
  if (list) { list.open = false; list.querySelector("summary").focus(); } else if (riding) leave(); else if (river.open) { river.close(); river.button.focus(); } else if (sending?.picking) { aim(false); render(); } else if (sending) { sending = null; render(); } else if (selected) back(); else setWide(false);
});

const params = new URLSearchParams(location.search);
const saved = cityOf(params.get("city")) || cityOf(sessionStorage.peharaCity) || cityOf("hyderabad");
const first = commandKey(params.get("hazard"));
async function connect(step) {
  const file = (name) => fetch("/pehara/" + name, { signal: AbortSignal.timeout(12000) }).then((r) => r.json());
  step("Drawing " + saved.name + "…");
  [places, written] = await Promise.all([file("places.json"), file("practice.json").then((f) => f.cities), openMap()]);
  step("Fetching reports and crews…");
  await selectDesk(saved.id, first);
}

let stopSync;
function followSimulation() {
  const indicator = $("syncStatus");
  indicator.hidden = false;
  stopSync = practiceSync({
    path:"/api/command/live", since:data.cursor,
    headers:()=>({"x-session-id":session, authorization:"Bearer "+token}),
    reload:async changes=>{
      if (switching || busy) return false;
      await sync();
      if (offline) throw Error("Desk offline");
    },
    status:label=>{
      indicator.textContent = indicator.title = label;
      indicator.dataset.ready = String(label==="Connected");
    },
  });
}
await load({ ready:connect, text:"Opening the control room…" });
if (team) followSimulation();
// Age still changes on a quiet desk with no server events.
setInterval(() => {
  if (document.hidden || !city || switching) return;
  for (const node of document.querySelectorAll("[data-age]")) node.textContent = age(node.dataset.age);
  page?.tick?.();
}, 15000);
if (data) void openMap();
if (!localMaps) follow(async () => { const r = await fetch("/api/v1/seismograph", { cache: "no-store", signal: AbortSignal.timeout(9000) }); return r.ok ? r.json() : null; });
// The desk keeps watch while its tab is in the background. Browsers slow this down to about once a minute there.
setInterval(() => { if (!team && !switching && data && city && !busy) void sync(); }, 3000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { unseen = 0; if (data && city) render(); } });
/** Tells the server which tests this window runs, so another window does not end them. */
setInterval(() => {
  if (city && !switching && !offline) for (const { key } of profiles) if (testing(key)) { const id = city.id; request("practice/keep", { city: id, pehara: key, since: started.get(id + key) }).then((r) => { if (r.stopped) stopHere(id, key); }).catch(() => {}); }
}, 5000);
addEventListener("pagehide", () => {
  if (city && profiles.some(({ key }) => testing(key))) void fetch("/api/practice/leave", { method: "POST", keepalive: true, headers: { "x-session-id": session, "content-type": "application/json" }, body: "{}" }).catch(() => {});
});
/** The made-up crews of the city on screen take their next step. */
const stepped = new Map();
let stepping = false;
setInterval(async () => {
  if (switching || !data || !city || !map || document.hidden || offline || stepping) return;
  stepping = true;
  const epoch = modeEpoch;
  try {
    const at = city, ours = new Set(inView().flatMap((k) => sceneOf(k).crews.map((c) => c.name)));
    for (const i of data.incidents.filter((x) => x.report.region === at.id && open(x) && x.unitId)) { // also those of a Pehara that is not on screen
      if (epoch !== modeEpoch) break;
      // The crews of one report answer one after the other, each on what the last one changed.
      let revision = i.revision;
      for (const job of runsOf(i)) {
        const u = data.units.find((x) => x.id === job.unitId);
        if (!u) continue;
        if (team) {
          // Follow crew reports without simulating acceptance, positions or pickups.
          if (job.lastPosition && i.verifiedPoint && job.status !== "assigned") watch(job, u);
          continue;
        }
        if (!ours.has(u.name) || driven(u.name)) { if (job.status !== "assigned") watch(job, u); continue; } // somebody else drives, the desk watches
        if (stepped.get(job.key) === i.revision) continue;
        const move = nextMove(job, u, known4(i).blocked), done = move && (await send({ ...job, revision }, u, move).catch((error) => console.warn(error.message)));
        if (done) { stepped.set(job.key, i.revision); revision = done.revision ?? revision; }
      }
    }
  } finally {
    stepping = false;
  }
}, 3500);
/* Pehara, jury build of 26 December 2026. */
