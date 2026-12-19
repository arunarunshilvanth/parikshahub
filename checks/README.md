# PH-10 • Local scenario runner

Run from the PH-09 root with Node 24. Use a local development database, Redis, MinIO and the simulator. Keep the .env file private. Every run creates synthetic records, uploads and jobs. The scanner and card checks retain their test files. Do not point this suite at production.

    node checks/setup.mjs
    docker compose up -d --wait
    npm run cards:storage
    npm run qa:dev

In a second terminal after the workers report ready, run the following command.

    npm run qa:all

The command stops on the first failed check and exits nonzero. To isolate a failure, pick a command below. The optional last argument is an unsigned 32-bit seed. The default is 2026.

| Command | Fault and evidence |
| --- | --- |
| npm run scenario -- 1 | A fresh local candidate submits an isolated WEB application. Two initiations return the same ID. The client times out while the local gateway finishes. Verify a processed notification followed by a duplicate, a single INR 500 charge for the key, a matching reference and a confirmed application. |
| npm run scenario -- 2 2026 | Repeated enrollments, cancellations, reordering and preference edits on synthetic inputs, followed by a database rollback check and two allocation jobs for the same 36 seats. |
| npm run scenario -- 4 | Kill the dedicated test worker between its fifth file upload and the corresponding database update. Recover ten readable PDFs, check their verification tokens and revoke one. |
| npm run scenario -- 7 | Interrupt a two-part upload after 11 parts, reject damaged bytes, resume nine parts and replay a second hub. Check IDs, stored digests, ten final images and all 1,500 answers. |
| npm run scenario -- 10 | Create new scan inputs, run two concurrent revised scores, reconcile both versions and the audit trail. Verify marks stay hidden until the test releases that synthetic group. |
| npm run scenario -- 11 | Verify 7, 9 and 13 sheets. Kill isolated scoring workers at the halfway and before-commit checkpoints. Require rollback, stalled-job recovery, safe replay and complete release. |
| npm run scenario -- journey | Register a new fictional profile, use its session to apply and pay, allocate, fetch its PDF, interrupt and resume the scan, score twice and release. Check a second candidate cannot access the first account's selection, ticket or marks. |
| npm run qa:random | Run the seat planner checks offline without a database. |
| npm run qa:load | Prepare a fresh ten-sheet group, verify scoring, release just this group, then measure successful candidate result lookups. |

The seed controls the planner action sequences and lookup order. Retry and interruption points are fixed. Each run uses new IDs so test data stays separate. Timing and scheduling vary. The seat checks recompute plans after changes, independently of the frozen published roster.

## Simulator timing

Only qa:dev uses the test wrapper. It runs the existing gateway with a five-second charge delay and replaces the default duplicate timer with a controlled replay of the same callback. This assumes the PH-04 simulator uses global fetch, JSON bodies with a UUID and the PROCESSED and DUPLICATE responses. The quick demo waits three seconds after the first callback. For the actual hour-long delay set the following in BOTH terminals before starting qa:dev and running scenario 1.

    $env:PH_LATE_MS = "3600000"

Leave both terminals running for the hour. Remove the setting in both terminals for the short test and restart qa:dev.

    Remove-Item Env:PH_LATE_MS -ErrorAction SilentlyContinue

Stop qa:dev with Ctrl+C when finished. The ordinary npm run dev script stays unchanged. Test receipts store only hashed IDs, elapsed time and a success flag in checks/local. The wrapper assumes local simulator endpoints. Do not process other payments while running the suite.

## Reading the report

The actual Results service handles POST /internal/portal/status using the same candidate query as the portal. The test verifies both revisions against ten baseline responses before counting a lookup as successful. It excludes browser rendering, portal session handling, public internet delays and the preparation steps.

Each stage runs 1, 5, 15 or 30 concurrent clients with no think time for 5 seconds or 20,000 attempts, whichever happens first. Each request times out after 5 seconds. The stage clock includes draining outstanding calls. okPerSec counts correct responses divided by elapsed seconds. The latency columns use nearest-rank percentiles for successful calls in milliseconds. Failed requests include invalid marks, HTTP errors and timeouts.

Use checks/local/load.json from your own run. It is overwritten on each completed benchmark and ignored by Git. Record the machine, data size and command. A rise in p95 with little throughput gain suggests saturation. Inspect CPU and the database pool before attributing the cause. If no limit appears, report only the range measured.

20 lakh lookups in one hour average about 556 requests per second. Compare that with measured throughput and p95. Local repeated reads of ten profiles cannot establish full-scale capacity. For larger cohorts, consider preparing a read-only result per candidate and published revision, then testing it under a broader mix of candidate IDs. Enforce the release check before serving cached data.
