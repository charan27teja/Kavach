// The driver's screen of one crew. It answers calls, drives the trip and reports its position to the desk.
// Practice only: the drive is simulated and says so. The desk treats this screen like any other crew's device.
import { h } from "./dom.js";
import { brand, calm, ease, icon, picture, ping } from "./command-art.js";
import { cities, cityOf } from "./command-cities.js";
import { peharas, kit, priorities, shields } from "./hazards.js";
import { scene } from "./practice.js";
import { link, pointAhead, unlink } from "./command-crew.js";
import { metres } from "./roads.js";
import { nextPace, pace, plan, Track } from "./tracks.js";
import { banner, eta, far, minutes } from "./ride.js";

const $ = (id) => document.getElementById(id), body = document.body, KEY = "unit:me";
const air = new BroadcastChannel("pehara-drive"), button = (cls, name, text, onclick, props = {}) => h("button", { type: "button", class: cls, onclick, ...props }, name && icon(name, 21), text);
let map, crew, client, job = null, track = null, drawn = "", busy = false, planning = false, bringing = 1, toastTimer;

const file = (name) => fetch("/pehara/" + name).then((r) => r.json());
const [places, written] = await Promise.all([file("places.json"), file("practice.json").then((f) => f.cities)]);
/** The crew with this name, and where it belongs. */
function find(name) {
  for (const city of cities) for (const key of shields) { const unit = scene(city, key, places, written).crews.find((c) => c.name === name); if (unit) return { ...unit, city, key, short: name.replace(city.name + " ", "") }; }
  return null;
}
function say(text) {
  const box = $("toast");
  clearTimeout(toastTimer);
  box.textContent = text;
  box.className = "bad";
  box.hidden = false;
  toastTimer = setTimeout(() => (box.hidden = true), 5000);
}
/** Shows one state of the sheet. It is only rebuilt when it says something else. */
function sheet(state, key, build) {
  if (drawn === state + key) return;
  const fresh = body.dataset.state !== state;
  drawn = state + key;
  body.dataset.state = state;
  $("sheet").replaceChildren(...build());
  body.style.setProperty("--sheet", $("sheet").offsetHeight + "px");
  if (fresh && !calm.matches) $("sheet").firstChild?.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: ease });
}

// ---------- Choosing a crew ----------
function choose(id = sessionStorage.peharaCity || "hyderabad") {
  const city = cityOf(id) ?? cities[0], worn = JSON.parse(localStorage.peharaWorn || "{}")[city.id] ?? city.pehara;
  body.dataset.pehara = worn;
  sheet("choose", city.id, () => {
    const mark = brand(worn);
    return [h("div", { class: "stack" }, mark, h("h1", {}, "Which crew are you?"),
      h("select", { "aria-label": "City", onchange: (e) => choose(e.target.value) }, cities.map((c) => h("option", { value: c.id, selected: c.id === city.id }, c.name))),
      ...[worn, ...shields.filter((k) => k !== worn)].map((key) => h("div", { class: "crewlist" }, h("h2", {}, peharas[key].prefix + "Pehara"), scene(city, key, places, written).crews.map((c) =>
        h("button", { type: "button", class: "row", onclick: () => { location.hash = encodeURIComponent(c.name); } }, picture(kit[c.equipment].model), h("span", { class: "about" }, h("strong", {}, c.name.replace(city.name + " ", "")), h("small", {}, kit[c.equipment].label + ", " + c.capacity + " places")), icon("next", 20))))))];
  });
}

// ---------- The trip ----------
const place = (i) => i.report.landmark || "The place on the map";
const at = () => job?.lastPosition?.point ?? crew.point;
const there = () => job && job.lastPosition && metres(job.lastPosition.point, job.verifiedPoint) < 25;
const turn = banner(), left = eta(), chip = h("span", { class: "chip" }, icon("info", 15), "Simulated drive");
async function prepare(avoid = []) {
  planning = true;
  const from = track && avoid.length ? track.where() : at(), way = await plan(from, job.verifiedPoint, avoid);
  planning = false;
  if (!job) return;
  track = new Track(way);
  track.tempo(pace());
  if (job.status === "assigned") track.hold();
  draw(); // the sheet first: the map leaves room for it
  picture_();
}
/** Sends what this crew did. The desk decides whether it still fits. */
async function tell(command) {
  busy = true;
  try { job = await client.update(job, command); return true; }
  catch (error) {
    if (error.status === 401) { unlink(crew.name); client = await link(crew.name); }
    else if (error.status !== 409) say("No connection to the desk. Trying again.");
    return false;
  } finally { busy = false; }
}
async function refresh() {
  if (!client || busy) return;
  let list;
  try { list = (await client.queue()).incidents; } catch (error) { if (error.status === 401) { unlink(crew.name); client = await link(crew.name).catch(() => client); } return; }
  if (busy) return;
  const mine = list.find((i) => i.status !== "rescued" && i.unitId && i.verifiedPoint);
  if (mine?.id !== job?.id) { job = mine ?? null; track = null; bringing = 1; map?.follow(null); if (job) { await prepare(); if (job && job.status !== "assigned") ride(); } else picture_(); }
  else if (mine && mine.revision > job.revision) job = mine;
  draw();
}
/** Reports the position, as a phone in the vehicle would. */
async function report() {
  if (!job || !track || planning || busy || job.status === "assigned" || there()) return;
  const { done } = track.read(), here = track.where();
  await tell({ action: "progress", rescued: job.rescued, accessBlocked: false, position: done ? job.verifiedPoint : { lat: here.lat, lng: here.lng } });
  draw();
}
async function accept() {
  if (!(await tell({ action: "accept" }))) return refresh();
  track?.hold(false);
  ride();
  draw();
  navigator.wakeLock?.request("screen").catch(() => {}); // the screen stays on during the drive
}
async function blocked() {
  const here = track.where(), ahead = pointAhead(track, 45);
  track.hold();
  $("sheet").querySelector(".goal .soft").disabled = true;
  if (!(await tell({ action: "progress", rescued: job.rescued, accessBlocked: true, position: { lat: here.lat, lng: here.lng } }))) { track.hold(false); return refresh(); }
  await prepare([ahead]);
  ride();
}
async function safe() {
  const total = job.report.people, n = job.rescued + bringing;
  if (!(await tell({ action: "progress", rescued: n, accessBlocked: false, position: job.verifiedPoint }))) return refresh();
  bringing = 1;
  if (total !== null && n >= total) { const said = place(job); job = null; track = null; map?.follow(null); picture_(); sheet("done", said, () => [h("div", { class: "well" }, h("i", {}, icon("check", 46)), h("h1", {}, "Everyone is safe"), h("p", {}, said), h("p", {}, "Thank you."))]); busy = true; setTimeout(() => { busy = false; void refresh(); }, 5000); return; }
  draw();
}

// ---------- The map ----------
function picture_() {
  if (!map) return;
  const mine = { ...crew.point, heading: 24 }, list = [{ key: KEY, signature: crew.name, point: track ? track.where() : at(), live: track ? (now) => track?.where(now) ?? mine : () => mine, turned() {}, fit: true,
    build: () => h("div", { class: "spot" }, h("div", { class: "pin crew" }, h("span", { class: "body" }, picture(kit[crew.equipment].model)))) }];
  if (job) list.push({ key: "goal", signature: job.id + job.report.priority, point: job.verifiedPoint, fit: true, build: () => h("div", { class: "spot" }, h("div", { class: "pin report named " + job.report.priority }, h("span", { class: "body" }, ping(job.report.priority, 24)), h("span", { class: "name" }, place(job)))) });
  const t = track?.trip, last = t && { lat: t.lat.at(-1), lng: t.lng.at(-1) }, solid = $("map").dataset.fleet;
  const legs = !t ? [] : t.straight ? [{ key: KEY, color: "#1966fa", points: [at(), job.verifiedPoint] }] : solid ? (t.gap.to > 14 ? [{ color: "#1966fa", points: [last, job.verifiedPoint] }] : []) : [{ key: KEY, color: "#1966fa", points: [...Array.from({ length: Math.ceil(t.s.length / 5) }, (_, i) => ({ lat: t.lat[i * 5], lng: t.lng[i * 5] })), job.verifiedPoint] }];
  map.pins(list, legs);
  map.convoy([{ id: KEY, kind: crew.equipment, point: crew.point, heading: 24, track }]);
  if (!map.riding()) overview();
}
function overview() {
  if (!map) return;
  map.pad({ top: 150, bottom: Math.min(420, $("sheet").offsetHeight + 24) });
  if (job && track) map.fit([track.where(), job.verifiedPoint]); else map.focus(crew.point, 16.8);
}
function ride() { map?.follow(KEY, { loose: draw, low: () => $("sheet").offsetHeight, zoom: 17.6 }); draw(); }

function draw() {
  if (!crew) return;
  const hud = [];
  if (!job) { if (body.dataset.state !== "done" || !busy) sheet("ready", "", () => [h("div", { class: "lead-in" }, picture(kit[crew.equipment].model, true), h("span", {}, h("h1", {}, crew.short), h("p", {}, "Ready. The desk will call you.")), h("button", { type: "button", class: "round", title: "Another crew", "aria-label": "Another crew", onclick: () => { location.hash = ""; } }, icon("again", 22)))]); }
  else if (job.status === "assigned") {
    const t = track?.trip;
    sheet("asked", job.id + !!t, () => [h("div", { class: "stack" }, h("div", { class: "lead-in" }, ping(job.report.priority, 32), h("span", {}, h("h1", {}, place(job)), h("p", {}, priorities[job.report.priority].label))),
      h("div", { class: "facts" }, h("span", {}, h("strong", {}, t ? minutes(t.seconds) + " min" : "…"), "away"), h("span", {}, h("strong", {}, t ? far(t.total) : "…"), "by road"), h("span", {}, h("strong", {}, job.report.people === null ? "?" : String(job.report.people)), job.report.people === 1 ? "person" : "people")),
      h("q", { class: "said" }, job.report.details), button("go big answer", "follow", "Accept", accept))]);
  } else if (there()) {
    const total = job.report.people, open = total === null ? 99 : total - job.rescued;
    bringing = Math.max(1, Math.min(bringing, open));
    sheet("there", job.id + job.rescued + bringing, () => [h("div", { class: "stack" }, h("div", { class: "goal" }, ping(job.report.priority, 18), h("span", {}, place(job))),
      h("div", { class: "counter" }, h("button", { type: "button", "aria-label": "One less", disabled: bringing <= 1, onclick: () => { bringing--; draw(); } }, "−"), h("span", {}, h("strong", {}, String(bringing)), total === null ? (job.rescued ? job.rescued + " safe so far" : "brought out") : job.rescued ? job.rescued + " of " + total + " safe" : "of " + total + " people"), h("button", { type: "button", "aria-label": "One more", disabled: bringing >= open, onclick: () => { bringing++; draw(); } }, "+")),
      button("go big safe", "check", bringing === 1 ? "1 person is safe" : bringing + " people are safe", safe))]);
  } else {
    hud.push(turn.node);
    sheet("going", job.id, () => [h("div", { class: "stack" }, h("div", { class: "going" }, left.node, h("button", { type: "button", class: "round tempo", title: "Speed of the practice", onclick: (e) => { nextPace(); track?.tempo(pace()); e.currentTarget.textContent = pace() + "×"; } }, pace() + "×"),
      h("button", { type: "button", class: "round view", onclick: () => { if (map.riding()) { map.follow(null); overview(); } else ride(); draw(); } })), h("div", { class: "ways" }),
      h("div", { class: "goal" }, ping(job.report.priority, 18), h("span", {}, place(job)), button("soft", "cone", "Road blocked", blocked)))]);
    const view = $("sheet").querySelector(".view"), riding = !!map?.riding(), sign = riding ? "expand" : "follow";
    if (view.dataset.sign !== sign) { view.dataset.sign = sign; view.title = riding ? "Show the whole way" : "Back to the drive"; view.setAttribute("aria-label", view.title); view.classList.toggle("on", !riding); view.replaceChildren(icon(sign, 24)); }
    const block = $("sheet").querySelector(".goal .soft");
    block.disabled = planning || !!track?.trip.straight;
  }
  if (job) hud.push(chip);
  if ($("hud").childElementCount !== hud.length || hud.some((n, i) => $("hud").children[i] !== n)) $("hud").replaceChildren(...hud);
  tick();
}
function tick() {
  if (body.dataset.state !== "going" || !track) return;
  const now = performance.now();
  turn.update(track, now);
  left.update(track, now);
  $("sheet").querySelector(".ways").style.setProperty("--p", (track.read(now).s / track.trip.total).toFixed(4));
}

// ---------- Start ----------
async function open() {
  const name = decodeURIComponent(location.hash.slice(1));
  if (crew) return void location.reload(); // another crew starts clean
  crew = name ? find(name) : null;
  if (!crew) return choose();
  $("sheet").textContent = "Signing in " + crew.short + "…";
  body.dataset.pehara = crew.key;
  document.title = crew.short + ", " + peharas[crew.key].prefix + "Pehara";
  try { client = await link(crew.name); } catch (error) { crew = null; $("sheet").replaceChildren(h("div", { class: "stack" }, h("h1", {}, "This crew is not on the desk yet"), h("p", {}, "Open its city in the control room first."), button("go big", "again", "Try again", () => location.reload()))); console.warn(error.message); return; }
  air.postMessage({ crew: crew.name });
  setInterval(() => air.postMessage({ crew: crew.name }), 2000);
  addEventListener("pagehide", () => air.postMessage({ crew: crew.name, bye: true }));
  const { createMap } = await import("./map.js");
  map = await createMap($("map"), { mode() {}, select() {}, pick() {} });
  map.setCity({ center: crew.city.center, radiusKm: 45, name: crew.city.name });
  new MutationObserver(picture_).observe($("map"), { attributeFilter: ["data-fleet"] });
  picture_();
  draw();
  await refresh();
  setInterval(refresh, 2500);
  setInterval(report, 3000);
  setInterval(tick, 300);
}
addEventListener("hashchange", open);
void open();
