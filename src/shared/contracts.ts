import { z } from "zod";

export const hazards = [
  "flood", "fire", "earthquake", "tsunami", "cyclone", "landslide",
  "heatwave", "industrial_accident", "other",
] as const;
export const hazard = z.enum(hazards);
export const region = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);
export const point = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export const reportInput = z.strictObject({
  clientReportId: z.uuid(),
  region,
  hazard,
  // "relay" is an SOS from a phone without internet. It came by Bluetooth, by SMS or through other phones (src/sos-desk.ts).
  channel: z.enum(["app", "voice", "sms", "telegram", "social", "field", "relay"]),
  details: z.string().trim().min(1).max(1000),
  priority: z.enum(["standard", "urgent", "critical"]),
  people: z.int().positive().max(1000000).nullable(),
  depth: z.enum(["unknown", "ankle", "knee", "waist", "chest"]).optional(),
  landmark: z.string().trim().min(1).max(160).optional(),
  // Omit coordinates unless the resident has consented.
  point: point.optional(),
}).refine(r => !r.depth || r.hazard === "flood", "Depth is only valid for a flood.");
// Existing manual exercise commands still name a unit and a verified pin. The
// recommendation workflow additionally binds approval to the reviewed choices.
const dispatchReview = z.strictObject({ id: z.uuid(), accessConfirmed: z.literal(true) });
export type DispatchReview = z.infer<typeof dispatchReview>;
export const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("acknowledge") }),
  z.strictObject({ action: z.literal("dispatch"), unitId: z.string().min(1).max(100), verifiedPoint: point, review: dispatchReview.optional(),
    // Further crews for a group that is too big for one. An empty list means that some people will still wait.
    more: z.array(z.string().min(1).max(100)).max(5).optional() }),
  z.strictObject({ action: z.literal("reinforce"), units: z.array(z.string().min(1).max(100)).min(1).max(5) }),
  z.strictObject({ action: z.literal("accept") }),
  z.strictObject({ action: z.literal("progress"), rescued: z.int().nonnegative(),
    accessBlocked: z.boolean(), position: point.optional() }),
]);
export const updateInput = z.strictObject({ revision: z.int().positive(), command });
export const filters = z.strictObject({ region: region.optional(), hazard: hazard.optional() });

export type ReportInput = z.infer<typeof reportInput>;
export type UpdateInput = z.infer<typeof updateInput>;
export type Hazard = ReportInput["hazard"];
export type Point = z.infer<typeof point>;
export type IncidentStatus = "delivered" | "acknowledged" | "assigned" | "accepted" | "in_progress" | "rescued";
export interface IncidentEvent {
  revision: number;
  status: IncidentStatus;
  at: string;
  actor: "resident" | "admin" | "operator";
  action: "submit" | "update" | "locate" | "remind" | "withdraw" | "link" | UpdateInput["command"]["action"];
  unitId: string | null;
  // Random per-login reference, removed from resident and crew responses.
  decisionBy?: string;
  rescued: number;
  accessBlocked: boolean;
}
export interface Incident {
  /** Fictional adapter metadata. The original text is kept in report.details. */
  simulation?: {
    channel: "sms" | "telegram" | "phone"; deliveryId: string;
    sender?: string;
    call?: { interrupted: boolean; seconds: number };
  };
  /** Only when more than one crew is needed. The fields below are then the sum of these. See shared/crews.ts. */
  runs?: { unitId: string; seats: number; status: "assigned" | "accepted" | "in_progress" | "done"; rescued: number;
    accessBlocked: boolean; lastPosition: { point: Point; at: string } | null }[];
  /** Optional practice-only follow-up. The originally submitted report is immutable. */
  resident?: {
    grade: number; phone?: string; recording?: boolean;
    /** Told to the voice line. `approx`: the place was only named, so the pin is near it. */
    spoken?: boolean; approx?: boolean; addedPoint?: Point;
    remindedAt?: string; withdrawnAt?: string;
  };
  /** An offline SOS. It can be written long before it arrives, and pass other phones on its way. */
  sos?: {
    code: string; writtenAt: string; ways: ("bluetooth" | "internet" | "sms")[]; update: number; people: number | null; vulnerable: boolean;
    where: "unknown" | "roof" | "upstairs" | "ground" | "street" | "vehicle" | "tree"; safe: boolean; hops: number; accuracy?: number;
    /** The earlier case of the same phone. Somebody marked its people as safe, but they called again. */
    again?: string;
    /** What the caller wrote about themselves in the app. For the rescuers only: it is never sent to a model. */
    who?: { name: string | null; age: number | null; needs: ("walk" | "medicine" | "pregnant" | "child" | "senses")[]; edition?: number; at?: string };
    /** The voice message that came with it. `take` counts how often the person recorded. */
    voice?: { at: string; way: "bluetooth" | "internet"; take: number };
  };
  /** The public post it came from, so that an officer can check it. */
  post?: { network: string; thread: string; author?: string; url?: string; private?: true; unsure?: true }; // unsure: nobody has said yet what happened
  id: string;
  exercise: true;
  report: ReportInput;
  receivedAt: string;
  revision: number;
  status: IncidentStatus;
  verifiedPoint: Point | null;
  unitId: string | null;
  lastPosition: { point: Point; at: string } | null;
  rescued: number;
  outstanding: number | null;
  accessBlocked: boolean;
  events: IncidentEvent[];
}
export type Queue = { exercise: true; incidents: Incident[] };
export type ApiError = { error: string };
