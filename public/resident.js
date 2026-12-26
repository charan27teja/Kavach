import { h } from "./dom.js";
import { face, icon, picture } from "./command-art.js";
import { cityOf, cities } from "./command-cities.js";
import { peharas, shields as allShields, shieldFor } from "./hazards.js";
import { vessel } from "./vessel.js";
import { metres } from "./roads.js";
import { residentMap } from "./resident-map.js";
import { voiceNote } from "./resident-voice.js";
import { client, deliver, discard, listen, pending, request, residentHeaders } from "./resident-client.js";
import { practiceSync } from "./practice-sync.js";
import { incidentTimeline } from "./exercise-client.js";

const $ = id => document.getElementById(id);
const shields = allShields.filter(key => key !== "agni");
const btn = (text, symbol, onclick, cls = "soft") => h("button", { type: "button", class: cls, onclick }, symbol && icon(symbol), text);
const heading = text => h("h1", { tabindex: "-1" }, text);
const pair = (...children) => h("div", { class: "pair" }, ...children);
const coords = point => point.lat.toFixed(5) + ", " + point.lng.toFixed(5);
const words = {
  jal: ["Flood assistance", "Report flooding", "Water depth", "flooding"],
  agni: ["Fire assistance", "Report a fire", "Fire spread", "a fire"],
  bhu: ["Earthquake assistance", "Report damage", "Building damage", "earthquake damage"],
};
const urgency = [["critical", "Critical · immediate danger"], ["urgent", "High · need help soon"], ["standard", "Moderate · no immediate danger"]];
const state = { delivered: "Received by the desk", acknowledged: "Reviewed by the desk", assigned: "Crew assigned",
  accepted: "Crew accepted", in_progress: "Rescue in progress", rescued: "Rescue complete" };
const query = new URLSearchParams(location.search);
// Inside the Android app the page has no header of its own, and the large buttons come first.
const inApp = query.get("app") === "1", asked = location.hash;
document.documentElement.classList.toggle("app", inApp);
let key = [query.get("pehara"), query.get("kavach") /* old name, in saved links and in the first app */, localStorage.residentShield].find(k => shields.includes(k)) || "jal";
let city = cityOf(query.get("city")) || cityOf(localStorage.residentCity) || cityOf("hyderabad");
let point = null, accuracy, nearbyText = "", page, clip, controller, sending = false, locating = false, locationTicket = 0;
let reports = [], outbox = [], disconnected = false, messageTimer, retrying = false;
const links = new Set();
function notify(message, bad = false) {
  clearTimeout(messageTimer);
  $("toast").className = bad ? "bad" : "";
  $("toast").textContent = message;
  $("toast").hidden = false;
  messageTimer = setTimeout(() => { $("toast").hidden = true; }, 4600);
}
const atlas = residentMap({ notify, changeCity, onPin: setPoint, nearby: message => {
  nearbyText = message;
  if ($("nearby")) $("nearby").textContent = message;
} });
document.querySelector(".emergency")?.prepend(icon("call", 18));
document.querySelector(".end .plain")?.prepend(icon("shield", 19));
function header() {
  document.body.dataset.pehara = key;
  document.title = peharas[key].prefix + "Pehara · " + words[key][0];
  document.querySelector("link[rel=icon]").href = face(key);
  $("switch").replaceChildren(h("summary", { "aria-label": peharas[key].prefix + "Pehara, change disaster" }, icon(peharas[key].map.icon, 21), h("span", {}, peharas[key].prefix + "Pehara"), icon("down", 17)),
    h("div", { class: "drop shields" }, shields.map(k => h("button", { type: "button", "data-pehara": k,
      "aria-current": String(k === key), onclick: () => {
        $("switch").open = false;
        if (k === key || !canLeave()) return;
        key = k;
        localStorage.residentShield = key;
        header();
        home();
      } }, h("img", { src: face(k), alt: "" }), h("span", {}, h("strong", {}, peharas[k].prefix + "Pehara"),
        h("small", {}, peharas[k].danger)), k === key && icon("check")))));
  atlas.configure(city, key, point);
}
function canLeave() {
  const form = document.querySelector(".report-form"), written = !!clip?.audio || !!clip?.busy || ["details", "landmark", "phone"].some((name) => form?.elements[name]?.value.trim());
  return !sending && (page !== "form" || !written || confirm("Leave this report and discard the draft?"));
}
function changeCity(next) {
  if (sending || next === city) return;
  city = next;
  localStorage.residentCity = next.id;
  clearPoint();
  atlas.configure(city, key, null);
  showLocation();
}
// The bar at the bottom of the app opens parts of the page by their address, and reads there which one is open.
let shown = "home", part = "home";
const parts = { home: () => home(), reports: () => mine(), speak: () => reportForm(false, true) };
function follow(name = location.hash.slice(1)) {
  if (name === shown || !Object.hasOwn(parts, name)) return;
  if (!canLeave()) return history.replaceState(null, "", "#" + shown);
  controller?.abort();
  clip?.reset();
  clip = null;
  parts[name]();
}
function render(next, ...children) {
  part = next === "mine" ? "reports" : next === "form" ? (children[1]?.textContent === "Speak to report" ? "speak" : "report") : "home";
  for (const url of links) URL.revokeObjectURL(url);
  links.clear();
  atlas.collapse();
  page = next;
  if (inApp) history.replaceState(null, "", "#" + (shown = part));
  $("resident").replaceChildren(connection, ...children.flat().filter(Boolean));
  status();
  $("panel").scrollTop = 0;
  $("resident").querySelector("h1")?.focus({ preventScroll: true });
}
function clearPoint() {
  locationTicket++;
  locating = false;
  point = null;
  atlas.setPin(null);
  showLocation();
}
function setPoint(pin) {
  locationTicket++;
  locating = false;
  point = { lat: pin.lat, lng: pin.lng };
  accuracy = pin.accuracy;
  if ($("unknown")) $("unknown").checked = false;
  atlas.setPin(point);
  showLocation();
}
function locate() {
  if (locating || sending) return;
  if (!navigator.geolocation) return notify("GPS unavailable. Set a map pin or enter a landmark.", true);
  const id = ++locationTicket;
  locating = true;
  showLocation();
  navigator.geolocation.getCurrentPosition(({ coords: c }) => {
    if (id !== locationTicket) return;
    const pin = { lat: c.latitude, lng: c.longitude };
    const nearest = cities.reduce((a, b) => metres(a.center, pin) < metres(b.center, pin) ? a : b);
    if (nearest !== city && metres(city.center, pin) > 45000 && confirm("Use " + nearest.name + " as the desk for this pin?")) changeCity(nearest);
    setPoint({ ...pin, accuracy: c.accuracy });
  }, () => {
    if (id !== locationTicket) return;
    locating = false;
    showLocation();
    notify("Location unavailable. Set a pin or enter a landmark.", true);
  }, { timeout: 10000, enableHighAccuracy: true });
}
function showLocation() {
  const box = $("location");
  if (!box) return;
  const unknown = $("unknown")?.checked;
  box.replaceChildren(h("div", { class: "where" }, icon(point ? "map-city" : "pin", 23),
    h("div", {}, h("strong", {}, locating ? "Finding your location…" : point ? coords(point) : "Your location"),
      h("small", {}, point ? (accuracy === undefined ? "Selected on map" : "Device location · ±" + Math.round(accuracy) + " m") : unknown ? "Location unknown" :
        page === "home" ? "Check nearby reports or request help." : city.name + " · Use GPS or set a map pin")),
    point && btn("Clear", null, clearPoint, "link")),
    pair(btn(point ? "Use GPS" : "Use my location", "center", locate), btn(point ? "Move pin" : "Set pin", "pin", () => atlas.pick())),
    h("small", { id: "nearby" }, nearbyText));
  if ($("landmark")) {
    $("lostNote").hidden = !unknown;
    $("landmark").required = !point && !unknown;
    $("landmarkLabel").textContent = "Landmark or address" + ($("landmark").required ? "" : " · optional");
  }
  if ($("submitReport")) $("submitReport").disabled = sending || locating || !!clip?.busy;
}
const locationBox = () => h("section", { id: "location", "aria-label": "Location" });
const disclaimer = () => h("small", { class: "disclaimer" }, icon("info", 16), "If life is in danger, call 112.");
function home() {
  if (page === "mine") clearPoint();
  controller?.abort();
  clip?.reset();
  clip = null;
  const model = key === "jal" ? vessel(64, 218) : picture(peharas[key].ride, true);
  render("home",
    h("div", { class: "scene", "aria-hidden": "true" }, h("div", { class: "sky on", "data-pehara": key }), model),
    heading(words[key][0]), locationBox(),
    h("button", { class: "speak", type: "button", onclick: () => reportForm(false, true) },
      h("i", {}, icon("microphone", 27)), h("span", {}, "Speak to report", h("small", {}, "తెలుగు, हिन्दी, English"))),
    h("div", { class: "resident-actions" },
      btn("Request rescue", "rescue", () => reportForm(true), "rescue-button"),
      btn(words[key][1], peharas[key].map.icon, () => reportForm(false), "report-button")),
    h("div", { id: "mineLink" }), disclaimer());
  showLocation();
  refreshLink();
}
function refreshLink() {
  if (page !== "home") return;
  $("mineLink").replaceChildren(btn("My reports" + (reports.length ? " (" + reports.length + ")" : ""), "reports", mine, "link"),
    outbox.length ? h("small", {}, outbox.length + " waiting to send") : h("small", {}, disconnected ? "Desk offline" : deskStatus));
}

function reportForm(rescue, voice = false) {
  const clientReportId = crypto.randomUUID();
  const reportKey = key, info = peharas[key].map;
  const title = heading(voice ? "Speak to report" : rescue ? "Request rescue" : words[key][1]);
  const person = h("input", { type: "number", name: "people", min: 1, max: 999, inputmode: "numeric", value: 1 });
  const count = h("label", {}, "People needing rescue", person);
  const priority = h("select", { name: "priority" }, urgency.map(([value, text]) => h("option", { value }, text)));
  const submit = h("button", { type: "submit", id: "submitReport" });
  function setKind(next) {
    rescue = next;
    count.hidden = !rescue;
    person.required = rescue;
    person.disabled = !rescue;
    priority.value = rescue ? "urgent" : "standard";
    submit.className = rescue ? "rescue-button" : "go";
    submit.replaceChildren(icon("send"), rescue ? "Send rescue request" : "Send report");
  }
  setKind(rescue);
  const unknown = h("input", { id: "unknown", type: "checkbox", onchange: clearPoint });
  const place = h("input", { id: "landmark", name: "landmark", maxlength: 160, placeholder: "Building, road or nearby landmark" });
  const details = h("textarea", { name: "details", maxlength: 700, rows: 3, placeholder: "Describe what you see and who needs help." });
  controller = new AbortController();
  clip = voiceNote(() => {
    submit.disabled = sending || locating || clip.busy;
    details.required = voice && !clip.audio;
  }, controller.signal);
  details.required = voice;
  const err = h("p", { role: "alert" });
  const form = h("form", { class: "report-form", onsubmit: async event => {
    event.preventDefault();
    if (sending || locating || clip.busy) return;
    const fields = Object.fromEntries(new FormData(form));
    if (!point && !unknown.checked && !fields.landmark.trim()) {
      place.focus(); err.textContent = "Set a pin, enter a landmark or choose location unknown."; return;
    }
    if (voice && !clip.audio && !fields.details.trim()) {
      err.textContent = "Record a message or enter details first."; return;
    }
    if (point && metres(city.center, point) > 45000 && !confirm("This pin is outside " + city.name + ". Send it to this desk anyway?")) return;
    const grade = Number(fields.grade);
    const report = {
      clientReportId, region: city.id, hazard: peharas[reportKey].hazard,
      channel: clip.audio ? "voice" : "app", priority: fields.priority,
      people: rescue ? Number(fields.people) : null,
      details: [rescue ? "Rescue requested." : "Resident observed " + words[reportKey][3] + ".",
        grade ? info.key + " · " + info.steps[grade - 1] + "." : "", fields.details.trim()].filter(Boolean).join(" "),
      landmark: fields.landmark.trim() || undefined, point: point || undefined,
    };
    sending = true;
    form.inert = true;
    submit.textContent = "Sending…";
    try {
      const receipt = await deliver({ report, grade, phone: fields.phone.trim() || undefined, audio: clip.audio || undefined });
      controller.abort();
      clip.reset();
      clip = null;
      if (receipt) reports = [receipt, ...reports.filter(r => r.id !== receipt.id)];
      await refresh();
      mine();
      notify(receipt ? "Received by the desk." : "Saved on this device. Waiting to send.");
    } catch (error) {
      err.textContent = error.message;
      submit.replaceChildren(icon("send"), "Try again");
    } finally { sending = false; form.inert = false; }
  } },
    voice && h("label", {}, "Report type", h("select", { onchange: e => setKind(e.target.value === "rescue") },
      h("option", { value: "observe" }, words[key][1]), h("option", { value: "rescue" }, "Request rescue"))),
    voice && h("small", {}, "Record up to one minute in any language. Review it before sending it."),
    voice && clip.node,
    locationBox(),
    h("label", { class: "tick" }, unknown, "I don’t know where I am"),
    h("small", { class: "lost-note", id: "lostNote", hidden: true }, "Describe anything nearby. You can add a pin later from My reports."),
    h("label", {}, h("span", { id: "landmarkLabel" }), place), count, h("label", {}, "Urgency", priority),
    h("label", {}, words[key][2] + " · optional", h("select", { name: "grade" }, h("option", { value: 0 }, "Unsure or not visible"),
      info.steps.map((step, i) => h("option", { value: i + 1 }, step)))),
    h("label", {}, "What’s happening?", details),
    !voice && clip.node,
    h("label", {}, "Contact number · optional", h("input", { type: "tel", name: "phone", maxlength: 24, pattern: "[+0-9 \\(\\)\\-]*", placeholder: "Your number" })),
    h("small", {}, "Sending shares the report and any pin, contact or recording with the desk. Unsent reports stay on this device for retry."),
    err, submit);
  render("form", btn("Home", "prev", () => { if (canLeave()) home(); }, "back"), title, form);
  showLocation();
}

// Report receipts and progress belong to this resident browser only.
const connection = h("div", { id: "connection", role: "status" });
let offlineKit = "Preparing offline access…", offlineUnavailable = false, storageError = false, generation = 0;
let deskStatus = "Connecting…";
function status() {
  const offline = disconnected || !navigator.onLine;
  const failed = outbox.filter(row => row.failed).length;
  const attention = offline || storageError || outbox.length > 0 || offlineUnavailable;
  connection.hidden = !attention && page !== "mine";
  connection.classList.toggle("attention", attention);
  connection.textContent = [
    offline ? "Desk offline. Live updates unavailable." : deskStatus.replace(/\w$/, "$&."),
    storageError ? "Cannot read saved reports." : offlineKit,
    outbox.length && (outbox.length + " unconfirmed on this device."),
    failed && (failed + " need review in My reports."),
    outbox.length > failed && "Keep this page open or reopen it online to retry.",
  ].filter(Boolean).join(" ");
}
async function prepare() {
  if(document.querySelector('a[href="/quick"]'))
    navigator.serviceWorker?.register("/mobile-shell.js",{scope:"/quick"}).catch(()=>{});
  try {
    const registration = await navigator.serviceWorker.register("/resident-sw.js", { scope: "/resident" });
    const worker = registration.installing || registration.waiting;
    if (worker) await new Promise((resolve, reject) => {
      function check() {
        if (worker.state === "activated") resolve();
        if (worker.state === "redundant") reject();
      }
      worker.addEventListener("statechange", check);
      check();
    });
    offlineKit = "Offline access ready";
  } catch {
    offlineUnavailable = true;
    offlineKit = "Offline reopening unavailable. Keep this page open.";
  }
  status();
}
async function refresh() {
  const ticket = ++generation;
  const snapshot = () => JSON.stringify([reports, outbox.map(o => [o.id, o.failed]), disconnected]);
  const old = snapshot();
  try {
    const rows = await pending();
    if (ticket !== generation) return;
    outbox = rows;
    storageError = false;
  } catch { storageError = true; }
  status();
  try {
    if (!navigator.onLine) throw Error();
    const { incidents } = await client.queue();
    if (ticket !== generation) return;
    reports = incidents.reverse();
    disconnected = false;
  } catch { if (ticket !== generation) return; disconnected = true; }
  status();
  if (old !== snapshot()) {
    refreshLink();
    if (page === "mine") refreshList();
  }
}
async function retry(id) {
  if (!navigator.onLine) {
    if (id) notify("Offline. Reconnect to retry.", true);
    return;
  }
  if (retrying || sending) return;
  retrying = true;
  try {
    for (const row of await pending()) {
      if (id ? row.id !== id : row.failed) continue;
      if (await deliver(row.payload, true) === null) break;
    }
  } catch (error) { notify(error.message, true); }
  finally { retrying = false; await refresh(); }
}
function mine() {
  render("mine", btn("Home", "prev", home, "back"), heading("My reports"),
    h("p", {}, "Your requests and updates."),
    h("div", { id: "receipts" }));
  refreshList();
  void refresh();
}
function refreshList() {
  const box = $("receipts");
  if (!box) return;
  const entries = [];
  for (const row of outbox) entries.push(h("article", {}, h("strong", {}, row.failed ? "Desk rejected this report" : "Saved locally · not yet confirmed"),
    h("p", {}, row.payload.report.details), row.failed && h("p", {}, row.failed), pair(btn("Retry", "update", () => retry(row.id)),
      btn("Remove", "close", async () => {
        if (!retrying && confirm("Remove this unsent request from this device?")) { await discard(row.id); await refresh(); }
      }))));
  for (const item of reports) {
    const cached = document.getElementById("report-" + item.id);
    const version = [item.revision, item.status, item.rescued, item.outstanding, item.accessBlocked].join("/");
    const section = cached?.dataset.version === version ? cached : receipt(item);
    if (cached && cached!==section && cached.querySelector("details[open]"))
      section.querySelector("details").open=true;
    section.dataset.version = version;
    entries.push(section);
  }
  if (!entries.length) entries.push(h("p", {}, "Your rescue requests and disaster reports will appear here."));
  box.replaceChildren(...entries);
}
async function change(item, action, pin) {
  try {
    await request("v1/resident/" + item.id + "/changes", { action, point: pin });
    notify({ remind: "Desk reminded.", withdraw: "Report withdrawn.", locate: "Pin added." }[action]);
  } catch (error) { notify(error.message, true); }
  await refresh();
}
function receipt(item) {
  const { report, resident, status } = item;
  const k = shieldFor(report.hazard), info = peharas[k], where = cityOf(report.region);
  const hazardName = info?.map.name || (report.hazard==="cyclone" ? "Cyclone" : "Landslide");
  const pin = item.verifiedPoint ?? report.point ?? resident?.addedPoint;
  const closed = resident?.withdrawnAt || status === "rescued";
  const focus = () => {
    if (city !== where || (k && key !== k)) {
      point = null;
      city = where;
      if (k) key = k;
      header();
    }
    atlas.setPin(pin);
  };
  const actions = [];
  if (pin) actions.push(btn("Show pin", "pin", focus, "link"));
  if (!closed && resident) {
    if (!pin && !item.unitId) actions.push(btn("Add my location", "map-city", () => {
      focus();
      atlas.pick(p => {
        if (confirm("Share this pin with the desk?")) {
          atlas.setPin(p);
          void change(item, "locate", p);
        }
      });
    }, "link"));
    if (report.people) actions.push(btn("Still unresolved", "update", () => {
      if (Date.now() - Date.parse(resident.remindedAt) < 300000) notify("Already reminded. Try again in five minutes.");
      else void change(item, "remind");
    }, "link"));
    if (!item.unitId) actions.push(btn("Withdraw report", "close", () => {
      if (confirm("Withdraw this report from the desk?")) void change(item, "withdraw");
    }, "link withdraw"));
  }
  const date = new Date(item.receivedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return h("article", { id: "report-" + item.id },
    h("small", { class: "receipt-info" }, icon(info?.map.icon ?? "reports"), where.name, " · ", date, " · #", item.id.slice(0, 6)),
    h("h2", {}, report.landmark || hazardName + " report"),
    h("strong", { class: "progress" }, resident?.withdrawnAt ? "Withdrawn" : state[status]),
    report.people && !closed && h("ol", { class: "journey", "aria-label": "Rescue progress" },
      ["Sent", "Reviewed", "Assigned", "Accepted", "Rescuing", "Safe"].map((label, n) => {
        const stage = Object.keys(state).indexOf(status);
        return h("li", { class: n <= stage ? "reached" : "", "aria-current": n === stage ? "step" : null },
          h("i", {}, n <= stage && icon("check", 12)), label);
      })),
    report.people && h("p", {}, report.people + " requested · " + item.rescued + " rescued · " + item.outstanding + " remaining"),
    item.accessBlocked && h("strong", {}, "Crew access blocked"),
    h("p", {}, report.details),
    h("details",{},h("summary",{},"Incident history"),
      h("ol",{},incidentTimeline(item.events).map(line=>h("li",{},line)))),
    resident?.recording && btn("Play recording", "play", async e => {
      const target = e.currentTarget;
      try {
        const url = URL.createObjectURL(await listen(item.id));
        links.add(url);
        target.replaceWith(h("audio", { src: url, controls: true, "aria-label": "Report recording" }));
      } catch { notify("Could not load your recording.", true); }
    }, "link"),
    pin && h("small", {}, coords(pin)),
    item.lastPosition && btn("Last crew location", "map-fit", () => { focus(); atlas.focus(item.lastPosition.point); }, "link"),
    h("div", { class: "report-actions" }, actions));
}
header();
home();
if (inApp) { addEventListener("hashchange", () => follow()); follow(asked.slice(1)); }
status();
void prepare();
void refresh().then(() => { if (outbox.length) void retry(); });
window.addEventListener("online", () => retry());
window.addEventListener("offline", refresh);
window.addEventListener("pagehide", () => links.forEach(url => URL.revokeObjectURL(url)));
practiceSync({path:"/api/v1/live", headers:residentHeaders,
  status:label=>{ deskStatus=label; status(); refreshLink(); },
  reload:async()=>{
    if (sending || retrying) return false;
    if (outbox.some(row=>!row.failed) && navigator.onLine) await retry();
    else await refresh();
    if (disconnected) throw Error("Desk offline");
  }});
