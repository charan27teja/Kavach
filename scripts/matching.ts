// Trains and tests the matching of calls on fictional ones.
//   node scripts/matching.ts train   learns the weights from data/matching/build and writes data/matching/model.json
//   node scripts/matching.ts exam    scores the saved model on data/matching/exam, which was never used for training
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { loadCity } from "../src/city.ts";
import { type Call, clues, compare, type Facts, factsOf, families, type Model, sense, trained } from "../src/matching/families.ts";
import { compareReports } from "../src/shared/desk-matches.ts";
import { Places } from "../src/places.ts";

type Row = { id: string; family: string; minute: number; channel: string; sender: string; text: string; landmark: string | null; point: { lat: number; lng: number } | null; people: number | null; depth: string | null; english?: string; place?: string };
const at = (name: string) => new URL("../data/matching/" + name, import.meta.url), start = Date.parse("2026-09-27T00:00:00Z"), city = loadCity(), finder = new Places(city);
export function load(set: string) {
  const rows = readFileSync(at(set + "/calls.jsonl"), "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l) as Row);
  const file = process.env.VECTORS ? process.env.VECTORS.replace("SET", set) : at(set + "/vectors.json"), vectors = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, number[]>) : {};
  const calls: Call[] = rows.map((r) => ({ vector: vectors[r.id], id: r.id, at: start + r.minute * 60_000, channel: r.channel, sender: r.sender, text: r.text, landmark: r.landmark, point: r.point, people: r.people, depth: r.depth, english: r.english, place: r.place }));
  const groups = JSON.parse(readFileSync(at(set + "/families.json"), "utf8")) as { family: string; size: number; area: string }[];
  return { rows, calls, facts: calls.map((c) => factsOf(c, finder)), truth: new Map(rows.map((r) => [r.id, r.family])), groups: new Map(groups.map((g) => [g.family, g])) };
}
/** Logistic regression by Newton's method, with a small pull towards zero so that no single clue takes over. */
function learn(X: number[][], y: number[], pull = 2): number[] {
  const d = clues.length, w = new Array<number>(d).fill(0);
  for (let round = 0; round < 30; round++) {
    const g = w.map((v, k) => (k ? -pull * v : 0)), H = Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => (i === j ? (i ? pull : 1e-6) : 0)));
    for (let r = 0; r < X.length; r++) {
      const x = X[r], p = 1 / (1 + Math.exp(-x.reduce((s, v, k) => s + v * w[k], 0))), e = y[r] - p, q = p * (1 - p);
      for (let i = 0; i < d; i++) if (x[i]) { g[i] += e * x[i]; for (let j = 0; j < d; j++) H[i][j] += q * x[i] * x[j]; }
    }
    const M = H.map((row, i) => [...row, g[i]]);
    for (let i = 0; i < d; i++) {
      const p = M.slice(i).reduce((b, _, k) => (Math.abs(M[i + k][i]) > Math.abs(M[b][i]) ? i + k : b), i); [M[i], M[p]] = [M[p], M[i]];
      for (let k = i + 1; k < d; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= d; j++) M[k][j] -= f * M[i][j]; }
    }
    const step = new Array<number>(d).fill(0);
    for (let i = d - 1; i >= 0; i--) step[i] = (M[i][d] - M[i].slice(i + 1, d).reduce((s, v, k) => s + v * step[i + 1 + k], 0)) / M[i][i];
    step.forEach((s, k) => (w[k] += s));
    if (Math.max(...step.map(Math.abs)) < 1e-6) break;
  }
  return w;
}
const seen = (facts: Facts[]) => { const n: Record<string, number> = {}; for (const f of facts) for (const w of [...f.things, ...[...f.names].map((x) => "~" + x)]) n[w] = (n[w] ?? 0) + 1; return { calls: facts.length, seen: Object.fromEntries(Object.entries(n).filter(([, c]) => c >= 4).sort()) }; };
function fit(facts: Facts[], truth: Map<string, string>) {
  const what = sense(facts), X: number[][] = [], y: number[] = [];
  for (let i = 0; i < facts.length; i++) for (let j = i + 1; j < facts.length; j++) { const c = compare(facts[i], facts[j], what); X.push(clues.map((k) => c[k])); y.push(truth.get(facts[i].call.id) === truth.get(facts[j].call.id) ? 1 : 0); }
  const w = learn(X, y);
  return Object.fromEntries(clues.map((k, i) => [k, Number(w[i].toFixed(4))]));
}
/** `hidden` is what matters most: families that disappear inside another one. */
export function judge(groups: string[][], truth: Map<string, string>) {
  let right = 0, said = 0, real = 0, hidden = 0, P = 0, R = 0;
  const size = new Map<string, number>(); for (const f of truth.values()) size.set(f, (size.get(f) ?? 0) + 1);
  for (const n of size.values()) real += (n * (n - 1)) / 2;
  const home = new Map<string, number>(); // where most calls of a family ended up
  for (const [g, ids] of groups.entries()) for (const f of new Set(ids.map((i) => truth.get(i)!))) { const n = ids.filter((i) => truth.get(i) === f).length, b = home.get(f); if (b === undefined || n > groups[b].filter((i) => truth.get(i) === f).length) home.set(f, g); }
  for (const [g, ids] of groups.entries()) {
    const n = new Map<string, number>(); for (const i of ids) n.set(truth.get(i)!, (n.get(truth.get(i)!) ?? 0) + 1);
    for (const [f, k] of n) { right += (k * (k - 1)) / 2; P += (k * k) / ids.length; R += (k * k) / size.get(f)!; }
    said += (ids.length * (ids.length - 1)) / 2;
    hidden += Math.max(0, [...n.keys()].filter((f) => home.get(f) === g).length - 1);
  }
  const N = truth.size, precision = P / N, recall = R / N;
  return { calls: N, families: size.size, found: groups.length, hidden, pairsRight: said ? right / said : 1, pairsFound: real ? right / real : 1, precision, recall, f: (2 * precision * recall) / (precision + recall) };
}
type Score = ReturnType<typeof judge>;
const pc = (n: number) => (100 * n).toFixed(0).padStart(3) + "%";
export const line = (name: string, s: Score) => name.padEnd(34) + String(s.families).padStart(5) + String(s.found).padStart(7) + String(s.hidden).padStart(8) + pc(s.pairsRight).padStart(9) + pc(s.pairsFound).padStart(8) + pc(s.f).padStart(7);
export const header = "".padEnd(34) + " real  found  hidden  joins ok   found  score";
/** What the desk did until now: two reports with exactly the same place text, or the four word groups of desk-matches.ts. */
export function before(set: ReturnType<typeof load>): string[][] {
  const groups = set.calls.map((c) => [c.id]), by = new Map(set.calls.map((c) => [c.id, c]));
  const incident = (c: Call) => ({ id: c.id, receivedAt: new Date(c.at).toISOString(), status: "delivered", unitId: null, verifiedPoint: null, report: { region: "hyderabad", hazard: "flood", point: c.point ?? undefined, landmark: c.landmark ?? undefined, details: c.text, people: c.people ?? null, priority: "urgent" } }) as never;
  for (let i = 0; i < groups.length; i++) for (let j = groups.length - 1; j > i; j--) if (groups[i].some((a) => groups[j].some((b) => compareReports(incident(by.get(a)!), incident(by.get(b)!))))) { groups[i].push(...groups[j]); groups.splice(j, 1); }
  return groups;
}
const run = (set: ReturnType<typeof load>, model: Model, ids?: Set<string>) => families(ids ? set.facts.filter((f) => ids.has(f.call.id)) : set.facts, model).map((f) => f.calls);

if (import.meta.main && process.argv[2] === "train") {
  const set = load("build"), area = (id: string) => set.groups.get(set.truth.get(id)!)!.area, areas = [...new Set([...set.groups.values()].map((g) => g.area))];
  // Checked on areas the weights have not seen, so the choice of the limit does not flatter itself.
  const folds = [0, 1, 2, 3].map((k) => { const out = new Set(areas.filter((_, i) => i % 4 === k)), rest = set.facts.filter((f) => !out.has(area(f.call.id))); return { ids: new Set(set.calls.filter((c) => out.has(area(c.id))).map((c) => c.id)), weights: fit(rest, set.truth), rarity: seen(rest) }; });
  console.log(header);
  // A wrong join can leave somebody behind, a missed one only costs a trip. So the limit has to be safe first.
  const SAFE = 0.88;
  let best = { join: 1, value: -1 };
  for (const join of [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2]) {
    const all = folds.flatMap((f) => run(set, { weights: f.weights, rarity: f.rarity, join, trained: "" }, f.ids)), s = judge(all, set.truth), value = s.hidden || s.pairsRight < SAFE ? -1 : s.pairsFound;
    console.log(line("areas not seen, limit " + join, s));
    if (value > best.value) best = { join, value };
  }
  const model: Model = { trained: set.calls.length + " fictional calls about " + set.groups.size + " groups of people", join: best.join, weights: fit(set.facts, set.truth), rarity: seen(set.facts) };
  writeFileSync(at("model.json"), JSON.stringify(model, null, 1) + "\n");
  console.log(line("before, on the same calls", judge(before(set), set.truth))); console.log("limit", best.join, model.weights);
}
if (import.meta.main && process.argv[2] === "exam") {
  const set = load("exam"), began = performance.now(), groups = run(set, trained()), took = performance.now() - began;
  console.log(header); console.log(line("every call is its own family", judge(set.calls.map((c) => [c.id]), set.truth))); console.log(line("before", judge(before(set), set.truth))); console.log(line("matching", judge(groups, set.truth))); console.log(Math.round(took) + " ms");
}
