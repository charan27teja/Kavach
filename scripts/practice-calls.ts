// Fills a practice desk with the fictional calls of data/matching, as if they came in during the last three hours.
//   node scripts/practice-calls.ts <database> [build|exam] [how many]
import { randomUUID } from "node:crypto";
import { commandDatabase, SqliteIncidents } from "../src/shared/sqlite-incidents.ts";
import { practiceReport } from "../src/practice-report.ts";
import { load } from "./matching.ts";

const [, , file, name = "build", most] = process.argv, set = load(name), store = new SqliteIncidents(commandDatabase(file), () => undefined), last = Math.max(...set.calls.map((c) => c.at)), channel: Record<string, "voice" | "sms" | "telegram" | "app" | "relay"> = { voice: "voice", sms: "sms", telegram: "telegram", web: "app", relay: "relay" };
let n = 0;
for (const c of set.calls.slice(0, Number(most) || Infinity)) {
  const f = set.facts.find((x) => x.call.id === c.id)!, at = new Date(Date.now() - (last - c.at) - 60_000).toISOString(), point = c.point ?? (f.area ? { lat: f.area.lat, lng: f.area.lng } : undefined);
  const item = practiceReport({ clientReportId: randomUUID(), region: "hyderabad", hazard: "flood", channel: channel[c.channel], details: c.text || "Offline SOS. " + (c.people ?? "Some") + " people.", priority: c.depth === "chest" ? "critical" : "urgent", people: c.people ?? null,
    ...(c.depth ? { depth: c.depth as "knee" } : {}), ...(c.landmark || f.area ? { landmark: (c.landmark ?? f.area!.name).slice(0, 160) } : {}), ...(point ? { point } : {}) }, at);
  if (!store.insert("message:" + c.sender, item).ok) continue;
  n++;
  try { // the desk has run before, so it knows how exact each place is
    store.db.prepare("INSERT OR IGNORE INTO message_threads(key,via,chat,at) VALUES (?,?,?,?)").run(c.sender!, "sms", "", c.at);
    store.db.prepare("INSERT OR IGNORE INTO message_cases(incident,thread,radius,told) VALUES (?,?,?,'landed')").run(item.id, c.sender!, c.point ? 0 : f.area?.radius ?? 0);
  } catch { /* A new database gets these tables when the desk starts. */ }
}
console.log(n + " fictional calls on the desk"); store.db.close();
