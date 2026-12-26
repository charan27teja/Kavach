import express from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { practiceReport } from "./practice-report.ts";
import type { reportQueue } from "./report-queue.ts";
import { reportInput } from "./shared/contracts.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
// @ts-expect-error Shared browser directory.
import { cityOf } from "../public/command-cities.js";

// Legacy officer-written exercise reports keep their client receipt.
const delivery = z.strictObject({
  ...reportInput.shape,
  simulated: z.literal(true),
  channel: z.enum(["phone", "sms", "telegram"]),
  deliveryId: z.string().trim().min(1).max(160).optional(),
  call: z.strictObject({ interrupted: z.boolean(), seconds: z.int().nonnegative().max(86400) }).optional(),
  region: reportInput.shape.region.refine(id => !!cityOf(id)),
});
const retry = z.strictObject({ revision: z.int().positive() });

// These are synthetic fixture identities, never provider authentication.
// Only an authorized practice officer can submit an envelope.
const envelope = z.strictObject({
  simulated:z.literal(true),
  deliveryId:z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/),
  region:delivery.shape.region, hazard:z.enum(["flood","earthquake","cyclone","landslide"]),
  priority:reportInput.shape.priority, people:reportInput.shape.people,
  source:z.discriminatedUnion("channel",[
    z.strictObject({channel:z.literal("sms"),sender:z.literal("exercise-handset"),text:reportInput.shape.details}),
    z.strictObject({channel:z.literal("telegram"),sender:z.literal("exercise-chat"),text:reportInput.shape.details}),
    z.strictObject({channel:z.literal("phone"),sender:z.literal("exercise-caller"),transcript:reportInput.shape.details,
      call:delivery.shape.call.unwrap()}),
  ]),
});
function normalize(input:unknown) {
  const {source,...common}=envelope.parse(input);
  // UUIDv8 from the immutable delivery key. Text edits must conflict on the
  // same receipt, even across process restarts and officer shift changes.
  const hex=createHash("sha256").update(JSON.stringify(["practice",source.channel,common.deliveryId])).digest("hex");
  const clientReportId=[hex.slice(0,8),hex.slice(8,12),"8"+hex.slice(13,16),"a"+hex.slice(17,20),hex.slice(20,32)].join("-");
  return {...common,clientReportId,channel:source.channel,sender:source.sender,
    ...(source.channel==="phone"?{details:source.transcript,call:source.call}:{details:source.text})};
}

/** Mounted behind the existing command router's officer and desk checks. */
export function practiceIntake(store: SqliteIncidents, queue: ReturnType<typeof reportQueue>) {
  const router = express.Router();
  router.get("/", async (_req, res) => {
    res.json({ reader: await queue.reader(), readings: queue.readings(), exercise: true, providers: { sms: "simulated", telegram: "simulated", phone: "simulated" }, manual: queue.manual() });
  });
  function receive(req:express.Request,res:express.Response,input:z.infer<typeof delivery> & {sender?:string}) {
    const { simulated, channel, deliveryId, call, sender, ...fields } = input;
    if (req.app.locals.regional && !["flood","earthquake","cyclone","landslide"].includes(fields.hazard))
      return res.status(400).json({error:"Select a supported practice hazard."});
    if (call && channel !== "phone") return res.status(400).json({ error: "Call details require a phone delivery." });
    const report = reportInput.parse({ ...fields, channel: channel === "phone" ? "voice" : channel });
    // An officer changing shifts must not create another case for a redelivery.
    const item = practiceReport(report);
    item.simulation = { channel, deliveryId: deliveryId ?? fields.clientReportId, ...(call ? { call } : {}), ...(sender ? { sender } : {}) };
    const result = store.insert("simulated:" + channel, item);
    if (!result.ok) return res.status(409).json({ error: result.error });
    res.status(result.created ? 201 : 200).json({ simulated, channel, duplicate:!result.created, incident: result.incident });
  }
  router.post("/", (req,res)=>receive(req,res,delivery.parse(req.body)));
  router.post("/deliveries", (req,res)=>receive(req,res,normalize(req.body)));
  router.get("/:id", (req, res) => {
    const status = queue.status(req.params.id);
    if (!status) return res.status(404).json({ error: "Incident not found." });
    res.json(status);
  });
  router.post("/:id/retry", (req, res) => {
    const { revision } = retry.parse(req.body);
    if (!queue.retry(req.params.id, revision))
      return res.status(409).json({ error: "Review the current incident and processing state." });
    res.status(202).json(queue.status(req.params.id));
  });
  return router;
}
