// Before a demo: npm run gemini. Asks each model one word and opens each voice once, with the key in .env.
// Google does not tell a program how much of the day is left. That is only on https://aistudio.google.com/rate-limit
import { z } from "zod";
import { createGeminiGateway, liveSdk } from "../src/ai/gateway.ts";
import { CONFIG } from "../src/config.ts";
import { voicePass, type Pass } from "../src/voice.ts";

const key = process.env.GEMINI_API_KEY?.trim();
if (!key) { console.error("GEMINI_API_KEY is empty in .env."); process.exit(1); }
const why = (error: unknown) => {
  const text = String((error as Error)?.message ?? error).replaceAll(key, "[key]");
  return /429|quota|exhausted/i.test(text) ? "limit reached" : text.slice(0, 120);
};
const late = (ms: number) => new Promise<never>((_, fail) => { setTimeout(() => fail(Error("no answer in " + ms / 1000 + " s")), ms).unref(); });

async function text(model: string) {
  const ai = createGeminiGateway({ sdk: liveSdk(), models: [model], embedModel: CONFIG.EMBED_MODEL, embedDims: CONFIG.EMBED_DIMS, maxCallsPerMinute: 1 });
  await ai.generateJson({ task: "explain", system: "Answer with ok set to true.", input: "Ready?", schema: z.object({ ok: z.boolean() }) });
}
async function voice(model: string) {
  const pass: Pass = await voicePass(key!, "en", null, true, { names: [] }, fetch, model);
  await new Promise<void>((done, fail) => {
    const ws = new WebSocket(pass.url);
    ws.binaryType = "arraybuffer";
    ws.onopen = () => ws.send(JSON.stringify({ setup: { model: pass.model } }));
    ws.onmessage = ({ data }) => { if (JSON.parse(typeof data === "string" ? data : new TextDecoder().decode(data)).setupComplete) { done(); ws.close(); } };
    ws.onclose = (e) => fail(Error(e.reason || "closed " + e.code));
  });
}

console.log("Key ending in ..." + key.slice(-4));
const jobs: [string, string, () => Promise<void>][] = [
  ...CONFIG.MODELS.map((m, n): [string, string, () => Promise<void>] => [n ? "Text, backup " + n : "Text", m, () => text(m)]),
  ["Voice", "gemini-live-1", () => voice("gemini-live-1")], ["Voice, backup", "gemini-4-live", () => voice("gemini-4-live")],
];
const good = await Promise.all(jobs.map(async ([what, model, run]) => {
  const t = Date.now();
  const problem = await Promise.race([run(), late(12_000)]).then(() => "", why);
  console.log((problem ? "NOT WORKING  " : "works        ") + what.padEnd(16) + model.padEnd(24) + (problem || ((Date.now() - t) / 1000).toFixed(1) + " s"));
  return [what, !problem] as const;
}));
const one = (kind: string) => good.some(([what, ok]) => ok && what.startsWith(kind));
console.log(one("Text") && one("Voice") ? "Ready: text and voice both have a model that answers." : "Not ready: use the form and the saved suggestions, or another key.");
process.exit(one("Text") && one("Voice") ? 0 : 1);
