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
    /** @param {string} id @returns {Promise<Incident>} */
    get: id => api.request(path(id)),
    /** @param {Incident} item @param {UpdateInput["command"]} command @returns {Promise<Incident>} */
    update: (item, command) => api.request(path(item.id) + "/events", { revision: item.revision, command }),
  };
}
