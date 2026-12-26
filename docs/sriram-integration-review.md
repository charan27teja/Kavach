# Sriram integration review for #21

## Latest local verification on sriram

The tested worktree is uncommitted over `ac85be1` with Teja `e47eb81` and Zaraar `01b63d6` integrated. The earlier results below are historical. This pass used temporary practice databases and a separate [officer preview](http://127.0.0.1:3242/support) with [resident access](http://127.0.0.1:3243/resident?city=hyderabad&pehara=jal). The previous server on 3238/3239 retains its own data and earlier backend. No field mismatch was observed in the tested Suggestion and HelpRequest examples. The local handoff for #20 has not been posted.

| Assignment | Verified locally | Outstanding |
| --- | --- | --- |
| S01 | The original, job and receipt survive a lost response and restart. A failed transaction leaves no partial case. With readers disabled the officer gets manual review. | No external reader evaluation. |
| S02 | City, support, command and duty use the same ranking. The officer sees waiting headcount and evidence. Tests reject stale and concurrent decisions. | Live route access and field readiness require officer confirmation. |
| S03 | Followed synthetic drills continue sampling every five seconds while browsers are closed. Startup samples the current episode for persisted watches. Explicit receipt, backup acknowledgement, deduplication and stop-following passed. | No reconstruction of episodes entirely within server downtime. No verified delivery to a physical device. |
| S04 | Partial grants, escalation of the balance, owning-desk return, replay and competing reservations passed. | Rehearsal roster only. |
| S05 | Quick report and crew each get a scoped offline shell. Only resident reports queue offline. Crew pairing accepts a same-origin link and keeps task data out of the cache. Java origin and role checks passed for the [Android client source](../android/README.md). | No Android SDK, Gradle, APK or device run. Trusted HTTPS, physical QR, voice, GPS and background recovery need device checks. |
| S06 | The [practice delivery endpoint](s01-intake.md) validates channel-specific fictional senders, preserves interrupted call evidence and deduplicates across officers and restarts. The duty desk retries transient failures with the same ID. | Fixture identity is simulated. Provider authentication, signatures, real messages, calls and callbacks require separate approval and testing. |
| S07 | The support page now uses its role-filtered stream at `/api/support/live`, snapshot reload and polling fallback. Disconnected desks, scoped resident and crew updates and expired pairing passed. | Extended mobile network interruptions remain untested on hardware. |
| S08 | TypeScript passed. Node ran 447 tests with zero failures and zero skips. The two T06 tests passed separately. Three consecutive rehearsals passed 50 of 50 checks each, including concurrent approval and storage failures. | These are local automated runs. Three complete physical-device rehearsals and sustained production load remain untested. |

In the browser, submitting and replaying one simulated four-person SMS showed the same ID twice on the duty page. Support stayed at one case and four people waiting. Its report details showed the original, score, manual review and acknowledgement requirement. There was no automatic dispatch.

The mobile recovery test used a simulated browser outbox and real loopback HTTP with isolated SQLite. A voice report and a quick cyclone report survived an offline reopen after a simulated day, a dropped response, an incomplete receipt, a server restart and simultaneous retries by two tabs. The result was two cases, nine people waiting, two processing jobs and one unchanged synthetic audio attachment. Resident and crew received identical event descriptions after a partial pickup and route blockage. Both renderers passed a separate synthetic component check. Browser access became unavailable for the final mobile walkthrough. The running phone listener served the updated scripts and refused the admin page and command and support APIs.

### Observed synthetic load

Each round used six concurrent workers, 50 unique reports and ten replays. Every round stored exactly 50 original rows and 50 jobs. All 50 reached manual review with readers disabled. Each ended with zero pending jobs after draining. Peak depth is sampled at response times. The full regression suite ran alongside part of this rehearsal. These timings describe this machine during the run.

| Round | Median ms | p95 ms | Peak queue | Queue at last response | Errors | Lost | Duplicate rows |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 78.5 | 223.1 | 17 | 0 | 0 | 0 | 0 |
| 2 | 69.4 | 244.0 | 17 | 0 | 0 | 0 | 0 |
| 3 | 50.0 | 165.5 | 20 | 18 | 0 | 0 | 0 |

Use separate Node test processes. The monitoring fixture now represents the panel and the moved end-tests button as distinct elements. This fixed two mock failures from the first run without changing the dashboard. Local logs are in `tmp/sriram-completion-local` under `final.log`, `intelligence.log`, `round-*.log` and `load-*.log`.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node --test tests/intelligence.test.ts
node --test --test-concurrency=3 "tests/**/*.test.ts" "integration/*.test.ts"
foreach ($round in 1..3) {
  node --test --test-concurrency=3 "integration/*.test.ts" tests/practice-sync.test.ts tests/coordination.test.ts tests/resident-offline.test.ts tests/intelligence.test.ts tests/s01.test.ts tests/mobile-access.test.ts tests/watch-panel.test.ts
  if ($LASTEXITCODE) { throw "Rehearsal failed" }
  node scripts/intake-load.ts --team
  if ($LASTEXITCODE) { throw "Synthetic load failed" }
}
```

## Local sync for #21 after updates #30–32

The uncommitted worktree on `sriram` at `ac85be1` includes Teja `e47eb81` and Zaraar `01b63d6`. The combined server shares one officer history across the two support routes. The control room follows crew updates without generating automatic pickups. Test resets can archive server fixtures only.

TypeScript passed and Node 24 ran 439 tests with 439 passes and no skips using separate test processes. The shared-process attempt was invalid because the water-level test replaces global fetch. The new combined support test verifies delivery, acknowledgement, deduplication and resident evidence after a test reset. Installed ws was 8.23.3. The incoming lockfile specifies 8.23.4, which was not installed or verified. The local preview uses isolated practice data on officer port 3238 and resident port 3239. No external provider or live action was tested.

## Earlier scope and baseline

Sriram owns S01–S08, 30% of project effort. This review covers the local, uncommitted changes on `sriram` over `ac85be1`, including Teja's `04fdd57` monitoring and Zaraar's `96852f5` coordination work. It uses the local copies of plans #3, #4, #21 and coordination #20. No remote refresh, comment, commit, deployment or provider connection was made during this review.

The running test preview uses a fresh, independent directory and browser origins. The earlier rehearsal on 3230/3231 keeps its own database. Real data and unsent reports were not migrated. This is an officer role simulation on one machine. Anyone with access to the officer listener can select a rehearsal role. Never expose it publicly. External warnings, evacuation orders and operational dispatch remain disabled. Medical services remain waitlisted. Fire is absent from the four practice selectors.

## Assignment status

| Task and effort | Existing work verified | Added or corrected here | Remaining scope |
| --- | --- | --- | --- |
| S01 · P0 · 5% | SQLite commits original, evidence, audit and queue job together. Retry leases, manual review and checks on provider permission already existed. | Combined intake validates channels. Quick reports reuse resident identity and outbox. Processing state reaches officer lists. Tested rollback, redelivery, restart and abandoned jobs. | Local practice acceptance passed. Qwen and Gemini routing used mock readers only. No external model quality, latency or availability claims. |
| S02 · P1 · 5% | The duty desk ranked reports and checked availability. Admin used an independent distance sort. | One practice ranking now supplies the control room, duty queue and regional city review. Officer changes, rejection, access blocks and stale approvals use the shared reservation transaction. | Practice crews have equipment and capacity records. Access requires officer confirmation. No live route, personnel qualification or road telemetry is assumed. |
| S03 · P0 · 4% | Persistent attempts, retry policy, backup, command and officer history existed. | City and command receipts use one transaction. Acknowledgement never invents a delivery timestamp. Other cities have scoped warning desks. Stale and repeated actions, escalation, restart and history were tested. | This records internal practice receipts. Drill sampling is driven by open rehearsal views. There is no live warning service or verified device delivery. |
| S04 · P0 · 4% | Shared reserve decisions, urgency, shortfall, movement, ownership checks, exclusive booking and return were covered. | Two disconnected desks now replay the same transfer decision and agree after restart. | Locally verified with exercise units. An arrived reserve still needs an officer decision for any assignment. |
| S05 · P1/P2 · 4% | Resident voice, optional GPS, receipts, offline storage, crew acceptance and pickup already existed. | Corrected the crew browser pairing route. Added explicit arrival at the practice pin, device expiry handling and scoped updates. A crew position changes no headcount by itself. | Physical HTTPS/QR, microphone and GPS checks on separate devices, longer offline sessions and native Android remain. The quick page requires an initial connection. The resident page can retry its saved submissions. |
| S06 · P2 · 3% | Simulated SMS, Telegram and interrupted call evidence retain delivery IDs. | Verified rejection of simulated channel claims on public quick intake. | Approved adapters, sender verification, signatures, real provider status, callbacks and interrupted calls are untested. No credentials or live traffic. |
| S07 · P0 · 2% | Only the duty view followed the existing durable event sequence. Other views polled. | Applied role and region filters to command, duty, regional, resident and crew streams. Added reconnect, heartbeat timeout, polling and visible status. City crew pins use reported positions. Tested real loopback streams, paired expiry and simulated browser transport faults. | Longer multi-device outages and app backgrounding on phones remain unverified. Pairing expires on process restart and requires a fresh officer link. |
| S08 · P0–P2 · 3% | Existing tests covered duplicates, role restrictions, stale decisions and competing approvals. | Added integrated failure tests and an isolated team load mode. | Repeated automated rehearsal is separate from three complete physical-device walkthroughs. Sustained load and external dependencies remain unverified. |

## S02 follow-up on the same working tree

The [resident page](http://127.0.0.1:3235/resident?city=hyderabad&pehara=jal) and [control room](http://127.0.0.1:3234/admin?city=hyderabad&hazard=jal) use a new isolated practice database. The earlier P0 preview remains separate. In Simulation, review a report and open **Who goes?** in the existing crew chooser for the score, assessment and rejection action. Selecting another crew requires a new pin and access confirmation. Only the final Send action requests the assignment. The [duty desk](http://127.0.0.1:3234/coordination.html) retains its existing approval controls. The [city view](http://127.0.0.1:3234/coordination?city=hyderabad) shows the same order, reasons and alternatives in the existing report details. State and national desks retain their limited scope.

Ranked reports use priority, outstanding people, confirmed mobility needs, confirmed deterioration, then oldest receipt. Unknown counts require review. The smallest eligible crew is suggested, with name and ID breaking ties. Boats serve flood incidents and ground teams serve earthquake, cyclone and landslide incidents. No assignment follows from a suggestion. An officer has to confirm route access and the pin. No available crew produces advice to review support options without automatically requesting any units.

The T06 Suggestion stays compatible with the four-field wire score. Confirmed mobility is in its evidence and the local score breakdown. The review ID changes with the incident revision, assessment, rejection or eligible choices. The browser sends that ID with its officer decision. Earlier manual exercise clients still require a current incident revision, an explicit officer dispatch command, a verified point and a currently eligible crew. Such decisions are recorded as manual. An audit failure rolls back the booking.

Run `node --test --test-isolation=none integration/rescue.test.ts` for the five dedicated S02 checks. They cover ranking and permissions, all four hazards, alternate selection, rejection, reminders, stale transfers, restart, concurrent approvals, simulated audit failure, missing locations, late pins, linked witnesses and withdrawals.

On the working tree over `ac85be1` all five S02 checks passed three consecutive runs. The final regression checks passed 309 tests together and one mock subprocess recovery test separately. The first combined run exposed an ordering assumption in the new event test. It now matches the officer review event by sequence even when asynchronous report processing publishes first. TypeScript, 17 browser script syntax checks and whitespace checks passed. HTTP checks confirmed that the resident page and offline scripts loaded and the phone listener refused officer routes. The test used no external service.

## P0 verification evidence

All tests used temporary data or in-memory fixtures and existing dependencies. The integration tests use loopback HTTP, SQLite, a deterministic drill clock and fictional reports. Browser transport tests use controlled streams and simulated storage. No real resident information is needed.

- On Node 24.19 the full suite passed 305 of 305 tests with none skipped. Three consecutive runs of the 25 focused tests passed without code changes. The two T06 intelligence contract tests also passed separately on the same working tree. TypeScript, syntax checks on all 16 changed browser scripts and `git diff --check` passed.
- In Chrome the new, independent practice preview opened in Live with feeds off. Simulation, the Hyderabad regional view and Telangana state each showed 7 open cases and 53 people waiting. Returning to the hidden control room tab restored Connected. The earlier 9 cases and 71 people were observed by the user on a different database.
- A failed job insert rolled back the original, decision and event together. Retrying an urgent submission twice produced one incident, one receipt and one job. An expired processing claim recovered after reopening the database with both readers disabled.
- The alert test confirmed delivery, retried, escalated, rejected the old desk and accepted the backup acknowledgement once. A later restart kept the same history. A separate unanswered alert escalated to command. A direct acknowledgement left the independent delivery field empty.
- After the city and duty streams disconnected, the state desk approved two teams. Resubmitting that approval returned HTTP 409 without generating another event. Both desks replayed the same event ID after restart and loaded the same approved request at revision 2. Subsequent movement had a higher ID. A role change closed the old stream.
- Partial pickup of two of six people left four on the crew and resident views. The second unrelated case remained separate. City and state totals agreed at ten. The state received aggregate counts without the original text or position. The crew device expired and could no longer read its assignment.
- The synthetic team load run made 60 submissions, including 10 retries, with six concurrent workers. It stored 50 unique incidents with zero HTTP errors and zero accepted reports lost. Receipt latency was 41.1 ms at p50 and 191.5 ms at p95. Sampled peak queue depth was 25, depth at the last receipt was 12 and final depth was zero. All 50 reached manual review with both models off. These are local observations from one run.

## Repeatable local checks

Run from the project directory with the existing Node 24 setup. Each test creates its own temporary exercise database.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node --test --test-concurrency=2 --test-reporter=spec "tests/**/*.test.ts" "integration/*.test.ts"
node scripts/intake-load.ts --team
foreach ($round in 1..3) {
  node --test --test-isolation=none integration/p0.test.ts integration/team.test.ts tests/practice-sync.test.ts tests/coordination.test.ts tests/resident-offline.test.ts tests/intelligence.test.ts
  if ($LASTEXITCODE) { throw "Rehearsal failed" }
}
```

For manual testing use the [rehearsal guide](../integration/README.md). Use only fictional details. For the isolated running preview open [the control room](http://127.0.0.1:3232/admin), [city and state](http://127.0.0.1:3232/coordination), [duty desk](http://127.0.0.1:3232/coordination.html) and [resident](http://127.0.0.1:3233/resident?city=hyderabad&pehara=jal). Ports 3232 and 3233 here are overrides for the review.

1. Compare Live with Simulation. Check that only Simulation offers the Desks menu. Match the same city and hazard when comparing counts. The regional view aggregates hazards.
2. Submit a fictional urgent resident report offline after the resident bundle is ready. Reopen the same origin, reconnect, then check the receipt and original. For a quick text report, use My reports on the same origin to inspect any unconfirmed submission.
3. Confirm delivery of a practice alert. Wait for backup escalation and try the earlier desk, then acknowledge at backup. Inspect the recorded attempts, delivery events and recipient in history.
4. From city request four teams, approve two at state and escalate two. Disconnect both observing desks before the decision. Reconnect and check request IDs, revisions and booking counts. Verify only the owner can record return.
5. Review a pinned practice report and approve a capable crew. Pair a crew, accept, report blockage, clear the route and report arrival. Record a partial pickup. Compare the remaining count and last recorded position across authorized views. Verify no second assignment is possible while booked.
6. For a restart rehearsal use the same isolated directory, keep the database and matching key together, then re-pair the crew. Check that the resident receipt, transfer revision and warning history remain stable.

## Local handoff for #20

The shared HelpRequest payload remains unchanged. Routing metadata stays separate. The added stream paths are `/api/command/live`, `/api/coordination/live` and `/api/v1/live` alongside `/api/command/coordination/live`. Streams carry only numeric IDs and topic names. Clients refetch authorized snapshots on connect and reconnect. The watch response includes recipient, attempts and separate receipt times for routed alerts. Existing acknowledgement requests remain valid. Confirm the shared suggestion fields and ownership of provider validation before connecting external inputs. This handoff has not been posted.
