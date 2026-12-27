// Starts the desk's Bluetooth (src/sos-radio.cs), hands every SOS it hears to the desk and repeats the desk's answers.
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { SosDesk } from "./sos-desk.ts";
import type { PublicAlerts } from "./public-alerts.ts";
import { decodeWish, fromHex } from "./sos-packet.ts";

const source = fileURLToPath(new URL("sos-radio.cs", import.meta.url));
/** Builds the small program once, with the C# compiler that is part of Windows. Each version has its own name, because a running one cannot be replaced. */
export async function buildRadio() {
  const program = fileURLToPath(new URL("../var/sos-radio-" + createHash("sha256").update(readFileSync(source)).digest("hex").slice(0, 8) + ".exe", import.meta.url));
  if (existsSync(program)) return program;
  const root = process.env.SystemRoot ?? "C:\\Windows", net = join(root, "Microsoft.NET", "Framework64", "v4.0.30319"), meta = join(root, "System32", "WinMetadata");
  mkdirSync(join(program, ".."), { recursive: true });
  await promisify(execFile)(join(net, "csc.exe"), ["/nologo", "/optimize", "/platform:x64", "/out:" + program,
    ...["Windows.Foundation", "Windows.Devices", "Windows.Storage"].map((n) => "/r:" + join(meta, n + ".winmd")),
    ...["System.Runtime", "System.Runtime.InteropServices.WindowsRuntime", "System.Runtime.WindowsRuntime"].map((n) => "/r:" + join(net, n + ".dll")), source], { windowsHide: true, timeout: 30_000 });
  return program;
}
export type RadioState = { on: boolean; note: string; heard: number; last: number | null; signal: number | null };

/** The desk of this computer, or the bridge to a server (src/bridge.ts). */
export function startRadio(desk: Pick<SosDesk, "hex" | "onChange" | "piece" | "who"> & { take(packet: Uint8Array, way: "bluetooth", from?: string): { result: string } }, log: (text: string) => void = console.log, callMe: (wish: number) => void = () => {}, alerts?: Pick<PublicAlerts, "hex" | "echo" | "onChange">) {
  const state: RadioState = { on: false, note: "Starting", heard: 0, last: null, signal: null };
  let child: ChildProcess | null = null, closed = false, sent = "", timer: NodeJS.Timeout | undefined, tries = 0;
  const steps = new Map<number, number>(); // how far each voice message is, for the log
  const say = () => { const next = "S " + [...(alerts?.hex() ?? []), ...desk.hex()].join(" "); if (child?.stdin?.writable && next !== sent) child.stdin.write((sent = next) + "\n"); };
  const unhook = desk.onChange(say), unheed = alerts?.onChange(say), beat = setInterval(say, 2000); // a crew that is sent changes the answer, and old ones end
  beat.unref();
  async function open() {
    if (closed) return;
    try {
      const p = child = spawn(await buildRadio(), [], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
      sent = "";
      p.stdin!.on("error", () => {});
      p.on("error", (e) => { state.note = e.message; });
      p.on("exit", () => { child = null; state.on = false; if (!closed) timer = setTimeout(open, Math.min(15_000, 2000 * 2 ** tries++)); });
      createInterface({ input: p.stdout! }).on("line", (line) => {
        const [kind, ...rest] = line.split(" ");
        if (kind === "I") { state.on = true; tries = 0; state.note = "Listening"; log("Offline SOS: this computer listens by Bluetooth."); say(); }
        else if (kind === "E") { if (state.note !== rest.join(" ")) log("Offline SOS: " + rest.join(" ") + " Switch it on, it starts again by itself."); state.note = rest.join(" "); }
        else if (kind === "R") {
          if (alerts?.echo(rest[2])) return; // a phone that passes our warning on
          const [signal, from, hex] = rest, wish = decodeWish(fromHex(hex)), part = desk.piece(fromHex(hex));
          if (wish) return callMe(wish);
          if (part) {
            state.last = Date.now(); state.signal = Number(signal);
            const step = Math.floor((part.have / part.total) * 4);
            if (part.first) { log("Offline SOS: a voice message came in by Bluetooth, " + signal + " dBm."); say(); }
            else if (!part.done && step > (steps.get(part.id) ?? -1)) log("Offline SOS: voice message " + part.have + " of " + part.total + " pieces.");
            steps.set(part.id, part.done ? -1 : step);
            return;
          }
          if (desk.who(fromHex(hex))) return;
          const r = desk.take(fromHex(hex), "bluetooth", from);
          if (r.result === "refused") return;
          state.heard++; state.last = Date.now(); state.signal = Number(signal);
          if (r.result === "new") log("Offline SOS: a new call for help came in by Bluetooth, " + signal + " dBm.");
        }
      });
    } catch (e) { state.note = (e as Error).message.split("\n")[0]; log("Offline SOS: Bluetooth did not start. " + state.note); }
  }
  void open();
  return { state, close() { closed = true; clearInterval(beat); clearTimeout(timer); unhook(); unheed?.(); child?.stdin?.end(); } };
}
