// Asks Gemini in advance about the practice tests and saves the answers in data/desk-answers.json.
// The desk shows them, marked as saved, when Gemini is slow, busy or has no key. Only made-up reports are used.
// Run: npm run warm-desk            (Hyderabad, every test)
//      npm run warm-desk -- chennai jal bhu   (another city, only these tests)
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createLiveGateway } from "../src/ai/gateway.ts";
import { kavach } from "../src/kavach.ts";
// @ts-expect-error Browser code has no type file.
import { shields } from "../public/hazards.js";

const city = process.argv[2] ?? "hyderabad", only = process.argv.slice(3), dir = mkdtempSync(join(tmpdir(), "kavach-warm-")), file = process.env.ANSWERS_FILE || fileURLToPath(new URL("../data/desk-answers.json", import.meta.url));
if (!process.env.GEMINI_API_KEY) throw Error("Add GEMINI_API_KEY to .env first.");
const app = kavach({ file: join(dir, "a.sqlite"), key: join(dir, "a.key"), adviser: createLiveGateway(30), answers: file });
const server: Server = await new Promise((ready) => { const s = app.listen(0, "127.0.0.1", () => ready(s)); });
const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/";
async function api(path: string, body?: unknown, token = ""): Promise<any> {
  const res = await fetch(base + path, { method: body ? "POST" : "GET", ...(body ? { body: JSON.stringify(body) } : {}), headers: { "content-type": "application/json", "x-session-id": "cd".repeat(16), ...(token ? { authorization: "Bearer " + token } : {}) } });
  if (!res.ok) throw Error(path + ": " + (await res.text()).slice(0, 200));
  return res.json();
}
const counts: Record<string, number> = {};
try {
  const { token } = await api("practice/open", {});
  for (const kavach of [...shields, "cyclone", "landslide"].filter((k) => !only.length || only.includes(k))) {
    await api("practice/fill", { city, kavach });
    // Reports come in one by one, and each one can change who should go where.
    for (let more = true; more;) {
      let a = await api("command/advice/" + city, undefined, token);
      for (let n = 0; a.pending && n < 240; n++) { await new Promise((done) => setTimeout(done, 250)); a = await api("command/advice/" + city, undefined, token); }
      for (const s of a.suggestions) counts[s.source] = (counts[s.source] ?? 0) + 1;
      const before = (await api("command", undefined, token)).incidents.length;
      await api("practice/fill", { city, kavach, next: true });
      more = (await api("command", undefined, token)).incidents.length > before;
    }
    await api("practice/end", { city, kavach, all: true });
    console.log(kavach, JSON.stringify(counts));
  }
} finally {
  await new Promise((done) => server.close(done));
  app.locals.incidents.db.close();
  rmSync(dir, { recursive: true, force: true });
}
