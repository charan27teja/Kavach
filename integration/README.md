# Kavach integrated rehearsal

This build pairs Zaraar's coordination work with the published Teja commit `04fdd571`, including Sriram's resident client. Only synthetic reports belong here. The role chooser is for local practice. Live displays environmental context. No public warnings, operational dispatch or AI inference are enabled by this launcher.

## Run the combined application

From the source repository with Node 24.22+ and Git, run `node scripts/team.mjs`. It extracts the pinned Git tree into a separate local build, overlays only the coordination files and installs the locked dependencies on the first run. No branches or tracked teammate files change. If the commit is missing, fetch Teja's history first. Use `node scripts/team.mjs --prepare` to print the standalone folder without starting the application.

In a standalone build, install with `npm ci --ignore-scripts`, then run `node integration/team.ts`. Optional settings are in `integration/team.env.example`. Use `node --env-file=integration/team.env.example integration/team.ts` to load a reviewed configuration. Set `TEAM_OFFLINE=1` for an exercise without live feed polling. On Windows use `$env:TEAM_OFFLINE='1'` before the command.

| Local address | Workflow |
| --- | --- |
| http://127.0.0.1:3230/admin | Read-only environmental monitoring, plus a separate Simulation switch |
| http://127.0.0.1:3230/coordination | City, state and national practice desks |
| http://127.0.0.1:3231/resident | Resident receipts, GPS, offline outbox and voice notes |
| http://127.0.0.1:3231/quick | Quick text reports for the four demo hazards |

Both ports listen only on loopback. Keep the first one private. A manually provisioned HTTPS reverse proxy for resident demonstrations must target only the second port. No public deployment is configured. Never forward an officer port. Browser location and microphone permissions remain optional.

## Check the handoffs

1. Start at the control room and check the timestamps and source status. Switch to Simulation and choose a city. Open Support to view that city's requests. The control room starts in Live on every new page load. Offline provider failures never generate a warning.
2. Use the resident page to submit a fictional report. Reopen it to check the receipt. The city sees the same original in Report review and the command simulation. The quick form supports cyclone and landslide alongside flood and earthquake. The older offline client has its own existing hazard choices.
3. Follow the city drill and acknowledge a simulated event from the city desk. The same episode ID and receipt appear in the command watch feed. Stop following to hide the practice signals. The upstream simulation will subscribe again if its command watch is open.
4. In Hyderabad change the flood date and toggle the illustrative release. The two scenarios come from Teja's replay code. This replay stays separate from the current drill and live feeds. No release changes real reports or sends orders.
5. Ask for four teams and share a case summary. Supply two at State and escalate only the shortfall. Confirm National sees two requested, approve them and check their IDs at City. The supplier marks en route, arrived and returned. Only summaries explicitly shared with the state include case IDs. No resident phone number, recording or original report text goes to the national desk.
6. Restart with the same data directory. Confirm receipts, bookings, history and acknowledgments. Run the handoff tests three times before the event.

## Verification and recovery

From the source checkout, run `node scripts/team.mjs --check` to prepare the combined build, type-check it and run the team and integration suites. To obtain the pinned base in a new clone, use `git fetch origin teja`. No checkout or merge is needed.

In the build folder run `node node_modules/typescript/bin/tsc -p integration/tsconfig.json`, `node --test integration/team.test.ts` and `npm test`. Check `/admin`, `/api/command` and `/api/coordination/open` are unavailable on the report port. Tests create temporary databases and use no external services.

The default data directory is `var/team` under the source repository when using the launcher, or under the standalone build when running directly. Set an absolute `TEAM_DATA` to keep data outside versioned deployments. Stop both listeners before copying the entire directory, including the key and SQLite side files, to a private location. Before rollback stop the launcher, preserve the current directory separately, restore the matching backup into an empty private directory and start the previous build with that path. Do not mix the keys and databases. The older coordination and map demos use different files.

## Integration boundaries

The request object follows the published strict HelpRequest contract. The separate parent field preserves a partial grant's original ID across desks. Practice reserve units are still separate from real dispatch. Connect S04 to the same booking and revision checks when available. Provider and drill data remain separate. No model, map asset or teammate branch is changed by this integration.
