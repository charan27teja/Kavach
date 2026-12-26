// Opens the services that bring messages to the Pehara desk: Telegram, SMS through an Android phone, calls that ring back,
// and the Exotel phone line. Each one starts only when its keys are in .env. `npm run connect` puts them there.
import qrcode from "qrcode-generator";
import { Channels, type Link, type LineIn } from "./channels.ts";
import { urgent, type Messages } from "./messages.ts";
import { speaker } from "./speech.ts";

type Env = Record<string, string | undefined>;
const names = { telegram: "Telegram", sms: "SMS", call: "Phone call" } as const;
const commands = [{ command: "new", description: "Start a new report" }, { command: "help", description: "What to send" }];
/** A text that starts with this word is always for the desk. */
export const smsWord = (env: Env) => env.SMS_KEYWORD?.trim() || "PEHARA";
const last10 = (number: string) => number.replace(/\D/g, "").slice(-10);
/**
 * Whether a text on this phone is for the desk. People in SMS_TESTERS can write anything. From everybody else a text needs
 * the word, or a sign of danger, and then it still counts only if the reader finds a call for help in it. All others are
 * private: dropped here, not read, not stored.
 */
export function smsFilter(env: Env) {
  const word = smsWord(env), testers = new Set((env.SMS_TESTERS ?? "").split(/[,;]/).map(last10).filter((n) => n.length === 10));
  const start = new RegExp("^[\\s\\p{P}\\p{S}]*" + word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}\\p{M}])[\\s:,.!-]*", "iu");
  return (text: string, from: string) => {
    const own = start.test(text) ? text.replace(start, "") || "hello" : null;
    if (own !== null || word.toLowerCase() === "all" || testers.has(last10(from))) return { text: own ?? text, sure: true };
    return urgent(text) ? { text, sure: false } : null;
  };
}
const qr = (text: string) => { const code = qrcode(0, "M"); code.addData(text); code.make(); return code.createDataURL(6, 16); };

/** What the desk shows about one service. Addresses that let somebody post here are never part of it. */
function shown({ via, state, note, url }: Link, env: Env) {
  const text = via === "telegram" ? url && "@" + url.split("/").at(-1) : via === "sms" ? env.SMS_NUMBER?.trim() : "Ring the demo phone";
  const open = via === "telegram" ? url : via === "sms" && env.SMS_NUMBER ? "smsto:" + env.SMS_NUMBER.replace(/[^+\d]/g, "") + ":" + (smsWord(env).toLowerCase() === "all" ? "" : smsWord(env) + " ") : undefined;
  return { id: via, name: names[via as keyof typeof names], state, note: state === "off" ? "Not set up" : note, address: text || null, ...(open && state !== "off" ? { open, qr: qr(open) } : {}), ...(via === "call" ? { ring: true } : {}) };
}

export function openLines(messages: Messages, env: Env, phone?: LineIn, get: typeof fetch = fetch) {
  // WhatsApp and Bluesky have no channel in the shared report contract, so their keys are not used here.
  const keep = ["TELEGRAM_BOT_TOKEN", "SMS_GATE_USER", "SMS_GATE_PASSWORD", "SMS_GATE_SIGNING_KEY", "SMS_NUMBER", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_NUMBER", "TWILIO_CALL_TO", "HOOK_PORT"];
  const own: Env = { ...Object.fromEntries(keep.map((k) => [k, env[k]])), SMS_KEYWORD: smsWord(env), PUBLIC_HOOK_URL: env.PUBLIC_HOOK_URL || env.PHONE_LINK };
  const voice = env.PEHARA_VOICE_SHARE?.trim().toLowerCase() === "yes" && env.GEMINI_API_KEY?.trim();
  let line: { state: Link["state"]; note: string } | null = phone ? { state: "wait", note: "Opening the public link" } : null;
  const channels = new Channels(own, messages, get, voice ? speaker(voice, get) : null, { demo: true, commands, meant: smsFilter(env), ...(phone ? { phone: {
    upgrade: phone.upgrade, ready(link: string) { line = { state: "on", note: "" }; phone.ready(link); }, down(why: string) { line = { state: "down", note: why }; phone.down(why); },
  } } : {}) });
  channels.start();
  const off = channels.list().filter((l) => l.via in names && l.state === "off").map((l) => names[l.via as keyof typeof names]);
  if (off.length) console.log("Not connected yet: " + off.join(", ") + ". Run npm run connect");
  return {
    list: () => [...channels.list().filter((l) => l.via in names).map((l) => shown(l, env)), ...(line ? [{ id: "phone", name: "Phone line", ...line, address: env.PHONE_NUMBER?.trim() || null }] : [])],
    /** Rings the one phone in TWILIO_CALL_TO, so that a caller pays nothing. */
    ring: () => channels.ring(),
    stop: () => channels.stop(),
  };
}
