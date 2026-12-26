// The public link lives in a small program of its own (npm run hold-link), so that restarting the desk does not change it. The SMS app
// on the phone keeps the old address for a while after every change, and texts are lost meanwhile. Without that program the desk opens a link itself.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:https";
import { fileURLToPath } from "node:url";
import { openLink } from "./tunnel.ts";

const FILE = fileURLToPath(new URL("../var/public-link.json", import.meta.url));
/** The link that is held for this port right now, or null. */
export function heldLink(port: number, file = FILE): string | null {
  try {
    const { url, pid, port: own } = JSON.parse(readFileSync(file, "utf8")) as { url: string; pid: number; port: number };
    process.kill(pid, 0); // throws when that program has ended
    return own === port && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url) ? url : null;
  } catch { return null; }
}
/** Uses the held link and follows it when it changes. Opens an own one when nobody holds any. */
export function publicLink(port: number, on: { ready(url: string): void; down(why: string): void }, file = FILE): () => void {
  let now = heldLink(port, file), own: (() => void) | null = null;
  if (!now) return openLink(port, on);
  on.ready(now);
  const look = setInterval(() => {
    const next = heldLink(port, file);
    if (own || next === now) return;
    if (next) on.ready((now = next)); else if (!existsSync(file)) { clearInterval(look); own = openLink(port, on); }
  }, 3000);
  look.unref();
  return () => { clearInterval(look); own?.(); };
}
/** Whether Cloudflare really passes calls on. A new link needs up to two minutes, and asking for its name too early makes this computer
 *  remember a "not found". So one of Cloudflare's own addresses is asked directly. 530 means that the link is not there. */
export const passes = (url: string) => new Promise<boolean>((done) => {
  const host = new URL(url).hostname, ask = request({ host: "104.16.230.132", servername: host, path: "/hooks/none", headers: { host }, timeout: 7000 }, (res) => { res.resume(); done(res.statusCode !== 530); });
  ask.on("error", () => done(false)).on("timeout", () => ask.destroy()).end();
});
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] ?? 3100), file = process.argv[3] ?? FILE, forget = () => rmSync(file, { force: true });
  let current = "";
  openLink(port, { async ready(url) {
    current = url;
    console.log("A link is open, waiting until it works.");
    while (current === url && !(await passes(url))) await new Promise((next) => setTimeout(next, 4000));
    if (current === url) { writeFileSync(file, JSON.stringify({ url, pid: process.pid, port })); console.log("The public link works."); }
  }, down(why) { console.log(why); } });
  process.once("exit", forget); for (const s of ["SIGINT", "SIGTERM"] as const) process.once(s, () => process.exit());
  setInterval(() => {}, 60_000);
}
