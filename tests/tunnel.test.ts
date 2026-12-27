import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { publicLink } from "../src/held-link.ts";
import { openLink } from "../src/tunnel.ts";

test("a link that died without a word is replaced by a new one", async (t) => {
  // Stands in for cloudflared: prints a new address at every start and then just goes on running.
  const script = `const n = Date.now().toString(36); process.stderr.write("https://link-" + n + ".trycloudflare.com\\nRegistered tunnel connection\\n"); setInterval(() => {}, 1000);`;
  const links: string[] = [], downs: string[] = [], dead = new Set<string>();
  let young = true, offline = false;
  const close = openLink(1, { ready: (url) => void links.push(url), down: (why) => void downs.push(why) }, [process.execPath, "-e", script], 20, { every: 30, alive: async (url) => links.length === 1 && young ? false : offline ? null : !dead.has(url) });
  t.after(close);
  const until = async (n: number) => { for (let i = 0; i < 200 && links.length < n; i++) await delay(25); assert.ok(links.length >= n, "link " + n); };
  await until(1);
  await delay(200);
  assert.equal(links.length, 1, "a new link whose name is not known yet is left alone");
  young = false;
  await delay(150);
  offline = true;
  await delay(200);
  assert.equal(links.length, 1, "nothing is replaced without internet");
  offline = false;
  dead.add(links[0]);
  await until(2);
  assert.notEqual(links[1], links[0]);
  assert.match(downs[0], /closed/);
});

test("a program that gets stuck while it starts is replaced", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pehara-stuck-")), file = JSON.stringify(join(dir, "n"));
  // The first two starts never get a link, as on a network that comes back later. The third one works.
  const script = `const fs = require("fs"); let n = 0; try { n = Number(fs.readFileSync(${file}, "utf8")); } catch {} fs.writeFileSync(${file}, String(n + 1)); process.stderr.write(n < 2 ? "critical failures\\n" : "https://third-time.trycloudflare.com\\nRegistered tunnel connection\\n"); setInterval(() => {}, 1000);`;
  const links: string[] = [], close = openLink(1, { ready: (url) => void links.push(url), down() {} }, [process.execPath, "-e", script], 20, { every: 1000, alive: async () => true }, 2500);
  t.after(async () => { close(); await delay(150); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); });
  for (let i = 0; i < 800 && !links.length; i++) await delay(25);
  assert.deepEqual(links, ["https://third-time.trycloudflare.com"]);
});
test("the desk says when a held link is dead, and when it is back", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pehara-held-")), file = join(dir, "link.json"), said: string[] = []; let alive: boolean | null = true;
  writeFileSync(file, JSON.stringify({ url: "https://held-one.trycloudflare.com", pid: process.pid, port: 5 }));
  const close = publicLink(5, { ready: () => void said.push("on"), down: () => void said.push("down") }, file, { every: 15, alive: async () => alive });
  t.after(() => { close(); rmSync(dir, { recursive: true, force: true }); });
  await delay(120); alive = null; await delay(120); assert.deepEqual(said, ["on"], "without internet nobody can tell");
  alive = false; await delay(200); assert.deepEqual(said, ["on", "down"]);
  alive = true; await delay(120); assert.deepEqual(said, ["on", "down", "on"]);
});
