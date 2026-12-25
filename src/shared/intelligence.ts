import { z } from "zod";
import { hazard, region, reportInput } from "./contracts.ts";

const text = z.string().trim().min(1).max(1000);
const timestamp = z.iso.datetime({ offset: true });
const revision = z.int().positive();
const count = z.int().nonnegative();
const unitId = z.string().trim().min(1).max(100);
const distinct = (items: string[]) => new Set(items).size === items.length;
const base = { exercise: z.literal(true), revision };
const incident = z.uuid();

// No coordinates or authority to dispatch in reader output.
export const reading = z.strictObject({
  ...base, incident, by: z.enum(["qwen","gemini","rules"]), seconds: z.number().nonnegative(),
  channel: reportInput.shape.channel, original: text, hazard,
  about: z.enum(["rescue","question","safe","other"]), language: text,
  people: reportInput.shape.people, priority: reportInput.shape.priority,
  depth: reportInput.shape.depth.unwrap(), place: text.nullable(),
  english: text, doubts: z.array(text),
}).refine(r => r.hazard === "flood" || r.depth === "unknown", "Depth only applies to floods")
  .refine(r => r.about !== "rescue" || r.place !== null || r.doubts.length > 0,
    "A missing rescue location requires review");
export type Reading = z.infer<typeof reading>;

export const suggestion = z.strictObject({
  ...base, id: z.uuid(), desk: region, incidents: z.array(incident).min(1).refine(distinct),
  action: z.enum(["send","ask-location","warn","request-help"]), unit: unitId.nullable(),
  score: z.strictObject({ danger: count, people: count, rising: count, waiting: count }),
  reason: text, evidence: z.array(text).min(1),
  answer: z.enum(["approved","changed","rejected"]).nullable(),
}).refine(s => (s.action === "send") === (s.unit !== null), "Only send suggestions require a unit");
export type Suggestion = z.infer<typeof suggestion>;

export const helpRequest = z.strictObject({
  ...base, id: z.uuid(), from: region, to: region, destination: region, neededBy: timestamp,
  need: z.strictObject({ boats: count, teams: count }).refine(n => n.boats + n.teams > 0),
  reason: text, status: z.enum(["draft","asked","approved","en-route","arrived","returned","declined"]),
  units: z.array(unitId).refine(distinct), declineReason: text.nullable(),
}).refine(r => r.from !== r.to, "A desk cannot request help from itself")
  .refine(r => (r.status === "declined") === (r.declineReason !== null), "Give a reason for a decline")
  .refine(r => ["draft","asked","declined"].includes(r.status)
    ? !r.units.length : r.units.length > 0 && r.units.length <= r.need.boats + r.need.teams,
    "Unit assignments conflict with request status or quantity");
export type HelpRequest = z.infer<typeof helpRequest>;

// Each run is a street depth in metres. Null slots preserve missing members.
export const forecast = z.strictObject({
  ...base, region, area: region, issuedAt: timestamp, source: text, model: text,
  mode: z.enum(["replay","simulation","live","cached"]), unit: z.literal("m"),
  gates_m3s: z.number().nonnegative().nullable(), runs: z.array(z.number().nonnegative().nullable()).min(1),
  validRuns: count, chanceWaist: z.number().min(0).max(1).nullable(),
  exposed: count.nullable(), minutesLeft: count.nullable(), minutesNeeded: count.nullable(),
  step: z.enum(["review","watch","get-ready","evacuate","stand-down"]),
}).refine(f => {
  const valid = f.runs.filter(x => x !== null);
  return valid.length === f.validRuns && (valid.length === 0
    ? f.chanceWaist === null && f.step === "review"
    : f.chanceWaist !== null && Math.abs(f.chanceWaist - valid.filter(x => x >= 1).length / valid.length) < 1e-6);
}, "Check member count and probability for depth of at least one metre");
export type Forecast = z.infer<typeof forecast>;

export const contracts = { reading, suggestion, forecast, helpRequest };
export function decisionCheck(current: number, expected: number, allowed: boolean) {
  if (!allowed) return { status: 403, error: "Forbidden" } as const;
  if (current !== expected) return { status: 409, error: "Stale revision", current } as const;
  return { status: 200 } as const;
}
