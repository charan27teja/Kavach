// Lets a language model decide which calls belong together, in the order they came in. Every answer is saved at once.
//   node scripts/matching-ask.ts build|exam <address> <model> <file> [how many calls]
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { ask, type Opinion } from "../src/matching/ask.ts";
import { compare, type Facts, scoreOf, sense, trained } from "../src/matching/families.ts";
import { header, judge, line, load } from "./matching.ts";

const [, , name, url, model, file, most] = process.argv, set = load(name), limit = Number(most) || Infinity, all = [...set.facts].sort((a, b) => a.call.at - b.call.at), rules = trained(), what = sense(all, rules.rarity);
type Saved = { id: string; near: string[]; out: Opinion | null; ms: number };
const kept = new Map<string, Saved>((existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean) : []).map((l) => JSON.parse(l) as Saved).map((s) => [s.id, s]));
export function nearest(f: Facts, groups: Facts[][], k = 8): Facts[][] {
  return groups.map((g) => ({ g, s: Math.max(...g.map((x) => scoreOf(compare(f, x, what), rules.weights))) })).sort((a, b) => b.s - a.s).slice(0, k).map((x) => x.g);
}
const SURE = Number(process.env.SURE ?? 60), groups: Facts[][] = [], key = process.env.PEHARA_MODEL_KEY;
let asked = 0, right = 0, wrong = 0, silent = 0, failed = 0; const times: number[] = [];
for (const f of all) {
  if (asked >= limit) break;
  const near = nearest(f, groups), names = near.map((g) => g.map((x) => x.call.id).join("+"));
  let home: Facts[] | null = null;
  const best = near[0] && Math.max(...near[0].map((x) => scoreOf(compare(f, x, what), rules.weights)));
  if (!f.call.text) home = best > rules.join ? near[0] : null; // a phone without network says nothing, so only the clues can place it
  else if (near.length) {
    let s = kept.get(f.call.id);
    if (!s || JSON.stringify(s.near) !== JSON.stringify(names)) {
      const t = performance.now();
      const out = await ask({ url, model, key }, f, near).catch((e) => { console.error(f.call.id, (e as Error).message.slice(0, 120)); return null; });
      s = { id: f.call.id, near: names, out, ms: Math.round(performance.now() - t) };
      appendFileSync(file, JSON.stringify(s) + "\n");
    }
    asked++; times.push(s.ms);
    if (!s.out) failed++;
    else if (s.out.case && s.out.sure >= SURE) home = near[s.out.case - 1];
    const real = set.truth.get(f.call.id), had = groups.some((g) => g.some((x) => set.truth.get(x.call.id) === real));
    if (home) home.some((x) => set.truth.get(x.call.id) === real) ? right++ : wrong++; else if (had) silent++;
    if (asked % 20 === 0) console.log(asked, "asked: right", right, "wrong", wrong, "not seen", silent, "failed", failed, "| middle", times.toSorted((a, b) => a - b)[times.length >> 1], "ms");
  }
  if (home) home.push(f); else groups.push([f]);
}
const seen = new Set(groups.flat().map((f) => f.call.id)), truth = new Map([...set.truth].filter(([id]) => seen.has(id)));
console.log(header); console.log(line(model.slice(0, 33), judge(groups.map((g) => g.map((f) => f.call.id)), truth))); console.log("right", right, "wrong", wrong, "not seen", silent, "failed", failed);
