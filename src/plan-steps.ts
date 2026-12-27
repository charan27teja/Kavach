// The officer's side of the "Do this now" list: which steps are done, and which free boats were told to wait near the river
// before anybody calls. Who the water reaches first is worked out by public/do-now.js. Nothing here happens on its own.
import express from "express";
import { readFileSync } from "node:fs";
import { z } from "zod";
import type { DatabaseSync } from "node:sqlite";
import { point as pointOf, type Point } from "./shared/contracts.ts";

const DAY = 24 * 3600_000;
type Run = "live" | "test";
/** `free` finds a boat that has nothing else to do. `place` sets boats down where they are now. */
export type Standby = { clock?: () => number; free: (unit: string) => { name: string; point: Point } | null; place: (at: { unit: string; point: Point }[]) => void };

const region = z.string().regex(/^[a-z]{2,40}$/), run = z.enum(["live", "test"]), name = z.string().regex(/^[a-z]+:[a-z0-9-]{1,120}$/), unit = z.string().min(1).max(100);
const tick = z.strictObject({ city: region, run, step: name, done: z.boolean() });
const send = z.strictObject({ city: region, run, boats: z.strictObject({ unit, step: name }).array().min(1).max(20) });
const report = z.strictObject({ city: region, boats: z.strictObject({ unit, point: pointOf }).array().min(1).max(20) });
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
/** The only places a boat can be sent to from this list: dry ground beside the areas that flooded before. */
const waits = new Map((JSON.parse(readFileSync(new URL("../public/geo/first.json", import.meta.url), "utf8")).areas as { name: string; wait: { lat: number; lng: number } }[])
  .map((a) => ["boat:" + slug(a.name), { lat: a.wait.lat, lng: a.wait.lng }]));

export function planSteps(db: DatabaseSync, { clock = Date.now, free, place }: Standby) {
  db.exec("CREATE TABLE IF NOT EXISTS plan_steps (city TEXT NOT NULL, run TEXT NOT NULL, step TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (city, run, step));" +
    "CREATE TABLE IF NOT EXISTS plan_boats (unit TEXT PRIMARY KEY, city TEXT NOT NULL, run TEXT NOT NULL, step TEXT NOT NULL, home TEXT NOT NULL, at INTEGER NOT NULL)");
  /** A real alarm of yesterday must not tick off the steps of today. */
  const ticks = (city: string, of: Run) => Object.fromEntries(db.prepare("SELECT step, at FROM plan_steps WHERE city = ? AND run = ? AND at > ? ORDER BY at").all(city, of, clock() - DAY).map((row) => [String(row.step), Number(row.at)]));
  const rows = (city: string) => db.prepare("SELECT unit, run, step, home FROM plan_boats WHERE city = ? ORDER BY at, unit").all(city).map((r) => ({ unit: String(r.unit), run: String(r.run) as Run, step: String(r.step), home: JSON.parse(String(r.home)) as Point }));
  const forget = (id: string) => db.prepare("DELETE FROM plan_boats WHERE unit = ?").run(id);
  /** A boat that was given a report has something more important to do than to wait. */
  function orders(city: string) {
    return rows(city).filter((o) => { const ok = free(o.unit) && waits.has(o.step); if (!ok) forget(o.unit); return ok; });
  }
  const state = (city: string) => ({ live: ticks(city, "live"), test: ticks(city, "test"), boats: orders(city).map(({ unit, run, step }) => ({ unit, run, step, to: waits.get(step)! })) });

  const router = express.Router(); // mounted behind the officer check of the desk
  router.get("/:city", (req, res) => { res.set("Cache-Control", "no-store").json(state(region.parse(req.params.city))); });
  router.post("/", (req, res) => {
    const { city, run: of, step, done } = tick.parse(req.body);
    if (done) db.prepare("INSERT OR IGNORE INTO plan_steps VALUES (?, ?, ?, ?)").run(city, of, step, clock());
    else db.prepare("DELETE FROM plan_steps WHERE city = ? AND run = ? AND step = ?").run(city, of, step);
    res.json(state(city));
  });
  /** The officer approved: these boats go and wait. All of them, or none if one was sent elsewhere a moment ago. */
  router.post("/boats", (req, res) => {
    const { city, run: of, boats } = send.parse(req.body);
    if (boats.some((b) => !waits.has(b.step))) return void res.status(400).json({ error: "That is not a place where a boat can wait." });
    const found = boats.map((b) => ({ ...b, boat: free(b.unit) }));
    if (found.some((b) => !b.boat)) return void res.status(409).json({ error: "One of these boats was just given a report. Check the list again." });
    const put = db.prepare("INSERT INTO plan_boats VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (unit) DO UPDATE SET run = excluded.run, step = excluded.step, at = excluded.at"); // its home stays the first one
    for (const b of found) put.run(b.unit, city, of, b.step, JSON.stringify(b.boat!.point), clock());
    res.json(state(city));
  });
  /** Where the boats are on their way. Only boats of this list can be moved like this. */
  router.post("/at", (req, res) => {
    const { city, boats } = report.parse(req.body), sent = new Set(orders(city).map((o) => o.unit)), at = boats.filter((b) => sent.has(b.unit));
    if (at.length) place(at);
    res.json(state(city));
  });
  /** Ends one run: its list is empty again and its boats go back to where they stood. A test never ends a real alarm.
   *  The list of the slopes is one of its own: it has no boats, and ending a flood leaves it alone. */
  router.post("/fresh", (req, res) => {
    const { city, run: of, only } = z.strictObject({ city: region, run, only: z.literal("slope").optional() }).parse(req.body), back = only ? [] : orders(city).filter((o) => o.run === of);
    if (back.length) place(back.map((o) => ({ unit: o.unit, point: o.home })));
    for (const o of back) forget(o.unit);
    db.prepare("DELETE FROM plan_steps WHERE city = ? AND run = ? AND step " + (only ? "" : "NOT ") + "LIKE 'slope:%'").run(city, of);
    res.json(state(city));
  });
  return { router };
}
