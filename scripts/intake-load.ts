import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { kavach } from "../src/kavach.ts";
import { team } from "../integration/team.ts";
import assert from "node:assert/strict";

const dir = mkdtempSync(join(tmpdir(), "kavach-load-"));
const file = join(dir, "load.sqlite");
const options = { file, key: join(dir, "test.key") };
const combined = process.argv.includes("--team") ? team({...options,offline:true}) : undefined;
const app = combined?.resident ?? kavach(options);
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
  const rows=db.prepare("SELECT receipt FROM incidents").all();
  const stored = new Set(rows.map(r => r.receipt));
  const lost = [...accepted].filter(id => !stored.has(id)).length;
  const endQueue=depth();
  const deadline=Date.now()+5000;
  while(depth() && Date.now()<deadline) await new Promise(resolve=>setTimeout(resolve,50));
  const manual=Number(db.prepare("SELECT count(*) n FROM report_jobs WHERE status='manual'").get()?.n);
  console.log(JSON.stringify({ entry:combined?"team":"standalone",requests: latency.length, concurrency: 6, unique: stored.size, errors, lost,
    duplicates:rows.length-stored.size, peakSampledQueue: peak, endQueue, afterDrain:depth(),manual, p50ms: percentile(.5), p95ms: percentile(.95) }));
  assert.equal(errors + lost, 0);
  assert.equal(stored.size, 50);
  assert.equal(rows.length,50);
  assert.equal(accepted.size,50);
  assert.equal(depth(),0);
  assert.equal(manual,50);
  assert.equal(db.prepare("SELECT count(*) n FROM report_jobs").get()?.n, 50);
} finally {
  db.close();
  server.closeAllConnections();
  server.close();
  if(combined) combined.close();
  else app.locals.close();
  rmSync(dir, { recursive: true, force: true });
}
