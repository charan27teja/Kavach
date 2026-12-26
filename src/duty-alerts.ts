import { z } from "zod";
import type { Router } from "express";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
import { drill } from "./watch.ts";

const stages = ["duty", "backup", "command"] as const;
type Stage = typeof stages[number];
type Warning = NonNullable<ReturnType<typeof drill>[number]["alert"]>;
type Notice = {
  warning: Warning; opened: number; stage: Stage; attempts: number;
  delivered: number | null; acknowledged: number | null; next: number | null;
};
export const defaultPolicy = { retryMs: 15_000, backupMs: 45_000, commandMs: 90_000, attempts: 3 };
export function dutyAlerts(store: SqliteIncidents, city: string, policy = defaultPolicy, clock = () => Date.now()) {
  if (!Object.values(policy).every(v => Number.isSafeInteger(v) && v > 0) ||
      policy.backupMs >= policy.commandMs || policy.attempts > 20) throw Error("Invalid duty alert policy");
  const db = store.db;
  db.exec(`
    CREATE TABLE IF NOT EXISTS duty_alerts(id TEXT PRIMARY KEY, body TEXT NOT NULL, due INTEGER);
    CREATE TABLE IF NOT EXISTS duty_history(
      seq INTEGER PRIMARY KEY, id TEXT NOT NULL REFERENCES duty_alerts(id),
      recipient TEXT NOT NULL, event TEXT NOT NULL, at INTEGER NOT NULL, actor TEXT);
    CREATE INDEX IF NOT EXISTS duty_schedule ON duty_alerts(due);
  `);
  function get(id: string): Notice | undefined {
    const row = db.prepare("SELECT body FROM duty_alerts WHERE id=?").get(id);
    return row && JSON.parse(String(row.body));
  }
  function save(n: Notice) {
    db.prepare("INSERT INTO duty_alerts VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,due=excluded.due")
      .run(n.warning.id, JSON.stringify(n), n.next);
  }
  function log(n: Notice, event: string, actor: string | null = null) {
    db.prepare("INSERT INTO duty_history(id,recipient,event,at,actor) VALUES(?,?,?,?,?)")
      .run(n.warning.id, n.stage, event, clock(), actor);
  }
  function notify(n: Notice) {
    const now = clock();
    const deadline = n.stage === "command" ? Infinity : n.opened + (n.stage === "duty" ? policy.backupMs : policy.commandMs);
    n.attempts++;
    const next = Math.min(deadline, n.attempts < policy.attempts ? now + policy.retryMs : Infinity);
    n.next = Number.isFinite(next) ? next : null;
    save(n);
    log(n, "attempt");
  }
  function acknowledge(n: Notice, at: number, actor: string) {
    n.acknowledged = at;
    n.next = null;
    save(n);
    log(n, "acknowledged", actor);
    db.prepare("INSERT OR IGNORE INTO drill_ack VALUES(?,?)").run(n.warning.id, at);
  }
  function route(warning: Warning) {
    return store.transact(() => {
      const prior = get(warning.id);
      if (prior) return prior;
      const n: Notice = { warning, opened: clock(), stage: "duty", attempts: 0, next: null, delivered: null, acknowledged: null };
      const ack = db.prepare("SELECT acknowledged FROM drill_ack WHERE id=?").get(warning.id);
      if (ack) acknowledge(n, Number(ack.acknowledged), "watch");
      else notify(n);
      return n;
    });
  }
  function tick() {
    const ids = db.prepare(`SELECT a.id FROM duty_alerts a LEFT JOIN drill_ack d ON a.id=d.id
      WHERE due<=? OR (d.id IS NOT NULL AND json_extract(body,'$.acknowledged') IS NULL)`).all(clock());
    for (const { id } of ids) store.transact(() => {
      const n = get(String(id));
      if (!n || n.acknowledged !== null) return;
      const ack = db.prepare("SELECT acknowledged FROM drill_ack WHERE id=?").get(id);
      if (ack) return acknowledge(n, Number(ack.acknowledged), "watch");
      if (n.next === null || n.next > clock()) return;
      const elapsed = clock() - n.opened;
      const stage = elapsed >= policy.commandMs ? "command" : elapsed >= policy.backupMs ? "backup" : "duty";
      if (stage !== n.stage) {
        n.stage = stage;
        n.attempts = 0;
        n.delivered = null;
        log(n, "escalated");
      }
      notify(n);
    });
  }
  function list(region = city) {
    return db.prepare("SELECT body FROM duty_alerts WHERE json_extract(body,'$.warning.region')=? ORDER BY rowid DESC").all(region).map(row => {
      const n: Notice = JSON.parse(String(row.body));
      return { ...n, history: db.prepare("SELECT recipient,event,at,actor FROM duty_history WHERE id=? ORDER BY seq").all(n.warning.id) };
    });
  }
  // Every interface uses the same transaction. Confirming receipt is an explicit
  // event, independent of an officer acknowledging the warning.
  function receive(id: string, region: string, seat: string, action: "delivered" | "acknowledge", actor: string) {
    tick();
    return store.transact(() => {
      const n = get(id);
      if (!n || n.warning.region !== region || n.stage !== seat) return;
      if (n.acknowledged !== null) return n;
      if (action === "acknowledge") acknowledge(n, clock(), actor);
      else if (n.delivered === null) {
        n.delivered = clock();
        save(n);
        log(n, "delivered", actor);
      }
      return n;
    });
  }
  function status(id:string) {
    const n = get(id);
    return n && { recipient:n.stage, delivered:n.delivered, acknowledged:n.acknowledged, attempts:n.attempts };
  }
  function mount(router: Router) {
    router.post("/notifications", (req, res) => {
      const input = z.union([
        z.strictObject({ alertId: z.string().min(1).max(160) }),
        z.strictObject({ floodExercise: z.uuid() }),
      ]).parse(req.body);
      if (res.locals.seat !== "duty" || res.locals.alertRegion !== city) return res.status(403).json({ error:"Only the duty desk can route practice warnings." });
      // Only accept a current server-generated watch ID or a labelled replay of a flood peak.
      const warning = "alertId" in input
        ? drill(city, clock()).find(t => t.alert?.id === input.alertId)?.alert
        : drill(city, 53 * 5000)[0].alert;
      if (!warning) return res.status(409).json({ error: "Warning no longer active." });
      if ("floodExercise" in input) {
        warning.id = city + ":practice:" + input.floodExercise;
        warning.since = clock();
      }
      res.json(route(warning));
    });
    router.post("/notifications/:id", (req, res) => {
      const { action } = z.strictObject({ action: z.enum(["delivered", "acknowledge"]) }).parse(req.body);
      const result = receive(req.params.id, res.locals.alertRegion, res.locals.seat, action, res.locals.staff.auditId);
      if (!result) return res.status(409).json({ error: "Refresh the warning and check its current recipient." });
      res.json(result);
    });
  }
  return { tick, list, mount, route, receive, status };
}
