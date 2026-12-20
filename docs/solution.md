# Solution and evidence

## Requirements derived from the exam journey

A candidate needs a single fee decision, one usable seat and a verifiable ticket. A scanning hub needs to reconnect without restarting a batch. The board needs to correct a key without losing the original evaluation. A candidate needs to see why a mark changed. Each retry must preserve the business identity of the original operation.

The review implementation prioritises scenarios 1, 2, 4, 7 and 10. It also exercises scoring process failure in 11. Results below describe local, reduced-scale tests. A successful test does not establish an invariant under every possible failure.

## Architecture

```mermaid
flowchart TD
  UI["React portal"] --> Web["Web server and role sessions"]
  Web --> A["Applications"]
  Web --> L["Logistics"]
  Web --> R["Results"]
  A -->|charge| G["Gateway simulator"]
  G -->|callback| A
  A -->|confirmed roster| Q["Redis and BullMQ"]
  L -->|ticket request| Q
  R -->|grade request| Q
  R -->|upload parts| M["MinIO"]
  R -->|queued sheets| DB["PostgreSQL"]
  A --> DB
  G --> DB
  L --> DB
  Q --> S["Seat worker"]
  Q --> C["Card worker"]
  Q --> I["Scan worker and dispatcher"]
  Q --> V["Score worker"]
  S --> DB
  C --> M
  C --> DB
  I --> M
  I --> DB
  I -->|dispatch| Q
  V --> DB
  QR["Public QR verifier"] --> DB
```

The web server keeps the selected identity in a session. It makes synchronous HTTP calls to the three services. An operator triggers allocation, ticket issue, grading and release. A queue acknowledgement means work was accepted. The portal reads the resulting state separately.

| Boundary | Responsibility and reason |
|---|---|
| Applications | Candidate, application and payment records stay together so a fee confirmation and application transition can commit together. The gateway owns a separate charge ledger. |
| Logistics | Inventory, assignments and card state share the exam identity. A seat worker serialises competing runs per exam. A separate PDF worker can scale without holding the allocation lock. |
| Results | Owns the roster, sheets, key revisions, marks and release flag. Image decoding and cohort scoring have different retry costs and separate worker pools. |
| Shared infrastructure | Prisma manages application models. SQL manages additional schemas and specialised locks. One PostgreSQL instance simplifies review and creates a common failure point. Redis delivers work. MinIO holds binary files. |

## Decisions and unresolved trade-offs

1. **A payment timeout means uncertainty.** Keep PENDING and return HTTP 202 on the internal submit path. Reuse the application-derived fee key. The simulator retains one charge. A successful callback sets payment SUCCESS and application CONFIRMED together. Replaying that success returns DUPLICATE. An absent callback needs reconciliation. There is no independent settlement loop for contradictory provider records.
2. **Reserve accessible capacity during preference rounds.** Everyone tries choice one before choice two. Within a round use application time, then application ID. Choose the lowest suitable tier and preserve ground-floor and scribe capacity. Within a tier sort by shift, centre and seat number. This is deterministic for the three supported districts. It does not optimise total travel distance. Insufficient supply aborts the whole run. The board would need to decide overflow policy.
3. **Freeze the allocation input.** Lock the exam row with `SELECT FOR UPDATE`, check existing assignments and rely on uniqueness for candidate and physical seat. This limits parallelism within one exam. New portal profiles use isolated practice exams. The bulk planner is exercised separately.
4. **Recover across two stores.** PostgreSQL cannot atomically commit a MinIO write. A ticket token gives one object location. On retry the worker can find a written PDF and finish the pending database update. A revoked token fails verification. An existing file alone does not authorise a download.
5. **Prefer complete evidence over a publication deadline.** The first roster registration fixes candidate identities and shifts. A matching replay is safe. A conflicting upload is rejected. Wait for every member to be READY. Human adjudication of a missing or unreadable sheet remains an open policy decision. Reviews block the cohort.
6. **Keep both scores.** Lock the scoring exam and check the cohort and key before reuse. Each revision is a transaction including its input snapshot, scores and audit. A crash rolls back the incomplete revision. Large cohorts make this expensive. Production could stage batches under a revision ID and atomically publish a checked manifest.
7. **Gate release explicitly.** Admin release checks roster size, ready sheets, final scores and matching candidate, shift, sheet, image and answer data. It is manual per group. An announced-time gate, post-release correction process and department delivery remain open.
8. **Separate delivery from publication.** A single capped SMS provider cannot meet the requested deadline. Budget for another channel and delivery receipts before promising coverage. See [capacity estimates](operations.md#capacity-planning).

## How to explain a changed mark

A correct answer earns 1, an incorrect answer loses 0.25 and a blank earns 0. Any accepted option in a multi-answer key earns full credit. The demo awards 1 for a dropped question even if blank. Each scoring run recomputes population statistics for every shift and the full cohort.

```text
normalised = round(overallMean + (raw - shiftMean) / shiftSD * overallSD, 2)
```

If the shift standard deviation is zero, use the overall mean rounded to two decimals. A change in the cohort statistics can alter the normalised mark even with an unchanged raw mark.

In the ten-sheet fixture TEST-1 answered D on question 1. The key changed from A to A or D, so the contribution rose from −0.25 to 1. Question 13 was blank and then dropped, adding 1. The raw score rose from 0.25 to 2.50. The normalised score rose from 0.32 to 1.86. The changes explain the raw gain of 2.25. Normalisation explains why the displayed gain was 1.54.

## Scenario coverage

Numbers in the runner column are arguments to `npm run scenario --` in the web container. A dash means no dedicated passing scenario. See [commands](../README.md#reproduce-the-checks).

| # | Status | Runner | Evidence or gap |
|---|---|---|---|
| 1 | Verified in local testing | 1 | Timeout, PROCESSED then DUPLICATE after about 3 seconds, one ₹500 charge. An isolated Docker retest with the corrected gateway timer also passed. The duplicate callback arrived after 3,600,005 ms and was classified as DUPLICATE. Exactly one INR 500 charge was recorded. |
| 2 | Pass at reduced scale | 2 | 36 distinct assignments across three centres and shifts. Concurrent replay reused allocation. 37 applicants left zero partial assignments. 100 seeded sequences of 40 planner actions. |
| 3 | Missing | — | Centre cancellation, selective reassignment, reissue and notification. |
| 4 | Pass at reduced scale | 4 | Killed the worker at five PDFs and four ready rows. Recovered ten readable cards with no duplicates or omissions. Rerun queued zero. Withdrawn test token INVALID. |
| 5 | Missing | — | Priority photo correction and replacement ahead of bulk jobs. |
| 6 | Partial | journey | Ready state and PDF download checked. No burst test during issuance. |
| 7 | Pass at reduced scale | 7 | Preserved 11 parts, uploaded nine remaining, rejected a damaged part. Hub B replay retained ten IDs and images. Checked 1,500 answers. |
| 8 | Partial | — | REVIEW exists. No completed human resolution workflow. |
| 9 | Missing | — | ₹100 objections and exactly-once refunds. |
| 10 | Pass at reduced scale | 10 | Three corrections and one withdrawal. Checked 20 scores across two versions, three shifts and question deltas. Concurrent V2 request reused work. |
| 11 | Pass at reduced scale | 11 | Groups of 7, 9 and 13. Killed isolated scoring workers halfway and before commit. Zero partial V2 rows, followed by recovery and reuse. |
| 12 | Partial | journey, load | Hidden before manual release. No timed gate, independent results projection or dependency outage proof. |
| 13 | Missing | — | SMS rate limiting, missing receipts, fallback and per-channel deduplication. |
| 14 | Missing | — | Post-publication reranking and reliable signed department delivery. |
| 15 | Missing | — | Late attendance and absent-candidate quarantine. |
| 16 | Partial | — | Bad images can enter REVIEW. No alert and continued-processing acceptance test. |
| 17 | Missing | — | Mixed-version deployment and compatibility tests. |
| 18 | Missing | — | Merit list and replay after deletion. Future ordering would use normalised score descending, wrong count ascending, then earlier birth date. |

## Invariant review

| # | Evidence boundary |
|---|---|
| 1 | Charge deduplication tested. Refunds absent. |
| 2–3 | Capacity, unique seats and repeatability tested on generated planner inputs and a small persisted roster. Randomised checks do not simulate database races. |
| 4 | Fixed interruption and duplicate upload tests plus per-revision uniqueness. Random upload interleavings and storage loss remain untested. |
| 5 | Sheet identity, image location and digest, extracted answers, versioned definition and normalisation statistics are retained. Long-term image retention is operational. |
| 6 | Completeness checked, announced minute unenforced. |
| 7 | V1 and V2 retained with reasons before release. Later publication revisions and department updates missing. |
| 8 | Revocation verified for a ticket. Full replacement and selection invalidation missing. |
| 9 | Notification invariant unsupported. |
| 10 | Journey checks role denials and another candidate session. Staff profile access is trusted. No comprehensive privacy audit. |

## Known limitations and AI use

The simulator and generated PNG grids model selected failures. They do not represent a banking integration or general optical recognition. The seeded PDF can lack a photo. The normal web cohort contains one registered candidate and synthetic peers, default ten total, configurable from 3 to 50. The CLI uses distinct fixtures. No global transactional outbox, general dead-letter service, distributed tracing, controllable clock or enforced per-service database privileges are claimed. Web sessions are process-local. Use synthetic data only.

I used ChatGPT and Codex for design explanations, substantial implementation and test generation, debugging and documentation. I checked the output with TypeScript checks, builds, PostgreSQL queries, repeated requests, injected failures, a local fresh-clone review, the portal journey and Docker test runs. The scoring tests compare stored results and question deltas. These checks cover the cases above. They do not establish independent security review, full-scale capacity or the missing scenarios.
