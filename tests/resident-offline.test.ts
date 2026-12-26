import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { once } from "node:events";
import { operations } from "../src/operations.ts";

const source = (path: string) => readFileSync(new URL("../public/" + path, import.meta.url), "utf8");

test("resident bundle installs from the practice server and reopens without API access", async t => {
  const server = operations({ file: ":memory:", exercise: true, commandFile: ":memory:" }).listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const origin = "http://127.0.0.1:" + address.port;
  const files = new Set<string>();
  const handlers: Record<string, (event: object) => void> = {};
  const cache = {
    async addAll(requests: Request[]) {
      for (const request of requests) {
        const path = new URL(request.url).pathname;
        const response = await fetch(request);
        assert.equal(response.status, 200, path);
        await response.arrayBuffer();
        files.add(path);
      }
    },
  };
  runInNewContext(source("resident-sw.js"), {
    self: { location: { origin }, skipWaiting() {}, addEventListener(name: string, fn: typeof handlers[string]) { handlers[name] = fn; } },
    caches: { open: () => cache, match: (path: string) => files.has(path) && path },
    Request: class extends Request { constructor(path: string) { super(origin + path); } },
    URL, AbortSignal, Response, fetch: async () => { throw Error("offline"); },
  });
  let install: Promise<void> | undefined;
  handlers.install({ waitUntil(promise: Promise<void>) { install = promise; } });
  await install;
  for (const path of files) {
    assert.ok(!path.startsWith("/api/"));
    if (!path.endsWith(".js")) continue;
    for (const [, name] of source(path.slice(1)).matchAll(/from ["'](\.\/.+?\.js)["']/g)) {
      assert.ok(files.has(new URL(name, origin + path).pathname), path + " requires " + name);
    }
  }
  function offline(path: string, mode = "navigate", method = "GET") {
    let reply: Promise<string> | undefined;
    handlers.fetch({ request: { url: origin + path, mode, method }, respondWith(p: Promise<string>) { reply = p; } });
    return reply;
  }
  assert.equal(await offline("/resident/?city=hyderabad"), "/resident");
  assert.equal(await offline("/resident.js", "cors"), "/resident.js");
  assert.equal(await offline("/geo/base.json", "cors"), "/geo/base.json");
  assert.equal(offline("/admin"), undefined);
  assert.equal(offline("/api/v1/resident/123/audio", "cors"), undefined);
  assert.equal(offline("/api/v1/resident/reports", "cors", "POST"), undefined);
});

test("outbox retains clips through outages, rejection and mismatched acknowledgments", async () => {
  const rows = new Map();
  const navigator = { onLine: false };
  let status = 422, confirmed = "";
  const deliveries: {url:string; id:string; owner:string}[]=[];
  const reopen = () => runInNewContext(source("resident-client.js")
    .replace(/^import .*$/m, "").replaceAll("export ", "") + "\n;({ deliver, pending })", {
    localStorage: { peharaReporter: "resident" }, exerciseClient() {}, navigator, AbortSignal,
    fetch: async (url:string,options:{body:string;headers:Record<string,string>}) => {
      const body=JSON.parse(options.body);
      deliveries.push({url,id:(body.report??body).clientReportId,owner:options.headers["x-session-id"]});
      return Response.json({ error: "Check report", exercise:true, id:"saved-"+confirmed, report: { clientReportId: confirmed } }, { status });
    },
    indexedDB: { open() {
      const open = { onsuccess() {}, result: { close() {}, transaction() {
        const tx = { oncomplete() {}, objectStore: () => ({
          put(row: {id: string}) { rows.set(row.id, row); return {}; },
          delete(id: string) { rows.delete(id); return {}; },
          getAll() { return { result: [...rows.values()] }; },
        }) };
        queueMicrotask(() => tx.oncomplete());
        return tx;
      } } };
      queueMicrotask(() => open.onsuccess());
      return open;
    } },
  });
  const client = reopen();
  const first = { report: { clientReportId: "a" }, audio: "practice clip" };
  const second = { report: { clientReportId: "b" } };
  assert.equal(await client.deliver(first), null);
  assert.equal(await client.deliver(second), null);
  navigator.onLine = true;
  assert.equal(await client.deliver(first, true), false);
  status = 200;
  assert.equal(await client.deliver(second, true), null);
  assert.equal(rows.size, 2);
  confirmed = "b";
  await client.deliver(second, true);
  const saved = await client.pending();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].failed, "Check report");
  assert.equal(saved[0].payload.audio, first.audio);
  const quick={quick:true,report:{clientReportId:"c",details:"Practice cyclone"}};
  assert.equal(await client.deliver(quick),null,"mismatched receipt is unconfirmed");
  const reopened=reopen();
  const retry=(await reopened.pending()).find((r:{id:string})=>r.id==="c");
  confirmed="c";
  await reopened.deliver(retry.payload,true);
  assert.equal(rows.has("c"),false);
  assert.deepEqual(deliveries.slice(-2),Array(2).fill({url:"/api/v1/reports",id:"c",owner:"resident"}));
  assert.equal(rows.size,1);
});
