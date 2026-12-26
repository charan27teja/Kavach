// Reads a reply aloud for people who sent a voice note. The words are always the fixed reply text:
// Gemini only lends its voice. Returns MP3, which Telegram plays as a voice message.
import { Mp3Encoder } from "@breezystack/lamejs";

const RATE = 24_000, MODEL = "gemini-3.8-flash-lite-tts";
export type Speak = (text: string) => Promise<Buffer>;

export function toMp3(pcm: Int16Array, rate = RATE): Buffer {
  const encoder = new Mp3Encoder(1, rate, 48), parts: Uint8Array[] = [];
  for (let i = 0; i < pcm.length; i += 1152) parts.push(encoder.encodeBuffer(pcm.subarray(i, i + 1152)));
  parts.push(encoder.flush());
  return Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength)));
}

export type Sound = { pcm: Int16Array; rate: number };
/** Spoken text as raw sound. With a style, the text can hold <long pause> marks. */
export async function record(key: string, text: string, get: typeof fetch = fetch, model = MODEL, style?: string): Promise<Sound> {
  const res = await get("https://generativelanguage.googleapis.com/v1beta/interactions", { method: "POST", signal: AbortSignal.timeout(style ? 120_000 : 25_000), headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ model, store: false, input: style ? [{ type: "text", text, annotations: [{ type: "speech_metadata", style }] }] : text, response_format: { type: "audio", mime_type: "audio/l16" }, generation_config: { speech_config: [{ voice: "Kore" }] } }) });
  const body = await res.json().catch(() => null);
  const sound = body?.steps?.flatMap((s: any) => s.content ?? []).find((c: any) => c.type === "audio");
  if (!res.ok || !sound?.data) throw Error("Speech: " + res.status + " " + String(body?.error?.message ?? "").slice(0, 160));
  const raw = Buffer.from(sound.data, "base64"), pcm = new Int16Array(raw.length >> 1);
  for (let i = 0; i < pcm.length; i++) pcm[i] = raw.readInt16LE(2 * i);
  return { pcm, rate: sound.sample_rate ?? RATE };
}

export function speaker(key: string, get: typeof fetch = fetch): Speak {
  const ready = new Map<string, Promise<Buffer>>(); // the same few sentences come back often
  const make = async (text: string) => {
    const { pcm, rate } = await record(key, text, get);
    return toMp3(pcm, rate);
  };
  return (text) => {
    const old = ready.get(text);
    if (old) return old;
    if (ready.size >= 150) ready.delete(ready.keys().next().value!);
    const made = make(text);
    ready.set(text, made);
    made.catch(() => ready.delete(text));
    return made;
  };
}
