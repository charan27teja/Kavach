import type { Router } from "express";
import { action, DeskError, DeskStore, directory, national } from "./shared/desk-store.ts";
import { SqliteIncidents, decisionActor } from "./shared/sqlite-incidents.ts";
import { helpRequest } from "./shared/intelligence.ts";

// The city shortfall and the #27 request must commit together. A failed nested action
// throws to the outer transaction. Standalone decisions still take their own lock.
class ReserveConnection extends SqliteIncidents {
  override transact<T>(work: () => T): T {
    return this.db.isTransaction ? work() : super.transact(work);
  }
}
export function reservePool(store: SqliteIncidents, city: string, province: string) {
  const db = store.db;
  const desks = new DeskStore(new ReserveConnection(db, store.crew), value => helpRequest.parse(value));
  const home = directory.find(c => c.id === city)!.home;
  const owner = (desk: string) => desk === province ? home : desk === "india" ? national : city;
  function ask(row: { id: string; kind: string; unfilled: number; reason: string; neededBy: string; urgency: string }) {
    const need = { boats: row.kind === "boat" ? row.unfilled : 0, teams: row.kind === "team" ? row.unfilled : 0 };
    desks.act(city, action.parse({ action: "ask", id: row.id, need, neededBy: row.neededBy, reason: row.reason, urgency:row.urgency }));
  }

  function snapshot(desk: string) {
    const seat = owner(desk);
    const data = desks.view(seat);
    // Both officer views use the same reservations. Never project shared case IDs into this view.
    const requests = data.requests.filter(e => e.request.destination === city)
      .map(e => ({parent:e.parent, request:helpRequest.parse(e.request), urgency:e.urgency}));
    const ids = new Set(requests.map(e => e.request.id));
    return { seat, requests,
      history: data.history.filter(h => ids.has(String(h.request))),
      units: data.units.filter(u => u.home === seat && u.current === seat && !u.booking) };
  }

  function mount(router: Router) {
    router.post("/reserves", (req, res) => {
      const desk = owner(res.locals.desk);
      const input = action.parse(req.body);
      if (desk === city || (input.action !== "decide" && input.action !== "move"))
        return res.status(403).json({error:"Only the supplying desk can update its reserves."});
      try {
        const allowed = snapshot(res.locals.desk).requests.some(e => e.request.id === input.id && e.request.to === desk);
        if (!allowed) return res.status(403).json({ error: "Select your own desk's request." });
        decisionActor.run(res.locals.staff.auditId, () => desks.act(desk,input));
        res.json({ exercise: true, saved: true });
      } catch (err) {
        if (err instanceof DeskError) return res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  }
  return { ask, snapshot, mount, desks };
}
