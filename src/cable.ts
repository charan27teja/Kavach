// A phone on the USB cable reaches the residents' entry at its own address 127.0.0.1, like this computer does. Android's own
// tool makes the connection, and it is made again whenever a phone is plugged in. Officer pages are never on this port.
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

/** The phones that allowed this computer. Others are listed as "unauthorized" or "offline". */
export const phones = (list: string) => [...list.matchAll(/^(\S+)\tdevice\b/gm)].map((m) => m[1]);

export function cable(port: number, env: NodeJS.ProcessEnv, say: (line: string) => void = console.log): { close(): void } | null {
  if (env.PEHARA_CABLE?.trim().toLowerCase() === "off") return null;
  const adb = [env.ANDROID_HOME, env.LOCALAPPDATA && join(env.LOCALAPPDATA, "Android", "Sdk")].flatMap((d) => d ? [join(d, "platform-tools", process.platform === "win32" ? "adb.exe" : "adb")] : []).find(existsSync);
  if (!adb) return null;
  const run = (...args: string[]) => new Promise<string | null>((done) => execFile(adb, args, { timeout: 8000, windowsHide: true }, (error, out) => done(error ? null : out)));
  let watch: ChildProcess | undefined, again: NodeJS.Timeout | undefined, closed = false, known = "";
  async function connect() {
    const all = phones(await run("devices") ?? ""), ready: string[] = [];
    for (const phone of all) if (await run("-s", phone, "reverse", "tcp:" + port, "tcp:" + port) !== null) ready.push(phone);
    if (!closed && ready.join() !== known) { known = ready.join(); say(ready.length ? "The phone on the cable is connected." : "No phone on the cable."); }
  }
  function start() {
    if (closed) return;
    watch = spawn(adb!, ["track-devices"], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    watch.stdout!.on("data", () => void connect());
    watch.on("error", () => {}).on("close", () => { if (!closed) again = setTimeout(start, 15_000).unref(); });
  }
  start();
  return { close() { closed = true; clearTimeout(again); watch?.kill(); } };
}
