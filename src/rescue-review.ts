import { createHash } from "node:crypto";
import type { Response, Router } from "express";
import { z } from "zod";
import type { Incident } from "./shared/contracts.ts";
import { suggestion } from "./shared/intelligence.ts";
import { unavailable, type SqliteIncidents } from "./shared/sqlite-incidents.ts";
import { crewsOf } from "./shared/crews.ts";
import { haversineKm } from "./geo.ts";
// @ts-expect-error Shared browser rules.
import { pickCrews } from "../public/crew-plan.js";
import type { State } from "./operations.ts";

const assessment = z.strictObject({
  revision: z.int().positive(), mobility: z.boolean(), rising: z.boolean(), blocked: z.boolean(),
});
const proof = { revision: z.int().positive(), reviewId: z.uuid() };
const reject = z.strictObject({ ...proof, unit: z.string().min(1).max(100) });
const ranks = { critical: 3, urgent: 2, standard: 1 };
const supported = new Set(["flood","earthquake","cyclone","landslide"]);
const stale = "The report or crew options changed. Review the current choices before approving.";
type Unit = State["units"][number];

// A deterministic UUIDv8 identifies the decision inputs, not the time the page
// happened to refresh. Another minute of waiting must not invalidate a review.
function reviewId(inputs: unknown) {
  const hex = createHash("sha256").update(JSON.stringify(inputs)).digest("hex");
  return [hex.slice(0,8),hex.slice(8,12),"8"+hex.slice(13,16),"8"+hex.slice(17,20),hex.slice(20,32)].join("-");
}

export function rescueReview(store: SqliteIncidents, city: string, state: () => State) {
  const db = store.db;
  store.transact(() => db.exec(`CREATE TABLE IF NOT EXISTS practice_reviews(
    seq INTEGER PRIMARY KEY, incident TEXT REFERENCES incidents(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL, actor TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS review_lookup ON practice_reviews(incident,revision);
    DROP TRIGGER IF EXISTS sync_reviews;
    CREATE TRIGGER sync_reviews AFTER INSERT ON practice_reviews
      WHEN NEW.kind IN ('assessment','reject') BEGIN
      INSERT INTO coordination_events(topic,audience,region)
      SELECT 'reports','city',json_extract(snapshot,'$.report.region') FROM incidents WHERE id=NEW.incident;
      END;`));
  const history = db.prepare("SELECT seq,kind,body FROM practice_reviews WHERE incident=? ORDER BY seq DESC");
  const save = db.prepare("INSERT INTO practice_reviews(incident,revision,actor,at,kind,body) VALUES(?,?,?,?,?,?)");
  const witness = db.prepare("SELECT 1 FROM witnesses WHERE witness=?");
  function roster() {
    const busy = new Set(db.prepare("SELECT unit FROM reservations UNION SELECT unit FROM practice_loans").all().map(r => r.unit));
    return state().units.filter(u => u.city === city && !busy.has(u.id) && !u.demo &&
      !u.paused && !u.stops.length && !u.aboard.length);
  }

  function recommend(i: Incident, units: Unit[], now: number) {
    const r = i.report;
    // A reminder, late pin or witness link increments the incident revision.
    // It cannot clear a confirmed access block or reinstate a rejected unit.
    const rows = history.all(i.id);
    const last = rows.find(row => row.kind === "assessment");
    const flags = last ? assessment.parse(JSON.parse(String(last.body))) : null;
    const rejected = new Set(rows.filter(row => row.kind === "reject").map(row => JSON.parse(String(row.body)).unit as string));
    const pin = r.point ?? i.resident?.addedPoint;
    const blocked = i.accessBlocked || !!flags?.blocked;
    const equipment = r.hazard === "flood" ? "boat" : "ground";
    const needs = equipment === "boat" ? "rescue boat" : "ground crew";
    const hold = i.status !== "acknowledged" ? "Acknowledge the original before reviewing crews."
      : blocked ? "Access blocked. Review the route before dispatch."
      : i.outstanding === null ? "Headcount needs confirmation." : null;
    const fits = hold ? [] : units.filter(u => u.region === r.region && u.equipment === equipment &&
      !rejected.has(u.id) && !unavailable(i,u,true))
      .sort((a,b) => a.capacity - b.capacity || a.name.localeCompare(b.name,"en") || a.id.localeCompare(b.id))
      .map(({id,name,capacity,equipment,point}) => ({id,name,capacity,equipment,km:pin ? haversineKm(point,pin) : 0}));
    // One crew that can take everybody comes first. A group too big for any single crew gets the fewest that can.
    const brief = ({km:_,...crew}: typeof fits[number]) => crew;
    const eligible = fits.filter(u => i.outstanding === null || u.capacity >= i.outstanding).map(brief);
    const team = fits.map(brief);
    const together: string[] = eligible.length || !pin || !fits.length ? [] : pickCrews(fits,i.outstanding).map((u: {id:string}) => u.id);
    // With no reported pin, only the control room can supply a manually verified
    // location. Never propose a dispatch to an estimated area or landmark.
    const choices = pin ? eligible : [];
    const first = choices[0];
    const reason = hold ?? (!pin ? "Confirm a location with the resident first."
      : together.length ? "This group needs "+together.length+" crews together."
      : !first ? "No eligible "+needs+" for this group. Review support options." : null);
    const score = { danger: ranks[r.priority], people: i.outstanding ?? 0, mobility: Number(!!flags?.mobility),
      rising: Number(!!flags?.rising), waiting: Math.max(0,Math.floor((now - Date.parse(i.receivedAt))/60000)) };
    const id = reviewId([i.id,i.revision,rows[0]?.seq ?? 0,eligible,blocked,pin,...(eligible.length ? [] : [team])]);
    const evidence = [
      r.priority+" priority · "+(i.outstanding ?? "Unknown")+" waiting · "+r.hazard,
      pin ? (r.point ? "Reported pin" : "Resident added pin")+" · Verify location and access" : "No confirmed pin",
      ...(flags?.mobility ? ["Officer confirmed mobility assistance needed"] : []),
      ...(flags?.rising ? ["Officer confirmed worsening conditions"] : []),
      ...(blocked ? ["Access blocked"] : []),
      ...(together.length ? [together.length+" crews · "+team.reduce((n,u) => n+(together.includes(u.id) ? u.capacity : 0),0)+" places · "+r.region] : []),
      ...(first ? [needs+" · "+first.capacity+" places · "+r.region] : []),
    ];
    // T06's strict wire score has four keys. Mobility is both explicit local
    // ranking evidence and part of the explanation, without extending that schema.
    const advice = hold ? null : suggestion.parse({
      exercise:true, id, revision:i.revision, desk:r.region, incidents:[i.id],
      action:first || together.length ? "send" : pin ? "request-help" : "ask-location", unit:first?.id ?? together[0] ?? null,
      score:{danger:score.danger,people:score.people,rising:score.rising,waiting:score.waiting},
      reason:reason ?? "Smallest available "+needs+" with enough capacity", evidence, answer:null,
    });
    return { id:i.id, revision:i.revision, reviewId:id, status:i.status, priority:r.priority, people:i.outstanding,
      hazard:r.hazard, region:r.region, receivedAt:i.receivedAt, flags, score, choices, team, together, reason, suggestion:advice,
      rejected:[...rejected], ...(pin ? {} : { manualChoices:eligible }) };
  }

  function list(region?: string, items = store.list().map(entry => entry.incident)) {
    const linked = new Set(store.links().map(l => l.witness));
    const units = roster(), now = Date.now();
    return items.filter(i => (!region || i.report.region === region) && !linked.has(i.id) &&
      !i.resident?.withdrawnAt && !i.unitId && (i.status === "delivered" || i.status === "acknowledged") &&
      supported.has(i.report.hazard))
      .map(i => ({...recommend(i,units,now),details:i.report.details,landmark:i.report.landmark,
        simulation:i.simulation,pin:i.report.point ?? i.resident?.addedPoint}))
      .sort((a,b) => b.score.danger-a.score.danger || b.score.people-a.score.people ||
        b.score.mobility-a.score.mobility || b.score.rising-a.score.rising ||
        Date.parse(a.receivedAt)-Date.parse(b.receivedAt) || a.id.localeCompare(b.id));
  }
  function summaries(region?: string, items?: Incident[]) {
    return list(region,items).map(({details,landmark,simulation,pin,...summary}) => summary);
  }

  // The original commit path owns BEGIN IMMEDIATE. Validate the precise choice
  // against the current roster here, then log only after the reservation succeeds.
  store.checkDispatch = (item,next,review) => {
    if (!supported.has(item.report.hazard)) return review ? {error:stale} : {};
    const current = recommend(item,roster(),Date.now()), before = crewsOf(item), added = crewsOf(next).filter(id => !before.includes(id));
    // More crews for a report that was approved before. A crew the officer rejected stays rejected.
    if (item.status !== "acknowledged") return added.some(id => current.rejected.includes(id)) ? {error:stale} : {};
    const several = !!next.runs, choices = several ? current.team : current.manualChoices ?? current.choices;
    const selected = added.every(id => choices.some(u => u.id === id)) && choices.find(u => u.id === next.unitId);
    if (!selected || !next.verifiedPoint || !current.suggestion || (review && review.id !== current.reviewId))
      return {error:stale};
    const pin = item.report.point ?? item.resident?.addedPoint;
    const same = pin?.lat === next.verifiedPoint.lat && pin?.lng === next.verifiedPoint.lng;
    const planned = current.together.length ? current.together : [current.suggestion.unit];
    const answer = same && planned.length === added.length && added.every(id => planned.includes(id)) ? "approved" : "changed";
    const actor = next.events.at(-1)!.decisionBy;
    if (!actor) return {error:"An officer decision is required."};
    const body = { suggestion:{...current.suggestion,answer}, unit:selected.id, ...(several ? {units:added} : {}), mobility:current.score.mobility,
      verifiedPoint:next.verifiedPoint, accessConfirmed:review?.accessConfirmed ?? null, manual:!review };
    return { record:() => save.run(item.id,item.revision,actor,Date.now(),answer,JSON.stringify(body)) };
  };

  function mount(router: Router, regionFor: (res:Response) => string | undefined | null) {
    for (const kind of ["assessment","reject"]) {
      router.post("/reports/:id/"+kind, (req,res) => {
        const region = regionFor(res);
        if (region === null) return res.status(403).json({error:"Use the city officer desk."});
        const input = kind === "assessment"
          ? assessment.extend({reviewId:z.uuid().optional()}).parse(req.body) : reject.parse(req.body);
        const written = store.transact(() => {
          const item = store.get(String(req.params.id))?.incident;
          if (!item || (region && item.report.region !== region) || !supported.has(item.report.hazard) ||
              item.unitId || item.resident?.withdrawnAt || witness.get(item.id) ||
              item.revision !== input.revision || item.status !== "acknowledged") return false;
          const current = recommend(item,roster(),Date.now());
          if (input.reviewId && input.reviewId !== current.reviewId) return false;
          let body;
          if ("unit" in input) {
            if (!(current.together.length ? current.team : current.choices).some(u => u.id === input.unit)) return false;
            body = {unit:input.unit, suggestion:{...current.suggestion,answer:"rejected"}, mobility:current.score.mobility};
          } else {
            const {reviewId:_,...flags} = input;
            body = flags;
          }
          save.run(item.id,item.revision,res.locals.staff.auditId,Date.now(),kind,JSON.stringify(body));
          return true;
        });
        if (!written) return res.status(409).json({error:stale});
        res.json({exercise:true,saved:true});
      });
    }
  }
  return {list,summaries,mount};
}
