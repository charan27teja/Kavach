// Repairs what a telephone made of a sentence. Speech recognition does not know the names of Hyderabad: "Yamnampet" comes back as
// "Yunnan Pit", "waist level" as "base level". Only names from our own list of places are put in, and only when just one of them fits.
import { readFileSync } from "node:fs";
import { loadCity } from "./city.ts";
import { sound } from "./places.ts";

/** The areas of the city that a caller may name, for the model that reads calls. Small colonies stay out: there are too many, and many share a name. */
let areas: string[] | null = null;
export function areaNames(): string[] {
  if (areas) return areas;
  const city = loadCity(), rows = JSON.parse(readFileSync(new URL("../data/places-" + city.id + ".json", import.meta.url), "utf8")) as [string, number, number, string][];
  const plain = (n: string) => /^[\x20-\x7e]+$/.test(n) && n.length < 32;
  return areas = [...new Set([...city.localities.map((l) => l.name), ...city.places.map((p) => p.name), ...rows.filter(([, , , kind]) => kind !== "neighbourhood").map(([n]) => n), ...rows.filter(([n, , , kind]) => kind === "neighbourhood" && !/\b(colony|enclave|nagar|phase|sector|block|layout|residency|township|homes)\b/i.test(n)).map(([n]) => n)])].filter(plain);
}
/** What is left of a name when a bad line has eaten its vowels: Yamnampet, Yunnan Pit and Yamnapet are all "ympt". */
const bones = (s: string) => sound(s).replace(/(?<=.)[aeiou]/g, "").replace(/n/g, "m").replace(/v/g, "b").replace(/(.)\1+/g, "$1");
const small = new Set("a an and are at by can come coming for from have here i im in is it its near no not of on our see some than that the their there theres they this to up us was water we were with you your my me one two three four five six people person stuck help roof floor house flood fire bridge road".split(" "));
/** Words that say what a place is. They are heard well, so a college never becomes a colony. */
const kinds = /\b(college|school|university|institute|hospital|clinic|colony|nagar|station|temple|mandir|masjid|market|mall|lake|cheruvu|park|metro)\b/gi;
type Name = { name: string; key: string; words: number };
let known: Name[] | null = null;
function names(): Name[] {
  if (known) return known;
  const city = loadCity(), rows = (file: string) => JSON.parse(readFileSync(new URL("../data/" + file + "-" + city.id + ".json", import.meta.url), "utf8")) as [string, number, number, string][];
  const all = new Set<string>([...city.localities.map((l) => l.name), ...city.places.map((p) => p.name), ...rows("places").filter(([, , , kind]) => kind !== "locality").map(([n]) => n),
    ...rows("landmarks").filter(([n, , , kind]) => kind === "study" && n.split(" ").length >= 4).map(([n]) => n)]);
  return known = [...all].filter((n) => /^[\x20-\x7e]+$/.test(n)).map((name) => ({ name, key: bones(name), words: name.split(/\s+/).length })).filter((n) => n.key.length >= 4);
}
function steps(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
/** The one name that a few words must have been, or null. */
function meant(said: string): string | null {
  const key = bones(said), count = said.split(/\s+/).length;
  if (key.length < 4) return null;
  const named = said.toLowerCase().match(kinds) ?? [];
  let best = Infinity, fits: string[] = [];
  for (const n of names()) {
    if (n.key[0] !== key[0] || Math.abs(n.words - count) > 1 || named.some((k) => !n.name.toLowerCase().includes(k))) continue;
    const off = steps(key, n.key);
    if (off > Math.floor(n.key.length / 7)) continue; // short names have to fit exactly, a long one may have a slip
    if (off < best) [best, fits] = [off, [n.name]]; else if (off === best) fits.push(n.name);
  }
  return new Set(fits.map(sound)).size === 1 ? fits[0] : null;
}
/** Only how a name sounds on a bad line: no vowels, and no difference between d and t, g and k, b, p and v, j, s and z. */
const rough = (s: string) => sound(s.replace(/\b(?:i am|i'm|we are|we're|near|at|in|is|the|there|and|from|on)\b/gi, " ")).replace(/[aeiouyh]/g, "").replace(/[cqxg]/g, "k").replace(/d/g, "t").replace(/[bvfw]/g, "p").replace(/[jz]/g, "s").replace(/n/g, "m").replace(/(.)\1+/g, "$1");
let spoken: { name: string; key: string }[] | null = null;
/** The areas that sound most like some words of a message, the closest first. The model decides whether one of them is meant. */
export function alike(text: string, most = 14): string[] {
  spoken ??= areaNames().map((name) => ({ name, key: rough(name) })).filter((n) => n.key.length >= 2);
  const words = text.replace(/\(Asked:.*?\)/gs, " ").replace(/[^\p{L}\p{N}' ]+/gu, " ").split(/\s+/).filter(Boolean), best = new Map<string, number>();
  for (let size = 1; size <= 4; size++) for (let at = 0; at + size <= words.length; at++) {
    const said = words.slice(at, at + size).join(" "), key = rough(said);
    if (key.length < 2 || small.has(said.toLowerCase())) continue;
    for (const n of spoken) {
      if (Math.abs(n.key.length - key.length) > 2) continue;
      const off = steps(key, n.key) / Math.max(key.length, n.key.length) + (key.length < 3 ? 0.12 : 0) + (sound(said)[0] === sound(n.name)[0] ? 0 : 0.08);
      if (off <= 0.36 && off < (best.get(n.name) ?? 9)) best.set(n.name, off);
    }
  }
  const well = new Set(loadCity().localities.map((l) => l.name));
  return [...best].sort((a, b) => a[1] - b[1] || Number(well.has(b[0])) - Number(well.has(a[0]))).slice(0, most).map(([n]) => n);
}
export function repair(text: string): string {
  let t = text.replace(/\b([\w']+)( \1\b)+/gi, "$1")
    .replace(/\b(base|waste|vest|wasted|waistline|best|west)[ -](level|deep|high)\b/gi, "waist $2").replace(/\b(need|ni|neat|me)[ -](deep|dip|level)\b/gi, "knee deep")
    .replace(/\b(chess|test|jest|just)[ -](deep|level|high)\b/gi, "chest $2").replace(/\b(uncle|angle|anchor)[ -](deep|level)\b/gi, "ankle $2");
  const words = t.split(/\s+/), clean = (w: string) => w.replace(/[^\w']/g, "").toLowerCase();
  for (let size = Math.min(8, words.length); size >= 1; size--) for (let at = 0; at + size <= words.length; at++) {
    const part = words.slice(at, at + size), first = clean(part[0]), end = clean(part[size - 1]);
    if (small.has(first.replace(/'/g, "")) || small.has(end.replace(/'/g, "")) || part.slice(0, -1).some((w) => /[.,!?]$/.test(w))) continue;
    const name = meant(part.join(" ").replace(/[.,!?]/g, "")), tail = /[.,!?]$/.exec(part[size - 1])?.[0] ?? "";
    if (name && sound(name) !== sound(part.join(" "))) words.splice(at, size, name + tail);
  }
  t = words.join(" ");
  return t;
}
