import { hazardName } from "./voice-report.js";

// Use only the authorized event log. An unchanged pickup count can mean a
// route update, and a location update alone does not confirm arrival.
export function incidentTimeline(events) {
  const labels = {submit:"Report received",locate:"Location added",remind:"Desk reminded",
    withdraw:"Report withdrawn",link:"Related reports linked",acknowledge:"Officer reviewed",
    dispatch:"Crew assigned",accept:"Crew accepted"};
  return events.map((event,index)=>{
    const previous=events[index-1];
    const changes=[];
    if(event.action==="progress") {
      if(event.rescued!==previous?.rescued) changes.push(event.rescued+" picked up in total");
      if(event.accessBlocked!==previous?.accessBlocked) changes.push(event.accessBlocked?"Route blocked":"Route cleared");
    }
    const date=new Date(event.at).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Kolkata"});
    return date+" IST · "+(labels[event.action] || changes.join(" · ") || "Crew update");
  });
}

// Shared conversion for microphone and written fallback. Only pass a location
// already accepted by the caller. An area match is a landmark, not a GPS fix.
export function exerciseReport(facts, at, region, clientReportId, channel = "voice") {
  const hazard = facts.hazard || "other";
  const landmark = (at?.name || facts.place || "").trim();
  return {
    clientReportId, region, channel, hazard, priority: facts.danger || "urgent",
    people: facts.people || null, details: facts.what?.trim() || hazardName(hazard),
    ...(landmark ? { landmark } : {}),
    ...(hazard === "flood" && facts.depth ? { depth: facts.depth } : {}),
    ...(at?.point && !at.approx ? { point: { lat: at.point.lat, lng: at.point.lng } } : {}),
  };
}

/** Shared adapter for the request(path, body?) transport in public/app.js.
 * @typedef {import("../src/shared/contracts.ts").Incident} Incident
 * @typedef {import("../src/shared/contracts.ts").ReportInput} ReportInput
 * @typedef {import("../src/shared/contracts.ts").UpdateInput} UpdateInput
 * @typedef {import("../src/shared/contracts.ts").Queue} Queue
 * @param {{request: (path: string, body?: unknown) => Promise<any>}} api
 */
export function exerciseClient(api) {
  const path = (id) => "v1/incidents/" + encodeURIComponent(id);
  return {
    /** @param {ReportInput} report @returns {Promise<Incident>} */
    submit: report => api.request("v1/reports", report),
    /** @param {{region?: string, hazard?: ReportInput["hazard"]}} [filter] @returns {Promise<Queue>} */
    queue: (filter = {}) => api.request("v1/incidents?" + new URLSearchParams(filter)),
    /** @param {{region?: string, hazard?: ReportInput["hazard"]}} [filter] */
    inbox: (filter = {}) => api.request("v1/inbox?" + new URLSearchParams(filter)),
    /** @param {string} id @returns {Promise<Incident>} */
    get: id => api.request(path(id)),
    /** @param {Incident} item @param {UpdateInput["command"]} command @returns {Promise<Incident>} */
    update: (item, command) => api.request(path(item.id) + "/events", { revision: item.revision, command }),
  };
}
