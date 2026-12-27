import { z } from "zod";
import type { PracticeReaders } from "../report-queue.ts";
import { readForReview } from "./report-reader.ts";
import { createLiveGateway } from "./gateway.ts";
import { textModel, type TextModel } from "./text-model.ts";

const response = z.object({ choices:z.array(z.object({
  message:z.object({content:z.string().min(1).max(16000)}),
})).min(1) });

/** Only a local chat endpoint can be used without an incident-specific sharing decision. */
function localReader(address: string, model: string): NonNullable<PracticeReaders["local"]> {
  const url = new URL(address);
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port ||
      url.username || url.password || url.search || url.hash || url.pathname !== "/v1/chat/completions")
    throw Error("Choose a loopback chat endpoint at http://127.0.0.1:PORT/v1/chat/completions.");
  return {
    location:"device",
    async read(saved, signal) {
      let complex = false;
      const reading = await readForReview(saved, {
        async generateJson(req) {
          const schema = z.toJSONSchema(req.schema);
          const reply = await fetch(url, {
            method:"POST", signal, redirect:"error", headers:{"content-type":"application/json"},
            body:JSON.stringify({ model, stream:false, temperature:0, max_tokens:1200,
              response_format:{type:"json_object"},
              messages:[
                {role:"system",content:req.system + ' Return {"complex":true} for ambiguous or contradictory evidence. Otherwise match this JSON schema ' + JSON.stringify(schema)},
                {role:"user",content:saved.report.details},
              ] }),
          });
          if (!reply.ok) throw Error("Text reader unavailable");
          const message = response.parse(await reply.json()).choices[0].message;
          const fields = JSON.parse(message.content);
          if (z.strictObject({complex:z.literal(true)}).safeParse(fields).success) {
            complex = true;
            throw Error("Complex report");
          }
          return req.schema.parse(fields);
        },
      });
      if (complex) return "complex";
      if (reading.by === "rules") throw Error("Invalid local response");
      return { ...reading, by:"local", model };
    },
  };
}

const approval = z.strictObject({incident:z.uuid(), revision:z.int().positive(), audio:z.boolean()});
/** `follow` names the model of the moment. Without it the one in `env` stays for good. */
export function practiceReaders(env: NodeJS.ProcessEnv, follow?: () => TextModel | null): PracticeReaders {
  const readers: PracticeReaders = {};
  const first = follow ? null : textModel(env), model = follow ?? (() => first);
  // Exercise reports are fictional, but sending even those to a rented GPU takes one written yes for the whole rehearsal.
  const text = (audio: boolean) => !!model()?.share && !audio;
  const device = !first && env.PEHARA_LOCAL_CHAT_URL ? localReader(env.PEHARA_LOCAL_CHAT_URL,
    z.string().trim().min(1).max(100).parse(env.PEHARA_LOCAL_MODEL)) : undefined;
  if (follow) Object.defineProperty(readers, "local", { configurable: true, enumerable: true, get: () => model() ?? device });
  else if (first ?? device) readers.local = first ?? device;
  if (follow || first) readers.canShare = (_id, _revision, audio, provider) => provider === "local" && text(audio);
  // A provider key on its own never enables data sharing.
  if (env.PEHARA_GEMINI_APPROVALS) {
    const grants = z.array(approval).parse(JSON.parse(env.PEHARA_GEMINI_APPROVALS));
    if (grants.length) {
      readers.canShare = (id,revision,audio,provider) => provider === "local" ? text(audio) :
        grants.some(g => g.incident === id && g.revision === revision && g.audio === audio);
      readers.gemini = createLiveGateway();
    }
  }
  return readers;
}
