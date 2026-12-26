// Suggests which reports are about the same people, and joins them when an officer agrees. Nothing is joined by itself.
import express from "express";
import { z } from "zod";
import { type Call, compare, type Facts, factsOf, families, type Finder, reasons, sense, type Sense, trained } from "./matching/families.ts";
import type { Incident } from "./shared/contracts.ts";
import { decisionActor, type SqliteIncidents } from "./shared/sqlite-incidents.ts";

type Reading = { incident: string; reading: { english: string; place: string | null } | null };
type Suggestion = { reports: string[]; /** The report the others are joined to. */ lead: string; sure: number; people: number | null; good: string[]; bad: string[] };
type Seen = Incident & { resident?: { withdrawnAt?: string; addedPoint?: Incident["report"]["point"] } };
const LIMIT = 1200; // more open reports than this in one city are compared in the order of their age

/** The number most callers gave. When they disagree the higher one counts, because an empty seat is better than a missing one. */
export function headcount(numbers: (number | null)[]): number | null {
  const n = new Map<number, number>();
  for (const x of numbers) if (x) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null;
}

export function familiesDesk(store: SqliteIncidents, desk: string, o: { finder: (city: string) => Finder; readings?: () => Reading[]; clock?: () => number }) {
  const db = store.db, now = o.clock ?? Date.now, router = express.Router(); // mounted behind the officer check of the desk
  db.exec(`CREATE TABLE IF NOT EXISTS family_apart(a TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    actor TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY(a,b)) STRICT`);
  const memory = new Map<string, { of: string; facts: Facts }>();
  /** Only a chat or a phone belongs to one person. A shared inbox, such as the practice desk, does not. */
  const phone = (owner: string) => (/^message:|^[0-9a-f]{32,}$/.test(owner) ? owner : null);
  function facts(owner: string, i: Seen, read?: Reading["reading"]): Facts {
    const r = i.report, of = i.revision + "|" + (read?.english ?? ""), kept = memory.get(i.id);
    if (kept?.of === of) return kept.facts;
    const call: Call = { id: i.id, at: Date.parse(i.sos?.writtenAt ?? i.receivedAt), channel: r.channel, text: i.sos ? "" : r.details, landmark: i.sos ? null : r.landmark, point: i.verifiedPoint ?? r.point ?? i.resident?.addedPoint ?? null,
      people: r.people, depth: r.depth, where: i.sos?.where, vulnerable: i.sos?.vulnerable, sender: phone(owner), english: read?.english, place: read?.place };
    const found = factsOf(call, o.finder(r.region));
    memory.set(i.id, { of, facts: found });
    return found;
  }
  function look(hazard: string, city = desk) {
    const read = new Map((o.readings?.() ?? []).map((r) => [r.incident, r.reading])), entries = store.list().filter(({ incident: i }) => i.report.region === city && i.report.hazard === hazard && i.status !== "rescued" && !(i as Seen).resident?.withdrawnAt).slice(-LIMIT);
    const by = new Map(entries.map((e) => [e.incident.id, e.incident])), all = entries.map((e) => facts(e.owner, e.incident as Seen, read.get(e.incident.id))), of = new Map(all.map((f) => [f.call.id, f]));
    for (const id of memory.keys()) if (memory.size > 4 * LIMIT && !by.has(id)) memory.delete(id);
    const links = store.links().filter((l) => by.has(l.witness) && by.has(l.parent)), joined = new Map(links.map((l) => [l.witness, l.parent]));
    const no = db.prepare("SELECT a,b FROM family_apart").all().map((r) => [String(r.a), String(r.b)] as [string, string]);
    const model = trained(), found = families(all, model, { yes: links.map((l) => [l.witness, l.parent]), no }), what = sense(all, model.rarity);
    const lead = (ids: string[]) => ids.map((id) => by.get(id)!).sort((a, b) => Number(!!b.unitId) - Number(!!a.unitId) || Number([...joined.values()].includes(b.id)) - Number([...joined.values()].includes(a.id)) || Number(!!(b.verifiedPoint ?? b.report.point)) - Number(!!(a.verifiedPoint ?? a.report.point)) || a.receivedAt.localeCompare(b.receivedAt))[0].id;
    const open: Suggestion[] = [];
    let people = 0;
    for (const f of found) {
      const roots = f.calls.filter((id) => !joined.has(id)), n = headcount(f.calls.map((id) => of.get(id)!.people));
      people += n ?? 0;
      // Two cases that both have a crew, or already have reports of their own, are not put together from here.
      if (roots.length < 2) continue;
      const first = lead(roots), rest = roots.filter((id) => id !== first && !by.get(id)!.unitId && ![...joined.values()].includes(id));
      if (!rest.length) continue;
      const good = new Map<string, number>(), bad = new Map<string, number>();
      for (const id of rest) { const other = [...f.calls].filter((x) => x !== id).sort((p, q) => score(of.get(id)!, of.get(q)!, what) - score(of.get(id)!, of.get(p)!, what))[0], w = reasons(of.get(id)!, of.get(other)!, model, what); for (const g of w.good) good.set(g, (good.get(g) ?? 0) + 1); for (const b of w.bad) bad.set(b, (bad.get(b) ?? 0) + 1); }
      const top = (m: Map<string, number>, k: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([s]) => s);
      open.push({ reports: [first, ...rest], lead: first, sure: f.sure, people: n, good: top(good, 4), bad: top(bad, 2) });
    }
    return { reports: entries.length, families: found.length, people, suggestions: open.sort((a, b) => b.sure - a.sure), trained: model.trained };
  }
  const score = (a: Facts, b: Facts, what: Sense) => { const c = compare(a, b, what), w = trained().weights; return Object.entries(c).reduce((n, [k, v]) => n + v * (w[k] ?? 0), 0); };

  let last: { key: string; body: object } | null = null;
  router.get("/", (req, res) => {
    const hazard = z.string().max(40).catch("flood").parse(req.query.hazard), city = z.string().max(60).catch(desk).parse(req.query.city), rows = db.prepare("SELECT id,revision FROM incidents ORDER BY id").all(), key = JSON.stringify([hazard, city, rows, store.links().length, db.prepare("SELECT count(*) AS n FROM family_apart").get()!.n, (o.readings?.() ?? []).filter((r) => r.reading).length]);
    if (last?.key !== key) last = { key, body: { exercise: true, ...look(hazard, city) } };
    res.set("Cache-Control", "no-store").json(last.body);
  });
  const some = z.array(z.strictObject({ id: z.uuid(), revision: z.int().positive() })).min(2).max(60);
  const who = () => decisionActor.getStore() ?? "exercise";
  /** The officer agrees: every report is joined to the first one and counted once. Each step is kept in the audit log. */
  router.post("/join", (req, res) => {
    const { reports: [first, ...rest] } = z.strictObject({ reports: some }).parse(req.body);
    let revision = first.revision, done = 0, error = "";
    for (const r of rest) { const out = store.link(first.id, revision, r.id, r.revision); if (out.ok) { revision = out.incident.revision; done++; } else error = out.error; }
    if (!done) return res.status(409).json({ error: error || "These cases cannot be joined." });
    res.json({ joined: done, left: rest.length - done, ...(error ? { error } : {}) });
  });
  /** The officer says no. `id` is not one of the others, and that is never suggested again. */
  router.post("/apart", (req, res) => {
    const { id, others } = z.strictObject({ id: z.uuid(), others: z.array(z.uuid()).min(1).max(60) }).parse(req.body), at = new Date(now()).toISOString();
    if (![id, ...others].every((x) => store.get(x))) return res.status(409).json({ error: "The reports changed. Look at them again." });
    for (const other of others) if (other !== id) db.prepare("INSERT OR IGNORE INTO family_apart VALUES (?,?,?,?)").run(...[id, other].sort() as [string, string], who(), at);
    res.json({ ok: true });
  });
  return { router, look };
}
