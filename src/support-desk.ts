// City, state and national practice desks: support requests, reserve units, report matching and hazard overlays.
// They share the exercise database of the control room, so a report, a warning receipt or a booking is the same everywhere.
import express from "express";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { replay } from "./forecast.ts";
import { region } from "./shared/contracts.ts";
import { action, DeskError, DeskStore, directory, national, validDesk } from "./shared/desk-store.ts";
import { helpRequest } from "./shared/intelligence.ts";
import { decisionActor, type SqliteIncidents } from "./shared/sqlite-incidents.ts";
import { drill } from "./watch.ts";

const page = fileURLToPath(new URL("../public/support.html", import.meta.url));
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const session = (req: express.Request) => req.get("x-session-id") ?? "";
const open = z.strictObject({ desk: region.refine(validDesk) });
const ack = z.strictObject({ id: z.string().min(1).max(180) });
const follow = z.strictObject({ enabled: z.boolean() });
const cities = new Set(directory.map((c) => c.id));

/** Teja's flood replay, saved once as dated practice forecasts. */
export function loadReplay(store: DeskStore) {
  store.incidents.transact(() => {
    for (const { zones } of replay()) for (const { name, point, scenarios } of zones) for (const forecast of scenarios) {
      const release = forecast.gates_m3s;
      store.record({ kind: "forecast", id: forecast.area + "-" + forecast.issuedAt + (release ? "-" + release : ""),
        region: forecast.region, revision: forecast.revision, at: forecast.issuedAt, source: forecast.source, data: { name, point, forecast } });
    }
  });
}
type Track = Pick<ReturnType<typeof drill>[number], "key" | "name" | "level" | "at" | "unit" | "value"> & { alert: { id: string; region: string } | null };
/** Practice signals only. Live provider readings must never become a drill alert. */
export function loadWatch(store: DeskStore, city: string, tracks: Track[]) {
  store.incidents.transact(() => {
    for (const row of tracks) {
      if (row.alert && row.alert.region !== city) throw new DeskError(400, "Wrong exercise region.");
      const fields = { id: row.key, region: city, at: new Date(row.at).toISOString(), revision: row.at, source: "Kavach drill · " + row.name };
      store.record({ ...fields, kind: "reading", data: { unit: row.unit, value: row.value } });
      store.record({ ...fields, kind: "warning", data: { active: !!row.alert, level: row.level, alert: row.alert?.id ?? null } });
    }
  });
}

/** Mounted in the control room. `resident` is the address of the separate entry for residents. */
export function supportDesk(incidents: SqliteIncidents, resident: () => string | null = () => null, clock = Date.now) {
  const store = new DeskStore(incidents, (request) => helpRequest.parse(request)), db = store.db;
  loadReplay(store);
  // drill_ack belongs to the watch routes. Sharing it makes one receipt count on every desk.
  db.exec("CREATE TABLE IF NOT EXISTS coordination_watch(region TEXT PRIMARY KEY, enabled INTEGER NOT NULL)");
  const receipt = db.prepare("SELECT acknowledged FROM drill_ack WHERE id=?");
  const following = db.prepare("SELECT region FROM coordination_watch WHERE enabled=1");
  const set = db.prepare("INSERT INTO coordination_watch VALUES(?,?) ON CONFLICT(region) DO UPDATE SET enabled=excluded.enabled");
  const sampled = new Map<string, number>();
  const sessions = new Map<string, { desk: string; owner: string; until: number }>();
  function capture(city: string) {
    const time = clock(), tick = Math.floor(time / 5000);
    if (sampled.get(city) === tick) return;
    loadWatch(store, city, drill(city, time));
    sampled.set(city, tick);
  }
  function view(desk: string) {
    const watching = new Set(following.all().map((row) => String(row.region)));
    for (const city of watching) {
      const home = directory.find((c) => c.id === city)?.home;
      if (desk === national || city === desk || desk === home) capture(city);
    }
    const data = store.view(desk);
    const signals = data.signals.filter((s) => s.kind !== "warning" || watching.has(s.region)).map((s) =>
      s.kind !== "warning" ? s : { ...s, data: { ...s.data, acknowledged: receipt.get(s.data.alert)?.acknowledged ?? null } });
    return { ...data, signals, watching: watching.has(desk), resident: resident() };
  }

  const router = express.Router();
  // Anybody at this computer can switch practice roles, so the desks open nowhere else.
  router.use(["/support", "/api/support"], (req, res, next) => {
    const here = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "") &&
      ["localhost", "127.0.0.1"].includes(req.hostname) && !req.get("x-forwarded-for") && !req.get("forwarded");
    const origin = req.get("origin");
    if (!here || (origin && origin !== "http://" + req.get("host"))) return res.sendStatus(403);
    res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY" });
    next();
  });
  router.get("/support", (_req, res) => res.sendFile(page));
  // A city is followed once an officer really opens its simulation. Live pages never start a practice watch.
  router.get("/api/command/watch/:region", (req, res, next) => {
    res.once("finish", () => { if (res.statusCode === 200 && cities.has(req.params.region)) set.run(req.params.region, 1); });
    next();
  });

  const api = express.Router();
  api.use((req, res, next) => {
    if (!/^[a-f0-9]{32,64}$/.test(session(req))) return res.status(400).json({ error: "Start a new session." });
    if (req.method === "POST" && !req.is("application/json")) return res.sendStatus(415);
    next();
  }, express.json({ limit: "8kb" }));
  api.post("/open", (req, res) => {
    const { desk } = open.parse(req.body), token = randomBytes(32).toString("hex"), owner = digest(session(req));
    for (const [key, s] of sessions) if (s.until < Date.now() || s.owner === owner) sessions.delete(key);
    sessions.set(token, { desk, owner, until: Date.now() + 3600000 });
    res.json({ token, desk, directory });
  });
  api.use((req, res, next) => {
    const s = sessions.get(req.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] ?? "");
    if (!s || s.owner !== digest(session(req)) || s.until < Date.now()) return res.status(401).json({ error: "Reopen the practice desk." });
    res.locals.desk = s.desk;
    decisionActor.run(s.desk + "-" + s.owner.slice(0, 12), next);
  });
  api.get("/view", (_req, res) => res.json(view(res.locals.desk)));
  api.post("/actions", (req, res) => {
    store.act(res.locals.desk, action.parse(req.body));
    res.json(view(res.locals.desk));
  });
  api.post("/watch", (req, res) => {
    const city = res.locals.desk;
    if (!cities.has(city)) throw new DeskError(403, "Only a city desk can operate its drill.");
    set.run(city, Number(follow.parse(req.body).enabled));
    res.json(view(city));
  });
  api.post("/ack", (req, res) => {
    const city = res.locals.desk;
    if (!cities.has(city)) throw new DeskError(403, "Only the city duty officer can acknowledge.");
    const { id } = ack.parse(req.body), at = clock();
    if (!db.prepare("SELECT 1 FROM coordination_watch WHERE region=? AND enabled=1").get(city) || !drill(city, at).some((t) => t.alert?.id === id))
      throw new DeskError(409, "This drill episode has ended. Refresh the desk.");
    db.prepare("INSERT OR IGNORE INTO drill_ack(id,acknowledged) VALUES(?,?)").run(id, at);
    res.json(view(city));
  });
  api.use(((error, _req, res, _next) => {
    const status = error instanceof DeskError ? error.status : error instanceof z.ZodError ? 400 : [400, 413].includes(error.status) ? error.status : 500;
    res.status(status).json({ error: error instanceof DeskError ? error.message : status === 400 ?
      "Check the fields. Leave phone numbers and email addresses out of shared notes." : "Could not process this exercise request." });
  }) as express.ErrorRequestHandler);
  router.use("/api/support", api);
  return { router, store };
}
