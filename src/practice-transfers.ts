import { randomUUID } from "node:crypto";
import type { Router } from "express";
import { z } from "zod";
import type { State } from "./operations.ts";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";
import { helpRequest } from "./shared/intelligence.ts";
import { reservePool } from "./reserve-pool.ts";
import { decisionActor } from "./shared/sqlite-incidents.ts";

const request = z.strictObject({
  id: z.uuid(), kind: z.enum(["boat", "team"]), quantity: z.int().min(1).max(100),
  urgency: z.enum(["standard", "urgent", "critical"]), reason: z.string().trim().min(3).max(240)
    .refine(s => !/(?:\p{N}[\s()+.-]*){7}|@/u.test(s.normalize("NFKC")), "Keep contact details private"),
  neededBy: z.iso.datetime({ offset: true }),
});
const revision = z.int().positive();
const update = z.discriminatedUnion("action", [
  z.strictObject({ revision, action: z.literal("approve"), units: z.array(z.string().min(1)).min(1).max(100) }),
  z.strictObject({ revision, action: z.literal("escalate") }),
  z.strictObject({ revision, action: z.literal("reserve") }),
  z.strictObject({ revision, action: z.enum(["depart", "arrive", "return"]), unit: z.string().min(1) }),
]);
type Loan = { id: string; name: string; owner: string; status: "approved" | "en-route" | "arrived" | "returned" };
type Transfer = z.infer<typeof request> & {
  reserve?: boolean;
  revision: number; destination: string; desk: string; unfilled: number; loans: Loan[];
  history: { at: number; desk: string; actor: string; action: string; units: string[]; count: number }[];
  escalations: { parent: string; request: z.infer<typeof helpRequest> }[];
};

export function practiceTransfers(store: SqliteIncidents, state: () => State, city: string, province: string) {
  const db = store.db;
  const reserves = reservePool(store, city, province);
  db.exec(`
    CREATE TABLE IF NOT EXISTS practice_requests(id TEXT PRIMARY KEY, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS practice_loans(
      unit TEXT PRIMARY KEY, request TEXT NOT NULL REFERENCES practice_requests(id), owner TEXT NOT NULL);
  `);
  function find(id: string): Transfer | undefined {
    const row = db.prepare("SELECT body FROM practice_requests WHERE id=?").get(id);
    return row && JSON.parse(String(row.body));
  }
  function available(desk: string) {
    const taken = new Set(db.prepare("SELECT unit FROM reservations UNION SELECT unit FROM practice_loans").all().map(r => r.unit));
    return state().units.filter(u => u.city === city && u.region === desk && !u.demo && !u.paused &&
      !u.aboard.length && !u.stops.length && !taken.has(u.id))
      .map(({ id, name, kind, capacity }) => ({ id, name, kind, capacity }));
  }
  function list(desk: string) {
    const rows: Transfer[] = db.prepare("SELECT body FROM practice_requests ORDER BY rowid DESC").all().map(r => JSON.parse(String(r.body)));
    return rows.filter(r => r.destination === desk || r.escalations.some(e => e.request.to === desk));
  }
  function mount(router: Router) {
    reserves.mount(router);
    router.post("/help-requests", (req, res) => {
      if (res.locals.desk !== city) return res.sendStatus(403);
      const input = request.parse(req.body);
      const item = store.transact(() => {
        const old = find(input.id);
        if (old) return (Object.keys(input) as (keyof typeof input)[]).every(k => input[k] === old[k]) ? old : null;
        const row: Transfer = { ...input, destination: city, desk: city, revision: 1, unfilled: input.quantity,
          loans: [], escalations: [], history: [{ at: Date.now(), actor: res.locals.staff.auditId,
            desk: city, action: "requested", units: [], count: input.quantity }] };
        db.prepare("INSERT INTO practice_requests VALUES(?,?)").run(input.id, JSON.stringify(row));
        return row;
      });
      if (!item) return res.status(409).json({ error: "Request ID reused for different details." });
      res.json(item);
    });
    router.post("/help-requests/:id", (req, res) => {
      const change = update.parse(req.body);
      const desk: string = res.locals.desk;
      const result = store.transact(() => {
        const row = find(req.params.id);
        if (!row || row.revision !== change.revision) return;
        let ids: string[] = [], count = row.unfilled;
        if (change.action === "reserve") {
          if (row.reserve || desk !== city || desk !== row.desk || !row.unfilled ||
              Date.parse(row.neededBy) <= Date.now()) return;
          decisionActor.run(res.locals.staff.auditId, () => reserves.ask(row));
          row.reserve = true;
        } else if (change.action === "approve") {
          if (row.reserve) return;
          ids = change.units;
          const free = available(desk).filter(u => u.kind === row.kind);
          if (desk !== row.desk || ids.length > row.unfilled || new Set(ids).size !== ids.length ||
              !ids.every(id => free.some(u => u.id === id))) return;
          for (const id of ids) {
            db.prepare("INSERT INTO practice_loans VALUES(?,?,?)").run(id, row.id, desk);
            row.loans.push({ id, name: free.find(u => u.id === id)!.name, owner: desk, status: "approved" });
          }
          count = ids.length;
          row.unfilled -= count;
        } else if (change.action === "escalate") {
          if (row.reserve || row.desk !== desk || !row.unfilled || desk === "india") return;
          const next = desk === city ? province : "india";
          const segment = helpRequest.parse({ exercise: true, revision: 1, id: randomUUID(), from: desk, to: next,
            destination: city, neededBy: row.neededBy, reason: row.reason, status: "asked", declineReason: null, units: [],
            need: { boats: row.kind === "boat" ? count : 0, teams: row.kind === "team" ? count : 0 } });
          row.escalations.push({ parent: row.escalations.at(-1)?.request.id ?? row.id, request: segment });
          row.desk = next;
        } else {
          const loan = row.loans.find(l => l.id === change.unit);
          if (!loan || loan.owner !== desk) return;
          ids = [loan.id];
          count = 1;
          if (change.action === "depart" && loan.status === "approved") loan.status = "en-route";
          else if (change.action === "arrive" && loan.status === "en-route") loan.status = "arrived";
          else if (change.action === "return" && loan.status === "arrived") {
            if (!db.prepare("DELETE FROM practice_loans WHERE unit=? AND request=? AND owner=?").run(loan.id,row.id,desk).changes) return;
            loan.status = "returned";
          } else return;
        }
        row.history.push({ at: Date.now(), desk, actor: res.locals.staff.auditId, action: change.action, units: ids, count });
        row.revision++;
        db.prepare("UPDATE practice_requests SET body=? WHERE id=?").run(JSON.stringify(row), row.id);
        return row;
      });
      if (!result) return res.status(409).json({ error: "Check the latest revision, owning desk, quantity and availability." });
      res.json(result);
    });
  }
  return { available, list, mount, reserves };
}
