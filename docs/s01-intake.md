# S01 practice intake

Sriram owns intake and retries under #21. This integration uses Teja's T06 validators
from e241f32 and report reader from 5d1c807. It keeps the existing admin dashboard.
The monitoring APIs are available without replacing the dashboard with the watch panel.

## Existing clients

- POST /api/v1/resident/reports accepts the current resident payload, including an optional voice clip.
- POST /api/v1/reports accepts the existing practice ReportInput. On the combined phone listener the only permitted channel is app. Public submissions cannot claim a provider source.
- The owner and clientReportId identify a submission. Retrying the same payload returns the original incident with HTTP 200. A new submission returns 201. Reusing the receipt for different evidence returns 409.
- GET /api/command and GET /api/v1/inbox continue to show delivered cases and pending SOS independently of model processing.

## Officer-only simulation

The separate coordination desk has a channel simulator, a replay button and
processing status with revision-checked retry. It retains the last payload in
memory for replay, including the original delivery ID. The browser retries a missing or mismatched receipt, a timeout, HTTP 429 or a server failure up to three total attempts. Validation and permission errors require review. A reload clears the browser's replay button. Accepted incidents persist in SQLite.

The simulator posts to `/api/command/intake/deliveries` with officer authorization. This is an example of an interrupted practice call.

```json
{
  "simulated": true,
  "deliveryId": "call-77",
  "region": "hyderabad",
  "hazard": "flood",
  "priority": "urgent",
  "people": 4,
  "source": {
    "channel": "phone",
    "sender": "exercise-caller",
    "transcript": "Practice bridge, four people waiting.",
    "call": { "seconds": 12, "interrupted": true }
  }
}
```

For SMS and Telegram the source contains `text`, with the channel and fixture sender set to `sms` and `exercise-handset`, or `telegram` and `exercise-chat`. Only the predefined exercise identities are accepted. These strings provide no proof of an external sender's identity. The server derives a stable client UUID from the channel and delivery ID. A lost response can be replayed after restart. Changes to the original evidence produce HTTP 409. The legacy officer endpoint below still accepts its own explicit client receipt.

## Reader configuration for the standalone practice server

Readers are off by default. To test an approved local text model, configure
`PEHARA_LOCAL_CHAT_URL` as `http://127.0.0.1:PORT/v1/chat/completions` and
`PEHARA_LOCAL_MODEL` with the installed model tag. Only the original text and
extraction instructions go to this endpoint. Redirects are rejected. A response
of `{"complex":true}` requests Gemini review, subject to permission. Invalid
results or outages keep the original available to officers.

A Gemini key alone does not enable sharing. Each separately authorized exercise
requires an entry in `PEHARA_GEMINI_APPROVALS`, a JSON array of objects containing
the incident UUID in `incident`, its current integer `revision` and the exact
boolean `audio` flag. The existing gateway uses GEMINI_API_KEY. Never add secrets,
real reports or approval lists to source control. Leave these settings unset for
the local offline rehearsal. Changing settings requires a restart.

## Simulation API

Use the existing command login and session. POST /api/command/intake accepts a simulated
phone transcript, SMS or Telegram message. For example, this fictional delivery can
be replayed with the same UUID even after a change of duty officer.

```json
{
  "simulated": true,
  "channel": "phone",
  "clientReportId": "112df293-f07a-4924-954a-8462ae636188",
  "region": "hyderabad",
  "hazard": "flood",
  "details": "Practice call. Water rising near the bridge.",
  "people": null,
  "priority": "critical"
}
```

Phone maps to voice under the current shared contract. The simulation retains its
channel in the receipt namespace. Provider authentication, real calls and message delivery
belong to S06. Do not submit real resident information.

- GET /api/command/intake lists unacknowledged cases needing manual review, critical first.
- GET /api/command/intake/:id returns the processing status and any current reading.
- POST /api/command/intake/:id/retry requires the current incident revision, for example
  `{"revision":1}`. It requeues manual or stale work and never creates a second incident.

## Handoffs for #20

- **Z04**. The practice database installs a report_jobs table and queue_new_report trigger alongside incidents. The incident, job and any recording commit in one transaction. Pre-existing cases remain manual. Clearing practice incidents also clears their jobs. Preserve the trigger and foreign key in any migration or table rebuild.
- **Z01**. Inject `practiceReaders.local` with a `location` of `device` or `hosted` and a read function. It receives the saved ID, revision, report and abort signal. Return the proposed local reading with `by: "local"` and a model name, or `"complex"` for Gemini review. Hosted calls require explicit permission. The local adapter validates content against T06 and preserves provider metadata separately until #3 confirms the shared format. The legacy on-device Qwen callback still works.
- **T01**. Voice and complex text use readForReview. A server-provided canShare policy must explicitly permit the incident, revision and presence of audio before Gemini runs. Command mode has no live readers configured by default. Tests inject synthetic readers. The model cannot allocate units or change an officer decision.
- **Recovery**. A failed text call switches to Gemini if configured and authorized. The final reader retries transient errors after one and two seconds. Exhausted attempts use rules and manual review. Denied permissions stop processing. A process crash leaves a recoverable 35-second lease. Results must match the saved incident and revision. No structured contact metadata accompanies a Gemini request.

## Verification

Run `node --test tests/intelligence.test.ts tests/s01.test.ts`. The S01 suite uses
temporary SQLite databases and loopback HTTP. It checks the urgent report with both
models off, replay, persistence, permissions, stale processing, bounded retries, and
voice and text routing. Run `npm run check` and `npm test` for broader regression coverage.
