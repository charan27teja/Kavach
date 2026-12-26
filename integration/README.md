# Kavach combined rehearsal

See [Sriram's integration review](../docs/sriram-integration-review.md) for local test results, the isolated preview ports and remaining work on #21.

The sriram worktree integrates Teja's monitoring from `e47eb81` and Zaraar's support desks from `01b63d6` with Sriram's resident, crew and duty flows. Use fictional reports only. There are no real dispatches, public warnings or evacuation orders. The local officer role picker is for rehearsal.

## Start locally

Run `npm run team` with Node 24 and the project's existing dependencies. This uses the working files directly. The launcher does not checkout code, install packages or read a local .env file. To reopen the same rehearsal, set `$env:TEAM_DATA="var/sriram-combined"` in PowerShell before starting. Otherwise the default directory is `var/team`.

| Address | What to check |
| --- | --- |
| [Control room](http://127.0.0.1:3230/admin?city=hyderabad&hazard=all) | All hazards, individual test meters and the Desks menu. External feeds are off by default. |
| [Support desks](http://127.0.0.1:3230/support?city=hyderabad&hazard=jal) | Load practice reports or follow a city drill. Both support views use the same incident and officer records. |
| [Duty & dispatch](http://127.0.0.1:3230/coordination.html) | Hyderabad review, crew recommendations, device pairing, warnings and transfers. Other cities have warning-only duty desks. |
| [Regional support](http://127.0.0.1:3230/coordination) | City, state and national review, matching reports and reserve decisions |
| [Resident](http://127.0.0.1:3231/resident?city=hyderabad&kavach=jal) | Consent-based GPS, voice notes, receipts and offline outbox |
| [Quick report](http://127.0.0.1:3231/quick) | Flood, earthquake, cyclone and landslide. After one online load and successful service worker installation, the form reopens offline and retries from the resident outbox. |
| [Crew](http://127.0.0.1:3231/crew-practice.html) | Use a current single-use pairing link. Only the static page can reopen offline. Tasks and updates need a connection. See the [Android source and device checks](../android/README.md). |

The default listener addresses are loopback only. Keep the officer port private. Mobile devices require a separately configured HTTPS origin and certificate. The browser may ask for location or microphone consent. Change the two ports together with the mobile origin if needed. See [sample settings](team.env.example).

Environmental polling and external model access are disabled by default. `TEAM_OFFLINE=0` enables public feed polling. An external report reader still needs its own explicit incident approvals and configuration. A configured loopback text reader may run offline. Without readers, reports remain available to officers.

## Rehearse the handoffs

1. Confirm the practice label and check the four hazard meters in Hyderabad. Use **Follow city drill** under **Support desks** for the shared officer warning exercise. The test meters are separate from the officer delivery history.
2. Submit a fictional resident report. Find the same receipt in the control room and the regional city view. Check the original on the duty desk. Reload the resident app after going offline, then reconnect and check that retrying submits once.
3. Leave a simulated warning unanswered until it escalates. Close the desk during a drill. While the server runs, followed cities continue to generate internal practice warnings. Reopen and try acknowledging from the old city desk, then use the backup role on Duty & dispatch. Check the history and confirm the same receipt reaches the other views. Use **Stop following drill** to stop new episodes. Existing warnings retain their history and escalation schedules.
4. Request four teams from the city. At State, grant two and escalate only the remaining two. Verify a unit booked at one desk cannot be reserved again at the other. Record departure, arrival and return, then check availability again.
5. For a dispatch, review the evidence and availability with an officer. A stale recommendation must be reviewed again. Use a paired practice crew for pickup and route updates. No action sends help outside the exercise.
6. Restart with the same data directory. Check receipts, decisions, warnings and bookings. Repeat the complete rehearsal three times before signing off on recovery.

## Verify and recover

Run `node scripts/team.mjs --check` to type-check the worktree and run all suites. For the cross-desk checks alone use `node --test --test-concurrency=3 "integration/*.test.ts"`. Tests use temporary databases. Confirm the phone port refuses officer routes, including `/admin`, `/api/command` and `/api/coordination/open`.

The combined desks share one exercise database and booking records. The parent request ID and urgency are stored alongside the strict HelpRequest payload. A regional decision requires the current revision. Automatic movement and bulk resets are disabled on the combined dashboard.

Stop both listeners before backing up the entire rehearsal directory, including the database, SQLite side files and matching key. Keep any existing data separate. To recover, restore a matching set to an empty private directory and point `TEAM_DATA` to it. The older standalone previews use their own files.
