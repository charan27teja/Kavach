// Runs the same fictional flood several times, each time with another way of reading the calls.
//   node scripts/drill.ts build|exam [boats...]
import { loadCity } from "../src/city.ts";
import { type Call, families, trained } from "../src/matching/families.ts";
import { type Crew, drill, type Home, summary } from "../src/matching/drill.ts";
import { before, load } from "./matching.ts";
import { readFileSync } from "node:fs";

const name = process.argv[2] === "exam" ? "exam" : "build", set = load(name), city = loadCity(), boats = process.argv.slice(3).map(Number).filter(Boolean);
const homes = new Map((JSON.parse(readFileSync(new URL("../data/matching/" + name + "/families.json", import.meta.url), "utf8")) as Home[]).map((h) => [h.family, h]));
const shelters = city.places.filter((p) => p.kind === "relief").map((p) => ({ lat: p.lat, lng: p.lng })), facts = new Map(set.facts.map((f) => [f.call.id, f]));
const spots = [...homes.values()].map((h) => h.point), middle = { lat: spots.reduce((n, p) => n + p.lat, 0) / spots.length, lng: spots.reduce((n, p) => n + p.lng, 0) / spots.length };
const known = (c: Call) => { const f = facts.get(c.id)!; return f.point ? "pin" as const : f.area ? "area" as const : "nothing" as const; };
const ways: [string, (c: Call[]) => string[][], boolean?][] = [
  ["Every call is a case", (c) => c.map((x) => [x.id])],
  ["The desk until now", (c) => before({ ...set, calls: c })],
  ["Matching", (c) => families(c.map((x) => facts.get(x.id)!), trained()).map((f) => f.calls)],
  ["Matching + call-back", (c) => families(c.map((x) => facts.get(x.id)!), trained()).map((f) => f.calls), true],
  ["Perfect matching", (c) => [...new Set(c.map((x) => set.truth.get(x.id)!))].map((f) => c.filter((x) => set.truth.get(x.id) === f).map((x) => x.id))],
];
for (const n of boats.length ? boats : [5, 10, 15]) {
  const crews: Crew[] = Array.from({ length: n }, (_, i) => ({ id: "Boat " + (i + 1), base: shelters.length ? shelters[i % shelters.length] : middle, seats: 8 }));
  console.log("\n" + n + " boats, " + homes.size + " groups, " + [...homes.values()].reduce((s, h) => s + h.size, 0) + " people, " + set.calls.length + " calls");
  console.log("".padEnd(24) + "trips  wasted  boat hours lost  people reached in 1 h  middle wait  last reached  never");
  for (const [label, read, back] of ways) { const s = summary(drill(set.calls, set.truth, homes, crews, shelters, read, known, back), set.calls, set.truth, homes);
    console.log(label.padEnd(24) + String(s.trips).padStart(5) + String(s.wasted).padStart(8) + s.wastedHours.toFixed(1).padStart(17) + (s.hour + " of " + s.people).padStart(23) + (Math.round(s.middle) + " min").padStart(13) + ((s.last / 60).toFixed(1) + " h").padStart(14) + String(s.missed).padStart(7)); }
}
