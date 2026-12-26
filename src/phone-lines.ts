// Everything the phone line can say, in three languages. The sentences are fixed: no AI ever writes to a caller,
// so the line can never promise a crew that nobody has sent. A native speaker should check the Hindi and Telugu.
// Every sentence is a recording in data/phone-lines, made by scripts/phone-voice.ts, so a call needs no speech service.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Sound } from "./speech.ts";

export type Lang = "en" | "hi" | "te";
export type Line = "what" | "hazard" | "place" | "people" | "silent" | "wait" | "unsure" | "saved" | "lost" | "none" | "failed" | "practice";
export const RATE = 8000; // what a phone call carries

/** The first words of every call, one language after the other. */
export const menu: [Lang, string][] = [
  ["en", "This is the Pehara practice line. For English, press 1."],
  ["hi", "हिन्दी के लिए 2 दबाइए।"],
  ["te", "తెలుగు కోసం 3 నొక్కండి."],
];
export const lines: Record<Line, Record<Lang, string>> = {
  what: { en: "Tell me what happened, where you are, and how many people need help.", hi: "बताइए क्या हुआ है, आप कहाँ हैं, और कितने लोगों को मदद चाहिए।", te: "ఏం జరిగింది, మీరు ఎక్కడ ఉన్నారు, ఎంత మందికి సహాయం కావాలి, చెప్పండి." },
  hazard: { en: "Is it a flood, a fire or an earthquake? Say it, or press 1 for flood, 2 for fire, 3 for earthquake.", hi: "बाढ़ है, आग है, या भूकंप? बोलिए, या दबाइए: बाढ़ के लिए 1, आग के लिए 2, भूकंप के लिए 3।", te: "వరదా, మంటలా, భూకంపమా? చెప్పండి, లేదా నొక్కండి: వరదకు 1, మంటలకు 2, భూకంపానికి 3." },
  place: { en: "Where are you? Say your area, and a landmark near you.", hi: "आप कहाँ हैं? अपना इलाका और पास की कोई पहचान वाली जगह बताइए।", te: "మీరు ఎక్కడ ఉన్నారు? మీ ప్రాంతం, దగ్గరలోని గుర్తు చెప్పండి." },
  people: { en: "How many people need help? Say the number, or press it on the keypad.", hi: "कितने लोगों को मदद चाहिए? संख्या बोलिए, या कीपैड पर दबाइए।", te: "ఎంత మందికి సహాయం కావాలి? సంఖ్య చెప్పండి, లేదా కీప్యాడ్‌పై నొక్కండి." },
  silent: { en: "I did not hear you.", hi: "मुझे आपकी आवाज़ नहीं आई।", te: "మీ మాట వినపడలేదు." },
  wait: { en: "One moment.", hi: "एक पल रुकिए।", te: "ఒక్క క్షణం." },
  unsure: { en: "I did not find that place.", hi: "वह जगह नहीं मिली।", te: "ఆ స్థలం దొరకలేదు." },
  saved: { en: "The rescue desk has your report. A person will review it. Keep this phone on.", hi: "कंट्रोल रूम को आपकी रिपोर्ट मिल गई है। कोई इसे देखेगा। अपना फ़ोन चालू रखिए।", te: "కంట్రోల్ రూమ్‌కు మీ రిపోర్ట్ అందింది. ఒకరు దీన్ని చూస్తారు. మీ ఫోన్ ఆన్‌లో ఉంచండి." },
  lost: { en: "The rescue desk has your report, but not your location. A crew cannot come until the desk knows where you are.", hi: "कंट्रोल रूम को आपकी रिपोर्ट मिल गई है, लेकिन जगह पता नहीं है। जगह पता चलने तक टीम नहीं आ सकती।", te: "కంట్రోల్ రూమ్‌కు మీ రిపోర్ట్ అందింది, కానీ మీరు ఎక్కడ ఉన్నారో తెలియదు. స్థలం తెలిసే వరకు బృందం రాలేదు." },
  none: { en: "I did not hear an emergency, so nothing was reported. Call again if you need help.", hi: "मुझे कोई आपातकाल सुनाई नहीं दिया, इसलिए कोई रिपोर्ट नहीं बनी। मदद चाहिए तो फिर कॉल कीजिए।", te: "అత్యవసరం ఏదీ వినపడలేదు, కాబట్టి రిపోర్ట్ నమోదు కాలేదు. సహాయం కావాలంటే మళ్ళీ కాల్ చేయండి." },
  failed: { en: "Your report could not be saved. Please call again.", hi: "आपकी रिपोर्ट दर्ज नहीं हो सकी। कृपया फिर कॉल कीजिए।", te: "మీ రిపోర్ట్ నమోదు కాలేదు. దయచేసి మళ్ళీ కాల్ చేయండి." },
  practice: { en: "This is only practice. No real crew will come. In a real emergency, call 1 1 2.", hi: "यह केवल अभ्यास है। कोई असली टीम नहीं आएगी। असली आपातकाल में 1 1 2 पर कॉल कीजिए।", te: "ఇది ప్రాక్టీస్ మాత్రమే. నిజమైన బృందం రాదు. నిజమైన అత్యవసరంలో 1 1 2 కు కాల్ చేయండి." },
};
export const sentences = [...menu.map(([, text]) => text), ...Object.values(lines).flatMap((l) => Object.values(l))];

/** Brings speech down to phone quality. Sounds a phone cannot carry are taken out first, or they come back as hiss. */
export function toPhone({ pcm, rate }: Sound): Int16Array {
  const step = rate / RATE;
  if (!Number.isInteger(step) || step < 1) throw Error("Speech at " + rate + " Hz cannot be played on a phone line.");
  if (step === 1) return pcm;
  const half = 16 * step, cut = 0.45 / step, taps = Array.from({ length: 2 * half + 1 }, (_, i) => {
    const n = i - half;
    return (n ? Math.sin(2 * Math.PI * cut * n) / (Math.PI * n) : 2 * cut) * (0.54 + 0.46 * Math.cos((Math.PI * n) / half));
  });
  const all = taps.reduce((a, b) => a + b), out = new Int16Array(Math.floor(pcm.length / step));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let k = -half; k <= half; k++) sum += (pcm[i * step + k] ?? 0) * taps[k + half];
    out[i] = Math.max(-32768, Math.min(32767, Math.round(sum / all)));
  }
  return out;
}

/** Cuts one long recording into its sentences. A cut is always in a pause, at the place where every sentence gets
 *  about the time its length needs, because a voice can also pause inside a sentence. Refuses when that does not work out. */
export function cut(sound: Int16Array, texts: string[]): Int16Array[] {
  const frame = RATE / 50, levels: number[] = [];
  for (let i = 0; i + frame <= sound.length; i += frame) levels.push(Math.sqrt(sound.subarray(i, i + frame).reduce((a, v) => a + v * v, 0) / frame));
  const loud = levels.toSorted((a, b) => a - b)[Math.floor(levels.length * 0.9)], voiced = levels.map((l) => l > Math.max(60, loud * 0.05));
  const first = voiced.indexOf(true), last = voiced.lastIndexOf(true) + 1, spoken = [0], pauses: { from: number; to: number }[] = [{ from: first, to: first }];
  for (const v of voiced) spoken.push(spoken.at(-1)! + Number(v)); // speech before each moment, without the pauses
  for (let i = first; i >= 0 && i < last; i++) if (!voiced[i]) { const from = i; while (!voiced[i]) i++; if (i - from >= 12) pauses.push({ from, to: i }); }
  pauses.push({ from: last, to: last });
  // A digit is spoken as a word.
  const size = texts.map((s) => s.replace(/\d/g, "four").replace(/[\s\p{P}]/gu, "").length + 2), pace = spoken.at(-1)! / size.reduce((a, b) => a + b, 0);
  // best[k][j]: the first k sentences end at pause j. Off the expected time costs, a long pause at the cut helps.
  const best = [pauses.map((_, j) => ({ cost: j ? Infinity : 0, before: -1 }))];
  const took = (i: number, j: number) => spoken[pauses[j].from] - spoken[pauses[i].to];
  for (const [k, s] of size.entries()) best.push(pauses.map((p, j) => {
    let cost = Infinity, before = -1;
    for (let i = 0; i < j; i++) { const c = best[k][i].cost + (took(i, j) - s * pace) ** 2 / (s * pace) - 0.3 * (p.to - p.from); if (c < cost) { cost = c; before = i; } }
    return { cost, before };
  }));
  const ends = [pauses.length - 1];
  for (let k = texts.length; k; k--) ends.unshift(best[k][ends[0]]?.before ?? -1);
  if (first < 0 || ends.some((e) => e < 0) || size.some((s, k) => { const r = took(ends[k], ends[k + 1]) / (s * pace); return r < 0.45 || r > 2.2; })) throw Error("It is not clear where each sentence begins. Record this language again.");
  const edge = 4; // keeps 80 ms on both sides, so no sound is clipped
  return texts.map((_, k) => sound.slice(Math.max(0, pauses[ends[k]].to - edge) * frame, (pauses[ends[k + 1]].from + edge) * frame));
}

// The name comes from the words, so a sentence that was changed can never play its old recording.
export const fileOf = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 24) + ".pcm";
export type Voices = { get(text: string): Buffer };
/** All recordings, read once. `missing` holds every sentence that has none. */
export function voices(folder: string | URL): Voices & { missing: string[] } {
  const at = folder instanceof URL ? fileURLToPath(folder) : folder, all = new Map<string, Buffer>();
  for (const text of sentences) if (existsSync(join(at, fileOf(text)))) all.set(text, readFileSync(join(at, fileOf(text))));
  return { get: (text) => all.get(text) ?? Buffer.alloc(0), missing: sentences.filter((text) => !all.get(text)?.length) };
}
