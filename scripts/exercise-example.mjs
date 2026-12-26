// Standalone local example. Exercise the same browser adapter the screens can import.
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { operations } from "../src/operations.ts";
import { exerciseClient } from "../public/exercise-client.js";

const samples = JSON.parse(readFileSync(new URL("../data/exercise-reports.json", import.meta.url)));
const app = operations({ file: ":memory:", exercise: true, localSetup: true });
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port + "/api/";
const random = () => randomBytes(24).toString("hex");

function device() {
  const headers = { "x-session-id": random(), "content-type": "application/json" };
  async function request(path, body) {
    const response = await fetch(base + path, {
      headers, method: body ? "POST" : "GET", body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw Error(path + " " + response.status + " " + data.error);
    if (data.token) headers.authorization = "Bearer " + data.token;
    return data;
  }
  return { request, ...exerciseClient({ request }) };
}

try {
  const resident = device(), desk = device(), crew = device();
  const name = "Exercise crew", password = random();
  await desk.request("login", { role: "admin", setup: true, password: random() });
  await desk.request("units", { name, password, kind: "team", capacity: 8, point: samples[0].point });
  const unitId = (await desk.request("desk")).units[0].id;
  await crew.request("login", { role: "operator", name, password });
  for (const sample of samples) await resident.submit(sample);
  assert.equal((await desk.queue()).incidents.length, 3);
  const { incidents: [fire] } = await desk.queue({ region: "hyderabad", hazard: "fire" });
  assert.equal((await desk.inbox()).sos.length, 2);
  const ack = await desk.update(fire, { action: "acknowledge" });
  await desk.update(ack, { action: "dispatch", unitId, verifiedPoint: fire.report.point });
  const { incidents: [assignment] } = await crew.queue();
  const accepted = await crew.update(assignment, { action: "accept" });
  await crew.update(accepted, { action: "progress", rescued: 3, accessBlocked: true });
  const result = await resident.get(fire.id);
  assert.equal(result.outstanding, 2);
  const reviewed = await desk.get(fire.id);
  assert.ok(reviewed.events[2].decisionBy);
  assert.deepEqual(result.events.map(e => e.status), reviewed.events.map(e => e.status));
  assert.equal(result.events.some(e => e.decisionBy), false);
  assert.equal((await desk.inbox()).sos.length, 1);
  console.log(JSON.stringify(result, null, 2));
} finally {
  server.close();
  app.locals.close();
}
