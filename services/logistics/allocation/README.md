# PH-05 • Seat allocation

Start in the repository root. Use Node 24 and the existing local Postgres and Redis containers.

1. Run npm install bullmq@5 and node services/logistics/allocation/setup.mjs once.
2. Run npm run seats:check. This creates the logistics schema, seeds EXAM2026 once and exercises a unique temporary exam. Test cleanup affects that temporary exam only.
3. Restart npm run dev. It includes the seat worker. Wait for Seat worker ready.
4. After closing registration run npm run seats:publish. This freezes the current confirmed EXAM2026 roster on first allocation. Use npm run seats:report to view the first 20. Repeating the same publish reuses stored results. Changed rosters are rejected to avoid silently changing seats.

## Follow the flow

Applications owns publish.ts. It reads confirmed applications only and sends one sorted batch through BullMQ. Logistics owns worker.ts, plan.ts, store.ts and schema.sql. The worker locks one exam row with SELECT FOR UPDATE. A second job for that exam waits and then sees the recorded roster. Separate exams can proceed independently. A single transaction stores every seat assignment and the roster. A shortage aborts the transaction. Physical inventory, foreign keys and unique keys protect capacity and candidate uniqueness.

In plan.ts, all first choices are tried before second and third choices. Earlier application time wins ties, then application ID. Among equally suitable seats prefer the earliest shift, centre code and seat number. Preserve scarce ground and scribe capacity. The small example assumes every candidate ranks all three supported districts, and scribe seats also support ground-floor access. A scribe seat models a prearranged scribe place. Set SCRIBE_CANDIDATE_IDS to a comma-separated list of candidate IDs in the publisher environment before publishing. The current form only records accessibilityRequired. Demo capacity is four seats per centre per shift, with seats 1 and 2 on the ground floor and seat 1 supporting a scribe.

## Scope

This is a small local rehearsal. Keep registration closed while publishing. Publication is a manual operation and has no transactional outbox. Failed jobs remain in BullMQ up to 20 entries. See the worker logs for job IDs. The PostgreSQL schema shares credentials by default. LOGISTICS_DATABASE_URL can point to a separate database. Redis defaults to 127.0.0.1 port 6381 via REDIS_HOST and REDIS_PORT. Run the check before opening the worker on a fresh database. Do not use the one-batch Redis payload for 900,000 candidates. A larger design needs staged roster chunks, a sealed snapshot and generalized accessibility matching for arbitrary district lists. This module does not handle centre cancellation.
