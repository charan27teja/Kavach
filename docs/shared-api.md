# Kavach exercise API v1

Use fictional data. This is an opt-in localhost exercise with one in-memory desk. Restarting clears all records and credentials. The legacy flood screens and dispatch records are separate. No external dispatch, Gemini, medical service or live alert integration is enabled here.

## Quick start

Use Node 24.22+ and npm. Run `npm ci`, then `npm run example`. The [runnable example](../scripts/exercise-example.mjs) starts a temporary server, submits [three regional fixtures](../data/exercise-reports.json), prints a complete response with event history and exits. Run `npm run exercise` for a persistent process at http://127.0.0.1:3100.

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

## Integration ownership

- **Zaraar #4** can implement [IncidentStore](../src/shared/incident-store.ts) and consume the regional queue. Keep owner digests private, enforce unique receipts per owner and clientReportId, and commit revisions, reservations and events atomically. Coordinate async interface changes with #3.
- **Sriram #5** can import [exerciseClient](../public/exercise-client.js) with the api object from public/app.js. Use submit, queue, get and update as in the example. Save clientReportId before sending. Poll get or queue for updates. Show the age of lastPosition.
- **Teja #3** owns routes and shared types. The [voice demo](../README.md#try-the-kavach-voice-agent) uses the same hazard IDs with its own report desk. Connecting voice to this API, alerts and production integration remain follow-up work. Medical features remain waitlisted.

Run `npm run test:contracts` for HTTP checks and `npm run check` plus `npm test` for regressions.
