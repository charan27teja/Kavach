import express, { type Express } from "express";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:https";
import { isIPv4 } from "node:net";
import qrcode from "qrcode-generator";
import { z } from "zod";
import { reportInput } from "./shared/contracts.ts";
import { directory } from "./shared/desk-store.ts";

type Device = { name: string; expires: number };
const residentPage = readFileSync(new URL("../public/resident.html", import.meta.url), "utf8")
  .replace(/<div class="end">[\s\S]*?<\/div>/, '<div class="end"><a href="/quick" class="plain">Quick report</a></div>');
const quickPage = readFileSync(new URL("../public/practice-report.html", import.meta.url), "utf8");
const quickReport = reportInput.safeExtend({
  channel:z.literal("app"), hazard:z.enum(["flood","earthquake","cyclone","landslide"]),
  region:reportInput.shape.region.refine(value=>directory.some(c=>c.id===value)),
});
const mobileScripts = new Set(`
  resident-sw resident resident-client resident-map resident-voice dom command-art hazards
  command-cities vessel roads water-level hazard-signs command-directory command-map practice map flood-map danger-map
  emergency-data voice-report buildings city atlas/pm atlas/landmarks atlas/monument exercise-client
  crew-practice practice-report practice-sync mobile-shell
  hazard-desks resident-outlook outlook plain-words live-series
  danger-view danger city-maps contours coast crew-plan musi-grid test-meters command-runs live-strip scenery
  river-height slopes
  voice voice-location voice-mic
`.trim().split(/\s+/).map(name => "/" + name + ".js"));
const styles = /^\/(?:city|command|flood-desk|voice|resident|resident-outlook|danger-view|coordination|vendor\/maplibre\/maplibre-gl)\.css$/;
const media = /^\/(?:(?:river|hyderabad|rescue|icons|cities)\.svg|resident\.webmanifest|(?:atlas|fonts|geo|pehara)(?:\/[\w.-]+)+\.(?:woff2|json|svg|png|webp|jpg|bin|pmtiles|glb))$/;
const residentPost = /^\/api\/v1\/resident\/(?:reports|call|sos|sos\/voice|sos\/phone|[a-f0-9-]{36}\/changes)$/;
const mapModule = /^\/vendor\/maplibre\/maplibre-gl(?:-worker|-shared)?\.mjs$/;
/** Public readings and warnings. They hold no report and no person, so everybody may read them. */
/** Speaking to the assistant. The browser gets a pass that works once, the key stays on the server, and src/spoken.ts limits the calls. */
const speaking = /^\/api\/v1\/(?:voice|place)$/;
const openly = /^\/api\/v1\/(?:voice|alerts|sky|sky\/wind|sky\/clouds\/\d{13}|(?:environment|tests)\/[a-z-]{2,40})$/;
const playback = /^\/api\/v1\/resident\/[a-f0-9-]{36}\/audio$/;
const crewEvent = /^\/api\/v1\/incidents\/[a-f0-9-]{36}\/events$/;
const qr = (url: string) => {
  const code = qrcode(0, "M");
  code.addData(url);
  code.make();
  return code.createDataURL(6,24);
};

/** A separate, deny-by-default listener. It never forwards an officer token or a login request.
 *  `behind` is for a server: src/front-door.ts on this machine takes the encrypted calls and says so. */
export function mobileAccess(desk: Express, origin: string, crewLogin: (name: string) => Promise<string>, clock = Date.now, behind = false) {
  const url = new URL(origin);
  const loopback = ["127.0.0.1","localhost"].includes(url.hostname);
  if (url.origin !== origin || !(url.protocol === "https:" || loopback && url.protocol === "http:"))
    throw Error("Use a dedicated HTTPS origin or an HTTP loopback preview.");
  const links = new Map<string, Device>();
  const devices = new Map<string, { token: string; expires: number }>();
  const clean = () => {
    for (const group of [links,devices]) for (const [key,entry] of group)
      if (entry.expires <= clock()) group.delete(key);
  };
  const resident = origin + "/resident?city=hyderabad&pehara=jal";
  const info = { resident, loopback, qr: loopback ? null : qr(resident) };
  const app = express();
  app.disable("x-powered-by");
  if (behind) app.set("trust proxy", "loopback");
  app.use((req,res,next) => {
    res.set({ "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff", "X-Frame-Options":"DENY",
      "Permissions-Policy":"geolocation=(self), microphone=(self)", "Referrer-Policy":"no-referrer" });
    if (req.get("host") !== url.host || req.protocol + ":" !== url.protocol || req.get("forwarded") ||
        req.get("x-forwarded-for") || (req.get("origin") && req.get("origin") !== origin)) return res.sendStatus(403);
    if (req.path.includes("..") || req.path.includes("%")) return res.sendStatus(404);
    delete req.headers.authorization;
    next();
  });
  app.get("/", (_req,res) => res.redirect("/resident?city=hyderabad&pehara=jal"));
  app.get(["/resident","/resident/"], (_req,res) => res.type("html").send(residentPage));
  app.get("/quick", (_req,res) => res.type("html").send(quickPage));
  app.post("/api/v1/reports", express.json({limit:"8kb"}), (req,res,next) => {
    if (req.get("x-crew-device")) return res.sendStatus(403);
    if (!quickReport.safeParse(req.body).success) return res.status(400).json({error:"Check the report."});
    next();
  });
  app.post("/pair", express.json({limit:"1kb"}), async (req,res) => {
    clean();
    const code = req.body?.code;
    const link = typeof code === "string" && links.get(code);
    if (!link) return res.status(403).json({error:"Request a new pairing code from the officer."});
    links.delete(code);
    try {
      const token = await crewLogin(link.name);
      const key = randomBytes(32).toString("hex");
      devices.set(key, {token,expires:clock()+4*3600000});
      res.json({key,name:link.name});
    } catch { res.status(409).json({error:"Crew unavailable. Ask the officer for a new code."}); }
  });
  app.use((req,res,next) => {
    const path = req.path;
    if (req.method === "GET" && (path === "/crew-practice.html" || path === "/crew.webmanifest" || path === "/LICENSES.txt" ||
        mobileScripts.has(path) || styles.test(path) || mapModule.test(path) || media.test(path))) return next();
    const device = req.get("x-crew-device");
    if (device) {
      clean();
      const link = devices.get(device);
      if (!link) return res.status(401).json({error:"Pair this device again."});
      if (!(req.method === "GET" && (path === "/api/v1/incidents" || path === "/api/v1/live") || req.method === "POST" && crewEvent.test(path)))
        return res.sendStatus(403);
      res.locals.paired = () => devices.get(device) === link && link.expires > clock();
      req.headers.authorization = "Bearer " + link.token;
      return next();
    }
    if (req.method === "GET" && (path === "/api/v1/live" || path === "/api/v1/incidents" || /^\/api\/v1\/incidents\/[a-f0-9-]{36}$/.test(path) || playback.test(path) || openly.test(path)) ||
        req.method === "POST" && (residentPost.test(path) || speaking.test(path) || path === "/api/v1/reports")) return next();
    res.sendStatus(404);
  });
  app.use(desk);
  return {
    app, info,
    pair(name: string) {
      clean();
      for (const [code, prior] of links) if (prior.name === name) links.delete(code);
      const code = randomBytes(24).toString("hex");
      const expires = clock()+120000;
      links.set(code, { name, expires });
      const address = origin + "/crew-practice.html#pair=" + code;
      return { address, expires, qr: loopback ? null : qr(address) };
    },
  };
}

export function mountMobile(router: express.Router, city: string, crewExists: (name: string) => boolean) {
  router.use("/mobile", (_req,res,next) => {
    if (res.locals.desk !== city) return res.status(403).json({error:"Open a city desk to manage devices."});
    next();
  });
  router.get("/mobile", (req,res) => {
    const access: ReturnType<typeof mobileAccess> | undefined = req.app.locals.mobile;
    res.json(access?.info ?? null);
  });
  router.post("/mobile", (req,res) => {
    const access: ReturnType<typeof mobileAccess> | undefined = req.app.locals.mobile;
    const { name } = z.strictObject({name:z.string().min(1).max(80)}).parse(req.body);
    if (!access || !crewExists(name)) return res.status(404).json({error:"Select an assigned crew."});
    res.json(access.pair(name));
  });
}

export function startMobile(desk: Express, officerPort: number, env: NodeJS.ProcessEnv) {
  const origin = env.PEHARA_PHONE_ORIGIN || "http://127.0.0.1:3217";
  const bind = env.PEHARA_PHONE_BIND || "127.0.0.1";
  const url = new URL(origin);
  const behind = Number(env.PEHARA_PHONE_BEHIND) || 0; // the port on this machine that the front door leads to
  if (behind && (url.protocol !== "https:" || bind !== "127.0.0.1")) throw Error("Behind the front door the phones need its https address, and the entry stays on this machine.");
  const port = behind || Number(url.port || (url.protocol === "https:" ? 443 : 80));
  if (port === officerPort || !isIPv4(bind) || bind === "0.0.0.0" ||
      (bind !== "127.0.0.1" && (url.protocol !== "https:" || ["127.0.0.1","localhost"].includes(url.hostname))))
    throw Error("Choose a separate phone port and a single network interface with HTTPS.");
  const access = mobileAccess(desk, origin, async name => {
    const login = await fetch("http://127.0.0.1:" + officerPort + "/api/practice/open", {
      method:"POST", headers:{"content-type":"application/json","x-session-id":randomBytes(24).toString("hex")},
      redirect:"error", signal:AbortSignal.timeout(6000), body:JSON.stringify({crew:name}),
    });
    if (!login.ok) throw Error("Crew unavailable");
    return z.string().min(1).parse((await login.json()).token);
  }, Date.now, !!behind);
  const ready = () => { desk.locals.mobile = access; console.log("Residents: " + access.info.resident); };
  const server = url.protocol === "https:" && !behind
    ? createServer({ minVersion:"TLSv1.2", cert:readFileSync(env.PEHARA_TLS_CERT!), key:readFileSync(env.PEHARA_TLS_KEY!) },access.app).listen(port,bind,ready)
    : access.app.listen(port,bind,ready);
  server.once("close", () => { delete desk.locals.mobile; });
  return server;
}
