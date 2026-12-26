// Finds the calls that are about the same people, whatever the language, the channel or the caller.
// The weights are learned from fictional calls by scripts/matching.ts. An officer confirms every suggestion.
import { readFileSync } from "node:fs";
import { haversineKm } from "../geo.ts";
import type { Known } from "../places.ts";
import { aboutOthers, floorIn, names, peopleIn, spots, things } from "./words.ts";

type Point = { lat: number; lng: number };
export type Call = {
  id: string; at: number; channel: string; text: string; landmark?: string | null; point?: Point | null; accuracy?: number;
  people?: number | null; depth?: string | null; where?: string; vulnerable?: boolean;
  /** The same phone or chat, as an anonymous key. */
  sender?: string | null;
  /** What Gemma read, when it was there. */
  english?: string | null; place?: string | null;
  /** What the call means, as numbers from the small language model on this computer (src/matching/meaning.ts). */
  vector?: ArrayLike<number> | null;
};
export type Finder = { find(words: string, area?: string): Known | null; mention(text: string): Known | null };
export type Facts = { call: Call; things: Set<string>; names: Set<string>; floor: number | null; people: number | null; others: boolean; point: Point | null; area: Known | null };

const wherever: Record<string, string> = { roof: "roof", upstairs: "upstairs", ground: "ground", vehicle: "vehicle", tree: "tree" };
export function factsOf(call: Call, finder: Finder): Facts {
  const said = [call.text, call.landmark, call.english].filter(Boolean).join(" . "), own = things.filter(([, test]) => test.test(said)).map(([name]) => name);
  if (call.where && wherever[call.where]) own.push(wherever[call.where]);
  const area = (call.landmark && finder.find(call.landmark)) || (call.place && finder.find(call.place)) || finder.mention(said) || null, others = aboutOthers(said);
  return { call, things: new Set(own), names: new Set(names([call.text, call.landmark].filter(Boolean).join(" . "))), floor: floorIn(said),
    people: call.people ?? peopleIn(call.text) ?? (call.english ? peopleIn(call.english) : null), others, point: call.point && !others ? call.point : null, area };
}

/** How rare each word is. A call for help always speaks of water, hardly ever of a tailor. */
export type Rarity = { calls: number; seen: Record<string, number> };
export function rarity(all: Facts[], known?: Rarity): (word: string) => number {
  const seen = new Map<string, number>(Object.entries(known?.seen ?? {})), calls = (known?.calls ?? 0) + all.length;
  for (const f of all) for (const w of [...f.things, ...[...f.names].map((n) => "~" + n)]) seen.set(w, (seen.get(w) ?? 0) + 1);
  return (w) => Math.log((calls + 1) / ((seen.get(w) ?? 0) + 0.5));
}

/** What the clues need to know about all calls together: how rare a word is, and how alike two calls usually are. */
export type Sense = { rare: (word: string) => number; alike: (a: Facts, b: Facts) => number };
export function sense(all: Facts[], known?: Rarity): Sense {
  const v = all.map((f) => f.call.vector).filter((x) => !!x), cos = (a: ArrayLike<number>, b: ArrayLike<number>) => { let n = 0; for (let i = 0; i < a.length; i++) n += a[i] * b[i]; return n; };
  let n = 0, sum = 0, squares = 0;
  const step = Math.max(1, Math.floor((v.length * v.length) / 40_000)); // a sample is enough to know what is usual
  for (let k = 0; k < v.length * v.length; k += step) { const i = Math.floor(k / v.length), j = k % v.length; if (i < j) { const c = cos(v[i]!, v[j]!); n++; sum += c; squares += c * c; } }
  const mean = n ? sum / n : 0, spread = n > 20 ? Math.sqrt(Math.max(1e-9, squares / n - mean * mean)) : 0;
  return { rare: rarity(all, known), alike: (a, b) => (spread && a.call.vector && b.call.vector ? Math.max(-2, Math.min(6, (cos(a.call.vector, b.call.vector) - mean) / spread)) : 0) };
}

export const clues = ["base", "samePhone", "metres40", "metres150", "farApart", "noPin", "areaFits", "areaWrong", "sameNumber", "otherNumber", "things", "names", "otherFloor", "sameFloor", "otherSpot", "otherBuilding", "hours", "twoPhonesNoNetwork", "meaning", "strongMeaning"] as const;
type Clue = (typeof clues)[number];
const buildings = new Set("school college hostel temple mosque church dargah hospital clinic pharmacy shop bakery tailor barber garage godown factory petrol bank hotel library hall flats hut anganwadi gym cinema bus auto truck".split(" "));
const kinds = ["child", "old"]; // too common to say much, and often left out
/** The clues for and against two calls being about the same people. */
export function compare(a: Facts, b: Facts, { rare, alike }: Sense): Record<Clue, number> {
  const c = Object.fromEntries(clues.map((k) => [k, 0])) as Record<Clue, number>;
  c.base = 1;
  if (a.call.sender && a.call.sender === b.call.sender) c.samePhone = 1;
  const metres = (p: Point, q: Point) => haversineKm(p, q) * 1000;
  if (a.point && b.point) {
    const d = metres(a.point, b.point);
    c.metres40 = Math.exp(-((d / 45) ** 2)); c.metres150 = Math.exp(-d / 150); c.farApart = d > 350 ? Math.min(2, d / 700) : 0;
  } else {
    c.noPin = 1;
    const spot = (f: Facts): [Point, number] | null => f.point ? [f.point, 60] : f.area ? [f.area, f.area.radius] : null, p = spot(a), q = spot(b);
    if (p && q) { const apart = metres(p[0], q[0]) - p[1] - q[1]; if (apart <= 200) c.areaFits = Math.min(1, 600 / (p[1] + q[1])); else c.areaWrong = Math.min(2, apart / 1000); }
  }
  if (a.people && b.people) {
    const less = Math.min(a.people, b.people), more = Math.max(a.people, b.people);
    if (less === more) c.sameNumber = Math.min(2.5, 0.6 + Math.log2(more) / 3); else c.otherNumber = Math.min(1.5, (more - less) / Math.max(2, less + 1));
  }
  const shared = [...a.things].filter((t) => b.things.has(t) && !kinds.includes(t));
  c.things = Math.min(8, shared.reduce((n, t) => n + rare(t), 0));
  c.names = Math.min(8, [...a.names].filter((n) => b.names.has(n)).reduce((n, w) => n + rare("~" + w), 0));
  if (a.floor && b.floor) if (a.floor === b.floor) c.sameFloor = 1; else c.otherFloor = 1;
  const at = (f: Facts) => spots.filter((s) => f.things.has(s)), [x, y] = [at(a), at(b)];
  if (x.length && y.length && !x.some((s) => y.includes(s))) c.otherSpot = 1;
  const [u, v] = [a, b].map((f) => [...f.things].filter((t) => buildings.has(t)));
  if (u.length && v.length && !u.some((s) => v.includes(s))) c.otherBuilding = 1;
  c.hours = Math.abs(a.call.at - b.call.at) / 3600_000;
  if (a.call.channel === "relay" && b.call.channel === "relay") c.twoPhonesNoNetwork = 1;
  c.meaning = alike(a, b); c.strongMeaning = Math.max(0, c.meaning - 2);
  return c;
}
/** Pins that are kilometres apart need no closer look. The same phone may have moved, so it always gets one. */
function elsewhere(a: Facts, b: Facts): boolean {
  if (a.call.sender && a.call.sender === b.call.sender) return false;
  const p = a.point ?? a.area, q = b.point ?? b.area;
  if (!p || !q) return false;
  const far = 2.5 + ((a.point ? 0 : a.area!.radius) + (b.point ? 0 : b.area!.radius)) / 1000, up = Math.abs(p.lat - q.lat) * 111.2, side = Math.abs(p.lng - q.lng) * 106.2;
  return up > far || side > far || up * up + side * side > far * far;
}
export type Model = { weights: Record<string, number>; join: number; rarity: Rarity; trained: string };
export const scoreOf = (c: Record<string, number>, weights: Record<string, number>) => clues.reduce((n, k) => n + c[k] * (weights[k] ?? 0), 0);

export type Family = { calls: string[]; /** How sure the weakest member is, 0 to 1. */ sure: number };
/**
 * Joins calls into families. Two groups come together when all their calls fit on average, so one loud clue cannot chain
 * strangers together. `yes` and `no` are what an officer has decided. Those always hold.
 */
export function families(facts: Facts[], model: Model, decided: { yes?: [string, string][]; no?: [string, string][] } = {}): Family[] {
  const what = sense(facts, model.rarity), n = facts.length, at = new Map(facts.map((f, i) => [f.call.id, i])), S = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) S[i * n + j] = S[j * n + i] = elsewhere(facts[i], facts[j]) ? -12 : scoreOf(compare(facts[i], facts[j], what), model.weights);
  const put = (list: [string, string][] | undefined, v: number) => { for (const [p, q] of list ?? []) { const i = at.get(p), j = at.get(q); if (i !== undefined && j !== undefined) S[i * n + j] = S[j * n + i] = v; } };
  put(decided.no, -1e6); put(decided.yes, 1e6);
  const groups: number[][] = facts.map((_, i) => [i]), sum = S.slice(), alive = new Set(groups.keys()), mean = (i: number, j: number) => sum[i * n + j] / (groups[i].length * groups[j].length);
  // Every group remembers its best partner, so a join only touches the groups that it concerns.
  const partner = new Int32Array(n).fill(-1), value = new Float64Array(n).fill(-Infinity);
  const seek = (i: number) => { partner[i] = -1; value[i] = model.join; for (const j of alive) if (j !== i) { const v = mean(i, j); if (v > value[i]) { value[i] = v; partner[i] = j; } } };
  for (const i of alive) seek(i);
  for (;;) {
    let i = -1;
    for (const k of alive) if (partner[k] >= 0 && (i < 0 || value[k] > value[i])) i = k;
    if (i < 0) break;
    const j = partner[i];
    for (const k of alive) if (k !== i && k !== j) sum[i * n + k] = sum[k * n + i] = sum[i * n + k] + sum[j * n + k];
    groups[i].push(...groups[j]); alive.delete(j);
    seek(i);
    for (const k of alive) if (k !== i) { if (partner[k] === i || partner[k] === j) seek(k); else { const v = mean(k, i); if (v > value[k]) { value[k] = v; partner[k] = i; } } }
  }
  return [...alive].map((g) => {
    const m = groups[g], fit = m.map((i) => m.filter((j) => j !== i).reduce((s, j) => s + S[i * n + j], 0) / (m.length - 1));
    return { calls: m.map((i) => facts[i].call.id), sure: m.length < 2 ? 1 : 1 / (1 + Math.exp(-Math.min(...fit))) };
  });
}
/** Why two calls look alike and what speaks against it, in the words of the desk. The strongest comes first. */
export function reasons(a: Facts, b: Facts, model: Model, what: Sense): { good: string[]; bad: string[] } {
  const { rare } = what, c = compare(a, b, what), good: [number, string][] = [], bad: [number, string][] = [], w = (k: Clue) => c[k] * (model.weights[k] ?? 0);
  if (c.samePhone) good.push([w("samePhone"), "Same phone"]);
  if (a.point && b.point) { const d = Math.round(haversineKm(a.point, b.point) * 1000); (d < 200 ? good : bad).push([Math.abs(w("metres40") + w("metres150") + w("farApart")), d < 1000 ? d + " m apart" : (d / 1000).toFixed(1) + " km apart"]); }
  else if (c.areaFits && a.area && b.area) good.push([w("areaFits"), a.area.name === b.area.name ? "Both in " + a.area.name : a.area.name + " and " + b.area.name]);
  else if (c.areaWrong) bad.push([Math.abs(w("areaWrong")), "Different areas"]);
  if (c.sameNumber) good.push([w("sameNumber"), "Both say " + a.people + (a.people === 1 ? " person" : " people")]);
  if (c.otherNumber) bad.push([Math.abs(w("otherNumber")), a.people + " and " + b.people + " people"]);
  const label: Record<string, string> = { immobile: "somebody who cannot walk", child: "children", old: "an old person", pregnant: "a pregnant woman", breath: "trouble breathing", diabetes: "diabetes", flats: "flats", busstop: "a bus stop", upstairs: "an upper floor", ground: "the ground floor" };
  const both = [...a.things].filter((t) => b.things.has(t)).sort((p, q) => rare(q) - rare(p)).slice(0, 3).map((t) => label[t] ?? t);
  if (both.length) good.push([w("things") + 0.01, "Both mention " + both.join(", ")]);
  if (c.meaning > 1.5) good.push([w("meaning") + w("strongMeaning"), "They describe the same thing"]);
  if (c.sameFloor) good.push([w("sameFloor"), "Same floor"]);
  if (c.otherFloor) bad.push([Math.abs(w("otherFloor")), "Different floors"]);
  if (c.otherSpot) bad.push([Math.abs(w("otherSpot")), [a, b].map((f) => spots.find((s) => f.things.has(s))).join(" and ")]);
  if (c.otherBuilding) bad.push([Math.abs(w("otherBuilding")), "Different buildings"]);
  const order = (l: [number, string][]) => l.sort((p, q) => q[0] - p[0]).map(([, s]) => s);
  return { good: order(good), bad: order(bad) };
}
let model: Model | undefined;
export const trained = (): Model => (model ??= JSON.parse(readFileSync(new URL("../../data/matching/model.json", import.meta.url), "utf8")) as Model);
