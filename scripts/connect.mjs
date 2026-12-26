// Puts the keys of Telegram, SMS and calls into .env, after checking that they work. Nothing is shown on the screen.
//   npm run connect                 what is connected
//   npm run connect telegram        the bot token from @BotFather
//   npm run connect sms             the login of the SMS Gate app on an Android phone
//   npm run connect calls           Twilio, for calls that ring back
//   npm run connect voice yes       lets voice notes and photos go to Gemini
//   npm run connect from <file>     takes the SMS and call keys over from another .env, such as the one of JalKavach
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const file = process.env.PEHARA_ENV_FILE || fileURLToPath(new URL("../.env", import.meta.url));
const own = (name) => name.replace(/^KAVACH_/, "PEHARA_"); // old name
const parse = (text) => Object.fromEntries(text.split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [own(l.slice(0, l.indexOf("="))), l.slice(l.indexOf("=") + 1).trim()]));
const now = () => (existsSync(file) ? readFileSync(file, "utf8") : "");
/** Changes single lines and leaves the rest of the file exactly as it is. */
function save(values) {
  let text = now();
  for (const [name, value] of Object.entries(values)) {
    if (/[\r\n]/.test(value)) throw Error(name + " has a line break in it.");
    const line = new RegExp("^" + name + "=.*$", "m");
    text = line.test(text) ? text.replace(line, () => name + "=" + value) : text + (text && !text.endsWith("\n") ? "\n" : "") + name + "=" + value + "\n";
  }
  writeFileSync(file, text, { mode: 0o600 });
}
async function ask(question) {
  const line = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await line.question(question + ": ")).trim(); } finally { line.close(); }
}
/** Like ask, but shows dots, so that nobody reads a key over your shoulder. */
function secret(question) {
  if (!process.stdin.isTTY) return ask(question);
  return new Promise((done) => {
    let typed = "";
    process.stdout.write(question + ": ");
    process.stdin.setRawMode(true).setEncoding("utf8").resume();
    const take = (chunk) => {
      for (const c of chunk) {
        if (c === "\u0003") { process.stdout.write("\n"); process.exit(130); }
        if (c === "\r" || c === "\n") { process.stdin.setRawMode(false).pause().off("data", take); process.stdout.write("\n"); return done(typed.trim()); }
        if (c === "\u007f" || c === "\b") { if (typed) { typed = typed.slice(0, -1); process.stdout.write("\b \b"); } }
        else if (c >= " ") { typed += c; process.stdout.write("•"); }
      }
    };
    process.stdin.on("data", take);
  });
}
const get = (url, init = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(15000) }).catch(() => { throw Error("No connection to " + new URL(url).hostname + "."); });
const basic = (user, password) => ({ Authorization: "Basic " + Buffer.from(user + ":" + password).toString("base64") });
const number = (text) => { const n = text.replace(/[\s()-]/g, ""), full = /^\d{10}$/.test(n) ? "+91" + n : n; if (!/^\+\d{10,15}$/.test(full)) throw Error("Write the number with its country code, such as +91 98000 00000."); return full; };

async function checkTelegram(token) {
  if (!/^\d{6,12}:[\w-]{30,}$/.test(token)) throw Error("That is not a bot token. It looks like 123456789:AA… and comes from @BotFather.");
  const call = async (method, body = {}) => (await get("https://api.telegram.org/bot" + token + "/" + method, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
  const me = await call("getMe");
  if (!me.ok) throw Error("Telegram did not accept this token.");
  await call("setMyDescription", { description: "Pehara, a practice disaster desk for Hyderabad. Write or say what happened, where, and how many people need help. This is a simulation: no real rescue team will come. In a real emergency, call 112." });
  await call("setMyShortDescription", { short_description: "Practice disaster desk. In a real emergency, call 112." });
  return me.result;
}
async function checkSms(user, password) {
  const res = await get("https://api.sms-gate.app/3rdparty/v1/webhooks", { headers: basic(user, password) });
  if (res.status === 401) throw Error("SMS Gate did not accept this username and password.");
  if (!res.ok) throw Error("SMS Gate answered " + res.status + ". Try again later.");
}
async function checkCalls(sid, token) {
  const res = await get("https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(sid) + ".json", { headers: basic(sid, token) });
  if (!res.ok) throw Error("Twilio did not accept this account SID and token.");
  return res.json();
}

const [what, more] = process.argv.slice(2), old = parse(now());
const done = (text) => console.log(text + "\nRestart Pehara with npm run pehara.");
try {
  if (what === "telegram") {
    const token = await secret("Bot token from @BotFather"), me = await checkTelegram(token);
    save({ TELEGRAM_BOT_TOKEN: token });
    done("Connected to @" + me.username + ".");
  } else if (what === "sms") {
    console.log("In the SMS Gate app: switch on Cloud Server. The username and password stand below it.");
    const user = await ask("Username"), password = await secret("Password");
    await checkSms(user, password);
    const own = number(await ask("Phone number of that SIM"));
    save({ SMS_GATE_USER: user, SMS_GATE_PASSWORD: password, SMS_NUMBER: own });
    done("SMS is connected. Only texts with the word " + (old.SMS_KEYWORD || "PEHARA") + " reach the desk.");
  } else if (what === "calls") {
    const sid = await ask("Twilio account SID"), token = await secret("Twilio auth token");
    await checkCalls(sid, token);
    save({ TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_NUMBER: number(await ask("Your Twilio number")), TWILIO_CALL_TO: number(await ask("Your own phone")) });
    done("Calls are connected.");
  } else if (what === "voice") {
    save({ PEHARA_VOICE_SHARE: more === "yes" ? "yes" : "" });
    done(more === "yes" ? "Voice notes and photos may go to Gemini." : "Voice notes and photos stay here. Add yes to allow Gemini.");
  } else if (what === "from") {
    if (!more || !existsSync(more)) throw Error("Name the other .env file.");
    const other = parse(readFileSync(more, "utf8")), found = {};
    for (const group of [["SMS_GATE_USER", "SMS_GATE_PASSWORD", "SMS_NUMBER"], ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_NUMBER", "TWILIO_CALL_TO"]]) if (group.every((n) => other[n])) for (const n of group) found[n] = other[n];
    if (other.SMS_GATE_SIGNING_KEY) found.SMS_GATE_SIGNING_KEY = other.SMS_GATE_SIGNING_KEY;
    const working = [];
    if (found.SMS_GATE_USER) await checkSms(found.SMS_GATE_USER, found.SMS_GATE_PASSWORD).then(() => working.push("SMS"), (e) => { console.log("SMS: " + e.message); for (const n of Object.keys(found)) if (n.startsWith("SMS_")) delete found[n]; });
    if (found.TWILIO_ACCOUNT_SID) await checkCalls(found.TWILIO_ACCOUNT_SID, found.TWILIO_AUTH_TOKEN).then((a) => working.push("calls (" + a.type + " account, " + a.status + ")"), (e) => { console.log("Calls: " + e.message); for (const n of Object.keys(found)) if (n.startsWith("TWILIO_")) delete found[n]; });
    if (!working.length) throw Error("Nothing there can be used. Nothing was changed.");
    save(found);
    done("Taken over and checked: " + working.join(", ") + ".");
  } else {
    const state = (names) => (names.every((n) => old[n]) ? "connected" : "not set up");
    console.log("Telegram: " + state(["TELEGRAM_BOT_TOKEN"]) + "\nSMS: " + state(["SMS_GATE_USER", "SMS_GATE_PASSWORD"]) + "\nCall back: " + state(["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_NUMBER"]) +
      "\nVoice notes and photos: " + (old.PEHARA_VOICE_SHARE === "yes" ? "may go to Gemini" : "stay here") + "\n\nUse: npm run connect telegram | sms | calls | voice yes | from <other .env>");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
