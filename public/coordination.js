import { h, mount } from "./dom.js";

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
seat.onchange = () => location.replace("?seat=" + seat.value);
const session = id();
let token = "", snapshot, generation = 0, streaming = false, locked = false, login;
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
    throw Error(data.error || "Check your practice desk and try again.");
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
  await api(url + "/seat", { seat: seat.value });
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
    h("p", {}, title(urgency) + " · Hyderabad · Needed by " + time(r.neededBy) + " IST"),
    h("p", {}, parent && "From #" + parent.slice(0,6) + " · ", r.need.boats || r.need.teams,
      r.need.boats ? " boats" : " teams", " requested · ", r.units.length, " granted · ", r.status),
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
    const { incident } = await api("command/intake", payload);
    $("receipt").textContent = (replay ? "Replay receipt" : "Saved") + " · " + channelLabel[payload.channel] + " · #" + incident.id.slice(0,8);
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
    const clientReportId = crypto.randomUUID();
    lastDelivery = { channel, details, simulated:true, clientReportId, deliveryId:"test-" + clientReportId,
      region:"hyderabad", hazard:"flood", priority:"urgent", people:$("count").valueAsNumber || null,
      ...(channel === "phone" ? { call:{interrupted:true, seconds:12} } : {}) };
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
  return h("div", {}, button("Check processing", () => check()), result);
}
function suggestionRow(item) {
  const events = command => api("v1/incidents/" + item.id + "/events", { revision: item.revision, command });
  const review = (action, changes) => api(url + "/reports/" + item.id + "/" + action, { revision: item.revision, ...changes });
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
  row.append(h("p", {}, "Danger " + item.score.danger + "/3 · People " + item.score.people +
    " · Mobility " + item.score.mobility + " · Worsening " + item.score.rising + " · Wait " + item.score.waiting + " min"));
  if (!item.choices.length) {
    if (!item.reason) row.append(h("p", {}, "No available crew meets these requirements."));
    return row;
  }
  const [first] = item.choices;
  const alternatives = h("select", { "aria-label": "Change suggested unit" },
    item.choices.map(u => h("option", { value: u.id }, u.name + " · Capacity " + u.capacity)));
  const confirm = h("input", { type: "checkbox" });
  row.append(h("p", {}, "Suggested " + first.name + " · Smallest available crew with enough capacity"),
    h("div", { class: "line" }, h("label", {}, "Change unit", alternatives), button("Reject", () => review("reject", { unit: alternatives.value }))),
    h("label", { class: "check" }, confirm, "I verified access and the reported pin at " + item.pin.lat + ", " + item.pin.lng),
    button("Approve dispatch", async () => {
      if (!confirm.checked) throw Error("Verify access and the location before approval.");
      await events({ action: "dispatch", unitId: alternatives.value, verifiedPoint: item.pin });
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
  $("test").hidden = snapshot.seat !== "duty";
  $("watch").hidden = snapshot.seat !== "duty";
  void readings();
  $("new").hidden = !city;
  $("rescue").hidden = !city;
  const active = snapshot.reports.filter(r => r.unit && r.status !== "rescued");
  mount($("suggestions"), JSON.stringify([snapshot.recommendations, active]), () => [
    ...snapshot.recommendations.map(suggestionRow),
    ...active.map(r => h("article", {}, h("h3", {}, r.name + " · " + r.remaining + " remaining"),
      h("p", {}, r.blocked ? "Route blocked" : "Assignment " + r.status.replaceAll("_", " ")),
      h("div", { class:"line" }, h("a", { href: "/crew-practice.html?name=" + encodeURIComponent(r.name), target: "_blank", rel: "noopener" }, "Open crew view"),
        devices && button("Pair crew device", () => pairCrew(r.name))))),
    !active.length && !snapshot.recommendations.length && h("p", { class: "empty" }, "No open rescues. Submit a practice report with a pin from the resident view."),
  ]);
  const empty = text => h("p", { class: "empty" }, text);
  mount($("alerts"), JSON.stringify(snapshot.warnings), () => snapshot.warnings.length
    ? snapshot.warnings.map(alertRow) : empty("No practice warnings. The duty officer can start a flood alert."));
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
    connection(streaming ? "Connected" : "Polling", true);
  } catch {
    if (ticket === generation) connection("Offline · retrying");
  }
}
async function follow() {
  while (true) {
    try {
      if (!snapshot) throw Error();
      const response = await fetch("/api/" + url + "/live?since=" + snapshot.cursor, {
        headers: headers(), signal: AbortSignal.timeout(120000), cache: "no-store" });
      if (!response.ok) throw Error();
      streaming = true;
      await refresh();
      const stream = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (true) {
        const { value, done } = await stream.read();
        if (done) break;
        const frames = (buffer + value).split("\n\n");
        buffer = frames.pop();
        if (frames.some(frame => Number(/^id: (\d+)/m.exec(frame)?.[1]) > snapshot.cursor)) await refresh();
      }
    } catch { /* Poll while reconnecting. */ }
    streaming = false;
    await refresh();
    await new Promise(resolve => setTimeout(resolve, 4000));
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
    devices = await api(url + "/mobile").catch(() => null);
    if (devices) {
      $("devices").hidden = false;
      $("phone").replaceChildren(entry(devices.resident,devices.qr));
    }
    await refresh();
    setInterval(refresh, 8000);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", () => connection("Offline · retrying"));
    await follow();
  } catch (e) {
    connection("Reconnecting…");
    setTimeout(open, 5000);
  }
}
void open();
