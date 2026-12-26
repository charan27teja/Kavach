import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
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
