import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { kavach } from "../src/kavach.ts";
import assert from "node:assert/strict";

const dir = mkdtempSync(join(tmpdir(), "kavach-load-"));
const file = join(dir, "load.sqlite");
const app = kavach({ file, key: join(dir, "test.key") });
const server = app.listen(0,"127.0.0.1");
await once(server,"listening");
const db = new DatabaseSync(file, { readOnly: true });
try {
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const base = "http://127.0.0.1:" + addr.port + "/api/";
  const session = randomUUID().replaceAll("-", "");
  const headers = { "x-session-id": session, "content-type": "application/json" };
  const reports = Array.from({ length: 50 }, (_, i) => ({ grade: 2, report: {
    clientReportId: randomUUID(), channel: "app", hazard: "flood", region: "hyderabad",
    priority: "critical", people: 2, details: "Fictional flood exercise " + i,
  } }));
  const queue = [...reports, ...reports.slice(0,10)];
  const latency: number[] = [];
  const accepted = new Set<string>();
  let peak = 0, errors = 0;
  const depth = () => Number(db.prepare("SELECT count(*) n FROM report_jobs WHERE status IN ('pending','running','retry')").get()?.n);
  async function worker() {
    while (queue.length) {
      const payload = queue.shift()!;
      const start = performance.now();
      try {
        const r = await fetch(base + "v1/resident/reports", { method: "POST", body: JSON.stringify(payload), headers,
          signal: AbortSignal.timeout(10000) });
        if (!r.ok || (await r.json()).report.clientReportId !== payload.report.clientReportId) errors++;
        else accepted.add(payload.report.clientReportId);
      } catch { errors++; }
      latency.push(performance.now() - start);
      peak = Math.max(peak, depth());
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  latency.sort((a,b) => a - b);
  const percentile = (p: number) => +latency[Math.ceil(latency.length * p) - 1].toFixed(1);
  const stored = new Set(db.prepare("SELECT receipt FROM incidents").all().map(r => r.receipt));
  const lost = [...accepted].filter(id => !stored.has(id)).length;
  console.log(JSON.stringify({ requests: latency.length, concurrency: 6, unique: stored.size, errors, lost,
    peakSampledQueue: peak, endQueue: depth(), p50ms: percentile(.5), p95ms: percentile(.95) }));
  assert.equal(errors + lost, 0);
  assert.equal(stored.size, 50);
  assert.equal(db.prepare("SELECT count(*) n FROM report_jobs").get()?.n, 50);
} finally {
  db.close();
  server.closeAllConnections();
  server.close();
  app.locals.close();
  rmSync(dir, { recursive: true, force: true });
}
