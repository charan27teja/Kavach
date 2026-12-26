import express from "express";
import { z } from "zod";
import { practiceReport } from "./practice-report.ts";
import type { reportQueue } from "./report-queue.ts";
import { reportInput } from "./shared/contracts.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
// @ts-expect-error Shared browser directory.
import { cityOf } from "../public/command-cities.js";

// Simulated deliveries only. S06 will authenticate providers before mapping their IDs to stable receipts.
const delivery = z.strictObject({
  ...reportInput.shape,
  simulated: z.literal(true),
  channel: z.enum(["phone", "sms", "telegram"]),
  deliveryId: z.string().trim().min(1).max(160).optional(),
  call: z.strictObject({ interrupted: z.boolean(), seconds: z.int().nonnegative().max(86400) }).optional(),
  region: reportInput.shape.region.refine(id => !!cityOf(id)),
});
const retry = z.strictObject({ revision: z.int().positive() });

/** Mounted behind the existing command router's officer and desk checks. */
export function practiceIntake(store: SqliteIncidents, queue: ReturnType<typeof reportQueue>) {
  const router = express.Router();
  router.get("/", async (_req, res) => {
    res.json({ reader: await queue.reader(), readings: queue.readings(), exercise: true, providers: { sms: "simulated", telegram: "simulated", phone: "simulated" }, manual: queue.manual() });
  });
  router.post("/", (req, res) => {
    const { simulated, channel, deliveryId, call, ...fields } = delivery.parse(req.body);
    if (call && channel !== "phone") return res.status(400).json({ error: "Call details require a phone delivery." });
    const report = reportInput.parse({ ...fields, channel: channel === "phone" ? "voice" : channel });
    // An officer changing shifts must not create another case for a redelivery.
    const item = practiceReport(report);
    item.simulation = { channel, deliveryId: deliveryId ?? fields.clientReportId, ...(call ? { call } : {}) };
    const result = store.insert("simulated:" + channel, item);
    if (!result.ok) return res.status(409).json({ error: result.error });
    res.status(result.created ? 201 : 200).json({ simulated, channel, incident: result.incident });
  });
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
