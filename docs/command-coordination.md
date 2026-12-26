# Kavach coordination exercise

For the combined rehearsal with Teja's monitoring and Sriram's resident app, run `node scripts/team.mjs` from Kavach. Open [Support](http://127.0.0.1:3230/coordination), [Control room](http://127.0.0.1:3230/admin) and [Resident](http://127.0.0.1:3231/resident). See [setup, verification and recovery](../integration/README.md).

## Standalone coordination exercise

Run from the Kavach folder with Node 24.22 or newer. On a fresh checkout, run `npm ci` once. Keep existing installations and map assets in place. This entry point needs no API keys.

```powershell
node src/coordination.ts
```

| Local URL | Purpose |
| --- | --- |
| http://127.0.0.1:3220/coordination | Switch among city, state and national practice roles |
| http://127.0.0.1:3220/admin | Existing control room using this exercise database |
| http://127.0.0.1:3221/ | Resident practice reports only |

Set `COORDINATION_PORT` and `REPORT_PORT` to distinct free ports if needed. Both listen on loopback. Keep the officer port private. Any local user can switch rehearsal roles. Real deployments need identity management and separate officer authorization. No outbound dispatch, alerts, model calls or public tunnel are enabled by this launcher.

## Rehearse a handoff

1. Select Hyderabad and load practice reports. The flood replay uses four dated scenarios. Select an area to zoom in and change hazards to replace its overlays. Replay warning loads a separate, frozen exercise episode. Other cities have report and crew pins where coordinates exist.
2. Request four teams. Select a case only if its summary should go to the state. Keep the reason free of contact details.
3. At State, review the request, select two teams, check the shortfall option, explain and record the decision. National should receive a new request for two teams. Approve fewer units to amend, or select none and give a reason to decline.
4. At National, approve a team. Mark it en route, arrived and returned. City sees the same team and request ID. History shows the parent request. Open tabs refresh every five seconds outside a decision dialog.
5. At the resident URL, send three fictional flood reports with the same landmark and six people. At City, join both matches under the same first report. They add six to the total. Separate the reports to recover the originals. The matcher uses time, distance, landmarks, group size and a small multilingual vocabulary. An officer decides each link.

## Data and integration

The dedicated SQLite database extends the command exercise with transactional migrations in `desk_versions`. It preserves incident evidence, signal revisions, request history, home and current desks and unit bookings. Stop the launcher before backing up. Copy the complete `var/coordination.sqlite` file, any matching journal or WAL files and `var/coordination.key` together into a private directory. For rollback, stop the launcher, move the current set aside and copy one matching backup set back before restarting. The earlier launcher and its database are independent.

The practice reserve pool is separate from city dispatch. Sriram's S04 integration can replace the exercise actions at `DeskStore.act`. The shared HelpRequest payload is inside `request`. Its `parent` and optional `shared` ID are separate to keep the strict contract compatible. The state sees only explicitly shared case summaries. The national desk sees city totals and escalated requests.

Teja's branch at 04fdd57 supplies the saved exercises in `data/desk-replay.json` and `data/desk-watch.json`. The former uses scenario zero from each replay zone, the latter uses Hyderabad drill tracks at 2025-09-27 00:04:25 IST without the sample history. These are synthetic. The earthquake, cyclone and slope examples use illustrative geometry. They do not represent observed conditions. Use `loadReplay` for arrays of zone rows and `loadWatch` for exercise tracks. Provider context stays outside the warning store.

## Checks

```powershell
npm run check
node --test tests/coordination.test.ts tests/command.test.ts
npm test
```

Use fictional data only. Confirm that the resident URL returns 404 for /admin and /api/command. Restart and check reservations before the presentation.
