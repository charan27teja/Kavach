# Pehara exercise API v1

Use fictional data. This is an opt-in localhost exercise with one in-memory SQLite desk. Restarting clears its records and credentials. The original resident screens and dispatch records are separate. Voice and a normalized alert gateway are optional. Medical features remain waitlisted. External notifications, public warnings and real dispatch are disabled.

## Quick start

Use Node 24.22+ and npm. Run `npm ci`, then `npm run example`. The [runnable example](../scripts/exercise-example.mjs) starts a temporary server, submits [three regional fixtures](../data/exercise-reports.json), prints a complete response with event history and exits. Run `npm run exercise` and open [the drill](http://127.0.0.1:3100/exercise). Use a new local password to create the officer session. Resident and officer requests use separate sessions. Submit a report on the left and acknowledge it on the right. The drill supports intake and acknowledgment. Use the API or example for dispatch and progress.

To opt into Gemini, start with `npm run exercise -- <private-env-file>`. It reads GEMINI_API_KEY and optional GEMINI_LIVE_MODEL. Audio goes to Google when the caller connects. This can incur charges. The drill omits device GPS and uses fictional landmarks. A voice failure leaves the written form available. The exercise keeps the selected region and treats area matches as landmarks. The original desk remains available via `npm run voice:demo`.

Every request under /api needs a random lowercase hexadecimal x-session-id of 32–64 characters. Keep it stable per device across retries. Use application/json on POST. Staff also send `Authorization: Bearer <token>` from login.

1. Set up the local desk via POST /api/login with `{"role":"admin","setup":true,"password":"<random local password>"}`. Use 12–128 characters and omit setup on repeat logins.
2. As admin POST /api/units with `{"name":"Exercise crew","password":"<separate random password>","kind":"team","capacity":8,"point":{"lat":17.385,"lng":78.4867}}`. GET /api/desk lists units and IDs.
3. On a separate session POST /api/login with the crew name, password and role operator. Residents need only the session ID.

## Contract

See [Zod validators and TypeScript types](../src/shared/contracts.ts). Timestamps are ISO UTC strings. MapLibre expects [lng, lat]. Omit coordinates without consent. Render verifiedPoint before report.point and leave unlocated incidents off the map. An unknown headcount is null.

| Route | Result |
| --- | --- |
| GET /api/v1/hazards | Eight hazards plus other. Fire covers building and forest exercises. |
| POST /api/v1/reports | Submit one fixture object. Returns an Incident with 201. Retrying identical content and clientReportId in the same session returns current state with 200. Changed content returns 409. |
| GET /api/v1/inbox | Officers only. Pending SOS entries and unexpired alerts. Supports region and hazard filters. |
| GET /api/v1/incidents?region=hyderabad&hazard=fire | Returns exercise and incidents. Both filters are optional. Region is an exercise label within the same desk. |
| GET /api/v1/incidents/:id | Current report, status, revision, rescue counts, event history and last known crew position. |
| POST /api/v1/incidents/:id/events | Send the current revision and one command. Returns the updated Incident. |

Residents see their reports, admins see all exercise regions and crews see their assignments. Keep offline entries marked saved on device until the server returns a receipt. Each distinct report opens a new case. Witness linking is pending.

### Worked example

Submit the Hyderabad fixture. The response includes `{"status":"delivered","revision":1,"rescued":0,"outstanding":5}`. Use its id in the events URL. Send the following commands in order.

| Caller | JSON body | Result |
| --- | --- | --- |
| Admin | `{"revision":1,"command":{"action":"acknowledge"}}` | acknowledged |
| Admin | `{"revision":2,"command":{"action":"dispatch","unitId":"<id from desk>","verifiedPoint":{"lat":17.385,"lng":78.4867}}}` | assigned |
| Assigned crew | `{"revision":3,"command":{"action":"accept"}}` | accepted |
| Assigned crew | `{"revision":4,"command":{"action":"progress","rescued":3,"accessBlocked":true}}` | in_progress, two outstanding |
| Assigned crew | `{"revision":5,"command":{"action":"progress","rescued":5,"accessBlocked":false}}` | rescued |

Counts are cumulative. An entire unit is reserved until known outstanding reaches zero. Unknown totals stay open. Each error includes an error string. Handle invalid input (400), missing login (401), wrong role (403), hidden or missing records (404), conflicts (409) and rate limits (429). Refresh before retrying a stale revision.

### Reservations and decisions

The [SQLite adapter](../src/shared/sqlite-incident-store.ts) stores each receipt once per owner. One conditional SQL statement compares the prior revision and writes the new incident, event history and unique unit reservation together. Disabled, unavailable and simulated units cannot be reserved. While reserved, the unit cannot take legacy route actions. The server adds an action and unit ID to each event. Officer responses include a random per-login decisionBy reference. This reference distinguishes test sessions and cannot identify a person. Residents and crews never receive it. A rejected update returns an error and leaves the accepted history untouched.

The exercise uses a single server. The hosted legacy demo's Supabase Storage snapshot cannot enforce atomic reservations across servers. Zaraar's production database adapter must provide transactional writes before enabling shared operational dispatch.

### Several crews for one report

The command desk (`npm run pehara`) can send more than one crew to a report with a known number of people. Add `"more":["<unit id>"]` to `dispatch`, or send `{"action":"reinforce","units":["<unit id>"]}` while crews are working. An empty `more` sends one crew that is too small, and the others keep waiting. The server divides the people over the crews and stores one entry for each in `runs`. The older fields (`status`, `rescued`, `outstanding`, `unitId`) stay the sum, so existing screens keep working. Reports with one crew that fits have no `runs`.

Each crew sees only its own people and progress, and sends the same `accept` and `progress` commands as before. A crew that has finished its share is free for another report. The rules are in [crews.ts](../src/shared/crews.ts). The database of an older desk is updated when it opens.

### Dispatch suggestions

GET /api/command/advice/:region returns suggestions for the officer. The desk ranks the reports by rules, picks the fewest and nearest crews that can take everybody, and asks Gemini for one short reason. It never sends anybody. `source` is `gemini`, `saved` or `rules`. An answer with a number that is not in the facts, or with a promise of help, is thrown away.

Answers are saved in `var/pehara-answers.json`. `data/desk-answers.json` holds answers for the practice tests in Hyderabad, so the panel also works without Gemini. Run `npm run warm-desk` after changing the practice reports, crews or the instructions in [advice.ts](../src/advice.ts).

### SOS and alert sources

Every urgent or critical report enters the officer inbox on receipt, even without location, voice or a working alert feed. Acknowledgment removes it. The inbox polls every three seconds. The server derives duty, backup and command targets from the unacknowledged report's receipt time on each read. The default exercise thresholds are 60 and 180 seconds. Override them with `operations({file: ":memory:", exercise: true, escalation: {backupMs: 60000, commandMs: 180000}})`. These are simulation values. No real-world escalation procedure is implied.

The default drill adds a fictional gauge bulletin marked exercise. For an authorized gateway, set PEHARA_ALERT_URL to its HTTPS endpoint and PEHARA_ALERT_SOURCE to the expected source. The server fetches a complete JSON array independently of SOS submissions. Each item follows this [schema](../src/shared/alerts.ts), with ISO timestamps that span the current time for active alerts.

```json
[{"id":"sample-1","region":"hyderabad","hazard":"flood","headline":"Synthetic rising gauge","source":"Test gateway","severity":"moderate","issuedAt":"2026-01-01T00:00:00Z","expiresAt":"2026-01-01T01:00:00Z"}]
```

The fixed example is historical. A valid fresh gateway batch is tagged live. Invalid or failed refreshes and records older than five minutes become cached until expiry. An empty valid batch clears that provider's records. Exercise inputs are separate. A live label describes transport freshness only. Specific official provider access, conversion and authentication require a verified upstream gateway.

## Integration ownership

- **Zaraar #4** can implement production persistence behind [IncidentStore](../src/shared/incident-store.ts) and consume the regional queue. Keep owner digests private, enforce unique receipts per owner and clientReportId, and commit revisions, reservations and events atomically. Coordinate async interface changes with #3.
- **Sriram #5** can import [exerciseClient](../public/exercise-client.js) with the api object from public/app.js. Use submit, queue, inbox, get and update as in the example. Save clientReportId before sending. Poll get or queue for updates. Show the age of lastPosition.
- **Teja #3** owns routes and shared types. The [integrated drill](../README.md#run-the-integrated-reporting-drill) connects Gemini and written reports to v1. The separate legacy voice demo retains its original desk. Medical features remain waitlisted.

Run `npm run test:contracts` for HTTP checks and `npm run check` plus `npm test` for regressions.

## Several crews and the officer review

A recommendation in `GET /api/command` lists in `choices` the crews that can each take the whole group. When no single crew can, `choices` is empty, `team` lists every free crew that may help and `together` names the fewest that have room for everybody. The officer approves them in one decision: the `dispatch` command carries the first crew in `unitId`, the others in `more` and the same `review`. A crew that was rejected for a report cannot return as one of several. Suggestions from Gemini leave out rejected crews, crews on loan and reports whose access is marked as blocked.
