// Warnings for everybody with the app. An officer decides on each one: the monitoring page only suggests it.
// They leave in two ways at once. Phones with internet ask for them, all others hear them by Bluetooth and pass them on.
import { randomInt } from "node:crypto";
import express from "express";
import { z } from "zod";
import { type Danger, dangers, decodeWarning, encodeWarning, type Level, reachByte } from "./alert-packet.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
import { fromHex, toHex } from "./sos-packet.ts";

const HOUR = 3_600_000;
/** How long "it is over" is still said, so that phones that were away hear it too. */
const AFTER = HOUR;
export type PublicAlert = { id: number; hazard: Danger; level: Level; center: { lat: number; lng: number }; km: number; place: string; value: number | null; test: boolean; sentAt: number; until: number; update: number };

const input = z.strictObject({
  hazard: z.enum(dangers), level: z.union([z.literal(1), z.literal(2)]),
  center: z.strictObject({ lat: z.number().min(-60).max(60), lng: z.number().min(-179).max(179) }), km: z.number().min(0.2).max(320),
  place: z.string().trim().min(1).max(80), value: z.number().min(0).max(400).nullable(), test: z.boolean(), hours: z.number().min(0.25).max(72),
});

export function publicAlerts(store: SqliteIncidents, o: { clock?: () => number } = {}) {
  const now = o.clock ?? Date.now, db = store.db, listeners = new Set<() => void>();
  db.exec("CREATE TABLE IF NOT EXISTS public_alerts(id INTEGER PRIMARY KEY, until INTEGER NOT NULL, body TEXT NOT NULL)");
  // Which phones have a warning. Only counted: the marks of the phones stay in memory and are never shown.
  // By Bluetooth nobody can be counted: a phone changes its address all the time, so one would soon look like twenty.
  const online = new Map<number, Set<string>>(), nearby = new Set<number>();
  const mark = (all: Map<number, Set<string>>, id: number, who: string) => { const set = all.get(id) ?? all.set(id, new Set()).get(id)!; if (set.size < 5000) set.add(who); };
  const read = (row: unknown) => JSON.parse(String((row as { body: string }).body)) as PublicAlert;
  /** Everything that is still said: running warnings, and for an hour those that are over. */
  const all = () => db.prepare("SELECT body FROM public_alerts WHERE until>? ORDER BY rowid").all(now()).map(read);
  const get = (id: number) => { const row = db.prepare("SELECT body FROM public_alerts WHERE id=?").get(id); return row ? read(row) : null; };
  function save(a: PublicAlert) {
    db.prepare("INSERT INTO public_alerts VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET until=excluded.until,body=excluded.body").run(a.id, a.until, JSON.stringify(a));
    for (const run of listeners) run();
    return a;
  }
  const shown = (a: PublicAlert) => ({ ...a, phones: { online: online.get(a.id)?.size ?? 0, nearby: nearby.has(a.id) } });

  const router = express.Router(); // mounted behind the officer check of the desk
  router.get("/", (_req, res) => { res.json({ warnings: all().map(shown) }); });
  router.post("/", (req, res) => {
    const { hours, ...w } = input.parse(req.body), t = now();
    // One running warning for each hazard. A new one takes the place of the last, and the phones show the newer one.
    const before = all().find((a) => a.hazard === w.hazard && a.level > 0 && a.test === w.test && a.update < 14);
    const a = save({ ...w, id: before?.id ?? randomInt(1, 0xffffffff), sentAt: t, until: t + hours * HOUR, update: before ? before.update + 1 : 0 });
    if (!before) { online.delete(a.id); nearby.delete(a.id); }
    console.log("Warning for all phones: " + a.hazard + ", level " + a.level + (a.test ? ", test" : "") + ".");
    res.json(shown(a));
  });
  router.post("/:id/end", (req, res) => {
    const a = get(Number(req.params.id));
    if (!a || a.until <= now()) return void res.status(404).json({ error: "This warning has already ended." });
    res.json(shown(a.level === 0 ? a : save({ ...a, level: 0, update: Math.min(15, a.update + 1), until: now() + AFTER })));
  });

  return {
    router,
    /** What everybody may read. A phone counts as reached once it has fetched the warning. */
    open(req: express.Request, res: express.Response) {
      const list = all(), who = req.get("x-session-id") ?? "";
      // The page inside the app asks too, but the app itself has already been counted.
      if (req.query.in !== "app" && /^[a-f0-9]{32,64}$/.test(who)) for (const a of list) mark(online, a.id, who);
      res.set("Cache-Control", "no-store").json({ now: now(), alerts: list });
    },
    /** The packets for the desk's Bluetooth, the most urgent first. */
    hex: () => all().sort((a, b) => b.level - a.level || b.sentAt - a.sentAt).slice(0, 4).map((a) => toHex(encodeWarning({ ...a, hops: 0 }))),
    /** True for a warning in the air. One of ours that has passed a phone proves that at least one phone has it. */
    echo(hex: string) {
      const w = decodeWarning(fromHex(hex), now());
      if (!w) return false;
      const a = w.hops > 0 ? get(w.id) : null;
      if (a && reachByte(a.km) === reachByte(w.km) && a.hazard === w.hazard) nearby.add(w.id);
      return true;
    },
    list: all,
    onChange(run: () => void) { listeners.add(run); return () => { listeners.delete(run); }; },
  };
}
export type PublicAlerts = ReturnType<typeof publicAlerts>;
