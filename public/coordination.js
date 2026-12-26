import { h, mount } from "./dom.js";
import { practiceSync } from "./practice-sync.js";
import { exerciseEnvelope, sendDelivery } from "./practice-delivery.js";
import { breakdown, dispatch, explanation, reviewFields } from "./rescue-review.js";

const $ = id => document.getElementById(id);
const url = "command/coordination";
const dialog = $("request-dialog");
let devices;
function entry(address, qr) {
  return h("div", {}, qr && h("img", { src:qr, alt:"Scan to open the practice page", width:210, height:210 }),
    h("p", {}, h("a",{ href:address, target:"_blank", rel:"noopener noreferrer" }, qr ? "Open secure link" : "Open local preview")),
    !qr && h("p", {}, "This computer only. Phone QR codes require a trusted HTTPS address."));
}
async function pairCrew(name) {
  const link = await api(url + "/mobile", { name });
  $("pair").replaceChildren(h("p", {}, name + " · Single use, expires at " + time(link.expires) + " IST"), entry(link.address,link.qr));
  $("link-dialog").showModal();
}
$("link-dialog").onclose = () => $("pair").replaceChildren();
const id = () => crypto.randomUUID().replaceAll("-", "");
const seat = $("seat");
seat.value = new URLSearchParams(location.search).get("seat") || "duty";
if (!seat.value) seat.value = "duty";
const region = new URLSearchParams(location.search).get("region") || "hyderabad";
seat.onchange = () => location.replace("?"+new URLSearchParams({seat:seat.value,region}));
const session = id();
let token = "", snapshot, generation = 0, locked = false, login;
const headers = () => ({ "content-type": "application/json", "x-session-id": session, authorization: token ? "Bearer " + token : "" });
const time = at => new Date(at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const title = word => word[0].toUpperCase() + word.slice(1);
const button = (label, fn, primary = false) => h("button", { type: "button", class: primary ? "primary" : "", onclick: () => perform(fn) }, label);
function connection(label, online = false) {
  $("status").textContent = label;
  $("status").classList.toggle("online", online);
}
async function api(path, body) {
  const r = await fetch("/api/" + path, { method: body ? "POST" : "GET", headers: headers(),
    body: body && JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!r.ok) {
    if ((r.status === 401 || r.status === 403) && path === url && !body) {
      login ??= authorize().finally(() => { login = undefined; });
      await login;
      return refreshAfterLogin();
    }
    const data = await r.json().catch(() => ({}));
    throw Object.assign(Error(data.error || "Check your practice desk and try again."),{status:r.status});
  }
  return r.json();
}
async function refreshAfterLogin() {
  const r = await fetch("/api/" + url, { headers: headers(), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw Error("Sign in again.");
  return r.json();
}
async function authorize() {
  token = (await api("practice/open", {})).token;
  await api(url + "/seat", { seat: seat.value, ...(region==="hyderabad"?{}:{region}) });
}
async function perform(fn) {
  if (locked) return;
  locked = true;
  $("error").textContent = "";
  try { await fn(); }
  catch (e) { $("error").textContent = e.message; }
  finally { locked = false; await refresh(); }
}

function alertRow(n) {
  const { warning: w, stage, acknowledged, delivered } = n;
  const mine = stage === seat.value && !acknowledged;
  const act = action => api(url + "/notifications/" + encodeURIComponent(w.id), { action });
  return h("article", {},
    h("p", { class: acknowledged ? "done" : "" }, acknowledged ? "Acknowledged by " + stage + " at " + time(acknowledged)
      : title(stage) + " · " + (delivered ? "Delivered" : "Awaiting delivery receipt")),
    acknowledged && !delivered && h("small", {}, "No separate delivery confirmation"),
    h("h3", {}, w.trigger + " · " + w.severity),
    h("p", {}, "First crossing " + w.observed + " " + w.unit + " · Threshold " + w.limit + " " + w.unit),
    h("p", {}, "Attempt " + n.attempts + (n.next ? " · Next check " + time(n.next) : "")),
    mine && h("div", { class: "line" }, !delivered && button("Confirm delivery", () => act("delivered")),
      button("Acknowledge", () => act("acknowledge"), true)),
    h("details", {}, h("summary", {}, "Event history"), h("ol", {}, n.history.map(e =>
      h("li", {}, time(e.at) + " · " + title(e.recipient) + " · " + title(e.event))))));
}

function requestRow(r) {
  const change = (action, extra = {}) => api(url + "/help-requests/" + r.id, { revision: r.revision, action, ...extra });
  const mine = !r.reserve && r.desk === snapshot.desk && r.unfilled > 0;
  const options = snapshot.available.filter(u => u.kind === r.kind);
  const checks = options.map(() => h("input", { type: "checkbox" }));
  const action = { approved: ["Mark departure", "depart"], "en-route": ["Mark arrival", "arrive"], arrived: ["Confirm return", "return"] };
  return h("article", {},
    h("p", { class: r.unfilled ? "" : "done" }, r.reserve ? r.unfilled + " referred to reserves · #" + r.id.slice(0,6)
      : r.unfilled ? r.unfilled + " pending at " + title(r.desk) : "Fully granted"),
    h("h3", {}, r.quantity + " " + r.kind + (r.quantity === 1 ? "" : "s") + " for Hyderabad"),
    h("p", {}, r.reason), h("p", {}, title(r.urgency) + " · Needed by " + time(r.neededBy) + " IST"),
    mine && options.map((unit, i) => h("label", { class: "check" }, checks[i], unit.name)),
    mine && h("div", { class: "line" },
      options.length > 0 && button("Approve selected", () => {
        const units = options.filter((_, i) => checks[i].checked).map(u => u.id);
        if (!units.length || units.length > r.unfilled) throw Error("Select between 1 and " + r.unfilled + " units.");
        return change("approve", { units });
      }, true),
      r.desk === snapshot.city && Date.parse(r.neededBy) > Date.now() &&
        button("Request " + r.unfilled + " from state reserves", () => change("reserve")),
      r.desk !== "india" && button("Escalate " + r.unfilled + (r.desk === snapshot.city ? " to state" : " to national"), () => change("escalate"))),
    r.loans.map(l => h("div", { class: "line" }, h("strong", {}, l.name), title(l.status),
      l.owner === snapshot.desk && action[l.status] && button(action[l.status][0], () => change(action[l.status][1], { unit: l.id })))),
    h("details", {}, h("summary", {}, "Transfer history"), h("ol", {}, r.history.map(e =>
      h("li", {}, time(e.at) + " · " + title(e.desk) + " · " + title(e.action) + " (" + e.count + ")")))));
}
function reserveRow({ request: r, parent, urgency }) {
  const { seat, units, history } = snapshot.reserves;
  const options = units.filter(u => r.need[u.kind]);
  const controls = options.map(() => h("input", { type: "checkbox" }));
  const note = h("input", { maxlength: 240, placeholder: "No names or contact details" });
  const escalate = h("input", { type: "checkbox" });
  const save = change => api(url + "/reserves", { id:r.id, revision:r.revision, ...change });
  const moves = { approved: ["Mark departure","en-route"], "en-route": ["Mark arrival","arrived"], arrived: ["Confirm return","returned"] };
  const move = moves[r.status];
  return h("article", {},
    h("h3", {}, (r.to === "national" ? "National" : "State") + " reserves · #" + r.id.slice(0,6)),
    h("p", {}, (urgency ? title(urgency) : "Urgency unspecified") + " · Hyderabad · Needed by " + time(r.neededBy) + " IST"),
    h("p", {}, parent && "From #" + parent.slice(0,6) + " · ",
      [r.need.boats && r.need.boats+" boats",r.need.teams && r.need.teams+" teams"].filter(Boolean).join(" and "),
      " requested · ", r.units.length, " granted · ", r.status),
    h("p", {}, r.reason), r.declineReason && h("p", {}, r.declineReason),
    seat === r.to && r.status === "asked" && [
      options.map((u,i) => h("label", { class: "check" }, controls[i], u.id)),
      h("label", {}, "Decision reason", note),
      seat !== "national" && h("label", { class:"check" }, escalate, "Send only the shortfall to national"),
      h("div", { class:"line" }, button("Record decision", () => {
        const chosen = options.filter((_,i) => controls[i].checked).map(u => u.id);
        if (note.value.trim().length < 3) throw Error("Enter a reason for this decision.");
        if (!chosen.length && !confirm("Decline the request at this desk?")) return;
        return save({ action:"decide", units:chosen, escalate:escalate.checked, reason:note.value.trim() });
      },true))],
    seat === r.to && move && button(move[0], () => save({action:"move",status:move[1]})),
    h("details", {}, h("summary", {}, "Reserve history"), h("ol", {}, history.filter(e => e.request===r.id)
      .map(e => h("li", {}, time(e.at) + " · " + e.status + " · " + e.reason)))));
}
let lastDelivery;
const channelLabel = { sms:"SMS", telegram:"Telegram", phone:"Phone" };
async function deliver(payload, replay) {
  $("receipt").textContent = "Waiting for a receipt…";
  $("replay").hidden = false;
  try {
    const {incident,duplicate}=await sendDelivery(payload,api,attempt=>{
      $("receipt").textContent="Simulated "+channelLabel[payload.source.channel]+" · Attempt "+attempt+" of 3";
    });
    $("receipt").textContent = (duplicate ? "Already received" : replay ? "Replay saved" : "Saved") +
      " · Simulated " + channelLabel[payload.source.channel] + " · #" + incident.id.slice(0,8);
  } catch (e) {
    $("receipt").textContent = "No receipt. Replay the last delivery to retry with the same ID.";
    throw e;
  }
}
$("delivery").onsubmit = event => {
  event.preventDefault();
  perform(() => {
    const channel = $("channel").value;
    const details = $("original").value.trim();
    if (!details) throw Error("Enter a fictional message or transcript.");
    lastDelivery=exerciseEnvelope(channel,details,$("count").valueAsNumber || null,"test-"+crypto.randomUUID());
    return deliver(lastDelivery, false);
  });
};
$("replay").onclick = () => perform(() => deliver(lastDelivery, true));

function processing(id) {
  const result = h("div", { role:"status" });
  const path = "command/intake/" + id;
  async function check(revision) {
    const job = revision ? await api(path+"/retry",{revision}) : await api(path);
    const state = { pending:"Queued", running:"Reading", retry:"Retry scheduled", manual:"Manual review", read:"Reading available" };
    const reason = { "reader-disabled":"Reader disabled", "permission-required":"Sharing permission required",
      "reader-failed":"Reader unavailable", "case-changed":"Report changed", "needs-confirmation":"Check extracted details",
      "existing-report":"Earlier submission", "mismatched-reading":"Reading did not match", interrupted:"Interrupted" };
    result.replaceChildren(h("p", {}, [state[job.status], reason[job.reason], "Attempts " + job.attempts].filter(Boolean).join(" · ")));
    if (job.reading && job.reading.by !== "rules") {
      result.append(h("p", {}, "Unverified " + (job.reading.model || job.reading.by) + " reading · " + job.reading.english));
      for (const doubt of job.reading.doubts) result.append(h("p", {}, doubt));
    }
    if (job.status === "manual") result.append(button("Retry processing", () => check(job.revision)));
  }
  const job = snapshot.processing?.[id];
  return h("div", {}, job && h("p",{},job.status==="manual"?"Manual review · Original saved":
    job.status==="read"?"Unverified reading available":"Original saved · Processing "+job.status),
    button("Check processing", () => check()), result);
}
function suggestionRow(item) {
  const events = command => api("v1/incidents/" + item.id + "/events", { revision: item.revision, command });
  const review = (action, changes) => api(url + "/reports/" + item.id + "/" + action, { ...reviewFields(item), ...changes });
  const row = h("article", {}, h("p", {}, title(item.priority) + " · " + item.score.waiting + " min waiting"),
    h("h3", {}, (item.people === 1 ? "1 person" : (item.people ?? "Unknown number of") + " people") + " · " + (item.landmark || "Landmark unconfirmed")),
    h("p", {}, item.details), h("p", {}, item.reason));
  const evidence = item.simulation;
  if (evidence) row.prepend(h("p", {}, "Simulated " + channelLabel[evidence.channel] + " · #" + item.id.slice(0,8),
    evidence.call && (evidence.call.interrupted ? " · Interrupted after " : " · Duration ") + evidence.call.seconds + " s"));
  if (item.status === "delivered") {
    row.append(processing(item.id));
    row.append(h("div", { class: "line" }, button("Acknowledge report", () => events({ action: "acknowledge" }))));
    return row;
  }
  const flags = { mobility: "Mobility assistance", rising: "Conditions worsening", blocked: "Access blocked" };
  const checks = Object.keys(flags).map(k => h("input", { type: "checkbox", checked: item.flags?.[k] }));
  row.append(h("details", {}, h("summary", {}, "Review access and priorities"),
    h("p", {}, "Mark only confirmed factors. Unmarked factors have no extra weight."),
    Object.values(flags).map((label,i) => h("label", { class: "check" }, checks[i], label)),
    button("Save assessment", () => review("assessment", Object.fromEntries(Object.keys(flags).map((k,i) => [k,checks[i].checked]))))));
  row.append(h("p", {}, breakdown(item)));
  if (!item.choices.length) {
    if (!item.reason) row.append(h("p", {}, "No available crew meets these requirements."));
    return row;
  }
  const [first] = item.choices;
  const alternatives = h("select", { "aria-label": "Change suggested unit" },
    item.choices.map(u => h("option", { value: u.id }, u.name + " · Capacity " + u.capacity)));
  const confirm = h("input", { type: "checkbox" });
  alternatives.onchange = () => { confirm.checked = false; };
  row.append(h("p", {}, item.suggestion ? explanation(item) : "Suggested " + first.name + " · Smallest available crew with enough capacity"),
    h("div", { class: "line" }, h("label", {}, "Change unit", alternatives), button("Reject", () => review("reject", { unit: alternatives.value }))),
    h("label", { class: "check" }, confirm, "I verified access and the reported pin at " + item.pin.lat + ", " + item.pin.lng),
    button("Approve dispatch", async () => {
      if (!confirm.checked) throw Error("Verify access and the location before approval.");
      await events(dispatch(alternatives.value, item.pin, item.reviewId ? item : null));
    }, true));
  return row;
}
let watchBusy = false;
async function readings() {
  if (!$("watch").open || watchBusy || snapshot?.seat !== "duty") return;
  watchBusy = true;
  try {
    const {tracks} = await api("command/watch/hyderabad");
    const sent = new Set(snapshot.warnings.map(n => n.warning.id));
    mount($("readings"), JSON.stringify([tracks.map(t=>[t.at,t.acknowledged]), ...sent]), () => tracks.map(t => h("div", {class:"line"},
      h("div", {}, h("strong", {}, t.name + " · " + t.level),
        h("p", {}, t.metric + " " + t.value + " " + t.unit + " · Threshold " + t.threshold + " " + t.unit + " · " + time(t.at) + " IST")),
      t.alert && (t.acknowledged ? "Acknowledged" : sent.has(t.alert.id) ? "In duty history" :
        t.level !== "Recovery" && button("Route " + t.name.toLowerCase() + " alert", () => api(url + "/notifications", {alertId:t.alert.id}))))));
  } catch { mount($("readings"), "offline", () => "Readings unavailable. Retrying…"); }
  finally { watchBusy = false; }
}
$("watch").ontoggle = readings;
function paint() {
  const city = snapshot.desk === snapshot.city;
  $("inbox").hidden = !city;
  mount($("alerts"), JSON.stringify(snapshot.warnings), () => snapshot.warnings.length
    ? snapshot.warnings.map(alertRow) : empty(city ? "No practice warnings." : "No warnings for this role."));
  function empty(text) { return h("p", { class: "empty" }, text); }
  if (snapshot.warningsOnly) {
    document.querySelector("h1").textContent=snapshot.name+" · Officer alerts";
    $("resources").hidden = true;
    for (const option of seat.options) option.hidden=["state","national"].includes(option.value);
    return;
  }
  $("test").hidden = snapshot.seat !== "duty";
  $("watch").hidden = snapshot.seat !== "duty";
  void readings();
  $("new").hidden = !city;
  $("rescue").hidden = !city;
  const active = snapshot.reports.filter(r => r.unit && r.status !== "rescued");
  mount($("suggestions"), JSON.stringify([snapshot.recommendations, active, snapshot.processing]), () => [
    ...snapshot.recommendations.map(suggestionRow),
    ...active.map(r => h("article", {}, h("h3", {}, r.name + " · " + r.remaining + " remaining"),
      h("p", {}, r.blocked ? "Route blocked" : "Assignment " + r.status.replaceAll("_", " ")),
      r.position && h("p", {}, "Last position · "+r.position.point.lat+", "+r.position.point.lng+" · "+time(r.position.at)+" IST"),
      h("div", { class:"line" }, h("a", { href: "/crew-practice.html?name=" + encodeURIComponent(r.name), target: "_blank", rel: "noopener" }, "Open crew view"),
        devices && button("Pair crew device", () => pairCrew(r.name))))),
    !active.length && !snapshot.recommendations.length && h("p", { class: "empty" }, "No open rescues. Submit a practice report with a pin from the resident view."),
  ]);
  mount($("requests"), JSON.stringify([snapshot.requests, snapshot.available]), () => snapshot.requests.length
    ? snapshot.requests.map(requestRow) : snapshot.reserves?.requests.length ? [] : empty(city ? "No requests yet. Create one to allocate units or ask the state for help." : "No requests have reached this desk."));
  if (snapshot.reserves) mount($("reserves"), JSON.stringify(snapshot.reserves), () => snapshot.reserves.requests.map(reserveRow));
  $("available").textContent = snapshot.available.map(u => u.name).join(", ") || "No free units at this desk.";
}

async function refresh() {
  const ticket = ++generation;
  try {
    const data = await api(url);
    if (ticket !== generation) return;
    snapshot = data;
    paint();
    return true;
  } catch {
    if (ticket === generation) connection("Offline · retrying");
    return false;
  }
}
$("test").onclick = () => perform(() => api(url + "/notifications", { floodExercise: crypto.randomUUID() }));
$("new").onclick = () => dialog.showModal();
$("cancel").onclick = () => dialog.close();
$("form").onsubmit = event => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(event.target));
  dialog.close();
  const body = { id: crypto.randomUUID(), kind: fields.kind, quantity: Number(fields.quantity), urgency: fields.urgency,
    reason: fields.reason, neededBy: new Date(Date.now() + Number(fields.minutes) * 60000).toISOString() };
  perform(async () => { await api(url + "/help-requests", body); event.target.reset(); });
};
for (const kind of ["boat", "team"]) {
  $(kind).onclick = () => perform(async () => {
    if (!snapshot) throw Error("Reconnect before adding a unit.");
    await api("practice/unit", { region: snapshot.desk, kind });
  });
}
async function open() {
  try {
    await authorize();
    devices = region==="hyderabad" ? await api(url + "/mobile").catch(() => null) : null;
    if (devices) {
      $("residentLink").href = devices.resident;
      $("devices").hidden = false;
      $("phone").replaceChildren(entry(devices.resident,devices.qr));
    }
    if (!await refresh()) throw Error("Desk unavailable");
    if(snapshot?.regional) {
      $("deskLinks").hidden = false;
      const tier = seat.value==="national" ? "National" : seat.value==="state" ? "State" : "City";
      $("regionDesk").href="/coordination?"+new URLSearchParams({city:region,tier});
      $("deskLinks").querySelector("a").href="/admin?"+new URLSearchParams({city:region});
    }
    practiceSync({path:"/api/"+url+"/live",headers,since:snapshot.cursor,pollMs:8000,
      status:label=>connection(label, label==="Connected" || label==="Polling"),
      reload:async()=>{
        if (locked || dialog.open) return false;
        if (!await refresh()) throw Error("Desk unavailable");
      }});
  } catch (e) {
    connection("Reconnecting…");
    setTimeout(open, 5000);
  }
}
void open();
