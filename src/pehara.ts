// The Pehara practice desk. It opens without a passphrase, but only in a browser on this computer,
// and only over the separate exercise database. Nothing here can reach a real rescue desk.
import "./old-name.ts";
import { cycloneMonitor } from "./cyclones.ts";
import { environmentMonitor } from "./environment.ts";
import express from "express";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { createLiveGateway, hedged } from "./ai/gateway.ts";
import { backupReader, listener } from "./ai/listener.ts";
import type { LineIn } from "./channels.ts";
import { loadCity } from "./city.ts";
import { proneIn } from "./prone.ts";
import { operations } from "./operations.ts";
import { seismograph } from "./seismograph.ts";
import { skyMonitor, type Sky } from "./sky.ts";
import { riverMonitor, through, type River } from "./river.ts";
import { soilMonitor, type Soil } from "./soil.ts";
import { haversineKm } from "./geo.ts";
import { startMobile } from "./mobile-access.ts";
import { practiceReaders } from "./ai/practice-readers.ts";
import { followModel, review } from "./ai/text-model.ts";
import { cable } from "./cable.ts";
import { CONFIG } from "./config.ts";
import { familiesDesk } from "./families-desk.ts";
import { messages, type Place } from "./messages.ts";
import { openLines } from "./message-lines.ts";
import { phoneLine, type PhoneOptions } from "./phone.ts";
import { voices } from "./phone-lines.ts";
import { Places, sound } from "./places.ts";
import type { PracticeReaders } from "./report-queue.ts";
import { region, reportInput, type ReportInput } from "./shared/contracts.ts";
import { silentDesk } from "./silent-desk.ts";
import { planSteps } from "./plan-steps.ts";
import { bridge } from "./bridge.ts";
import { most } from "./limits.ts";
import { linesElsewhere } from "./deployment.ts";
import { connections, probe, type Probe, type Sources } from "./connections.ts";
import { sosDesk } from "./sos-desk.ts";
import { startRadio } from "./sos-radio.ts";
import { supportDesk } from "./support-desk.ts";
import type { AiGateway } from "./ai/gateway.ts";
import { Advisor, SavedAnswers, type World } from "./advice.ts";
import { TaggedPosts } from "./tagged.ts";
import { BlueskyAccount } from "./bluesky.ts";
import { publicAlerts } from "./public-alerts.ts";
import { spokenRoutes } from "./spoken.ts";
import { XAccount } from "./x.ts";
// The page and the server make the same practice scene from the same file, so it is never sent between them.
// @ts-expect-error Browser code has no type file.
import { cities, cityOf } from "../public/command-cities.js";
// @ts-expect-error Browser code has no type file.
import { peharas, shieldFor, shields } from "../public/hazards.js";
// @ts-expect-error Browser code has no type file.
import { scene } from "../public/practice.js";

const crew = z.object({ name: z.string(), kind: z.enum(["boat", "team"]), equipment: z.enum(["boat", "ladder", "ground"]), capacity: z.int(), point: z.object({ lat: z.number(), lng: z.number() }) });
const practice = z.object({ crews: crew.array(), reports: z.object({ later: z.boolean().optional(), report: reportInput }).array() });
const file = (name: string) => JSON.parse(readFileSync(new URL("../public/pehara/" + name, import.meta.url), "utf8"));
const places = file("places.json"), written = file("practice.json").cities;

const ask = z.strictObject({ crew: z.string().max(100).optional() });
const test = z.strictObject({ city: region.refine((id) => cityOf(id), "There is no desk for this city."), pehara: z.enum(["cyclone", "landslide", ...shields]) });
/** A made-up public post that tags the desk. It takes the same way as a real one, and nothing is posted online. */
const tag = z.strictObject({ author: z.string().regex(/^\w{1,15}$/), text: z.string().trim().min(1).max(280), under: z.string().trim().max(280).optional(), thread: z.uuid().optional() });
const since = z.number().optional(); // when the window started this test
const fill = test.extend({ since, next: z.boolean().optional(), only: z.literal("crews").optional() });

/** The relief points and areas that the suggestions may name. They are the ones the desk shows on its map. */
const world: World = (region, hazard) => {
  const city = cityOf(region), found = scene(city, shieldFor(hazard) ?? "jal", places, written);
  const relief = found.places.filter((p: any) => (hazard === "flood" || hazard === "cyclone" ? p.kind === "shelter" : p.kind === "ground" || p.kind === "shelter"))
    .map((p: any) => ({ id: p.id, name: p.name, point: p.point, ...(p.capacity ? { capacity: p.capacity, sheltered: p.taken ?? 0 } : {}) }));
  const areas = region === "hyderabad" ? loadCity().localities : (places[region]?.hoods ?? []).map(([name, lat, lng]: [string, number, number]) => ({ id: name, name, lat, lng, aliases: [] }));
  return { prone: proneIn(region, hazard), relief, localities: areas.length ? areas : [{ id: city.id, name: city.name, ...city.center, aliases: [] }] };
};

export function pehara(options: { regional?: boolean; ground?: ReturnType<typeof seismograph>; sky?: Sky; river?: River; soil?: Soil; minds?: { gemini: Probe; gemma: Probe }; server?: boolean; file: string; key: string; clock?: () => number; practiceClock?: () => number; alertPolicy?: typeof import("./duty-alerts.ts").defaultPolicy; practiceReaders?: PracticeReaders; hear?: Parameters<typeof messages>[1]["hear"]; backup?: Parameters<typeof messages>[1]["backup"]; everywhere?: boolean; environment?: ReturnType<typeof environmentMonitor>; storms?: ReturnType<typeof cycloneMonitor>; reader?: AiGateway | null; adviser?: AiGateway | null; answers?: string; voice?: { key: string; get?: typeof fetch } | null }) {
  mkdirSync(dirname(options.file), { recursive: true });
  if (!existsSync(options.key)) writeFileSync(options.key, randomBytes(32).toString("hex"), { mode: 0o600 });
  const key = readFileSync(options.key, "utf8").trim();
  const secret = (use: string) => createHmac("sha256", key).update(use).digest("hex");
  const history = JSON.parse(readFileSync(new URL("../data/landslide-history.json", import.meta.url), "utf8")).counts;
  const saved = new SavedAnswers(options.answers ?? null, fileURLToPath(new URL("../data/desk-answers.json", import.meta.url)));
  const advisor = new Advisor(world, options.adviser ?? null, saved);
  const desk = operations({
    file: ":memory:", exercise: true, localSetup: true, commandFile: options.file, advice: (region, view) => (cityOf(region) ? advisor.get(region, view) : null),
    practiceReaders: options.practiceReaders, practiceClock: options.practiceClock, alertPolicy: options.alertPolicy,
    environment: options.environment && (region => {
      const snapshot = options.environment?.snapshot(region);
      return snapshot ? { ...snapshot, storms: options.storms?.snapshot(), stormBefore: options.storms?.before?.() ?? null, around: options.environment?.around?.() ?? [], landslideHistory: history[region],
        ...(region === "hyderabad" && options.river ? { musi: options.river.snapshot() } : {}), ...(region === "hyderabad" && options.soil ? { soil: options.soil.snapshot() } : {}) } : null;
    }),
  });
  const app = express();
  app.locals = desk.locals;
  // Only fixtures created by this server may be retired by a meter reset.
  app.locals.fixtureOwner = createHash("sha256").update(secret("resident")).digest("hex");
  const tagged: TaggedPosts = (app.locals.tagged = new TaggedPosts(desk.locals.incidents, options.reader ?? null));
  let officer = "";

  // Calls the desk the way a browser does, so its own checks still decide.
  async function call(req: express.Request, path: string, body?: unknown, token = "", session = secret("desk")) {
    const response = await fetch("http://127.0.0.1:" + req.socket.localPort + "/api/" + path, {
      method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(9000),
      headers: { "content-type": "application/json", "x-session-id": session, ...(token ? { authorization: "Bearer " + token } : {}) },
    });
    const data = await response.json() as any;
    if (!response.ok) throw Object.assign(Error(data.error ?? "The desk did not answer."), { status: response.status });
    return data;
  }
  async function officerToken(req: express.Request) {
    if (officer && await call(req, "command", undefined, officer).then(() => true, () => false)) return officer;
    const { setup } = await call(req, "access");
    return officer = (await call(req, "login", { role: "admin", password: secret("officer"), ...(setup ? { setup } : {}) })).token as string;
  }

  const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];
  app.use("/api/practice", express.json({ limit: "4kb" }), (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const origin = req.get("origin");
    const here = local.includes(req.socket.remoteAddress ?? "") && ["localhost", "127.0.0.1"].includes(req.hostname) && !req.get("x-forwarded-for");
    if (!here || (origin && origin !== "http://" + req.get("host"))) return res.status(403).json({ error: "The desk opens only on this computer." });
    if (!/^[a-f0-9]{32,64}$/.test(req.get("x-session-id") ?? "")) return res.status(400).json({ error: "Open a new browser session." });
    if (req.method !== "POST" || !req.is("application/json")) return res.status(405).json({ error: "Use a JSON request." });
    next();
  });
  /** Signs this browser in as the officer, or as one of the made-up crews. */
  app.post("/api/practice/open", async (req, res) => {
    const { crew: name } = ask.parse(req.body);
    if (!name) return void res.json({ token: await officerToken(req) });
    const desk = await call(req, "command", undefined, await officerToken(req));
    if (!desk.units.some((u: any) => u.name === name)) return void res.status(404).json({ error: "That crew does not exist." });
    res.json(await call(req, "login", { role: "operator", name, password: secret("crew:" + name) }));
  });
  // Only the loopback rehearsal may register a crew for sign-in through practice/open.
  app.post("/api/practice/unit", async (req, res) => {
    const token = req.get("authorization")?.replace(/^Bearer /, "");
    if (!token || token !== officer) return res.status(403).json({ error: "Officer access required." });
    const input = z.strictObject({ kind: z.enum(["boat","team"]), region }).parse(req.body);
    const name = input.region + " " + input.kind + " " + randomBytes(3).toString("hex");
    await call(req, "units", { ...input, name, capacity: 8, point: cityOf("hyderabad").center,
      equipment: input.kind === "boat" ? "boat" : "ground", password: secret("crew:" + name) }, await officerToken(req));
    res.json({ exercise: true, name });
  });
  /** Puts the made-up crews and first reports of one city and Pehara on the desk, or lets its next report come in. */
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
  function keep(req: express.Request, { city, pehara: key, since }: { city: string; pehara: string; since?: number }) {
    if (since !== undefined && since <= (stopped.get(city + ":" + key) ?? 0)) return false;
    windows(city, key).set(req.get("x-session-id")!, Date.now());
    return true;
  }
  app.post("/api/practice/keep", (req, res) => { res.json({ stopped: !keep(req, test.extend({ since }).parse(req.body)) }); });
  /** The tests that run in a city now. The resident page shows made-up reports only while one does. */
  app.get("/api/v1/tests/:city", (req, res) => {
    if (!cityOf(req.params.city)) return void res.status(404).json({ error: "There is no desk for this city." });
    const active = [...running].filter(([id, open]) => id.startsWith(req.params.city + ":") && [...open.values()].some((at) => Date.now() - at < LEFT_MS)).map(([id]) => id.split(":")[1]);
    res.set("Cache-Control", "no-store").json({ exercise: true, running: active });
  });
  /** A window that closes or reloads no longer runs anything. */
  app.post("/api/practice/leave", (req, res) => { for (const open of running.values()) open.delete(req.get("x-session-id")!); res.json({ ok: true }); });
  /** Ends a test and takes its made-up reports off the desk, unless another window still runs it. `all` ends it there too. */
  app.post("/api/practice/end", inTurn(async (req, res) => {
    const { city, pehara: key, all } = test.extend({ all: z.literal(true).optional() }).parse(req.body), open = windows(city, key);
    open.delete(req.get("x-session-id")!);
    if (all) { open.clear(); stopped.set(city + ":" + key, Date.now()); }
    for (const [id, at] of open) if (Date.now() - at >= LEFT_MS) open.delete(id);
    if (open.size) return void res.json({ ended: false });
    const { reports } = practice.parse(scene(cityOf(city), key, places, written));
    const { test: record } = await call(req, "command/archive", { region: city, hazard: reports[0].report.hazard, receipts: reports.map((r) => r.report.clientReportId) }, await officerToken(req));
    res.json({ ended: !!record });
  }));
  app.post("/api/practice/tag", async (req, res) => {
    const { author, thread, ...post } = tag.parse(req.body), id = randomUUID();
    res.json({ id, thread: thread ?? id, ...(await tagged.receive({ ...post, network: "Practice", handle: "PeharaDesk", id, thread: thread ?? id, answers: !!thread || !!post.under, author: "practice:" + author.toLowerCase(), name: author })) });
  });
  app.get("/tagged", (_req, res) => res.sendFile(fileURLToPath(new URL("../public/tagged.html", import.meta.url))));
  app.post("/api/practice/fill", inTurn(put));
  async function put(req: express.Request, res: express.Response) {
    const { city, pehara: key, next, only, since } = fill.parse(req.body);
    if (next && !keep(req, { city, pehara: key, since })) return void res.json({ stopped: true });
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
  // Clouds, wind and rain for the monitoring map. Without them the map still shows the ground.
  app.get("/api/v1/sky", (_req, res) => void res.set("Cache-Control", "no-store").json({ clouds: options.sky?.clouds() ?? [], wind: options.sky?.wind()?.from ?? null }));
  app.get("/api/v1/sky/wind", (_req, res) => {
    const wind = options.sky?.wind();
    if (!wind) return void res.status(404).json({ error: "No wind forecast right now." });
    res.set("Cache-Control", "no-store").json(wind);
  });
  app.get("/api/v1/sky/clouds/:at", (req, res) => {
    const picture = options.sky?.picture(Number(req.params.at));
    if (!picture) return void res.status(404).json({ error: "No picture for this hour." });
    res.type("jpeg").set("Cache-Control", "private, max-age=86400, immutable").send(picture);
  });
  app.use("/api/practice", ((error, _req, res, _next) => {
    res.status(error instanceof z.ZodError ? 400 : error.status ?? 500).json({ error: error instanceof z.ZodError ? "Check the request." : error.message });
  }) as express.ErrorRequestHandler);
  // Set by startMobile once the entry for residents is open.
  const residents = () => { const at = app.locals.mobile?.info.resident; return at ? new URL(at).origin : null; };
  // A combined server already owns one replay loader and officer history.
  if (!options.regional) {
    const support = supportDesk(desk.locals.incidents, residents, options.clock);
    app.locals.support = support.store;
    app.use(support.router);
  }
  const finders = new Map<string, ReturnType<typeof placeFinder>>(), finder = (id: string) => finders.get(id) ?? finders.set(id, placeFinder(id)).get(id)!;
  // Calls for help from phones without internet: by Bluetooth, by SMS, or brought by another phone.
  const near = new Map<string, { name: string; point: { lat: number; lng: number } }[]>();
  const sos = app.locals.sos = sosDesk(desk.locals.incidents, {
    cities, clock: options.clock, home: cityOf(process.env.SOS_CITY?.trim() || "hyderabad")?.id,
    places(city) {
      if (!near.has(city)) near.set(city, [...(city === "hyderabad" ? loadCity().localities.map(({ name, lat, lng }) => ({ name, point: { lat, lng } })) : []),
        ...((places[city]?.hoods ?? []) as [string, number, number][]).map(([name, lat, lng]) => ({ name, point: { lat, lng } }))]);
      return near.get(city)!;
    },
    beside: (city, point) => { const words = finder(city).beside(point); return /^Near /.test(words) ? words : null; },
  });
  app.use(sos.router);
  // "Call me" in the app. The same wish comes by Bluetooth many times and perhaps by internet too, and rings once.
  const wishes = new Set<number>(); let rang = 0;
  const callMe = app.locals.callMe = (wish: number) => {
    if (wishes.has(wish)) return true;
    if (wishes.size > 1000) wishes.clear();
    wishes.add(wish);
    if (Date.now() - rang < most(20_000, 5000) || !app.locals.lines) return false;
    rang = Date.now(); console.log("The app asks for a call.");
    Promise.resolve().then(() => app.locals.lines.ring()).catch((error: Error) => console.warn("The call did not start: " + error.message));
    return true;
  };
  app.post("/api/v1/resident/call", express.json({ limit: "1kb" }), (req, res) => {
    const wish = Number(req.body?.wish);
    if (!Number.isInteger(wish) || wish < 1 || wish > 0xffffffff) return void res.status(400).json({ error: "Try again." });
    res.status(callMe(wish) ? 200 : 429).json({ exercise: true });
  });
  // Telegram, SMS and ring-back calls. They reach the desk only once src/message-lines.ts opens the services.
  const inbox = app.locals.messages = messages(desk.locals.incidents, {
    ...(options.everywhere ? {} : { served: { ids: ["hyderabad"], km: loadCity().radiusKm } }), // the other cities are future scope
    cities, home: cityOf(process.env.MESSAGE_CITY?.trim() || "hyderabad")?.id ?? "hyderabad", usual: (id) => peharas[cityOf(id).pehara].hazard,
    find: (id, place, area) => finder(id).find(place, area), mention: (id, text) => finder(id).mention(text), beside: (id, point) => finder(id).beside(point),
    sos, readers: options.practiceReaders, hear: options.hear, backup: options.backup, clock: options.clock, ring: () => app.locals.lines.ring(), again: desk.locals.reading.retry, lines: () => app.locals.lines?.list() ?? [],
  });
  desk.locals.command.use("/messages", inbox.router);
  // Which reports are about the same people, across languages and channels.
  const known = (p: ReturnType<ReturnType<typeof placeFinder>["mention"]>) => p && { name: p.name, lat: p.point.lat, lng: p.point.lng, radius: p.radius };
  const kin = app.locals.families = familiesDesk(desk.locals.incidents, "hyderabad", { clock: options.clock, readings: () => desk.locals.reading.readings(),
    finder: (city) => ({ find: (words, area) => known(finder(city).find(words, area ?? "")), mention: (text) => known(finder(city).mention(text)) }) });
  desk.locals.command.use("/families", kin.router);
  desk.locals.command.use("/silent", silentDesk(desk.locals.incidents, { clock: options.clock, beside: (point) => finder("hyderabad").beside(point) }).router);
  desk.locals.command.use("/plan", planSteps(desk.locals.incidents.db, { clock: options.clock, ...desk.locals.standby }).router);
  // A warning that an officer sends to every phone. The phones ask for it over the internet and hear it by Bluetooth.
  const alerts = app.locals.alerts = publicAlerts(desk.locals.incidents, { clock: options.clock });
  desk.locals.command.use("/warnings", alerts.router);
  // Phones and pages of residents that are open now. Officers are signed in, so they are not counted.
  app.use("/api/v1", (req, _res, next) => { if (!req.get("authorization") && /^\/(alerts|live|incidents|resident)\b/.test(req.path)) wired.visit(req.get("x-session-id")); next(); });
  app.get("/api/v1/alerts", alerts.open);
  // What Pehara is connected to, for the home screen. Lines and accounts are opened later, so they are asked for each time.
  const wired = connections(desk.locals.incidents, () => ({ server: options.server, lines: () => app.locals.lines?.states() ?? [], accounts: () => app.locals.accounts ?? [], radio: () => app.locals.radio?.state ?? null,
    feeds: () => options.environment ? { ...options.environment.snapshot("hyderabad"), ...(options.storms ? { storms: options.storms.snapshot() } : {}) } as ReturnType<NonNullable<Sources["feeds"]>> : null,
    ...(options.ground ? { ground: () => options.ground!.snapshot() } : {}), ...(options.sky ? { clouds: () => options.sky!.clouds().at(-1) ?? null } : {}),
    ...(options.river ? { river: () => ({ ...options.river!.snapshot(), seen: options.river!.seen() }) } : {}),
    ...(options.soil ? { soil: () => { const day = options.soil!.snapshot()?.days.at(-1), seen = options.soil!.seen(); return day && seen ? { at: day.at, wet: day.wet, seen } : null; } } : {}), ...options.minds }), options.clock);
  desk.locals.command.use("/connections", wired.router);
  app.use("/api/v1", spokenRoutes(options.voice ?? null));
  app.use(desk);
  return app;
}

/** Whether two words differ by one letter: another one, one more or one less. */
function oneSlip(a: string, b: string): boolean {
  if (a.length < b.length) [a, b] = [b, a];
  let i = 0;
  while (i < b.length && a[i] === b[i]) i++;
  return a !== b && (a.slice(i + 1) === b.slice(i) || a.slice(i + 1) === b.slice(i + 1));
}
/** Finds a spoken place in one city. Hyderabad has a full list, the other cities their well-known areas. */
export function placeFinder(city: string): Pick<PhoneOptions, "find"> & { names: string[]; mention(text: string): Place | null; beside(point: { lat: number; lng: number }): string } {
  if (city === "hyderabad") {
    const known = new Places(loadCity());
    return { names: known.names, beside: (p) => known.beside(p), mention(text) {
      const at = known.mention(text);
      return at && { name: at.name, point: { lat: at.lat, lng: at.lng }, radius: at.radius };
    }, find(place, area) {
      // The search forgives one wrong letter. On the phone that can be another real place: "Laad Bazaar" near Charminar
      // is not the Lal Bazaar 13 km away. So such a name counts only when an area the caller named confirms it.
      let at = known.find(place, area);
      if (!at) return null;
      const parts = area.split(",").map((a) => a.trim()).filter(Boolean), clear = (k: { name: string }, words: string) => sound(k.name) === sound(words);
      const around = parts.map((a) => ({ a, k: known.find(a) })).find(({ a, k }) => k && clear(k, a))?.k;
      const fits = around && haversineKm(at, around) <= 5 + (at.radius + around.radius) / 1000, misheard = !clear(at, place) && !parts.some((a) => clear(at!, a)) && oneSlip(sound(at.name), sound(place));
      if (around && !fits) { if (!misheard) return null; at = { ...around, radius: Math.max(around.radius, 500) }; } // two clear places that do not fit together: the caller is asked again
      else if (misheard && !around) return null;
      return { name: at.name, point: { lat: at.lat, lng: at.lng }, radius: at.radius };
    } };
  }
  const hoods = (places[city]?.hoods ?? []) as [string, number, number][], bySound = new Map<string, typeof hoods>();
  for (const h of hoods) bySound.set(sound(h[0]), [...(bySound.get(sound(h[0])) ?? []), h]);
  const spot = ([name, lat, lng]: [string, number, number]) => ({ name, point: { lat, lng }, radius: 1000 });
  return { names: hoods.map(([name]) => name), mention(text) {
    const said = hoods.filter(([name]) => new RegExp("(?<![\\p{L}\\p{N}])" + name.replace(/[^\p{L}\p{N} ]/gu, ".") + "(?![\\p{L}\\p{N}])", "iu").test(text));
    return said.length === 1 ? spot(said[0]) : null;
  }, beside(p) {
    const near = hoods.map((h) => ({ h, km: haversineKm(p, spot(h).point) })).sort((a, b) => a.km - b.km)[0];
    return near && near.km < 2 ? "Near " + near.h[0] : "Shared location";
  }, find(place, area) {
    for (const part of [place, ...area.split(",")]) {
      const same = bySound.get(sound(part)) ?? [];
      if (same.length === 1) return { name: same[0][0], point: { lat: same[0][1], lng: same[0][2] }, radius: 1000 }; // two places with one name are never guessed between
    }
    return null;
  } };
}

/** Answers phone calls from Exotel and puts each one on the practice desk. It shares the public link of the messages. See docs/phone-line.md. */
function answerCalls(desk: number, keyFile: string): LineIn | undefined {
  const gemini = process.env.GEMINI_API_KEY?.trim(), city = cityOf(process.env.PHONE_CITY?.trim() || "hyderabad");
  if (!gemini) return void console.warn("Phone: add GEMINI_API_KEY to .env. The line needs it to listen.");
  if (!city) return void console.warn("Phone: PHONE_CITY is not one of the cities of the control room.");
  // The address must survive a restart, because it is pasted into Exotel. It comes from a key only this computer holds.
  const secret = createHmac("sha256", readFileSync(keyFile, "utf8").trim()).update("phone line").digest("hex").slice(0, 48);
  const speech = voices(new URL("../data/phone-lines", import.meta.url));
  if (speech.missing.length) return void console.warn("Phone: " + speech.missing.length + " sentences have no recording. Run npm run phone:voice first.");
  const report = async (r: ReportInput) => {
    const res = await fetch("http://127.0.0.1:" + desk + "/api/v1/reports", { method: "POST", body: JSON.stringify(r), signal: AbortSignal.timeout(9000),
      headers: { "content-type": "application/json", "x-session-id": randomBytes(32).toString("hex") } });
    if (!res.ok) throw Error("The desk answered " + res.status);
  };
  const line = phoneLine({ secret, city, usual: peharas[city.pehara].hazard, ai: hedged(createLiveGateway(most(24)), 5000), voices: speech, ...placeFinder(city.id), report });
  const ready = (url: string) => console.log("Phone: paste this address into the Voicebot applet in Exotel:\n  " + url.replace(/^http/, "ws").replace(/\/$/, "") + "/exotel/" + secret);
  return { ready, down: (why: string) => console.warn("Phone: no public link. " + why), upgrade: (...call: Parameters<LineIn["upgrade"]>) => void line.emit("upgrade", ...call) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3215), key = "var/pehara-exercise.key";
  // The practice data and the key from before the new name are taken over once.
  // So is what the accounts have already answered. Without it the desk would answer old posts a second time.
  for (const end of ["exercise.key", "exercise.sqlite", "exercise.sqlite-wal", "exercise.sqlite-shm", "bluesky.json", "x.json", "answers.json", "forecast.json"]) {
    const from = "var/kavach-" + end, to = "var/pehara-" + end; // old name
    if (existsSync(from) && !existsSync(to)) try { renameSync(from, to); } catch { console.warn("Close the other copy of Pehara first: " + from + " is in use."); }
  }
  const locations = cities.map(({ id, center }: { id: string; center: { lat: number; lng: number } }) => ({ id, ...center }));
  mkdirSync("var", { recursive: true });
  const environment = environmentMonitor(fetch, Date.now, locations, false, "var/pehara-forecast.json");
  const storms = cycloneMonitor();
  const ground = seismograph();
  const sky = skyMonitor(fetch, Date.now, "var/pehara-sky"), river = riverMonitor(through(process.env.PEHARA_RIVER_RELAY?.trim()), Date.now, "var/pehara-river.json"), soil = soilMonitor(fetch, Date.now, "var/pehara-soil.json");
  let readers: PracticeReaders | undefined;
  try { readers = practiceReaders(process.env, followModel(process.env)); } catch (error) { console.warn("Reports wait for an officer, no model reads them. " + (error as Error).message); }
  // The quick reader reads the reports first, and Gemma answers when it cannot. Without a clear yes to sharing nothing leaves this computer.
  const quick = backupReader(process.env), gemma = readers && Object.getOwnPropertyDescriptor(readers, "local")?.get;
  if (readers && quick && gemma) Object.defineProperty(readers, "local", { configurable: true, enumerable: true, get: () => {
    const own = gemma() as PracticeReaders["local"];
    return own && { ...own, async read(saved, signal) {
      const began = performance.now();
      try { return review(saved, await quick(saved.report.details), "Gemini", Math.round(performance.now() - began) / 1000); }
      catch { return own.read(saved, signal); }
    } } satisfies PracticeReaders["local"];
  } });
  // Both are optional and come from .env: Gemini reads the posts, and an account on Bluesky or X receives them.
  const gemini = process.env.GEMINI_API_KEY?.trim(), reader = gemini ? hedged(createLiveGateway(most(24)), 4000) : null; // without our own limit only the one of Google counts, and then the next model answers
  // The suggestions have a call budget of their own, so a busy desk never delays reading a message.
  const adviser = gemini ? createLiveGateway(2, [...CONFIG.MODELS].reverse().filter((m) => m !== CONFIG.MODELS[0])) : null; // never the model that reads the calls for help
  // Whether the two models answer. Asking for the list of models costs nothing and sends no report.
  let known: { model: unknown; probe: Probe } | null = null;
  const minds = {
    gemini: probe(gemini ? () => fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": gemini }, signal: AbortSignal.timeout(9000) }).then((r) => r.ok) : null, 180_000, { off: "No key", on: "Reads, listens and speaks", down: "Not answering" }),
    gemma: { state() {
      const model = gemma?.() as { model: string; ready?(): Promise<boolean> } | null | undefined;
      if (!model?.ready) return { state: "off" as const, note: "Its notebook is not running", seen: null };
      if (known?.model !== model) known = { model, probe: probe(() => model.ready!(), 20_000, { off: "", on: "Reads text reports", down: "Its notebook is not answering" }) };
      return known.probe.state();
    } },
  };
  const app = pehara({ environment, storms, ground, sky, river, soil, minds, server: !!process.env.PEHARA_PHONE_BEHIND, practiceReaders: readers, hear: listener(process.env), backup: backupReader(process.env), everywhere: process.env.PEHARA_CITIES?.trim() === "all", reader, adviser, voice: gemini ? { key: gemini } : null, answers: "var/pehara-answers.json", file: "var/pehara-exercise.sqlite", key });
  // Only one desk may answer posts, texts and calls. Once a server does, the laptops leave them alone.
  const elsewhere = linesElsewhere(process.env), lines = elsewhere ? Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(TELEGRAM_|SMS_GATE_|TWILIO_)/.test(k))) : process.env;
  if (elsewhere) console.log("Telegram, SMS, Bluesky and calls belong to " + elsewhere + ". This desk leaves them alone (PEHARA_LINES=here takes them back).");
  const accounts = app.locals.accounts = elsewhere ? [] : [BlueskyAccount.from(process.env, app.locals.tagged, "var/pehara-bluesky.json"), XAccount.from(process.env, app.locals.tagged, "var/pehara-x.json")];
  app.listen(port, "127.0.0.1", (error?: Error) => { // Express also calls this when the port cannot be opened
      if (error) {
        console.error((error as NodeJS.ErrnoException).code === "EADDRINUSE" ? "Port " + port + " is in use. Close the other copy of Pehara first, or set PORT." : error.message);
        process.exit(1);
      }
      storms.start();
      environment.start();
      sky.start();
      river.start();
      soil.start();
      for (const account of accounts) account?.start(); // only now, so a second copy never answers a post twice
      console.log("Pehara control room: http://127.0.0.1:" + port + "/admin");
      console.log("City, state and national desks: http://127.0.0.1:" + port + "/support");
      if (readers?.local) console.log("Text reports are read by " + readers.local.model + (readers.local.location === "hosted" ? readers.canShare?.("", 0, false, "local") ? ", which is hosted" : ", but PEHARA_MODEL_SHARE is not yes, so nothing is sent" : ", on this computer"));
      // Residents get their own port. Officer pages do not exist there.
      try { startMobile(app, port, process.env).on("error", (e) => console.warn("The resident entry did not open: " + e.message)); } catch (e) { console.warn("The resident entry did not open: " + (e as Error).message); }
      app.locals.cable = cable(3217, process.env);
      app.locals.lines = openLines(app.locals.messages, lines, !elsewhere && process.argv.includes("--phone") ? answerCalls(port, key) : undefined);
      if (process.platform === "win32" && process.env.PEHARA_BLUETOOTH?.trim().toLowerCase() !== "off") {
        // A server cannot hear Bluetooth. This computer hears it for the server and keeps nothing for itself.
        const far = elsewhere?.startsWith("https://") ? app.locals.bridge = bridge(elsewhere) : null;
        if (far) console.log("Offline SOS: calls heard by Bluetooth go to " + elsewhere);
        app.locals.radio = far ? startRadio(far.sos, console.log, far.callMe, far.alerts) : startRadio(app.locals.sos, console.log, app.locals.callMe, app.locals.alerts);
      }
    }).on("close", () => { environment.stop(); storms.stop(); ground.stop(); sky.stop(); river.stop(); soil.stop(); app.locals.radio?.close(); app.locals.bridge?.close(); app.locals.cable?.close(); app.locals.lines?.stop(); for (const account of accounts) account?.stop(); });
}
