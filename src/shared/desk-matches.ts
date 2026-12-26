import { haversineKm } from "../geo.ts";
import type { Incident } from "./contracts.ts";
import type { SqliteIncidents } from "./sqlite-incidents.ts";
import { decisionActor } from "./sqlite-incidents.ts";

const normalize = (s = "") => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
// Small multilingual exercise vocabulary. Always present evidence for human review.
const clues = new Map([
  ["roof", /roof|terrace|छत|چھت|పైకప్పు|డాబా|chhat|meda meeda/u],
  ["children", /child|kids|बच्च|بچ|పిల్ల|bachche|pillalu/u],
  ["trapped", /trapped|stranded|stuck|फंस|फँस|پھنس|చిక్క|phasa|chikk/u],
  ["water", /water|flood|पानी|پانی|నీరు|వరద|paani|neellu/u],
]);
export function compareReports(a: Incident, b: Incident) {
  const left = a.report, right = b.report;
  if (a.id === b.id || a.unitId || b.unitId || a.status === "rescued" || b.status === "rescued" ||
      left.region !== right.region || left.hazard !== right.hazard) return null;
  const minutes = Math.abs(Date.parse(a.receivedAt) - Date.parse(b.receivedAt)) / 60000;
  if (!(minutes <= 45)) return null;
  const p = a.verifiedPoint ?? left.point, q = b.verifiedPoint ?? right.point;
  const distance = p && q ? Math.round(1000 * haversineKm(p,q)) : null;
  const landmark = normalize(left.landmark);
  const samePlace = !!landmark && landmark === normalize(right.landmark);
  if (distance !== null ? distance > 250 : !samePlace) return null;
  const shared = [...clues].filter(([,re]) => re.test(normalize(left.details)) && re.test(normalize(right.details))).map(([k]) => k);
  const equalCount = left.people !== null && left.people === right.people;
  if (!samePlace && !shared.length && !equalCount) return null;
  const evidence = [Math.round(minutes) + " min apart"];
  const doubts = [];
  if (distance !== null) evidence.push(distance + " m apart");
  else doubts.push("One or both reports lack a pin");
  if (samePlace) evidence.push("Same landmark");
  else if (left.landmark && right.landmark) doubts.push("Different landmarks");
  if (equalCount) evidence.push("Same group size");
  else doubts.push(left.people && right.people ? "Conflicting headcounts" : "Group size unknown");
  if (left.priority !== right.priority) doubts.push("Different urgency");
  if (shared.length) evidence.push("Both mention " + shared.join(", "));
  return { evidence, doubts };
}

export function candidates(items: Incident[], links: ReturnType<SqliteIncidents["links"]>) {
  const witnesses = new Set(links.map(l=>l.witness)), parents = new Set(links.map(l=>l.parent));
  const open = items.filter(i=>!i.unitId && i.status !== "rescued" && !witnesses.has(i.id))
    .sort((a,b)=>a.receivedAt.localeCompare(b.receivedAt));
  const pairs = [];
  for (let j=open.length-1; j>0; j--) for (let i=j-1; i>=0; i--) {
    if (Date.parse(open[j].receivedAt)-Date.parse(open[i].receivedAt)>2700000) break;
    if (parents.has(open[i].id) && parents.has(open[j].id)) continue;
    const [parent,witness] = parents.has(open[j].id) ? [open[j],open[i]] : [open[i],open[j]];
    const match = compareReports(parent,witness);
    if (match) pairs.push({parent:parent.id,witness:witness.id,...match});
    if (pairs.length === 50) return pairs;
  }
  return pairs;
}

// Read the original snapshots, never the primary incident's projected progress.
export function undoLink(store: SqliteIncidents, parent:string, witness:string, revision:number, otherRevision:number) {
  return store.transact(()=>{
    const db = store.db;
    const remove = db.prepare("DELETE FROM witnesses WHERE witness=? AND parent=? AND EXISTS "+
      "(SELECT 1 FROM incidents WHERE id=? AND revision=?) AND EXISTS (SELECT 1 FROM incidents WHERE id=? AND revision=?)");
    if (!remove.run(witness,parent,parent,revision,witness,otherRevision).changes) return false;
    const at = new Date().toISOString();
    for (const id of [parent,witness]) {
      const item = store.get(id)!.incident;
      item.revision++;
      item.events.push({...item.events.at(-1)!,at,actor:"admin",revision:item.revision});
      db.prepare("UPDATE incidents SET revision=?, snapshot=? WHERE id=?").run(item.revision,JSON.stringify(item),id);
      db.prepare("INSERT INTO decisions VALUES (?,?,?,?,?,?)").run(id,item.revision,decisionActor.getStore() ?? "exercise",
        at,"witness separated",JSON.stringify({...item,events:item.events.slice(-1)}));
    }
    return true;
  });
}
