import { showEnvironment } from "./environment.js";
import { exerciseClient, exerciseReport } from "./exercise-client.js";
import { talk } from "./voice.js";
import { hazardName } from "./voice-report.js";
import { h } from "./dom.js";
import { assistantName, readerName } from "./assistant.js";

const el = id => document.getElementById(id);
const fields = el("report").elements;
function connection() {
  const headers = { "x-session-id": crypto.randomUUID().replaceAll("-", ""), "content-type": "application/json" };
  const api = {
    async request(path, data) {
      const res = await fetch("/api/" + path, { headers, method: data ? "POST" : "GET",
        body: JSON.stringify(data), signal: AbortSignal.timeout(12000) });
      const result = await res.json();
      if (!res.ok) throw Error(result.error || "Please retry.");
      if (result.token) headers.authorization = "Bearer " + result.token;
      return result;
    },
  };
  return { ...api, ...exerciseClient(api) };
}

const resident = connection();
let desk, timer, pendingId = crypto.randomUUID();
const notify = text => { el("receipt").textContent = text; };
function received(id) {
  notify("Received for review · " + id.slice(0, 8));
  pendingId = crypto.randomUUID();
  el("report").reset();
  if (desk) void refresh();
}

el("report").onsubmit = async event => {
  event.preventDefault();
  el("send").disabled = true;
  try {
    const facts = { hazard: fields.hazard.value, what: fields.details.value, people: Number(fields.people.value),
      danger: fields.priority.value, place: fields.place.value };
    const report = exerciseReport(facts, null, fields.region.value, pendingId, "app");
    received((await resident.submit(report)).id);
  } catch (error) { notify("Receipt unconfirmed. " + error.message); }
  finally { el("send").disabled = false; }
};

el("talk").onclick = () => {
  const region = fields.region.value, receipt = crypto.randomUUID();
  talk(resident, {
    demo: true, where: () => null, city: () => region, notify, done: received,
    submit: (facts, at) => resident.submit(exerciseReport(facts, at, region, receipt)),
    form(facts) {
      if (facts.hazard) fields.hazard.value = facts.hazard;
      if (facts.what) fields.details.value = facts.what;
      if (facts.people) fields.people.value = facts.people;
      if (facts.danger) fields.priority.value = facts.danger;
      if (facts.place) fields.place.value = facts.place;
      fields.details.focus();
    },
  });
};

function show(id, cards, empty) {
  el(id).replaceChildren(...(cards.length ? cards : [h("small", {}, empty)]));
}
function card(item, target) {
  const review = h("p", {role:"status"});
  const read = h("button", {type:"button",onclick:async()=>{
    const sharePracticeText = confirm("Send this report text to Google for review by "+assistantName+" if configured? Cancel for local review. Never send personal information.");
    read.disabled = true;
    review.textContent = "Reviewing…";
    try {
      const result = await desk.request("v1/incidents/"+item.id+"/reading",{revision:item.revision,sharePracticeText});
      review.textContent = [readerName(result,"Local review"),result.language,result.english,
        result.place,result.people && result.people+" reported",result.priority,...result.doubts].filter(Boolean).join(" · ");
    } catch { review.textContent = "Review unavailable. The original report is still saved."; }
    finally { read.disabled = false; }
  }},"Review report");
  const r = item.report;
  return h("article", {}, h("strong", {}, hazardName(r.hazard) + " · " + r.region),
    h("p", {}, r.details), h("p", {}, r.landmark || "Location unconfirmed"),
    h("small", {}, [item.id.slice(0, 8), r.channel, r.priority, target || item.status,
      r.people === null ? "Unknown count" : r.people + " needing help"].join(" · ")),
    read, review,
    item.status === "delivered" && h("div", {}, h("button", { onclick: async e => {
      e.currentTarget.disabled = true;
      try { await desk.update(item, { action: "acknowledge" }); }
      catch (err) { el("warning").textContent = err.message; }
      void refresh();
    } }, "Acknowledge")));
}

let sequence = 0, previous;
async function refresh() {
  const session = desk, seq = ++sequence;
  clearTimeout(timer);
  try {
    const [inbox, queue] = await Promise.all([session.inbox(), session.queue()]);
    if (session !== desk || seq !== sequence) return;
    el("sync").textContent = "Checked " + new Date().toLocaleTimeString();
    const signature = JSON.stringify([inbox, queue]);
    if (previous === signature) return;
    const items = new Map(queue.incidents.map(item => [item.id, item]));
    const urgent = [];
    for (const entry of inbox.sos) {
      const item = items.get(entry.incidentId);
      if (!item || item.status !== "delivered") continue;
      urgent.push(card(item, entry.target));
      items.delete(item.id);
    }
    show("sos", urgent, "No pending SOS reports.");
    show("queue", Array.from(items.values(), item => card(item)), "No other reports.");
    show("alerts", inbox.alerts.map(a => h("article", {}, h("strong", {}, a.mode.toUpperCase() + " · " + a.source),
      h("p", {}, a.headline), h("small", {}, a.region + " · " + a.severity + " · " + new Date(a.issuedAt).toLocaleString()))),
      "No active alerts. SOS reporting remains available.");
    previous = signature;
  } catch {
    if (session === desk && seq === sequence) el("sync").textContent = "Connection lost · displayed reports may be stale";
  } finally {
    if (session === desk && seq === sequence) timer = setTimeout(refresh, 3000);
  }
}

el("access").onsubmit = async event => {
  event.preventDefault();
  el("login").disabled = true;
  try {
    const session = connection();
    const { setup } = await session.request("access");
    await session.request("login", { role: "admin", setup, password: el("password").value });
    el("password").value = "";
    desk = session;
    el("warning").textContent = "";
    el("access").hidden = true;
    el("panel").hidden = false;
    await refresh();
  } catch (error) { el("warning").textContent = error.message; }
  finally { el("login").disabled = false; }
};
el("logout").onclick = () => {
  clearTimeout(timer);
  void desk.request("logout", {}).catch(() => {});
  desk = previous = undefined;
  el("panel").hidden = true;
  for (const id of ["sos", "queue", "alerts", "sync"]) el(id).replaceChildren();
  el("hint").textContent = "Desk password";
  el("login").textContent = "Sign in";
  el("access").hidden = false;
};

try {
  const { hazards } = await resident.request("v1/hazards");
  for (const id of hazards) fields.hazard.add(new Option(hazardName(id), id, id === "other", id === "other"));
  el("send").disabled = false;
  const { setup, monitoring } = await resident.request("access");
  if (monitoring) showEnvironment(resident, fields.region);
  if (setup) {
    el("hint").textContent = "Create a local desk password (12+ characters)";
    el("login").textContent = "Set up the desk";
  }
  el("login").disabled = false;
  const voice = await resident.request("voice").catch(() => ({ on: false }));
  el("talk").disabled = !voice.on;
  el("availability").textContent = voice.on ? assistantName+" · English, Hindi or Telugu" : "Voice offline. Use the written form.";
} catch { notify("The desk is not available."); }
