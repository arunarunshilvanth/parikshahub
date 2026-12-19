# Local operations and capacity

## What is running

One Compose project on one Docker host. The web container publishes loopback 5174 and the QR verifier 5006. Applications, Logistics, Results, the payment simulator, four worker roles and the data services stay on the Compose network. PostgreSQL 17, Redis 7, MinIO, local keys, accounts and test reports use named volumes. This is a review installation without public hosting, failover or managed backups.

Use the [fresh start instructions](../README.md#start-from-a-fresh-clone). The prepare job creates keys, deploys migrations, prepares tables and storage and seeds a waived applicant. Results initialisation obtains PostgreSQL transaction advisory lock (709, 8), applies scan SQL before scoring SQL and commits. The same setup runs in the relevant Results processes. Web health includes a login, service reads and PDF retrieval.

```powershell
docker compose -f compose.review.yaml ps -a
docker compose -f compose.review.yaml logs --tail 60 prepare web gateway seats cards scans scores
docker compose -f compose.review.yaml exec -T web node review/smoke.mjs
docker compose -f compose.review.yaml exec -T web npm run qa:all
```

Expect prepare to exit 0. Check its logs before restarting anything if dependent services are blocked. Keep named volumes. A volume on this host cannot protect against host loss. Before any real use, plan encrypted database backups, object version retention and a tested coordinated restore.

## Failure drills

Use synthetic data and one suite at a time. Each command below runs its own fixture.

```powershell
docker compose -f compose.review.yaml exec -T web npm run scenario -- 1
docker compose -f compose.review.yaml exec -T web npm run scenario -- 2 2026
docker compose -f compose.review.yaml exec -T web npm run scenario -- 4
docker compose -f compose.review.yaml exec -T web npm run scenario -- 7
docker compose -f compose.review.yaml exec -T web npm run scenario -- 10
docker compose -f compose.review.yaml exec -T web npm run scenario -- 11
```

| Failure | First check | Safe recovery and expected result |
|---|---|---|
| Gateway timeout | Compare application, payment key and simulator charge reference. | Keep PENDING until verified. Retry only with the original fee key. Reconcile one 50,000-paise charge, one SUCCESS payment and a CONFIRMED application. Escalate discrepancies before further collection. |
| Concurrent seat runs | Compare frozen input with assignments and physical seat inventory. | Replay identical input. Expect one seat per candidate and no repeated physical seat. Investigate capacity failures before resubmission. |
| PDF exists, readiness missing | Compare pending token to its object. | Restart worker and retry pending issuance. The isolated kill test expects ten readable files, ten completed tickets, no duplicates. Never restore a revoked card by hand. |
| Interrupted scan | Read the manifest and missing indexes. | Send only missing parts. Preserve conflicting originals for review. Check digest, final image, answer length and READY count. |
| Redis unavailable | Check Redis health, persistence and pending PostgreSQL rows. | Restore broker, let scan polling resume, reconcile other jobs against durable records and republish missing work by the original identity. |
| Worker dies during V2 | Check roster, V1 count, V2 count and failed jobs. | Let the stalled job return. Expect zero partial V2 writes, then a full revision. Recheck per-question deltas, shift statistics and image references before manual release. |

### One-hour callback replay

The default duplicate arrives about three seconds after the first processed callback. For the longer drill use a separate, otherwise idle stack with unused ports. Keep Docker, web and gateway running for over an hour. The example uses PowerShell and separate project, image and ports.

```powershell
$env:PH_REVIEW_LATE_MS = "3600000"
$env:PH_WEB_PORT = "5184"
$env:PH_QR_PORT = "5016"
$env:PH_IMAGE = "phhour-node:local"
docker compose -p phhour -f compose.review.yaml up --build --wait --wait-timeout 300
docker compose -p phhour -f compose.review.yaml exec -T web npm run scenario -- 1
```

Look for PROCESSED then DUPLICATE after approximately 3,600,000 ms and one charge. A start banner alone is inconclusive. A simulator restart can discard the replay timer. After recording evidence, stop that project with `docker compose -p phhour -f compose.review.yaml down` and close this PowerShell session to clear its overrides.

## Scale and drain

```powershell
docker compose -f compose.review.yaml up -d --no-deps --scale cards=2 cards
docker compose -f compose.review.yaml ps cards
docker compose -f compose.review.yaml up -d --no-deps --scale cards=1 cards
```

Use the same pattern for seats, scans or scores. More scoring replicas help independent exams. Within one exam, database locking serialises revisions. A single large roster consumes memory and can hold locks for a long time. Scaling web would first need shared sessions or a routing policy.

For backlog B, c replicas, measured per-replica completion rate μ and incoming rate λ, drain seconds ≈ B / (c × μ − λ). If the denominator is zero or negative, backlog does not drain. For example, 12,000 jobs at 4 replicas × 20 jobs/s less 30 arrivals/s take about 240 s. This is a planning example. Measure completed jobs and retries under actual storage limits before scaling.

## Result lookup measurements

Run `docker compose -f compose.review.yaml exec -T web npm run qa:load`. The latest report is `/app/checks/local/load.json` inside web. The runner creates a ten-person cohort, scores both keys, checks hidden state and releases it. It compares every response to the baseline from the private Results POST `/internal/portal/status`. This bypasses the web session, Applications, Logistics, browser and public network.

Each stage runs a closed loop for about five seconds with a 20,000-request cap and a five-second request timeout. Cells show successful requests per second / p95 latency in ms. The p95 is the time at or below which 95% of successful requests finished. All four recorded runs reported zero failed requests.

| Run | 1 client | 5 clients | 15 clients | 30 clients | Requests |
|---|---|---|---|---|---|
| [Local host](benchmarks/result-lookups.json) | 107.35 / 12.63 | 407.66 / 15.64 | 593.94 / 34.36 | 645.11 / 58.39 | 8,801 |
| [Review Docker](benchmarks/docker-result-lookups.json) | 256.70 / 5.91 | 734.56 / 11.50 | 1100.76 / 23.92 | 1301.27 / 33.49 | 16,997 |
| Fresh clone, terminal observation | 282.18 / 4.99 | 759.33 / 10.82 | 1169.82 / 20.04 | 1134.21 / 40.16 | 16,750 |
| [Roster-aware Docker](benchmarks/ph12b-result-lookups.json) | 208.39 / 7.64 | 643.37 / 12.93 | 744.77 / 31.97 | 1024.13 / 41.92 | 13,137 |

In the fresh clone, doubling concurrency from 15 to 30 nearly doubled p95 while throughput fell. This suggests saturation. Inspect query timing, pool waits, CPU, event loop delay and the load generator before identifying a cause. A hot ten-person dataset and short local runs cannot establish public capacity.

## Capacity planning

- **Tickets** — 900,000 downloads over 48 hours average 5.21/s. Assuming 250 KiB each, one download apiece transfers about 215 GiB. A tenfold burst is about 52/s. Pre-generate, watch PDF CPU and object throughput, and keep download traffic separate from generation. In this build downloads pass through the application stack. Protect access and revocation if adding short-lived object links.
- **Scanning** — 200,000 sheets in an assumed eight-hour night average 6.94 sheets/s. At an assumed 1 MiB each that is about 195 GiB before temporary parts. Monitor upload retries, storage growth and decoding time. Preserve originals until retention rules are agreed.
- **Results** — 2,000,000 in one hour average 555.56 lookups/s. A fivefold burst needs about 2,778/s. The portal reads multiple services sequentially. Database connections and dependency latency are likely pressure points. A future independently served, access-controlled publication snapshot should use the released revision as part of its identity. Never expose drafts via a cache.
- **Notifications** — 900,000 in 30 minutes require 500/s. At 100/s one vendor accepts at most 180,000. With 2% loss, expected deliveries are 176,400, leaving 723,600 uncovered. Secure additional throughput and fallback channels. Track provider receipts by candidate, revision and channel. A missing receipt is ambiguous. No notification service is included.

## Monitoring plan

Current evidence comes from Compose health, logs, PostgreSQL state and scenario reports. The following are proposed starting alerts. No hosted monitoring is installed.

| Signal | Initial trigger | Response |
|---|---|---|
| Duplicate charge, seat collision, premature release, score drift | Any occurrence | Halt affected writes or release and preserve evidence. |
| Pending payment | Older than 5 minutes | Compare with provider records before retry. |
| Queue age and failures | Oldest waiting over 2 minutes or any exhausted retry | Check worker logs, broker and storage, then reconcile. |
| Unresolved sheets | REVIEW greater than zero or missing roster entries near cutoff | Assign human review and keep release closed. |
| Result requests | p95 over 500 ms or errors over 1% for 5 minutes | Compare HTTP, pool and DB timings. Reduce competing background load. |
| Database or object volume | Over 80% used | Expand before ingestion. Do not delete evidence to free space. |

## Monthly planning estimate

Local review incurs ₹0 additional hosting fees on an existing machine. The following hypothetical exam-month budget uses assumed unit rates in INR, not a vendor quotation or a measured production sizing.

| Item | Assumption | INR |
|---|---|---:|
| App and worker hosts | 3 × ₹3,000 | 9,000 |
| PostgreSQL and backups | 1 × ₹6,000 | 6,000 |
| Redis | 1 × ₹2,000 | 2,000 |
| Object storage | 2,000 GiB × ₹2 | 4,000 |
| Transfer | 500 GiB × ₹6 | 3,000 |
| Monitoring | Allowance | 1,500 |
| **Infrastructure subtotal** | | **25,500** |
| Optional SMS attempts | 900,000 × ₹0.15 | 135,000 |
| **Illustrative total** | | **160,500** |

Taxes, extra retries, fallback messages, payment fees, staffing, standby regions and higher peak capacity are excluded. Sending one SMS per applicant would dominate this model and still miss the deadline through one capped provider.
