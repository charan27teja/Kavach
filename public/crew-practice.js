import { h, mount } from "./dom.js";
import { exerciseClient } from "./exercise-client.js";

const $ = id => document.getElementById(id);
let crew = new URLSearchParams(location.search).get("name");
const pairing = new URLSearchParams(location.hash.slice(1)).get("pair");
const mobile = !!pairing || !crew;
const headers = { "content-type": "application/json", "x-session-id": crypto.randomUUID().replaceAll("-", "") };
let busy = false;
async function request(path, body) {
  const r = await fetch("/api/" + path, { headers, method: body ? "POST" : "GET", cache: "no-store",
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  if (r.status === 401) delete headers.authorization;
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Refresh your assignment.");
  return data;
}
const client = exerciseClient({ request });
async function change(item, command) {
  if (busy) return;
  busy = true;
  $("error").textContent = "";
  try { await client.update(item, command); }
  catch (error) { $("error").textContent = error.message; }
  finally { busy = false; await refresh(); }
}
function task(i) {
  const row = h("article", {}, h("h2", {}, i.report.landmark || "Assigned rescue"), h("p", {}, i.report.details),
    h("p", {}, "Verified pin " + i.verifiedPoint.lat + ", " + i.verifiedPoint.lng),
    h("h3", {}, i.rescued + " picked up · " + (i.outstanding ?? "Unknown number") + " remaining"),
    i.accessBlocked && h("p", {}, "Route blocked"));
  const send = (rescued, accessBlocked) => change(i, { action: "progress", rescued, accessBlocked });
  if (i.status === "assigned") row.append(h("button", { class: "primary", onclick: () => change(i,{ action: "accept" }) }, "Accept task"));
  else if (i.status !== "rescued") {
    const count = h("input", { type: "number", min: 1, max: i.outstanding ?? 1000, value: 1, required: true });
    row.append(h("div", { class: "line" }, h("button", { onclick: () => send(i.rescued,!i.accessBlocked) },
      i.accessBlocked ? "Route clear" : "Report blockage")),
      h("form", { onsubmit: e => { e.preventDefault(); send(i.rescued + count.valueAsNumber, i.accessBlocked); } },
        h("label", {}, "Additional people picked up", count), h("button", { class: "primary" }, "Record pickup")));
  }
  row.append(h("details", {}, h("summary", {}, "Incident history"), h("ol", {},
    i.events.map(e => h("li", {}, new Date(e.at).toLocaleTimeString() + " · " + e.action + " · " + e.rescued + " picked up")))));
  return row;
}
async function refresh() {
  if (busy || !crew) return;
  busy = true;
  try {
    if (!mobile && !headers.authorization) headers.authorization = "Bearer " + (await request("practice/open", { crew })).token;
    const { incidents } = await client.queue();
    $("status").textContent = "Connected";
    mount($("tasks"), JSON.stringify(incidents), () => incidents.length ? incidents.reverse().map(task) :
      h("p", { class: "empty" }, "No assignments for this crew."));
  } catch (error) {
    $("status").textContent = "Unable to load · retrying";
    if (mobile) $("error").textContent = error.message;
  }
  finally { busy = false; }
}
async function start() {
  if (mobile) {
    try {
      if (pairing) {
        history.replaceState(null, "", location.pathname);
        sessionStorage.removeItem("crewSession");
        const link = await request("pair", { code: pairing });
        sessionStorage.crewSession = JSON.stringify(link);
      }
      const device = JSON.parse(sessionStorage.crewSession || "null");
      if (!device?.key) throw Error("Open a pairing link from the officer desk.");
      crew = device.name;
      headers["x-crew-device"] = device.key;
    } catch (error) {
      $("status").textContent = "Pairing required";
      $("tasks").textContent = error.message;
      return;
    }
  }
  $("crew").textContent = crew;
  await refresh();
  setInterval(refresh, 5000);
}
void start();
