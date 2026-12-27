// The one public door of a desk that runs on a server. Behind it are three listeners that only this machine can reach:
//   the desk (it has no login of its own and trusts whoever is on this machine), so an officer password stands in front of it
//   the resident entry (src/mobile-access.ts), which refuses everything that is not for residents and paired crews
//   the message lines (src/channels.ts), which answer only on secret paths
// Whoever is not signed in as an officer never reaches the desk. Without a good password the officer side stays shut.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { Agent, createServer, request, type IncomingMessage, type ServerResponse } from "node:http";
import { connect } from "node:net";
import type { Duplex } from "node:stream";

export type Door = { origin: string; password?: string; key: string; ports: { desk: number; resident: number; hooks: number }; clock?: () => number; take?: (files: Map<string, Buffer>) => Promise<void> };
/** What a desk remembers. Only these files can be moved to the server, see scripts/move.mjs. */
export const MOVABLE = /^pehara-(?:exercise\.(?:sqlite|key)|(?:bluesky|x|answers|forecast|river|soil)\.json)$/;
export const COOKIE = "__Host-pehara", SHORTEST = 10;
const file = (name: string) => readFileSync(new URL("../public/" + name, import.meta.url), "utf8"), shell = file("officer.html"), parts: Record<string, [string, string]> = { "/officer.css": ["text/css", file("officer.css")], "/officer.js": ["text/javascript", file("officer.js")] };
const HOURS = 12, TRIES = 8, ALL_TRIES = 60, WINDOW = 10 * 60_000;
const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
/** Belongs to one hop, or says who somebody is. Nothing of this kind from outside may reach a listener that trusts this machine. */
const never = /^(connection|keep-alive|proxy-.*|te|trailer|transfer-encoding|upgrade|forwarded|x-forwarded-.*|x-real-ip|x-envoy-.*|x-original-.*|x-rewrite-.*|cf-.*|true-client-ip|x-client-ip|via)$/;
/** Pages of the control room. Everybody else is asked to sign in instead of getting a bare "not found". */
const officerPage = /^\/(admin|command|support|coordination(\.html)?|tagged|exercise)\/?$/;

export function frontDoor(o: Door) {
  const now = o.clock ?? Date.now, { host } = new URL(o.origin), agent = new Agent({ keepAlive: true });
  const open = !!o.password && o.password.length >= SHORTEST, seal = (text: string) => createHmac("sha256", o.key).update("officer|" + o.password + "|" + text).digest("hex");
  const tries = new Map<string, { n: number; until: number }>();
  const count = (who: string, most: number) => {
    const t = tries.get(who), mine = t && t.until > now() ? t : { n: 0, until: now() + WINDOW };
    tries.set(who, mine);
    if (tries.size > 5000) for (const [k, v] of tries) if (v.until <= now()) tries.delete(k);
    return ++mine.n <= most;
  };
  const cookies = (req: IncomingMessage) => (req.headers.cookie ?? "").split(";").map((c) => c.trim()).filter(Boolean);
  function officer(req: IncomingMessage) {
    const [until, salt, mark] = (cookies(req).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1) ?? "").split(".");
    return open && !!mark && Number(until) > now() && same(mark, seal(until + "." + salt));
  }
  /** Sent by a page of somebody else. A browser says "null" when a page hides where it comes from, and then this header, which no page can write, tells. */
  const foreign = (req: IncomingMessage) => { const from = req.headers.origin; return !!from && from !== o.origin && !(from === "null" && req.headers["sec-fetch-site"] === "same-origin"); };
  /** The host in front of us says who calls. It is used only to count, never to let somebody in. */
  const caller = (req: IncomingMessage) => String(req.headers["x-real-ip"] ?? String(req.headers["x-forwarded-for"] ?? "").split(",").at(-1)?.trim() ?? "").slice(0, 64) || req.socket.remoteAddress || "unknown";
  const plain = (res: ServerResponse, status: number, text: string, more: Record<string, string> = {}) => { res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...more }).end(text); };

  function headers(req: IncomingMessage, to: "desk" | "resident" | "hooks") {
    const out: Record<string, string | string[]> = {};
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined && !never.test(k) && k !== "cookie" && k !== "host") out[k] = v;
    const rest = cookies(req).filter((c) => !c.startsWith(COOKIE + "="));
    if (rest.length) out.cookie = rest.join("; ");
    out["cf-connecting-ip"] = caller(req); // the desk counts requests by this when they come from this machine
    if (to === "desk") { out.host = "127.0.0.1:" + o.ports.desk; if (out.origin) out.origin = "http://" + out.host; }
    else { out.host = host; if (to === "resident") out["x-forwarded-proto"] = "https"; }
    return out;
  }
  function pass(req: IncomingMessage, res: ServerResponse, to: "desk" | "resident" | "hooks", path = req.url!) {
    const up = request({ host: "127.0.0.1", port: o.ports[to], method: req.method, path, headers: headers(req, to), agent }, (from) => {
      const back = Object.fromEntries(Object.entries(from.headers).filter(([k, v]) => v !== undefined && !/^(connection|keep-alive|transfer-encoding|x-powered-by)$/.test(k)));
      if (to === "desk") Object.assign(back, { "x-frame-options": "DENY", "referrer-policy": "same-origin", "x-robots-tag": "noindex" });
      res.writeHead(from.statusCode ?? 502, { ...back, "strict-transport-security": "max-age=31536000" });
      res.flushHeaders(); // live streams start before their first line
      from.pipe(res);
      from.on("error", () => res.destroy());
    });
    up.on("error", () => { if (!res.headersSent) plain(res, 502, "Pehara is starting. Try again in a moment.", { "retry-after": "5" }); else res.destroy(); });
    res.on("close", () => up.destroy()); // a closed page ends its live stream
    req.pipe(up);
  }

  async function signIn(req: IncomingMessage, res: ServerResponse) {
    const who = caller(req);
    if (foreign(req)) return plain(res, 403, "Open the page of this server.");
    let body = "";
    for await (const part of req) if ((body += part).length > 2000) return plain(res, 413, "Too long.");
    if (!count("ip " + who, TRIES) || !count("all", ALL_TRIES)) return page(res, 429, "Too many tries. Wait ten minutes.");
    const said = new URLSearchParams(body), next = said.get("next") ?? "";
    if (!open || !same(said.get("password") ?? "", o.password!)) return page(res, 401, "That password is not right.", next);
    tries.delete("ip " + who);
    const until = now() + HOURS * 3600_000 + "." + randomBytes(12).toString("hex");
    res.writeHead(303, { location: officerPage.test(next) ? next : "/admin", "cache-control": "no-store", "set-cookie": `${COOKIE}=${until}.${seal(until)}; Path=/; Max-Age=${HOURS * 3600}; HttpOnly; Secure; SameSite=Lax` }).end();
  }
  /** An officer brings the reports of a laptop here. The files that were here before are kept beside them. */
  async function moveIn(req: IncomingMessage, res: ServerResponse) {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of req) { size += part.length; if (size > 60_000_000) return plain(res, 413, "Too large."); parts.push(part); }
    const files = new Map<string, Buffer>();
    try {
      for (const [name, text] of Object.entries(JSON.parse(Buffer.concat(parts).toString("utf8")).files as Record<string, string>)) {
        const bytes = Buffer.from(text, "base64");
        if (!MOVABLE.test(name) || name.endsWith(".sqlite") && bytes.subarray(0, 15).toString() !== "SQLite format 3" || name.endsWith(".key") && !/^[\w-]{32,128}\s*$/.test(bytes.toString()) || name.endsWith(".json") && !JSON.parse(bytes.toString("utf8"))) throw Error(name);
        files.set(name, bytes);
      }
      if (!files.has("pehara-exercise.sqlite") || !files.has("pehara-exercise.key")) throw Error("the reports and their key belong together");
    } catch { return plain(res, 400, "These are not the files of a Pehara desk."); }
    await o.take!(files);
    plain(res, 200, "Moved " + files.size + " files.");
  }
  function page(res: ServerResponse, status = 200, note = "", next = "") {
    const eye = '<button type="button" class="look" hidden aria-pressed="false" aria-label="Show the password"><svg class="open" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg><svg class="shut" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l16 16M9.9 5.8A9 9 0 0 1 12 5.5c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-3 3.700M6.300 7.500A16.500 16.500 0 0 0 2.500 12S6 18.500 12 18.500a9 9 0 0 0 4.200-1M10 10a3 3 0 0 0 4 4"/></svg></button>';
    const text = open ? `<form method="post" action="/officer"${note ? ' class="wrong"' : ""}><label for="p">Officer password</label><div class="field"><input id="p" name="password" type="password" autocomplete="current-password" required autofocus aria-describedby="say">${eye}</div><p class="say${note ? " bad" : ""}" id="say" role="${note ? "alert" : "status"}">${note || "You stay signed in for twelve hours."}</p><input type="hidden" name="next" value="${officerPage.test(next) ? next : ""}"><button type="submit">Open the control room</button></form>`
      : '<p class="say bad">The officer side is shut, because no password of at least ' + SHORTEST + " characters is set on the server.</p>";
    res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "x-content-type-options": "nosniff", "referrer-policy": "same-origin", "x-robots-tag": "noindex",
      "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" }).end(shell.replace("<!--form-->", () => text));
  }

  const server = createServer((req, res) => {
    let path: string;
    try { path = new URL(req.url ?? "/", "http://door").pathname; } catch { return plain(res, 400, "Bad address."); }
    if (path === "/healthz" && req.method === "GET") return pass(req, res, "desk", "/healthz"); // the host asks under a name of its own
    if (req.headers.host !== host) return plain(res, 421, "This is not the address of Pehara.");
    if (!/^\/(?!\/)/.test(req.url ?? "") || /\\|%(?:2e|2f|5c|00)|\/\.\.?(?:\/|$)/i.test(path + (req.url ?? "").split("?")[0])) return plain(res, 404, "Not found.");
    if (path.startsWith("/hooks/")) return pass(req, res, "hooks");
    if (path === "/officer") return req.method === "POST" ? void signIn(req, res).catch(() => res.destroy()) : page(res, 200, "", new URL(req.url!, "http://door").searchParams.get("next") ?? "");
    if (parts[path] && req.method === "GET") return void res.writeHead(200, { "content-type": parts[path][0] + "; charset=utf-8", "cache-control": "public, max-age=300", "x-content-type-options": "nosniff" }).end(parts[path][1]);
    if (path === "/officer/out") return void res.writeHead(303, { location: "/officer", "cache-control": "no-store", "set-cookie": COOKIE + "=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax" }).end();
    if (path === "/officer/data" && o.take) return req.method !== "POST" || !officer(req) || req.headers["content-type"] !== "application/json" || foreign(req) ? plain(res, 403, "Officers only.")
      : void moveIn(req, res).catch(() => { if (!res.headersSent) plain(res, 500, "The files were not moved."); else res.destroy(); });
    if (officer(req)) return foreign(req) ? plain(res, 403, "Open the page of this server.") : pass(req, res, "desk", path === "/" ? "/admin" : req.url);
    if (officerPage.test(path) && (req.method === "GET" || req.method === "HEAD")) return void res.writeHead(303, { location: "/officer?next=" + encodeURIComponent(path), "cache-control": "no-store" }).end();
    pass(req, res, "resident");
  });
  // Only the phone line speaks WebSocket, on its own secret path.
  server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    socket.on("error", () => socket.destroy());
    if (req.headers.host !== host || !/^\/exotel\/[a-f0-9]{48}$/.test((req.url ?? "").split("?")[0])) return void socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
    const up = connect(o.ports.hooks, "127.0.0.1", () => {
      up.write(`GET ${req.url} HTTP/1.1\r\n` + Object.entries({ ...headers(req, "hooks"), connection: "Upgrade", upgrade: "websocket" }).map(([k, v]) => k + ": " + v).join("\r\n") + "\r\n\r\n");
      if (head.length) up.write(head);
      up.pipe(socket).pipe(up);
    });
    up.on("error", () => socket.destroy());
    socket.on("close", () => up.destroy());
  });
  server.requestTimeout = 180_000; // recordings may take long on a weak connection
  server.on("close", () => agent.destroy());
  return server;
}
