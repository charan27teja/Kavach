// Telegram, SMS, Bluesky and the calls allow one owner at a time: a desk that starts takes the SMS line from every other one.
// Once Pehara runs on a server, data/deployment.json says where, and the desks on the laptops leave these lines alone.
import { readFileSync } from "node:fs";

const FILE = new URL("../data/deployment.json", import.meta.url);
/** The address of the server that owns the lines, or null when this desk may use them. `PEHARA_LINES=here` takes them back. */
export function linesElsewhere(env: Record<string, string | undefined>, file: URL | string = FILE): string | null {
  const choice = env.PEHARA_LINES?.trim().toLowerCase();
  if (choice === "here") return null;
  let origin: unknown = null;
  try { origin = JSON.parse(readFileSync(file, "utf8")).origin; } catch { /* Nothing is deployed. */ }
  const known = typeof origin === "string" && /^https:\/\/[a-z0-9.-]+$/.test(origin) ? origin : null;
  return choice === "off" ? known ?? "another computer" : known;
}
