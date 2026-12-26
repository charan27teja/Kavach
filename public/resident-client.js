import { exerciseClient } from "./exercise-client.js";

// Separate from the officer session, including in a second tab on this computer.
const session = localStorage.peharaReporter ||= localStorage.kavachReporter || crypto.randomUUID().replaceAll("-", ""); // old name: reports sent before stay theirs
const headers = { "x-session-id": session, "content-type": "application/json" };
export const residentHeaders = () => ({ ...headers });
export async function request(path, body) {
  const response = await fetch("/api/" + path, {
    headers, method: body ? "POST" : "GET", body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000), cache: "no-store",
  });
  if (response.ok) return response.json();
  const data = await response.json().catch(() => ({}));
  throw Object.assign(Error(data.error || "Could not update the report."), { status: response.status });
}
export const client = exerciseClient({ request });
export async function listen(id) {
  const response = await fetch("/api/v1/resident/" + id + "/audio", { headers });
  if (!response.ok) throw Error("This recording is unavailable.");
  return response.blob();
}

// Keep an outgoing report, including its clip, until its original ID is
// confirmed. Replaying an interrupted request cannot create a second case.
function saved(mode, operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("kavach-outbox", 1); // old name, it can hold a report that is not sent yet
    open.onupgradeneeded = () => open.result.createObjectStore("outgoing", { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction("outgoing", mode);
      const result = operation(tx.objectStore("outgoing"));
      tx.oncomplete = () => { db.close(); resolve(result.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
export const pending = async () => (await saved("readonly", store => store.getAll())).filter(row => row.session === session);
export const discard = id => saved("readwrite", store => store.delete(id));
export async function deliver(payload, replay = false) {
  const id = payload.report.clientReportId;
  let stored = replay;
  if (!replay) {
    try {
      await saved("readwrite", store => store.put({ id, session, payload }));
      stored = true;
    } catch { /* Still try direct delivery. */ }
  }
  if (!navigator.onLine && stored) return null;
  let receipt;
  try {
    receipt = payload.quick ? await request("v1/reports", payload.report) : await request("v1/resident/reports", payload);
    if (!receipt?.id || receipt.exercise!==true || receipt.report?.clientReportId !== id)
      throw Error("The desk did not confirm this report.");
  } catch (error) {
    if (error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status)) {
      if (replay) {
        await saved("readwrite", store => store.put({ id, session, payload, failed: error.message }));
        return false;
      }
      if (stored) await discard(id);
      throw error;
    }
    if (!stored) throw Error("Unable to save or send. Keep this form open and try again.");
    return null;
  }
  if (stored) await discard(id).catch(() => {});
  return receipt;
}
