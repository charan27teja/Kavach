# City, state and national support desks

Part of the control room. `npm run pehara`, then **Support desks** or http://127.0.0.1:3215/support. Practice only: fictional incidents and units, no outbound alerts or dispatch.

| Address | Purpose |
| --- | --- |
| http://127.0.0.1:3215/admin | Control room, Live or Simulation |
| http://127.0.0.1:3215/support | City, state and national practice desks |
| http://127.0.0.1:3215/coordination.html | Duty desk: warning escalation, crew suggestions, device pairing ([guide](sriram-practice.md)) |
| http://127.0.0.1:3217/resident | Residents only. Officer pages and their API do not exist on this port |

Everything shares one exercise database, `var/pehara-exercise.sqlite`: a report, a warning receipt, a booking or a joined report is the same on every desk. A shortfall that the duty desk sends to the reserves arrives at the state desk with the same request ID.

Anybody at this computer can switch roles, so the desks answer only to browsers on it. A real deployment needs its own sign-in per officer. Never forward port 3215. For phones use the residents' port with HTTPS, see [phone preview](sriram-practice.md#phone-preview-and-https).

## Rehearse a handoff

1. In the control room switch to **Simulation**, or press **Load practice reports** on the city desk.
2. Request four teams. Pick a case only if the state should see its summary: ID, hazard, urgency, group size and status. Contact details in the reason are refused.
3. **State:** review the request, choose two teams, tick the shortfall option and give a reason. Only the missing two go on.
4. **National:** approve one or more, or none with a reason. Mark a team en route, arrived and returned. The city sees the same unit and request ID, and the history names the first request.
5. Send three fictional reports about the same six people from the residents' page. On the city desk join them: six people are counted once. Separate them again and every original is still there.

## Data

`src/support-desk.ts` has the routes, `src/shared/desk-store.ts` the rules, `src/shared/desk-matches.ts` the matching by time, distance, landmark, group size and a small multilingual vocabulary. Signals, requests, bookings and an append-only decision history live in their own versioned tables. A stale decision fails with 409, and one unit can never be booked twice.

The flood replay uses `src/forecast.ts` (synthetic depths, not a forecast), warnings come from the drill in `src/watch.ts`. Earthquake, cyclone and slope overlays are illustrative. Live provider readings never become a drill alert.

Before a backup stop Pehara, then copy `var/pehara-exercise.sqlite` with its side files and `var/pehara-exercise.key` together.

Checks: `npm run check`, `node --test tests/support-desk.test.ts`.
