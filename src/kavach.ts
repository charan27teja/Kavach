// The Kavach practice desk. It opens without a passphrase, but only in a browser on this computer,
// and only over the separate exercise database. Nothing here can reach a real rescue desk.
import { cycloneMonitor } from "./cyclones.ts";
import { environmentMonitor } from "./environment.ts";
import express from "express";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { operations } from "./operations.ts";
import { seismograph } from "./seismograph.ts";
import { region, reportInput } from "./shared/contracts.ts";
// The page and the server make the same practice scene from the same file, so it is never sent between them.
// @ts-expect-error Browser code has no type file.
import { cities, cityOf } from "../public/command-cities.js";
// @ts-expect-error Browser code has no type file.
import { shields } from "../public/hazards.js";
// @ts-expect-error Browser code has no type file.
import { scene } from "../public/practice.js";

const crew = z.object({ name: z.string(), kind: z.enum(["boat", "team"]), equipment: z.enum(["boat", "ladder", "ground"]), capacity: z.int(), point: z.object({ lat: z.number(), lng: z.number() }) });
const practice = z.object({ crews: crew.array(), reports: z.object({ later: z.boolean().optional(), report: reportInput }).array() });
const file = (name: string) => JSON.parse(readFileSync(new URL("../public/kavach/" + name, import.meta.url), "utf8"));
const places = file("places.json"), written = file("practice.json").cities;

const ask = z.strictObject({ crew: z.string().max(100).optional() });
const test = z.strictObject({ city: region.refine((id) => cityOf(id), "There is no desk for this city."), kavach: z.enum(["cyclone", "landslide", ...shields]) });
const since = z.number().optional(); // when the window started this test
const fill = test.extend({ since, next: z.boolean().optional(), only: z.literal("crews").optional() });

export function kavach(options: { file: string; key: string; environment?: ReturnType<typeof environmentMonitor>; storms?: ReturnType<typeof cycloneMonitor>; ground?: ReturnType<typeof seismograph> }) {
  mkdirSync(dirname(options.file), { recursive: true });
  if (!existsSync(options.key)) writeFileSync(options.key, randomBytes(32).toString("hex"), { mode: 0o600 });
  const key = readFileSync(options.key, "utf8").trim();
  const secret = (use: string) => createHmac("sha256", key).update(use).digest("hex");
  const history = JSON.parse(readFileSync(new URL("../data/landslide-history.json", import.meta.url), "utf8")).counts;
  const desk = operations({
    file: ":memory:", exercise: true, localSetup: true, commandFile: options.file,
    environment: options.environment && (region => {
      const snapshot = options.environment?.snapshot(region);
      return snapshot ? { ...snapshot, storms: options.storms?.snapshot(), landslideHistory: history[region] } : null;
    }),
  });
  const app = express();
  app.locals = desk.locals;
  let officer = "";

  // Calls the desk the way a browser does, so its own checks still decide.
  async function call(req: express.Request, path: string, body?: unknown, token = "", session = secret("desk")) {
    const response = await fetch("http://127.0.0.1:" + req.socket.localPort + "/api/" + path, {
      method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(9000),
      headers: { "content-type": "application/json", "x-session-id": session, ...(token ? { authorization: "Bearer " + token } : {}) },
    });
    const data = await response.json() as any;
    if (!response.ok) throw Object.assign(Error(data.error ?? "The practice desk did not answer."), { status: response.status });
    return data;
  }
  async function officerToken(req: express.Request) {
    if (officer && await call(req, "command", undefined, officer).then(() => true, () => false)) return officer;
    const { setup } = await call(req, "access");
    return officer = (await call(req, "login", { role: "admin", password: secret("officer"), ...(setup ? { setup } : {}) })).token as string;
  }

  const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];
  app.use("/api/practice", express.json({ limit: "2kb" }), (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const origin = req.get("origin");
    const here = local.includes(req.socket.remoteAddress ?? "") && ["localhost", "127.0.0.1"].includes(req.hostname) && !req.get("x-forwarded-for");
    if (!here || (origin && origin !== "http://" + req.get("host"))) return res.status(403).json({ error: "The practice desk opens only on this computer." });
    if (!/^[a-f0-9]{32,64}$/.test(req.get("x-session-id") ?? "")) return res.status(400).json({ error: "Open a new browser session." });
    if (req.method !== "POST" || !req.is("application/json")) return res.status(405).json({ error: "Use a JSON request." });
    next();
  });
  /** Signs this browser in as the officer, or as one of the made-up crews. */
  app.post("/api/practice/open", async (req, res) => {
    const { crew: name } = ask.parse(req.body);
    if (!name) return void res.json({ token: await officerToken(req) });
    const desk = await call(req, "command", undefined, await officerToken(req));
    if (!desk.units.some((u: any) => u.name === name)) return void res.status(404).json({ error: "That is not a practice crew." });
    res.json(await call(req, "login", { role: "operator", name, password: secret("crew:" + name) }));
  });
  /** Puts the made-up crews and first reports of one city and Kavach on the desk, its crews alone, or lets its next report come in. */
  let line = Promise.resolve();
  // One at a time, so two open windows never put the same crew on the desk twice.
  const inTurn = (run: (req: express.Request, res: express.Response) => Promise<void>): express.RequestHandler => async (req, res) => {
    const before = line;
    let done = () => {};
    line = new Promise((free) => (done = free));
    await before;
    try { await run(req, res); } finally { done(); }
  };
  // Which windows run which test. A hidden window reports only about once a minute, so wait a little longer than that.
  const LEFT_MS = 75_000, running = new Map<string, Map<string, number>>();
  const windows = (city: string, key: string) => { const id = city + ":" + key; if (!running.has(id)) running.set(id, new Map()); return running.get(id)!; };
  // Going live in one window stops a test everywhere. The others hear about it on their next call.
  const stopped = new Map<string, number>();
  function keep(req: express.Request, { city, kavach: key, since }: { city: string; kavach: string; since?: number }) {
    if (since !== undefined && since <= (stopped.get(city + ":" + key) ?? 0)) return false;
    windows(city, key).set(req.get("x-session-id")!, Date.now());
    return true;
  }
  app.post("/api/practice/keep", (req, res) => { res.json({ stopped: !keep(req, test.extend({ since }).parse(req.body)) }); });
  /** A window that closes or reloads no longer runs anything. */
  app.post("/api/practice/leave", (req, res) => { for (const open of running.values()) open.delete(req.get("x-session-id")!); res.json({ ok: true }); });
  /** Ends a test and takes its made-up reports off the desk, unless another window still runs it. `all` ends it there too. */
  app.post("/api/practice/end", inTurn(async (req, res) => {
    const { city, kavach: key, all } = test.extend({ all: z.literal(true).optional() }).parse(req.body), open = windows(city, key);
    open.delete(req.get("x-session-id")!);
    if (all) { open.clear(); stopped.set(city + ":" + key, Date.now()); }
    for (const [id, at] of open) if (Date.now() - at >= LEFT_MS) open.delete(id);
    if (open.size) return void res.json({ ended: false });
    const { reports } = practice.parse(scene(cityOf(city), key, places, written));
    const { test: record } = await call(req, "command/archive", { region: city, hazard: reports[0].report.hazard, receipts: reports.map((r) => r.report.clientReportId) }, await officerToken(req));
    res.json({ ended: !!record });
  }));
  app.post("/api/practice/fill", inTurn(put));
  async function put(req: express.Request, res: express.Response) {
    const { city, kavach: key, next, only, since } = fill.parse(req.body);
    if (next && !keep(req, { city, kavach: key, since })) return void res.json({ stopped: true });
    const token = await officerToken(req), { crews, reports } = practice.parse(scene(cityOf(city), key, places, written));
    const state = await call(req, "command", undefined, token);
    const names = new Set(state.units.map((u: any) => u.name)), known = new Set(state.incidents.map((i: any) => i.report.clientReportId));
    const waiting = () => reports.filter((r) => !known.has(r.report.clientReportId));
    if (!next) for (const c of crews) if (!names.has(c.name)) await call(req, "units", { ...c, region: city, password: secret("crew:" + c.name) }, token);
    for (const { report } of only ? [] : next ? waiting().slice(0, 1) : waiting().filter((r) => !r.later)) { await call(req, "v1/reports", report, token, secret("resident")); known.add(report.clientReportId); }
    res.json({ left: waiting().length });
  }
  // Public sensor data. It is only shown, never compared with a limit.
  app.get("/api/v1/seismograph", (_req, res) => {
    if (!options.ground) return void res.status(404).json({ error: "No ground sensor on this server." });
    res.set("Cache-Control", "no-store").json(options.ground.snapshot());
  });
  app.use("/api/practice", ((error, _req, res, _next) => {
    res.status(error instanceof z.ZodError ? 400 : error.status ?? 500).json({ error: error instanceof z.ZodError ? "Check the request." : error.message });
  }) as express.ErrorRequestHandler);
  app.use(desk);
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3215);
  const locations = cities.map(({ id, center }: { id: string; center: { lat: number; lng: number } }) => ({ id, ...center }));
  const environment = environmentMonitor(fetch, Date.now, locations);
  const storms = cycloneMonitor();
  const ground = seismograph();
  storms.start();
  environment.start();
  kavach({ environment, storms, ground, file: "var/kavach-exercise.sqlite", key: "var/kavach-exercise.key" })
    .listen(port, "127.0.0.1", () => console.log("Kavach control room: http://127.0.0.1:" + port + "/admin")).on("close", () => { environment.stop(); storms.stop(); ground.stop(); });
}
