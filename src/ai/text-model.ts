// Reads text reports with an open model of our own: Gemma 4 26B on Kaggle's GPUs, or any model on this computer that
// speaks the same chat format. The instructions and settings are the ones measured in docs/gemma.md, so do not change
// them without running that comparison again.
import "../old-name.ts";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { z } from "zod";
import type { PracticeReaders } from "../report-queue.ts";
import { reading } from "../shared/intelligence.ts";

export const { system } = z.object({ system: z.string().min(1) }).parse(JSON.parse(readFileSync(new URL("../../models/gemma/messages.json", import.meta.url), "utf8")));
export const facts = z.object({
  about: reading.shape.about, people: z.int().nonnegative().nullable(), place: z.string().nullable(),
  priority: reading.shape.priority, language: z.string().trim().min(1).max(60), english: z.string().trim().min(1).max(1000),
});
export type Facts = z.infer<typeof facts>;
const schema = {
  type: "object", additionalProperties: false, required: ["about", "people", "place", "priority", "language", "english"],
  properties: {
    about: { type: "string", enum: ["rescue", "safe", "question", "other"] },
    people: { type: ["integer", "null"] }, place: { type: ["string", "null"] },
    priority: { type: "string", enum: ["critical", "urgent", "standard"] },
    language: { type: "string" }, english: { type: "string" },
  },
};
const answer = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string().min(1).max(16000) }) })).min(1) });
/** Taken back by the queue when the report has a place that was not sent. */
export const askPlace = "Ask for a location or landmark.";
const rank = { standard: 0, urgent: 1, critical: 2 };

type Local = NonNullable<PracticeReaders["local"]>;
type Saved = Parameters<Local["read"]>[0];

/** Puts the model's facts next to what the form says. The more serious level wins, and every contradiction is named. */
export function review({ id, revision, report: r }: Saved, found: Facts, model: string, seconds: number): Awaited<ReturnType<Local["read"]>> {
  const doubts: string[] = [], people = found.people || null; // nobody is written as 0 or as nothing
  const named = found.place?.trim() && !/^(null|none|unknown|n\/a|not (given|stated))$/i.test(found.place.trim()) ? found.place.trim() : null;
  const place = r.landmark ?? named ?? (r.point ? "Pinned on the map" : null);
  if (r.people !== null && people !== null && r.people !== people) doubts.push("The form says " + r.people + " people, the message says " + people + ".");
  if (found.about === "rescue" && r.people === null && people === null) doubts.push("The number of people is not given.");
  if (found.about === "rescue" && !place) doubts.push(askPlace);
  if (found.about !== "rescue" && (r.priority === "critical" || r.people)) doubts.push("The message may not be a call for rescue.");
  if (rank[found.priority] > rank[r.priority]) doubts.push("The message sounds more serious than the form.");
  return {
    exercise: true, incident: id, revision, by: "local", model, seconds, channel: r.channel, original: r.details, hazard: r.hazard,
    about: found.about, language: found.language, english: found.english, people: r.people ?? people,
    priority: rank[found.priority] > rank[r.priority] ? found.priority : r.priority,
    depth: r.hazard === "flood" ? r.depth ?? "unknown" : "unknown", place, doubts,
  };
}

export type TextModel = Local & { share: boolean };
/** Null without an address. A model outside this computer needs HTTPS, its key and a clear yes to sharing practice text. */
export function textModel(env: NodeJS.ProcessEnv, get: typeof fetch = fetch): TextModel | null {
  const address = env.PEHARA_MODEL_URL?.trim();
  if (!address) return null;
  const url = new URL(address), device = ["127.0.0.1", "localhost"].includes(url.hostname), key = env.PEHARA_MODEL_KEY?.trim();
  if (url.username || url.password || url.search || url.hash || !(url.protocol === "https:" || (device && url.protocol === "http:")))
    throw Error("PEHARA_MODEL_URL needs a plain HTTPS address, or http://127.0.0.1 for a model on this computer.");
  if (!device && !key) throw Error("Add PEHARA_MODEL_KEY for the model at " + url.hostname + ".");
  const base = url.origin + url.pathname.replace(/\/(v1\/?)?$/, ""), model = z.string().trim().min(1).max(100).parse(env.PEHARA_MODEL?.trim() || "Gemma 4 26B");
  const headers = { "content-type": "application/json", ...(key ? { authorization: "Bearer " + key } : {}) };
  let asked = 0, last: Promise<boolean> = Promise.resolve(false);
  return {
    location: device ? "device" : "hosted", model, share: env.PEHARA_MODEL_SHARE?.trim().toLowerCase() === "yes",
    /** Whether the model answers. Asked at most every ten seconds. */
    ready() {
      if (Date.now() - asked > 10_000) {
        asked = Date.now();
        last = get(base + "/v1/models", { headers, redirect: "error", signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
      }
      return last;
    },
    async read(saved, signal) {
      const began = performance.now();
      const reply = await get(base + "/v1/chat/completions", { method: "POST", headers, signal, redirect: "error", body: JSON.stringify({
        model, temperature: 0, max_tokens: 400, stream: false, chat_template_kwargs: { enable_thinking: false },
        response_format: { type: "json_schema", json_schema: { name: "facts", strict: true, schema } },
        messages: [{ role: "system", content: system }, { role: "user", content: "Message:\n" + saved.report.details }],
      }) });
      if (!reply.ok) throw Error("The text model answered " + reply.status);
      const { content } = answer.parse(await reply.json()).choices[0].message;
      const found = facts.parse(JSON.parse(content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1)));
      return review(saved, found, model, Math.round(performance.now() - began) / 1000);
    },
  };
}

const names = ["PEHARA_MODEL_URL", "PEHARA_MODEL", "PEHARA_MODEL_KEY", "PEHARA_MODEL_SHARE"];
/** The model named in the settings file right now. Kaggle gives a new address at every start, and a running desk takes it
 *  over by itself. What was set outside the file stays as it is. */
export function followModel(env: NodeJS.ProcessEnv, file = ".env", every = 3000): () => TextModel | null {
  const saved = (): NodeJS.ProcessEnv => {
    let found: NodeJS.Dict<string> = {};
    try { found = parseEnv(readFileSync(file, "utf8")); } catch { /* No file means no settings. */ }
    return Object.fromEntries(names.map((n) => [n, found[n] ?? found[n.replace("PEHARA_", "KAVACH_")]])); // the second is the old name
  };
  const first = saved(), outside = Object.fromEntries(names.filter((n) => env[n] !== undefined && env[n] !== first[n]).map((n) => [n, env[n]]));
  let looked = -Infinity, used = "", model: TextModel | null = null;
  return () => {
    if (performance.now() - looked < every) return model;
    looked = performance.now();
    const now = { ...saved(), ...outside }, key = JSON.stringify(now);
    if (key === used) return model;
    const before = used;
    used = key;
    try {
      model = textModel(now);
      if (before) console.log(model ? "The settings of " + model.model + " changed and are used from now on." : "No text model is set any more.");
    } catch (error) {
      model = null;
      console.warn("Reports wait for an officer, no model reads them. " + (error as Error).message);
    }
    return model;
  };
}
