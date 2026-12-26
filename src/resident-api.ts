import express from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { point, reportInput, type Incident } from "./shared/contracts.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
// @ts-expect-error Shared browser directory.
import { cityOf } from "../public/command-cities.js";

function residentView(item: Incident) {
  return { ...item, events: item.events.map(({ decisionBy, ...event }) => event) };
}
const submission = z.strictObject({
  report: reportInput.safeExtend({
    region: reportInput.shape.region.refine(id => !!cityOf(id)),
    hazard: z.enum(["flood", "earthquake", "cyclone", "landslide", "other"]),
    channel: z.enum(["app", "voice"]),
  }),
  grade: z.int().min(0).max(4),
  spoken: z.literal(true).optional(),
  approx: z.literal(true).optional(),
  phone: z.string().trim().max(24).regex(/^[+0-9 ()-]+$/).optional(),
  audio: z.strictObject({
    mime: z.enum(["audio/webm", "audio/ogg", "audio/mp4"]),
    data: z.base64().min(4).max(2796204),
  }).optional(),
});
const change = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("locate"), point }),
  z.strictObject({ action: z.literal("remind") }),
  z.strictObject({ action: z.literal("withdraw") }),
]);

/** Resident-only additions to the same isolated exercise queue. */
export function residentApi(store: SqliteIncidents, desk: string) {
  const router = express.Router();
  router.post("/reports", (req, res) => {
    const parsed = submission.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Check the report fields and recording." });
    const { report, grade, phone, audio, spoken, approx } = parsed.data;
    // A voice report is a recording or a conversation, never both.
    if (report.channel === "voice" ? !audio === !spoken : !!audio || !!spoken) return res.status(400).json({ error: "Check your recording." });
    const attachment = audio && { mime: audio.mime, clip: Buffer.from(audio.data, "base64") };
    if (attachment && attachment.clip.length > 2097152) return res.status(413).json({ error: "Record a shorter message." });
    const at = new Date().toISOString();
    const item: Incident = {
      id: randomUUID(), exercise: true, report, receivedAt: at, revision: 1, status: "delivered",
      verifiedPoint: null, unitId: null, lastPosition: null, rescued: 0, outstanding: report.people, accessBlocked: false,
      resident: { grade, phone, recording: !!audio, ...(spoken ? { spoken } : {}), ...(approx ? { approx } : {}) },
      events: [{ at, action: "submit", unitId: null, actor: "resident", status: "delivered", revision: 1, rescued: 0, accessBlocked: false }],
    };
    const result = store.insert(res.locals.owner, item, attachment);
    if (!result.ok) return res.status(409).json({ error: result.error });
    res.status(result.created ? 201 : 200).json(residentView(result.incident));
  });
  router.get("/:id/audio", (req, res) => {
    const entry = store.get(req.params.id), staff = res.locals.staff;
    if (!entry || (entry.owner !== res.locals.owner && !(staff?.role === "admin" && staff.city === desk)))
      return res.sendStatus(404);
    const row = store.db.prepare("SELECT mime,clip FROM resident_audio WHERE incident=?").get(req.params.id);
    if (!row) return res.sendStatus(404);
    res.type(String(row.mime)).send(Buffer.from(row.clip as Uint8Array));
  });
  router.post("/:id/changes", (req, res) => {
    const entry = store.get(req.params.id);
    if (!entry || entry.owner !== res.locals.owner || !entry.incident.resident) return res.sendStatus(404);
    const item = entry.incident, record = entry.incident.resident;
    const result = change.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "Check the requested change." });
    if (record.withdrawnAt || item.status === "rescued") return res.status(409).json({ error: "This report is closed." });
    const update = result.data, at = new Date().toISOString();
    if (update.action === "remind") {
      if (record.remindedAt && Date.now() - Date.parse(record.remindedAt) < 300000)
        return res.status(409).json({ error: "Already reminded. Please wait five minutes." });
      record.remindedAt = at;
    } else {
      if (item.unitId) return res.status(409).json({ error: "A crew is already assigned." });
      if (update.action === "locate") {
        if (item.report.point || record.addedPoint) return res.status(409).json({ error: "A pin is already attached." });
        record.addedPoint = update.point;
      } else record.withdrawnAt = at;
    }
    const revision = item.revision++;
    item.events.push({ ...item.events.at(-1)!, actor: "resident", action: update.action, decisionBy: undefined, at, revision: item.revision });
    const written = store.commit(revision, item, update.action);
    if (!written.ok) return res.status(409).json({ error: written.error });
    res.json(residentView(written.incident));
  });
  return router;
}
