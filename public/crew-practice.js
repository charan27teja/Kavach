import { h, mount } from "./dom.js";
import { exerciseClient, incidentTimeline } from "./exercise-client.js";
import { practiceSync } from "./practice-sync.js";

const $ = id => document.getElementById(id);
let crew = new URLSearchParams(location.search).get("name");
const pairing = new URLSearchParams(location.hash.slice(1)).get("pair");
const mobile = !!pairing || !crew;
const headers = { "content-type": "application/json", "x-session-id": crypto.randomUUID().replaceAll("-", "") };
let busy = false;
async function request(path, body) {
  const r = await fetch(path === "pair" ? "/pair" : "/api/" + path, { headers, method: body ? "POST" : "GET", cache: "no-store",
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  if (r.status === 401) {
    delete headers.authorization;
    if (mobile) {
      sessionStorage.removeItem("crewSession");
      throw Object.assign(Error("Device session expired. Request a new pairing link."),{expired:true});
    }
  }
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
    i.lastPosition && h("p", {}, "Last reported position · "+i.lastPosition.point.lat+", "+i.lastPosition.point.lng+
      " · "+new Date(i.lastPosition.at).toLocaleTimeString()),
    h("h3", {}, i.rescued + " picked up · " + (i.outstanding ?? "Unknown number") + " remaining"),
    i.accessBlocked && h("p", {}, "Route blocked"));
  const send = (rescued, accessBlocked) => change(i, { action: "progress", rescued, accessBlocked });
  if (i.status === "assigned") row.append(h("button", { class: "primary", onclick: () => change(i,{ action: "accept" }) }, "Accept task"));
  else if (i.status !== "rescued") {
    const count = h("input", { type: "number", min: 1, max: i.outstanding ?? 1000, value: 1, required: true });
    row.append(h("div", { class: "line" }, h("button", { onclick: () => send(i.rescued,!i.accessBlocked) },
      i.accessBlocked ? "Route clear" : "Report blockage"),
      !i.accessBlocked && (i.lastPosition?.point.lat !== i.verifiedPoint.lat || i.lastPosition?.point.lng !== i.verifiedPoint.lng) &&
        h("button", { onclick: () => change(i,{action:"progress",rescued:i.rescued,
          accessBlocked:false,position:i.verifiedPoint}) }, "Report arrival at practice pin")),
      h("form", { onsubmit: e => { e.preventDefault(); send(i.rescued + count.valueAsNumber, i.accessBlocked); } },
        h("label", {}, "Additional people picked up", count), h("button", { class: "primary" }, "Record pickup")));
  }
  row.append(h("details", {}, h("summary", {}, "Incident history"), h("ol", {},
    incidentTimeline(i.events).map(line=>h("li",{},line)))));
  return row;
}
async function refresh() {
  if (busy || !crew) return false;
  busy = true;
  try {
    if (!mobile && !headers.authorization) headers.authorization = "Bearer " + (await request("practice/open", { crew })).token;
    const { incidents } = await client.queue();
    if (mobile) $("error").textContent = "";
    mount($("tasks"), JSON.stringify(incidents), () => incidents.length ? incidents.reverse().map(task) :
      h("p", { class: "empty" }, "No assignments for this crew."));
  } catch (error) {
    if (error.expired) {
      stopUpdates?.();
      crew = null;
      $("crew").textContent = "Crew assignment";
      requestPairing(error.message);
      return false;
    }
    $("status").textContent = "Unable to load · retrying";
    if (mobile) $("error").textContent = error.message;
    return false;
  }
  finally { busy = false; }
}
let stopUpdates;
// An installed app can open in a different browser session from the QR scanner.
// Accept only the local officer's single-use link, never navigate to pasted URLs.
function requestPairing(message) {
  $("status").textContent = "Pairing required";
  const link=h("input",{type:"password",required:true,autocomplete:"off",maxlength:512});
  const form=h("form",{},h("label",{},"Paste a new practice pairing link",link),
    h("button",{type:"submit"},"Pair this device"));
  $("tasks").replaceChildren(h("p",{},message),form);
  form.onsubmit=event=>{
    event.preventDefault();
    let target;
    try { target=new URL(link.value.trim()); } catch { /* Reject invalid links below. */ }
    link.value="";
    if(target?.origin!==location.origin || target.username || target.password || target.search ||
        target.pathname!=="/crew-practice.html" || !/^#pair=[a-f0-9]{48}$/.test(target.hash)) {
      $("error").textContent="Use the pairing link from this practice desk.";
      return;
    }
    history.replaceState(null,"",location.pathname+target.hash);
    location.reload();
  };
}
async function start() {
  if (mobile) {
    globalThis.navigator?.serviceWorker?.register("/mobile-shell.js",{scope:"/crew-practice.html"}).catch(()=>{});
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
      requestPairing(error.message);
      return;
    }
  }
  $("crew").textContent = crew;
  await refresh();
  if (!crew) return;
  stopUpdates = practiceSync({path:"/api/v1/live",headers:()=>headers,pollMs:5000,
    status:text=>{ $("status").textContent=text; },
    reload:async()=>{
      if(busy) return false;
      if(await refresh()===false) throw Error("No crew session");
    }});
}
void start();
