# PH-07 • Resumable scan ingestion

The Results service owns all scan rows and the private ph-answer-scans bucket. This is a simulator with two trusted hub keys. Use fictional data only.

## Roster prerequisite

PH-12B adds a trusted operator step. Use the PH-11 Compose installation for a new checkout. The CLI fixture and portal register the expected candidate IDs and shifts before upload. POST /internal/portal/roster takes the internal service key in x-internal and a JSON object with exam and people. Each person has candidate and shift. An identical retry returns 200, changes return 409. An unknown candidate or wrong shift is rejected before storing a new sheet. This is a simulation of the expected roster. Actual attendance reconciliation is outside this demo.

## Historical setup from the PH-06 repository root

Stop npm run dev before installation. Extract the ZIP to the root. Run these commands in PowerShell.

    npm install pngjs@7
    npm install -D @types/pngjs@6
    node services/results/scans/setup.mjs
    docker compose up -d --wait
    npm run cards:storage
    npm run typecheck
    npm run build

Setup adds the scan router to the existing Results server before app.listen, adds the worker to npm run dev and generates two private random hub keys in .env. Commit only the empty placeholders in .env.example. Startup creates the Results tables. Restart npm run dev in Terminal 1 and wait for Scan worker ready. Run npm run scans:check in Terminal 2. A fresh PH07- exam ID isolates each test. Evidence stays in storage and PostgreSQL.

## Follow one answer sheet

1. grid.ts creates a fixed-layout PNG of 150 multiple-choice responses. Each row has four circles. The scanner reads the centre pixel of each circle. Blank is represented by an underscore. This synthetic reader does not handle arbitrary photos or real paper scans.
2. hub.ts splits the bytes and computes SHA-256 for the whole file and each part. The sender must preserve the original bytes and part boundaries on retry. Hub A and B use separate secrets. The API has no public image-download route.
3. routes.ts returns missing zero-based indexes. A database unique constraint protects (exam, candidate) across hubs. The same image cannot be registered to two candidates in one exam. Different content or shift for an existing candidate returns 409. The hub identity and batch name are audit metadata, never the deduplication key.
4. MinIO stores pieces under staging/ using conditional writes. Finish checks every expected piece. It atomically marks the row QUEUED. Redis can be offline without erasing this pending row.
5. worker.ts polls pending work and uses the stable sheet ID as a BullMQ job ID. A retry reuses the same object path. The worker validates the reconstructed checksum, decodes the grid and verifies the stored object before recording READY. Unreadable data enters REVIEW. Transient failures retry with exponential backoff. Only READY sheets are eligible for later scoring. No scores are written here.
6. check.ts runs a child hub that exits after the first half of sheet 6. The parent restarts delivery using only server-side progress. It tries a premature finish, a damaged part, two batch replays from B, an explicit repeated part and conflicting sheet metadata. It compares final object keys and candidate answers to the generated source.

## Local API

Use x-hub (A or B) and x-hub-key (corresponding SCAN_HUB_A or SCAN_HUB_B). Use the same hub key only for trusted simulators. Both hubs share access to this fictional exam.

| Method | Path | Meaning |
| --- | --- | --- |
| POST | /api/v1/scans | JSON exam, candidate, shift, batch, digest and ordered parts array. Returns id, state and missing indexes. |
| PUT | /api/v1/scans/{id}/parts/{index} | application/octet-stream, 1 MiB maximum, status 204. Incorrect checksum returns 422. |
| POST | /api/v1/scans/{id}/finish | Returns 202 after all parts exist, otherwise 409. |
| GET | /api/v1/scans/{id} | Progress only. |

Local defaults are HTTP 5003, Redis 6381, MinIO 9010 and PostgreSQL from DATABASE_URL. Optional overrides are SCAN_API (full route prefix), REDIS_HOST, REDIS_PORT, PH_STORAGE_URL and RESULTS_DATABASE_URL.

## Scope and limits

At most 32 parts per file. Each complete part is a checkpoint. An interrupted part restarts from its beginning. The test stops a hub process between PUT requests. No physical network disruption is required. Applications and Logistics databases are never queried. Binding to the actual exam roster, access controls for real districts and automatic staging retention are outstanding. Staged parts are kept for inspection in addition to one final PNG per sheet. Review is a database state, with no operator UI yet. The worker poll and in-memory image assembly are sized for a small reproducible test, not a two-lakh-image nightly benchmark.
