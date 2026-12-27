// Runs Pehara on a server: the desk as on a laptop, reachable only on this machine, and the front door before it.
//   PEHARA_DESK_PASSWORD   what officers type, at least 10 characters
//   PEHARA_ORIGIN          the public address, https://... . Railway, Render and Fly say it themselves
// Everything else is the same .env as on a laptop. See docs/deployment.md.
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { frontDoor, SHORTEST } from "./front-door.ts";

type Env = Record<string, string | undefined>;
export function publicOrigin(env: Env): string {
  const said = env.PEHARA_ORIGIN?.trim() || (env.RAILWAY_PUBLIC_DOMAIN && "https://" + env.RAILWAY_PUBLIC_DOMAIN) || env.RENDER_EXTERNAL_URL || (env.FLY_APP_NAME && "https://" + env.FLY_APP_NAME + ".fly.dev") || "";
  const url = URL.canParse(said) ? new URL(said) : null;
  if (!url || url.protocol !== "https:" || url.port) throw Error("Set PEHARA_ORIGIN to the public https:// address of this server.");
  return url.origin;
}
/** The settings of the desk behind the door. It gets its own ports, and this server owns the message lines. */
export const deskEnv = (env: Env, origin: string, ports: { desk: number; resident: number; hooks: number }): Env => ({ ...env, PORT: String(ports.desk), HOOK_PORT: String(ports.hooks), PUBLIC_HOOK_URL: origin,
  PEHARA_PHONE_ORIGIN: origin, PEHARA_PHONE_BEHIND: String(ports.resident), PEHARA_PHONE_BIND: undefined, PEHARA_LINES: env.PEHARA_LINES ?? "here", PEHARA_LIMITS: env.PEHARA_LIMITS ?? "off", PEHARA_CABLE: "off", PEHARA_BLUETOOTH: "off", PEHARA_DESK_PASSWORD: undefined });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env, origin = publicOrigin(env), [a, b, c] = (env.PEHARA_INNER_PORTS ?? "3215,3217,3100").split(",").map(Number), ports = { desk: a, resident: b, hooks: c }, port = Number(env.PORT || 8080), file = "var/pehara-door.key";
  if (Object.values(ports).includes(port)) throw Error("Choose another PORT. " + port + " belongs to the desk behind the door.");
  mkdirSync("var", { recursive: true });
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 }); // officers stay signed in over a restart
  if ((env.PEHARA_DESK_PASSWORD ?? "").length < SHORTEST) console.warn("The officer side is shut: set PEHARA_DESK_PASSWORD with at least " + SHORTEST + " characters.");
  let desk: ChildProcess, ending = false, moving = false, began = 0, short = 0;
  const run = () => {
    began = Date.now();
    desk = spawn(process.execPath, ["src/pehara.ts"], { stdio: ["ignore", "inherit", "inherit"], env: deskEnv(env, origin, ports) as NodeJS.ProcessEnv });
    desk.on("exit", (code, signal) => {
      if (ending) return process.exit(0);
      if (moving) return;
      short = Date.now() - began < 60_000 ? short + 1 : 0;
      console.error("The desk ended (" + (signal ?? code) + "). It starts again.");
      setTimeout(run, Math.min(30_000, 1000 * 2 ** short));
    });
  };
  run();
  /** Stops the desk, puts the files in place and starts it again. What was here stays in a folder of its own. */
  async function take(files: Map<string, Buffer>) {
    if (moving) throw Error("Already moving.");
    moving = true;
    try {
      const gone = new Promise((done) => desk.exitCode !== null || desk.signalCode !== null ? done(0) : desk.once("exit", done));
      desk.kill("SIGTERM");
      const hard = setTimeout(() => desk.kill("SIGKILL"), 8000);
      await gone;
      clearTimeout(hard);
      const old = "var/before-move-" + Date.now();
      mkdirSync(old, { recursive: true });
      for (const name of [...files.keys(), "pehara-exercise.sqlite-wal", "pehara-exercise.sqlite-shm"]) if (existsSync("var/" + name)) renameSync("var/" + name, old + "/" + name);
      try { for (const [name, bytes] of files) writeFileSync("var/" + name, bytes, { mode: 0o600 }); }
      catch (error) { for (const name of files.keys()) { rmSync("var/" + name, { force: true }); if (existsSync(old + "/" + name)) renameSync(old + "/" + name, "var/" + name); } throw error; }
      console.log("The reports of another desk were moved here.");
    } finally { moving = false; run(); }
  }
  const door = frontDoor({ origin, password: env.PEHARA_DESK_PASSWORD, key: readFileSync(file, "utf8").trim(), ports, take }).listen(port, "0.0.0.0", () => console.log("Pehara is open at " + origin));
  for (const s of ["SIGINT", "SIGTERM"] as const) process.once(s, () => { ending = true; door.close(); door.closeAllConnections(); desk.kill("SIGTERM"); setTimeout(() => process.exit(0), 8000).unref(); });
}
