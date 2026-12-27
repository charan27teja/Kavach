import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer, request, type IncomingHttpHeaders, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deskEnv, publicOrigin } from "../src/cloud.ts";
import { linesElsewhere } from "../src/deployment.ts";
import { Channels } from "../src/channels.ts";
import { COOKIE, frontDoor } from "../src/front-door.ts";

const origin = "https://pehara.example", password = "a long officer password";
type Answer = { status: number; headers: IncomingHttpHeaders; text: string };
const up = async (t: TestContext, server: Server) => { await new Promise<void>((done) => server.listen(0, "127.0.0.1", done)); t.after(() => { server.closeAllConnections(); server.close(); }); return (server.address() as AddressInfo).port; };
/** `fetch` cannot set another Host or a raw path, and a stranger can. */
const ask = (port: number, path: string, o: { method?: string; headers?: Record<string, string>; body?: string } = {}) => new Promise<Answer>((done, fail) => {
  const r = request({ host: "127.0.0.1", port, path, method: o.method ?? "GET", headers: { host: "pehara.example", ...o.headers } }, (res) => { let text = ""; res.on("data", (d) => (text += d)).on("end", () => done({ status: res.statusCode!, headers: res.headers, text })); });
  r.on("error", fail).end(o.body);
});
async function doors(t: TestContext, more: { password?: string; clock?: () => number } = {}) {
  const seen: { to: string; path: string; headers: IncomingHttpHeaders }[] = [];
  const back = (to: string): RequestListener => (req, res) => { seen.push({ to, path: req.url!, headers: req.headers }); req.resume(); res.writeHead(200, { "x-powered-by": "x" }); if (req.url === "/live") { res.write("first"); setTimeout(() => res.end(" second"), 400); } else res.end(to); };
  const [desk, resident, hooks] = await Promise.all(["desk", "resident", "hooks"].map((to) => up(t, createServer(back(to)))));
  const port = await up(t, frontDoor({ origin, password, key: "k".repeat(64), ports: { desk, resident, hooks }, ...more }));
  const signIn = (text = password, headers = {}) => ask(port, "/officer", { method: "POST", headers: { origin, "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams({ password: text }).toString() });
  return { port, desk, seen, signIn, cookie: async () => (await signIn()).headers["set-cookie"]![0].split(";")[0] };
}

test("a stranger never reaches the desk, whatever the address or the headers say", async (t) => {
  const d = await doors(t);
  for (const path of ["/resident", "/api/command", "/api/practice/open", "/api/login", "/command.js", "/anything"]) assert.equal((await ask(d.port, path)).text, "resident", path + " is judged by the resident entry");
  const tricks = [{ "x-forwarded-for": "127.0.0.1" }, { "x-forwarded-host": "127.0.0.1" }, { cookie: COOKIE + "=9999999999999.aa.bb" }, { cookie: COOKIE + "=" }, { authorization: "Bearer x" }, { "x-original-url": "/admin" }];
  for (const headers of tricks) assert.equal((await ask(d.port, "/api/command", { headers: headers as unknown as Record<string, string> })).text, "resident");
  for (const path of ["/admin", "/support", "/command", "/coordination.html"]) { const r = await ask(d.port, path); assert.deepEqual([r.status, r.headers.location], [303, "/officer?next=" + encodeURIComponent(path)]); }
  for (const path of ["//admin", "/x/../admin", "/%2e%2e/admin", "/%2fadmin", "/\\admin", "/resident/..%2f..%2fadmin"]) assert.equal((await ask(d.port, path)).status, 404, path);
  for (const host of ["127.0.0.1:3215", "localhost", "evil.example"]) assert.equal((await ask(d.port, "/admin", { headers: { host } })).status, 421, host);
  assert.ok(d.seen.every((s) => s.to !== "desk"), "nothing reached the desk");
  assert.equal((await ask(d.port, "/healthz", { headers: { host: "healthcheck.railway.app" } })).text, "desk", "only the health check asks the desk");
});

test("the resident entry and the desk hear only what this machine may say", async (t) => {
  const d = await doors(t), cookie = await d.cookie();
  await ask(d.port, "/resident", { headers: { "x-real-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1", "cf-connecting-ip": "9.9.9.9", forwarded: "for=1.1.1.1" } });
  const stranger = d.seen.at(-1)!.headers;
  assert.deepEqual([stranger.host, stranger["x-forwarded-proto"], stranger["cf-connecting-ip"], stranger["x-forwarded-for"], stranger.forwarded], ["pehara.example", "https", "203.0.113.7", undefined, undefined]);
  const page = await ask(d.port, "/admin", { headers: { cookie: "a=1; " + cookie, origin, "x-forwarded-for": "1.1.1.1" } }), officer = d.seen.at(-1)!;
  assert.deepEqual([page.text, officer.to, officer.headers.host, officer.headers.origin, officer.headers["x-forwarded-for"], officer.headers.cookie], ["desk", "desk", "127.0.0.1:" + d.desk, "http://127.0.0.1:" + d.desk, undefined, "a=1"]);
  assert.deepEqual([page.headers["x-powered-by"], page.headers["x-frame-options"]], [undefined, "DENY"]);
  await ask(d.port, "/", { headers: { cookie } });
  assert.equal(d.seen.at(-1)!.path, "/admin");
  const foreign = await ask(d.port, "/api/command/plan", { method: "POST", headers: { cookie, origin: "https://evil.example" }, body: "{}" });
  assert.equal(foreign.status, 403, "another page cannot use the officer's cookie");
});

test("the password opens the desk for twelve hours, and guessing ends soon", async (t) => {
  let now = Date.UTC(2026, 11, 27);
  const d = await doors(t, { clock: () => now }), good = await d.signIn(), set = good.headers["set-cookie"]![0], cookie = set.split(";")[0];
  assert.deepEqual([good.status, good.headers.location], [303, "/admin"]);
  assert.match(set, /^__Host-pehara=.*; Path=\/; Max-Age=43200; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal((await ask(d.port, "/admin", { headers: { cookie } })).text, "desk");
  assert.equal((await ask(d.port, "/admin", { headers: { cookie: cookie.slice(0, -1) + (cookie.endsWith("0") ? "1" : "0") } })).status, 303, "a changed cookie is worth nothing");
  now += 13 * 3600_000;
  assert.equal((await ask(d.port, "/admin", { headers: { cookie } })).status, 303);
  assert.equal((await d.signIn("wrong")).status, 401);
  assert.equal((await d.signIn(password, { origin: "https://evil.example" })).status, 403);
  assert.equal((await d.signIn(password, { origin: "null" })).status, 403, "a page in a sandbox hides where it comes from");
  assert.equal((await d.signIn(password, { origin: "null", "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await d.signIn(password, { origin: "null", "sec-fetch-site": "same-origin" })).status, 303, "a browser may hide it for our own page too");
  assert.equal((await ask(d.port, "/officer")).headers["referrer-policy"], "same-origin", "or the browser would send null with the password");
  for (let i = 0; i < 8; i++) await d.signIn("wrong", { "x-real-ip": "203.0.113.9" });
  assert.equal((await d.signIn(password, { "x-real-ip": "203.0.113.9" })).status, 429, "also the right one has to wait then");
  assert.equal((await d.signIn(password, { "x-real-ip": "203.0.113.10" })).status, 303, "somebody else does not");
});

test("the sign-in page brings its own style and script, and nothing inline or from elsewhere", async (t) => {
  const d = await doors(t), page = await ask(d.port, "/officer?next=/support"), policy = String(page.headers["content-security-policy"]);
  assert.match(policy, /default-src 'none'; script-src 'self'; style-src 'self'/); assert.doesNotMatch(policy, /unsafe|https?:/);
  assert.doesNotMatch(page.text, /<!--form-->|<style|<script(?![^>]*src=)|\son\w+=|(?:src|href)="https?:/);
  assert.match(page.text, /name="next" value="\/support"/);
  assert.doesNotMatch((await ask(d.port, "/officer?next=" + encodeURIComponent('"><script>'))).text, /"><script>/);
  for (const [path, type] of [["/officer.css", "text/css"], ["/officer.js", "text/javascript"]]) { const r = await ask(d.port, path); assert.equal(r.status, 200); assert.ok(String(r.headers["content-type"]).startsWith(type)); assert.ok(r.text.length > 500); }
  const wrong = await d.signIn("wrong"); assert.match(wrong.text, /role="alert">That password is not right/); assert.match(wrong.text, /class="wrong"/);
  assert.equal(d.seen.length, 0, "the desk and the residents' entry were not asked for any of this");
});

test("without a good password the officer side stays shut, and the residents' side stays open", async (t) => {
  for (const weak of ["", "short"]) {
    const d = await doors(t, { password: weak });
    assert.match((await ask(d.port, "/officer")).text, /officer side is shut/);
    assert.equal((await d.signIn(weak)).status, 401);
    assert.equal((await ask(d.port, "/resident")).text, "resident");
  }
});

test("texts and calls reach only the message lines, and live streams are not held back", async (t) => {
  const d = await doors(t), cookie = await d.cookie();
  assert.equal((await ask(d.port, "/hooks/sms/abc", { method: "POST", body: "{}" })).text, "hooks");
  assert.equal((await ask(d.port, "/hooks/sms/abc", { headers: { cookie } })).text, "hooks");
  const first = await new Promise<number>((done) => { const began = Date.now(); request({ host: "127.0.0.1", port: d.port, path: "/live", headers: { host: "pehara.example", cookie } }, (res) => res.once("data", () => { done(Date.now() - began); res.resume(); })).end(); });
  assert.ok(first < 300, "the first line came after " + first + " ms");
});

test("one desk owns the lines, and the others know it", () => {
  const dir = mkdtempSync(join(tmpdir(), "pehara-lines-")), file = join(dir, "d.json");
  assert.equal(linesElsewhere({}, file), null, "nothing is deployed");
  writeFileSync(file, JSON.stringify({ origin }));
  assert.equal(linesElsewhere({}, file), origin);
  assert.equal(linesElsewhere({ PEHARA_LINES: "here" }, file), null);
  writeFileSync(file, JSON.stringify({ origin: "http://127.0.0.1" }));
  assert.equal(linesElsewhere({}, file), null);
  assert.equal(linesElsewhere({ PEHARA_LINES: "off" }, file), "another computer");
  rmSync(dir, { recursive: true });
  const env = deskEnv({ PORT: "8080", SMS_GATE_USER: "u", PEHARA_DESK_PASSWORD: "secret", PEHARA_PHONE_BIND: "0.0.0.0" }, origin, { desk: 1, resident: 2, hooks: 3 });
  assert.deepEqual([env.PORT, env.PUBLIC_HOOK_URL, env.PEHARA_LINES, env.PEHARA_DESK_PASSWORD, env.PEHARA_PHONE_BIND, env.SMS_GATE_USER], ["1", origin, "here", undefined, undefined, "u"]);
  assert.equal(publicOrigin({ RAILWAY_PUBLIC_DOMAIN: "x.up.railway.app" }), "https://x.up.railway.app");
  for (const bad of [{}, { PEHARA_ORIGIN: "http://x.example" }, { PEHARA_ORIGIN: "https://x.example:8443" }]) assert.throws(() => publicOrigin(bad));
});

test("a whole server: residents report, officers see it, and the reports of a laptop move in", { timeout: 90_000 }, async (t) => {
  const root = fileURLToPath(new URL("..", import.meta.url)), dir = mkdtempSync(join(tmpdir(), "pehara-cloud-")), home = join(dir, "server"), laptop = join(dir, "laptop");
  for (const place of [home, laptop]) { mkdirSync(join(place, "var"), { recursive: true }); cpSync(join(root, "src"), join(place, "src"), { recursive: true }); for (const name of ["public", "data", "models", "node_modules"]) symlinkSync(join(root, name), join(place, name), "junction"); cpSync(join(root, "package.json"), join(place, "package.json")); }
  const inner = await Promise.all([1, 2, 3, 4].map(async () => { const s = createServer(); await new Promise<void>((done) => s.listen(0, "127.0.0.1", done)); const { port } = s.address() as AddressInfo; await new Promise((done) => s.close(done)); return port; })), port = inner.pop()!;
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(PATH|SYSTEMROOT|TEMP|TMP|HOME|USERPROFILE|LOCALAPPDATA|APPDATA|COMSPEC|PATHEXT|WINDIR)$/i.test(k)));
  let log = "";
  const server = spawn(process.execPath, ["src/cloud.ts"], { cwd: home, env: { ...clean, PORT: String(port), PEHARA_ORIGIN: origin, PEHARA_DESK_PASSWORD: password, PEHARA_INNER_PORTS: inner.join() } });
  for (const out of [server.stdout, server.stderr]) out.on("data", (d) => (log += d));
  t.after(async () => { const gone = new Promise((done) => server.once("exit", done)); server.kill(); await Promise.race([gone, new Promise((done) => setTimeout(done, 3000))]); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold a file. */ } });
  const ready = async () => { for (let i = 0; i < 100; i++) { if (await ask(port, "/healthz").then((r) => r.status === 200 && r.text.includes("ok"), () => false) && await ask(port, "/resident.webmanifest").then((r) => r.status === 200, () => false)) return; await new Promise((done) => setTimeout(done, 250)); } assert.fail("It did not start: " + log.slice(-800)); };
  await ready();
  const phone = { origin, "content-type": "application/json", "x-session-id": "ab".repeat(16) };
  assert.equal((await ask(port, "/resident")).status, 200);
  for (const path of ["/resident-sw.js", "/slopes.js", "/geo/slopes.json", "/api/v1/alerts"]) assert.equal((await ask(port, path)).status, 200, path);
  for (const path of ["/api/command", "/api/command/live", "/command.js", "/api/access", "/plan"]) assert.equal((await ask(port, path, { headers: phone })).status, 404, path + " is not for strangers");
  assert.equal((await ask(port, "/api/practice/open", { method: "POST", headers: phone, body: "{}" })).status, 404, "nobody signs in past the password");
  const sent = await ask(port, "/api/v1/reports", { method: "POST", headers: phone, body: JSON.stringify({ clientReportId: "a54cd888-22f0-4325-b351-cac79ac7e2aa", region: "hyderabad", hazard: "flood", channel: "app", priority: "urgent", people: 3, details: "Water at the door", landmark: "Chaderghat" }) });
  assert.equal(sent.status, 201, sent.text);

  const cookie = (await ask(port, "/officer", { method: "POST", headers: { origin, "content-type": "application/x-www-form-urlencoded" }, body: "password=" + encodeURIComponent(password) })).headers["set-cookie"]![0].split(";")[0], officer = { ...phone, cookie, "x-session-id": "cd".repeat(16) };
  assert.match((await ask(port, "/admin", { headers: { cookie } })).text, /<html/i);
  const reports = async () => { const { token } = JSON.parse((await ask(port, "/api/practice/open", { method: "POST", headers: officer, body: "{}" })).text); return JSON.parse((await ask(port, "/api/command", { headers: { ...officer, authorization: "Bearer " + token } })).text).incidents as { report: { details: string } }[]; };
  assert.deepEqual((await reports()).map((i) => i.report.details), ["Water at the door"]);

  // A laptop with another report moves in. The server keeps what it had in a folder of its own.
  const { pehara } = await import("../src/pehara.ts"), own = pehara({ file: join(laptop, "var/pehara-exercise.sqlite"), key: join(laptop, "var/pehara-exercise.key") }), there = await up(t, createServer(own));
  const kept = await fetch("http://127.0.0.1:" + there + "/api/v1/reports", { method: "POST", headers: { "content-type": "application/json", "x-session-id": "ef".repeat(16) }, body: JSON.stringify({ clientReportId: "a54cd888-22f0-4325-b351-cac79ac7e2bb", region: "hyderabad", hazard: "flood", channel: "app", priority: "critical", people: 5, details: "From the laptop", landmark: "Koti" }) });
  assert.equal(kept.status, 201);
  own.locals.incidents.db.close();
  for (const [headers, body, status] of [[phone, "{}", 403], [officer, JSON.stringify({ files: { "../x": "" } }), 400], [officer, JSON.stringify({ files: { "pehara-exercise.sqlite": "bm8=", "pehara-exercise.key": "bm8=" } }), 400]] as const) assert.equal((await ask(port, "/officer/data", { method: "POST", headers, body })).status, status);
  const move = spawn(process.execPath, [join(root, "scripts/move.mjs"), "http://127.0.0.1:" + port, "--anyway"], { cwd: laptop, env: { ...clean, PEHARA_MOVE_PASSWORD: password, PEHARA_MOVE_ORIGIN: origin } });
  let said = "";
  for (const out of [move.stdout, move.stderr]) out.on("data", (d) => (said += d));
  assert.equal(await new Promise((done) => move.once("exit", done)), 0, said + log.slice(-500));
  assert.match(said, /Moved \d files\. 1 reports/);
  await ready();
  assert.deepEqual((await reports()).map((i) => i.report.details), ["From the laptop"]);
  const before = readdirSync(join(home, "var")).find((n) => n.startsWith("before-move-"));
  assert.ok(before && existsSync(join(home, "var", before, "pehara-exercise.sqlite")));
});

test("the server takes the SMS line back when an older desk took it", async (t) => {
  let hooks: { id: string; url: string }[] = [{ id: "laptop", url: "https://old.trycloudflare.com/hooks/sms/" + "a".repeat(48) }, { id: "other", url: "https://another.example/not-ours" }], n = 0;
  const gate = (async (url: string, init: RequestInit = {}) => {
    const path = String(url).split("/3rdparty/v1/")[1];
    if (init.method === "DELETE") { hooks = hooks.filter((h) => h.id !== path.split("/")[1]); return Response.json({}); }
    if (init.method === "POST" && path === "webhooks") { const h = { id: "server-" + ++n, url: JSON.parse(String(init.body)).url }; hooks.push(h); return Response.json(h); }
    return Response.json(hooks);
  }) as typeof fetch;
  const own = await up(t, createServer()), channels = new Channels({ SMS_GATE_USER: "u", SMS_GATE_PASSWORD: "p", PUBLIC_HOOK_URL: origin, HOOK_PORT: String(own + 1) }, { receive: async () => {}, connect() {} } as never, gate, null, { demo: true, look: 40 });
  t.after(() => channels.stop());
  const mine = () => hooks.filter((h) => h.url.startsWith(origin + "/hooks/sms/")).length, until = async (ok: () => boolean) => { for (let i = 0; i < 100 && !ok(); i++) await new Promise((done) => setTimeout(done, 20)); };
  channels.start();
  await until(() => mine() === 1);
  assert.deepEqual([mine(), hooks.length, hooks[0].id], [1, 2, "other"], "the laptop is off the line, and what belongs to somebody else stays");
  hooks = [{ id: "laptop-again", url: "https://new.trycloudflare.com/hooks/sms/" + "a".repeat(48) }];
  await until(() => mine() === 1);
  assert.deepEqual([mine(), hooks.length], [1, 1]);
});
