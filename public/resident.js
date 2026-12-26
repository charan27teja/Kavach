import { h } from "./dom.js";
import { face, icon, picture } from "./command-art.js";
import { cityOf, cities } from "./command-cities.js";
import { artOf, carded, desks, keyFor, residentKey } from "./hazard-desks.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { safetyCard } from "./resident-outlook.js";
import { series } from "./live-series.js";
import { dangerView } from "./danger-view.js";
import { keyOf, levelWords, verdict } from "./danger.js";
import { vessel } from "./vessel.js";
import { metres } from "./roads.js";
import { residentMap } from "./resident-map.js";
import { voiceNote } from "./resident-voice.js";
import { client, deliver, discard, listen, pending, request, residentHeaders } from "./resident-client.js";
import { practiceSync } from "./practice-sync.js";
import { incidentTimeline } from "./exercise-client.js";

const $ = id => document.getElementById(id);
const btn = (text, symbol, onclick, cls = "soft") => h("button", { type: "button", class: cls, onclick }, symbol && icon(symbol), text);
const heading = text => h("h1", { tabindex: "-1" }, text);
const pair = (...children) => h("div", { class: "pair" }, ...children);
const coords = point => point.lat.toFixed(5) + ", " + point.lng.toFixed(5);
const words = {
  jal: ["Flood assistance", "Report flooding", "Water depth", "flooding"],
  bhu: ["Earthquake assistance", "Report damage", "Building damage", "earthquake damage"],
  cyclone: ["Cyclone assistance", "Report storm damage", "Storm damage", "storm damage"],
  landslide: ["Landslide assistance", "Report a landslide", "Ground movement", "a landslide"],
};
const urgency = [["critical", "Critical · immediate danger"], ["urgent", "High · need help soon"], ["standard", "Moderate · no immediate danger"]];
const state = { delivered: "Received by the desk", acknowledged: "Reviewed by the desk", assigned: "Crew assigned",
  accepted: "Crew accepted", in_progress: "Rescue in progress", rescued: "Rescue complete" };
const query = new URLSearchParams(location.search);
// Inside the Android app the page has no header of its own, and the large buttons come first.
const inApp = query.get("app") === "1", asked = location.hash;
document.documentElement.classList.toggle("app", inApp);
let key = residentKey(query.get("pehara"), query.get("kavach") /* old name, in saved links and in the first app */, localStorage.residentShield);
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
// The same public forecast as the control room, and whether a practice test runs in this city.
const safety = safetyCard();
// The separate entry for phones has the forecast and the warnings, but no live voice.
const entry = !!document.querySelector('a[href="/quick"]');
let tests = [];
function showTests() {
  const running = tests.map(k => signs[k]?.name).filter(Boolean);
  atlas.setTesting(tests.includes(key));
  document.body.dataset.mode = running.length ? "test" : "monitor";
  safety.test(running);
}
async function forecast() {
  const where = city;
  const snapshot = await request("v1/environment/" + where.id).catch(() => null);
  if (where !== city) return;
  // The server may still be fetching its first forecast. Ask again soon instead of calling it missing.
  if (Object.values(snapshot?.feeds ?? {}).some(feed => feed.status === "loading")) return void setTimeout(forecast, 3000);
  safety.update(snapshot, city.name);
  if (snapshot) hazards.update({ feeds: series(snapshot), city });
}
/** The warnings that an officer has sent. The last ones stay while the desk does not answer. */
let warnings = [];
async function warned() {
  const answer = await request("v1/alerts" + (inApp ? "?in=app" : "")).catch(() => null);
  if (!answer) return;
  warnings = answer.alerts;
  hazards.update({ alerts: warnings });
  showWarning();
}
function showWarning() {
  const box = $("warned");
  if (!box) return;
  const now = verdict(warnings, point), a = now.alert;
  box.hidden = !a;
  safety.node.hidden = !!a; // "calm" beside a warning would only confuse
  if (!a) return;
  box.className = "warned l" + a.level;
  box.replaceChildren(h("strong", {}, hazardSign(keyOf[a.hazard], 23), signs[keyOf[a.hazard]].name + ": " + levelWords[a.level].toLowerCase()), h("small", {}, a.place + ". " + now.title + (now.ask ? "" : ".") + " Tap to see the map." + (a.test ? " (Test)" : "")));
}
async function checkTests() {
  if (entry) return;
  const where = city;
  const answer = await request("v1/tests/" + where.id).catch(() => null);
  if (where !== city || !answer) return;
  tests = answer.running.filter(k => carded.includes(k));
  showTests();
}
const atlas = residentMap({ notify, changeCity, onPin: setPoint, nearby: message => {
  nearbyText = message;
  if ($("nearby")) $("nearby").textContent = message;
} });
const hazards = dangerView({ atlas, notify, where: () => point, locate, help: () => reportForm(true) });
$("atlas").append(hazards.node);
document.querySelector(".emergency")?.prepend(icon("call", 18));
document.querySelector(".end .plain")?.prepend(icon("shield", 19));
function header() {
  document.body.dataset.pehara = key;
  document.title = "Pehara · " + words[key][0];
  document.querySelector("link[rel=icon]").href = face(artOf(key) === key ? key : "pehara");
  $("switch").replaceChildren(h("summary", { "aria-label": signs[key].name + ", change disaster" }, hazardSign(key, 21), h("span", {}, signs[key].name), icon("down", 17)),
    h("div", { class: "drop shields" }, carded.map(k => h("button", { type: "button", "data-pehara": k,
      "aria-current": String(k === key), onclick: () => {
        $("switch").open = false;
        if (k === key || !canLeave()) return;
        key = k;
        localStorage.residentShield = key;
        header();
        home();
      } }, h("i", { class: "hazard-chip", style: { "--ink": signs[k].hue } }, hazardSign(k, 23)), h("span", {}, h("strong", {}, signs[k].name),
        h("small", {}, words[k][1])), k === key && icon("check")))));
  atlas.configure(city, key, point);
  showTests();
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
  tests = [];
  showTests();
  safety.clear(city.name);
  void forecast();
  void checkTests();
  showLocation();
}
// The bar at the bottom of the app opens parts of the page by their address, and reads there which one is open.
let shown = "home", part = "home";
const parts = { home: () => home(), map: () => openMap(), reports: () => mine(), speak: () => entry ? reportForm(false, true) : void speak() };
function follow(name = location.hash.slice(1)) {
  if (name === shown || !Object.hasOwn(parts, name)) return;
  if (!canLeave()) return history.replaceState(null, "", "#" + shown);
  controller?.abort();
  clip?.reset();
  clip = null;
  parts[name]();
}
/** The map of hazards takes the whole screen. Its words stand on the map itself. */
function openMap() {
  render("map", heading("Danger map"));
  void hazards.show(city);
  // The app asks the phone itself. In a browser nobody is asked before they press the button.
  if (!point) { if (inApp) locate(); else void navigator.permissions?.query({ name: "geolocation" }).then((p) => { if (p.state === "granted" && shown === "map") locate(); }).catch(() => {}); }
}
function render(next, ...children) {
  if (next !== "map") hazards.hide();
  part = next === "map" ? "map" : next === "mine" ? "reports" : next === "form" ? (children[1]?.textContent === "Speak to report" ? "speak" : "report") : "home";
  for (const url of links) URL.revokeObjectURL(url);
  links.clear();
  atlas.collapse();
  page = next;
  if (inApp) history.replaceState(null, "", "#" + (shown = part)); else shown = part;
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
  hazards.update({});
  showWarning();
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
        page === "home" ? "Share it to get help faster." : city.name + " · Use GPS or set a map pin")),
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
const disclaimer = () => h("small", { class: "disclaimer" }, icon("info", 16), "This desk is not connected to the emergency services. In danger, call 112.");
function home() {
  if (page === "mine") clearPoint();
  controller?.abort();
  clip?.reset();
  clip = null;
  const model = key === "jal" ? vessel(64, 218) : picture(desks[key].ride, true);
  render("home",
    h("div", { class: "scene", "aria-hidden": "true" }, h("div", { class: "sky on", "data-pehara": artOf(key) }), model),
    h("button", { type: "button", id: "warned", class: "warned", hidden: true, onclick: openMap }), safety.node,
    heading(words[key][0]), locationBox(),
    h("button", { class: "speak", type: "button", onclick: speak },
      h("i", {}, icon("microphone", 27)), h("span", {}, "Speak to report", h("small", {}, "తెలుగు, हिन्दी, English"))),
    h("div", { class: "resident-actions" },
      btn("Request rescue", "rescue", () => reportForm(true), "rescue-button"),
      btn(words[key][1], desks[key].map.icon, () => reportForm(false), "report-button")),
    btn("Danger map", "map-city", openMap, "soft see-map"), h("div", { id: "mineLink" }), disclaimer());
  showLocation();
  showWarning();
  refreshLink();
}
function refreshLink() {
  if (page !== "home") return;
  $("mineLink").replaceChildren(btn("My reports" + (reports.length ? " (" + reports.length + ")" : ""), "reports", mine, "link"),
    outbox.length ? h("small", {}, outbox.length + " waiting to send") : h("small", {}, disconnected ? "Desk offline" : deskStatus));
}

/** The assistant fills the report during a call. A recording remains available if the connection fails. */
async function speak() {
  const line = !entry && navigator.onLine && await request("v1/voice").catch(() => null);
  if (!line?.on) { notify("Record a message or write your report."); return reportForm(false, true); }
  const { talk } = await import("./voice.js"), { spokenReport } = await import("./voice-report.js"), id = crypto.randomUUID();
  if (!point) locate(); // asks for the position now, so that it is there when the caller agrees to share it
  let receipt = null;
  talk({ request: (path, body) => request("v1/" + path, { ...body, city: city.id }) }, {
    demo: false, name: "Pehara", notify: (text, calm) => notify(text, !calm), city: () => city.id,
    where: () => point && { ...point, ...(accuracy === undefined ? {} : { accuracy }) },
    async submit(facts, at) {
      receipt = await deliver(spokenReport(facts, at, city.id, id));
      if (!receipt) throw Error("The desk has not confirmed it. The report is kept on this device and will be sent again.");
      return receipt;
    },
    async done() {
      if (receipt) reports = [receipt, ...reports.filter(r => r.id !== receipt.id)];
      await refresh();
      mine();
      notify("Received by the desk.");
    },
    form(facts) {
      if (facts.somewhere_else) clearPoint(); // A named incident must not inherit the caller's GPS.
      const next = keyFor(facts.hazard);
      if (carded.includes(next) && next !== key) { key = next; header(); }
      reportForm(facts.people > 0 || (!!facts.danger && facts.danger !== "standard"), false, facts);
    },
  });
}
/** `facts` is what somebody already told the voice line. */
function reportForm(rescue, voice = false, facts = null) {
  const clientReportId = crypto.randomUUID();
  const reportKey = key, info = desks[key].map;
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
      clientReportId, region: city.id, hazard: desks[reportKey].hazard,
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
  if (facts) {
    if (facts.people) person.value = facts.people;
    if (facts.danger) priority.value = facts.danger;
    place.value = facts.place ?? "";
    details.value = facts.what ?? "";
    if (key === "jal") form.elements.grade.value = ["ankle", "knee", "waist", "chest"].indexOf(facts.depth) + 1;
  }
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
  const k = keyFor(report.hazard), info = desks[k] ?? desks.bhu, where = cityOf(report.region);
  const hazardName = signs[k]?.name ?? "Emergency";
  const pin = item.verifiedPoint ?? report.point ?? resident?.addedPoint;
  const closed = resident?.withdrawnAt || status === "rescued";
  const focus = () => {
    const next = residentKey(k, key);
    if (city !== where || key !== next) {
      point = null;
      city = where;
      key = next;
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
void forecast();
void checkTests();
void warned();
setInterval(() => { if (!document.hidden) void warned(); }, 6000);
setInterval(() => { if (!document.hidden) void forecast(); }, 60000);
setInterval(() => { if (!document.hidden) void checkTests(); }, 4000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { void forecast(); void checkTests(); void warned(); } });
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
