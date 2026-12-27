// Moves what this desk remembers to the server: the reports, the talks, and which posts were already answered.
//   npm run move https://the-address
// It asks for the officer password of the server and sends it nowhere else. Stop the desk on this computer first,
// so that nothing arrives here after the copy. The files here are only read.
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { backup, DatabaseSync } from "node:sqlite";
import { Writable } from "node:stream";

const stop = (why) => { console.error(why); process.exit(1); };
const origin = URL.canParse(process.argv[2] ?? "") ? new URL(process.argv[2]).origin : "";
if (!/^https:\/\//.test(origin) && !/^http:\/\/127\.0\.0\.1:/.test(origin)) stop("Say where to: npm run move https://the-address");
if (!existsSync("var/pehara-exercise.sqlite")) stop("There is no desk in this folder. Run this from the Pehara folder.");
if (await fetch("http://127.0.0.1:3215/healthz", { signal: AbortSignal.timeout(2500) }).then((r) => r.ok, () => false) && !process.argv.includes("--anyway")) stop("The desk on this computer still runs. Stop it first, or add --anyway for a trial.");

function ask(question) {
  if (process.env.PEHARA_MOVE_PASSWORD) return process.env.PEHARA_MOVE_PASSWORD; // for tests
  process.stdout.write(question + "\n(nothing appears while you type, press Enter at the end)\n");
  const quiet = new Writable({ write(_chunk, _encoding, done) { done(); } }), line = createInterface({ input: process.stdin, output: quiet, terminal: true });
  return new Promise((done) => line.question("", (text) => { line.close(); console.log("Thank you. Moving the reports."); done(text); }));
}
const host = new URL(origin).host, public_ = process.env.PEHARA_MOVE_ORIGIN ?? origin, head = { origin: public_, ...(process.env.PEHARA_MOVE_ORIGIN ? { host: new URL(public_).host } : {}) };
/** `fetch` does not send another Host, which only a trial on this computer needs. */
async function post(path, type, body, cookie) {
  const { request } = await import(origin.startsWith("https") ? "node:https" : "node:http");
  return new Promise((done, fail) => { const r = request(origin + path, { method: "POST", headers: { ...head, "content-type": type, "content-length": Buffer.byteLength(body), ...(cookie ? { cookie } : {}) }, timeout: 120_000 }, (res) => { let text = ""; res.on("data", (d) => (text += d)).on("end", () => done({ status: res.statusCode, headers: res.headers, text })); }); r.on("error", fail).on("timeout", () => r.destroy(Error("No answer in time."))); r.end(body); });
}
const signed = await post("/officer", "application/x-www-form-urlencoded", new URLSearchParams({ password: await ask("Officer password of " + host + ": ") }).toString());
if (signed.status !== 303) stop(signed.status === 429 ? "Too many tries. Wait ten minutes." : "That password is not right.");
const cookie = signed.headers["set-cookie"][0].split(";")[0], dir = mkdtempSync(join(tmpdir(), "pehara-move-"));
try {
  const from = new DatabaseSync("var/pehara-exercise.sqlite", { readOnly: true });
  await backup(from, join(dir, "copy.sqlite")); // complete, also while somebody writes
  const files = { "pehara-exercise.sqlite": readFileSync(join(dir, "copy.sqlite")).toString("base64") };
  for (const name of ["exercise.key", "bluesky.json", "x.json", "answers.json", "forecast.json", "river.json", "soil.json"]) if (existsSync("var/pehara-" + name)) files["pehara-" + name] = readFileSync("var/pehara-" + name).toString("base64");
  const moved = await post("/officer/data", "application/json", JSON.stringify({ files }), cookie);
  if (moved.status !== 200) stop("The server did not take the files: " + moved.text);
  console.log(moved.text + " " + from.prepare("SELECT COUNT(*) AS n FROM incidents").get().n + " reports are on their way to " + host + ".");
} finally { rmSync(dir, { recursive: true, force: true }); }
