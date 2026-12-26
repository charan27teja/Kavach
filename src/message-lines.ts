// Opens the services that bring messages to the Kavach desk: Telegram, SMS through an Android phone, calls that ring back,
// and the Exotel phone line. Each one starts only when its keys are in .env. `npm run connect` puts them there.
import qrcode from "qrcode-generator";
import { Channels, type Link, type LineIn } from "./channels.ts";
import type { Messages } from "./messages.ts";
import { speaker } from "./speech.ts";

type Env = Record<string, string | undefined>;
const names = { telegram: "Telegram", sms: "SMS", call: "Call back" } as const;
const commands = [{ command: "new", description: "Start a new report" }, { command: "help", description: "What to send" }];
/** The word a text must hold to reach the desk. Every other text on that phone stays private and unread. */
export const smsWord = (env: Env) => env.SMS_KEYWORD?.trim() || "KAVACH";
const qr = (text: string) => { const code = qrcode(0, "M"); code.addData(text); code.make(); return code.createDataURL(6, 16); };

/** What the desk shows about one service. Addresses that let somebody post here are never part of it. */
function shown({ via, state, note, url }: Link, env: Env) {
  const text = via === "telegram" ? url && "@" + url.split("/").at(-1) : via === "sms" ? env.SMS_NUMBER?.trim() : env.SMS_NUMBER?.trim() && "Text CALL to " + env.SMS_NUMBER.trim();
  const open = via === "telegram" ? url : via === "sms" && env.SMS_NUMBER ? "smsto:" + env.SMS_NUMBER.replace(/[^+\d]/g, "") + ":" + (smsWord(env).toLowerCase() === "all" ? "" : smsWord(env) + " ") : undefined;
  return { id: via, name: names[via as keyof typeof names], state, note: state === "off" ? "Not set up" : note, address: text || null, ...(open && state !== "off" ? { open, qr: qr(open) } : {}) };
}

export function openLines(messages: Messages, env: Env, phone?: LineIn, get: typeof fetch = fetch) {
  // WhatsApp and Bluesky have no channel in the shared report contract, so their keys are not used here.
  const keep = ["TELEGRAM_BOT_TOKEN", "SMS_GATE_USER", "SMS_GATE_PASSWORD", "SMS_GATE_SIGNING_KEY", "SMS_NUMBER", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_NUMBER", "TWILIO_CALL_TO", "HOOK_PORT"];
  const own: Env = { ...Object.fromEntries(keep.map((k) => [k, env[k]])), SMS_KEYWORD: smsWord(env), PUBLIC_HOOK_URL: env.PUBLIC_HOOK_URL || env.PHONE_LINK };
  const voice = env.KAVACH_VOICE_SHARE?.trim().toLowerCase() === "yes" && env.GEMINI_API_KEY?.trim();
  let line: { state: Link["state"]; note: string } | null = phone ? { state: "wait", note: "Opening the public link" } : null;
  const channels = new Channels(own, messages, get, voice ? speaker(voice, get) : null, { demo: true, commands, ...(phone ? { phone: {
    upgrade: phone.upgrade, ready(link: string) { line = { state: "on", note: "" }; phone.ready(link); }, down(why: string) { line = { state: "down", note: why }; phone.down(why); },
  } } : {}) });
  channels.start();
  const off = channels.list().filter((l) => l.via in names && l.state === "off").map((l) => names[l.via as keyof typeof names]);
  if (off.length) console.log("Not connected yet: " + off.join(", ") + ". Run npm run connect");
  return {
    list: () => [...channels.list().filter((l) => l.via in names).map((l) => shown(l, env)), ...(line ? [{ id: "phone", name: "Phone line", ...line, address: env.PHONE_NUMBER?.trim() || null }] : [])],
    stop: () => channels.stop(),
  };
}
