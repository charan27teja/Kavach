// A free https address for a local port, from Cloudflare's quick tunnels. No account is needed.
// The address is random, changes every time it opens and stops working when the app closes.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { request } from "node:https";
import { fileURLToPath } from "node:url";

export const LINK_FILE = fileURLToPath(new URL("../tmp/cloudflared" + (process.platform === "win32" ? ".exe" : ""), import.meta.url));
const command = (port: number) => [existsSync(LINK_FILE) ? LINK_FILE : "cloudflared", "tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:" + port];

/**
 * Whether Cloudflare passes calls on to this link. A new one needs up to two minutes. The name is not looked up, because every directory
 * remembers a "not found" for a while: one of Cloudflare's own addresses is asked directly, and 530 means that the link is not there.
 * Null when nobody can tell, such as without internet.
 */
export const passes = (url: string) => new Promise<boolean | null>((done) => {
  const host = new URL(url).hostname, ask = request({ host: "104.16.230.132", servername: host, path: "/hooks/none", headers: { host }, timeout: 7000 }, (res) => { res.resume(); done(res.statusCode !== 530); });
  ask.on("error", () => done(null)).on("timeout", () => ask.destroy()).end();
});

/**
 * Keeps trying, so moving the laptop to another network brings the link back without a restart. After such a move the
 * program can go on running with a dead link, so the address itself is checked too. One that worked before and is gone three
 * times in a row is replaced. A new one gets time until its name is known.
 */
export function openLink(port: number, on: { ready(url: string): void; down(why: string): void }, run = command(port), again = 12_000, watch: { every: number; alive(url: string): Promise<boolean | null> } = { every: 10_000, alive: passes }, patience = 60_000) {
  let child: ChildProcess, timer: NodeJS.Timeout | undefined, look: NodeJS.Timeout | undefined, closing = false, told = "";
  const down = (why: string) => { if (why !== told) on.down((told = why)); };
  const open = () => {
    let address = "", registered = false, missing = false, log = "";
    child = spawn(run[0], run.slice(1), { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    // A program that starts while the network is down can hang for ever without a link. Then a new one is tried.
    const early = child, stuck = setTimeout(() => { if (!registered && !closing) early.kill(); }, patience);
    stuck.unref();
    child.on("error", () => { missing = true; down("Run npm run link once to install the free link"); });
    child.on("exit", () => {
      clearInterval(look); clearTimeout(stuck);
      if (closing || missing) return;
      if (registered || !told) down("The public link closed. Trying again");
      timer = setTimeout(open, again);
      timer.unref();
    });
    child.stderr!.on("data", (chunk) => {
      log = (log + chunk).slice(-9000);
      address ||= log.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0] ?? "";
      if (registered) return;
      if (address && log.includes("Registered tunnel connection")) {
        registered = true;
        told = "";
        on.ready(address);
        let failed = 0, worked = false, busy = false;
        const own = child;
        look = setInterval(async () => {
          if (busy) return;
          busy = true;
          const now = await watch.alive(address);
          busy = false;
          if (now) worked = true;
          if (now !== null) failed = now || !worked ? 0 : failed + 1;
          if (failed >= 3 && !closing) own.kill(); // the exit above opens a new one
        }, watch.every);
        look.unref();
      } else if (log.includes("critical failures")) down("This network blocks the free link. Use a phone hotspot");
    });
  };
  open();
  const close = () => { closing = true; clearTimeout(timer); clearInterval(look); child.kill(); };
  process.once("exit", close);
  return close;
}
