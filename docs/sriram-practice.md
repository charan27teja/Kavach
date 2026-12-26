# Sriram practice handoff for #21

For the current combined dashboard see the [rehearsal guide](../integration/README.md). The results below describe the earlier standalone build.

These checks cover the local, uncommitted sriram worktree based on b3cc5b0, with
Teja's shared contracts e241f32 and monitoring code from 5d1c807. Teja's newer
04fdd57 dashboard was reviewed separately. The reserve integration uses the two
shared storage modules from Zaraar's 00d4353 (#27). The original admin entry stays unchanged.
No updates or results were posted to GitHub.

## Run a local rehearsal

Use Node 24 and the existing project dependencies. Run `node scripts/coordination.ts`
and open [the city desk](http://127.0.0.1:3216/coordination.html). This loopback server
uses its own var/coordination.sqlite and key. It starts no environmental or messaging
providers by default. The restricted phone preview on port 3217 shares the same
database. Port 3215 is a separate exercise. Use fictional data throughout.

1. Start a flood drill with **Test flood alert**. Confirm delivery and leave it unanswered.
   Open the [backup desk](http://127.0.0.1:3216/coordination.html?seat=backup).
   After 45 seconds, acknowledge there. Inspect the history after the 90-second command
   threshold. No more attempts should appear. Repeat without answering to see command escalation.
   The default retry interval is 15 seconds, with three attempts per stage. These are
   simulated inbox attempts and explicit receipts. No messages leave the computer.
   Alternatively, expand **Simulated hazard readings** on the duty desk. Check flood,
   earthquake, cyclone and landslide measurements against their thresholds. Route an
   active alert once. The same watch ID should appear only once in duty history.
2. Add two practice teams and request four. Select two teams and approve, then escalate
   two. Verify that the [state desk](http://127.0.0.1:3216/coordination.html?seat=state)
   sees the balance. Grant one from a state team and escalate the last one to the
   [national desk](http://127.0.0.1:3216/coordination.html?seat=national).
   Only the granting desk can record its unit's departure, arrival and return.
   A returned unit reappears in the roster. An unavailable unit cannot also be dispatched.
   Repeat with a new request and a future deadline. After two local grants choose
   **Request 2 from state reserves**. On the state desk select one reserve, give a reason,
   check **Send only the shortfall to national** and choose **Record decision**.
   Check that national sees one team with the original urgency and deadline. Return
   each grant at its supplying desk. Sending to reserves locks the original request
   against a second escalation through the practice roster.
3. Add two practice boats. Submit a fictional flood rescue for four people with a map pin
   in the [resident view](http://127.0.0.1:3216/resident?city=hyderabad). Acknowledge the
   report in Rescue review. Check the original and assessment. A confirmed blockage removes
   suggestions. Clearing it permits review again. Try rejecting the suggested boat or choosing
   an alternative. Only approve after verifying both the location and access.
4. Open the assigned crew link from the practice page. Accept the task, mark a blockage,
   clear it and record two pickups. Verify that two people remain on both the resident receipt
   and the crew assignment. The original admin dashboard runs automatic practice crews, so keep
   that page closed on this rehearsal port during a manual crew test.
   For separate device access use **Resident device access** and **Pair crew device**
   on the city desk. Open the latter link once and try to reuse it in another tab.
   A code expires after two minutes. The paired tab keeps its credential only for
   that session, for up to four hours. Restarting the service invalidates pairings.
5. Disconnect two tabs and change a transfer in another. Reconnect and compare latest revisions
   and free units. Restart with the same database and check the receipts and alert history.
   Stale actions should fail and require another review.
6. In **Rescue review**, expand **Simulate a message or interrupted call**. Submit
   each channel separately. Replay before switching channels. Check that the same
   receipt is returned and only one original is listed. The phone sample is a
   partial transcript with a 12-second interruption. Use **Check processing** before
   acknowledgement. With no readers configured expect manual review. Retry processing
   and check again. No second incident or dispatch should appear.

## Phone preview and HTTPS

Open [resident practice](http://127.0.0.1:3217/resident?city=hyderabad&pehara=jal).
Check **My reports** for **Offline access ready**, return home, go offline,
send a fictional report, reopen the same URL,
then reconnect. Confirm one receipt and one original on the desk. Receipts and unsent
reports are specific to the browser origin. Keep a draft on its original port.

Both listeners bind to loopback by default. For a separately approved device drill,
set PEHARA_PHONE_ORIGIN to the trusted HTTPS origin without a trailing slash,
PEHARA_PHONE_BIND to that interface's IPv4 address and PEHARA_TLS_CERT and PEHARA_TLS_KEY
to local PEM file paths outside the repository. The phone port must differ from the
officer port. QR codes are shown only for a non-loopback HTTPS origin. The phone
listener denies practice login and officer routes. No public tunnel is needed.

## Observed results

- TypeScript and all 277 project tests passed on the local worktree. Both
  intelligence contract tests also passed independently with no field mismatches.
- A temporary localhost certificate verified TLS 1.3 with a successful resident
  request and a 404 on the command route. The certificate and key were removed.
  No system trust settings were changed.
- Three consecutive runs of the following 17 checks passed without code changes.
  These are automated HTTP, SQLite, simulated reader and offline client tests.
  They do not establish three complete physical-device rehearsals.
- The browser displayed the simulated duty alert, delivery receipt, escalation to backup,
  four-team request and two available practice teams. No public action or real dispatch occurred.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node --test --test-concurrency=3 --test-reporter=dot "tests/**/*.test.ts"
foreach ($round in 1..3) {
  node --test --test-isolation=none tests/s01.test.ts tests/coordination.test.ts tests/mobile-access.test.ts tests/intelligence.test.ts tests/resident-offline.test.ts
  if ($LASTEXITCODE -ne 0) { throw "Rehearsal failed" }
}
node scripts/intake-load.ts
```

The load script sends 50 synthetic urgent reports and 10 retries with six concurrent workers
to a temporary SQLite database. Latencies measure the HTTP receipt. Queue depth is sampled at
response time. The final sample may include work still waiting for manual fallback.

| Local run | HTTP errors | Unique stored | Accepted lost | p50 | p95 | Peak sampled jobs | Jobs at final receipt |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Initial | 0 | 50 | 0 | 99.5 ms | 215.9 ms | 12 | 0 |
| After crew integration | 0 | 50 | 0 | 52 ms | 243.4 ms | 19 | 11 |
| After reserve and phone integration | 0 | 50 | 0 | 68.3 ms | 241.2 ms | 12 | 2 |

The contested reservation test checks a repeated approval, a dispatch attempt against
an already reserved unit, and reassignment after return. No double booking was observed.
The load script does not measure real network latency, sustained throughput or live model time.

## Remaining dependencies and decisions for #20

- S01 and S06 need approval and credentials for any hosted text, Gemini, telephony or
  messaging adapters. No real traffic was sent. Confirm the local model tag with Teja
  and Zaraar. Simulated call evidence supports deliveryId and call fields for interrupted
  transcripts. Provider signatures and actual interrupted voice calls are unverified.
- S02 uses an ordered comparison of immediate danger, headcount, confirmed mobility
  needs, worsening conditions and waiting time. Unknowns receive no added weight.
  The regional city review, duty queue and control room now use the same ordering.
  The T06 Suggestion includes mobility in its evidence and the local score shows
  it separately. Route suitability requires a human check. See the
  [integration review](sriram-integration-review.md) for the S02 rehearsal.
- S03 accepts a current drill alertId from the Hyderabad watch API through an explicit
  practice POST to /api/command/coordination/notifications. The flood test button uses
  a labelled synthetic peak. Confirm the eventual per-hazard integration with Teja.
- S04 retains practice_loans for the command roster and uses #27 desk_units for
  reserve referrals. The parent ID and urgency accompany the T06 HelpRequest.
  Review the five overlapping #27 files before merging the two branches. Do not treat an arrived
  unit as dispatched. A separate officer decision is still required.
- S05 needs a trusted LAN certificate, a physical QR scan and native Android work.
  The resident web manifest and service worker are available on loopback. The practice switcher
  simulates authorized seats under one local administrator. It is unsuitable for
  operational identity, public access or deployment.
- S07 uses authenticated fetch streams, SQLite event IDs, scoped snapshots and polling.
  Check longer network interruptions, browser fallback and multi-device operation before
  deployment. S08 still needs a full rehearsal with approved adapters and devices.
