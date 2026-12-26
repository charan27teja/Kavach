// Records the sentences of the phone line with Gemini. Each language is one request, cut into its sentences
// afterwards, because the free tier allows only a few requests a day and one voice should speak a whole language.
// node --env-file=.env scripts/phone-voice.ts [en|hi|te ...]   Without a language it records what is missing.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cut, fileOf, lines, menu, RATE, toPhone, voices, type Lang } from "../src/phone-lines.ts";
import { record } from "../src/speech.ts";

const key = process.env.GEMINI_API_KEY?.trim(), folder = fileURLToPath(new URL("../data/phone-lines/", import.meta.url));
if (!key) throw Error("Add GEMINI_API_KEY to .env first.");
mkdirSync(folder, { recursive: true });
const missing = new Set(voices(folder).missing), asked = process.argv.slice(2);
await Promise.all(menu.map(async ([lang, first]) => {
  const own = [first, ...Object.values(lines).map((l) => l[lang as Lang])];
  if (asked.length ? !asked.includes(lang) : !own.some((text) => missing.has(text))) return;
  try {
    const sound = toPhone(await record(key, own.join(" <long pause> <long pause> "), fetch, "gemini-3.8-flash-tts", "calm, clear and steady, like a trained emergency helpline operator, with a long silence at every long pause"));
    cut(sound, own).forEach((s, i) => writeFileSync(folder + fileOf(own[i]), new Uint8Array(s.buffer, s.byteOffset, s.byteLength)));
    console.log(lang + ": " + own.length + " sentences, " + Math.round(sound.length / RATE) + " s");
  } catch (error) {
    console.error(lang + ": " + (error as Error).message);
    process.exitCode = 1;
  }
}));
