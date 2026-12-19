# Events and queue contracts

## Delivery model

Redis hosts BullMQ. The application sends work requests. Only the confirmed roster crosses a domain boundary through a queue. Other handoffs use HTTP, database state or an explicit operator action. A worker can see a job again after losing its lock. Business uniqueness lives in PostgreSQL and object identities. Completed job retention is for diagnostics.

The `-v1` suffix identifies wire version 1. The grading field `version` chooses a key revision independently. IDs are strings. Times are UTC ISO 8601 strings. Payloads below are illustrative. Do not log real tokens or personal data.

| Queue / job | Producer → consumer | Attempts / parallel jobs per worker | Completed / failed jobs retained |
|---|---|---|---|
| `logistics-allocate-v1` / `confirmed-roster.v1` | Applications publisher → seats | 3 / 2 | 20 / 20 |
| `cards-v1` / `issue` | Logistics pending-card publisher → cards | 4 / 3 | 0 / 100 |
| `scan-ingestion-v1` / `read-sheet` | Results scan dispatcher → scans | 4 / 3 | 0 / 500 |
| `score-revisions-v1` / `score-key-revision` | Results grade action or scoring check → scores | 3 / 2 | 50 / 50 |

Attempts include the first execution. Thrown failures use exponential delays starting at 500 ms, then 1 s and, for four attempts, 2 s. Stalled jobs follow lock recovery separately. The live card worker uses a 30 s lock, 15 s stalled checks and maxStalledCount 2. Queue order does not guarantee completion order.

### Confirmed roster

```json
{"exam":"DEMO","applicants":[{"candidate":"C1","application":"A1","time":"2026-01-01T09:00:00.000Z","districts":["Hyderabad","Medchal","Sangareddy"],"ground":false,"scribe":false}]}
```

Applications selects CONFIRMED rows. Districts are ordered. Ground and scribe are booleans. The worker locks one exam, checks the snapshot and persists a complete assignment or rolls back. A matching rerun reuses the existing run. Do not edit a frozen roster in place. Republishing the same input is the repair for a missed enqueue.

### Issue ticket

```json
{"token":"00000000-0000-4000-8000-000000000001"}
```

Token is the job ID and part of the object identity. The worker loads an unissued, unrevoked record with its seat. It creates the PDF once, then marks it issued. On a retry it can reuse the existing file. Running issuance again enumerates pending rows and retries retained failures. Already issued or revoked cards are skipped.

### Read sheet

```json
{"id":"00000000-0000-4000-8000-000000000002"}
```

The hub registers a manifest and sends only missing zero-based parts. Finish checks presence and transitions UPLOADING to QUEUED. Every 750 ms the dispatcher checks up to 100 queued rows and adds missing jobs by sheet ID. The worker checks the full digest, decodes answers, writes the final PNG, checks the stored bytes and sets READY. Bad content goes to REVIEW. Storage exceptions retry. A retained failed job moves the queued row to REVIEW on the next poll.

### Score a revision

```json
{"exam":"DEMO","version":2}
```

Version is integer 1 or 2. The worker validates the fixed roster and all sheets under the exam lock. The same exam, revision, key and evidence reuse the stored result. Changed evidence must be investigated. A killed process loses the open transaction. A replacement recomputes the uncommitted revision. Release is a separate manual write.

## Other signals

- The payment simulator posts a success callback to Applications over private HTTP. The exam-fee key ties retries to one application and the gateway reference identifies the charge. The review wrapper replays the same accepted request after a configurable delay and checks PROCESSED then DUPLICATE. Its timer is in process memory. This is a simulator, with no persistent callback retry queue.
- Login, profile selection, status, ticket download and release are synchronous requests. See [OpenAPI](openapi.yaml) for the published routes and private hub protocol. The internal Results roster registration precedes uploads. The web server sends the selected profile and role to private status routes.
- Tests use isolated `ph06-test-…` queues with the issue payload and shorter lock checks. Scenario 11 uses `ph12-<uuid>` and `revised` with the V2 payload, a child worker with a five-second lock and one-second stalled checks, and a replacement worker. These deliberately exercise stalled recovery. BullMQ lifecycle events are test and operational signals.
- There is no platform-wide transactional outbox. The scan dispatcher repairs missed jobs from durable state. Other enqueue failures can require manual replay. Monitor failed jobs before retention evicts them. A future incompatible payload should use a separate queue with a drain period for the previous consumer.

## Department verification proposal

**Unimplemented.** No department endpoint, signer, delivery worker or receipt simulator is exposed. The following is a proposed version 1 contract for a later integration.

1. Persist a publication event and delivery record together. Include event ID, department ID, exam, revision, reason, publication time and a reference to an authorised selection manifest. Avoid sending candidate details in the alert.
2. Send over HTTPS with a key ID, timestamp, event ID and signature. Sign the UTF-8 timestamp, a newline, the event ID, a newline and the original body bytes using a standard Ed25519 library.
3. The department selects a trusted public key from a preconfigured key registry, verifies the signature over the same bytes, checks the recipient and matching event ID and rejects timestamps outside a five-minute window.
4. Store the event ID and effect atomically before acknowledging. A valid repeat returns the previous acknowledgement. Do not apply an older revision over a newer one. Investigate gaps against the board’s publication record.
5. Retry unavailable receivers with bounded exponential backoff and fresh timestamps using the same event ID. Escalate exhausted deliveries for reconciliation. An HTTP send alone does not prove receipt.
