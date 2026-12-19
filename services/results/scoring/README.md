# PH-08 • Corrected keys and audit history

Use the PH-07 project root. No new dependencies are needed. Stop npm run dev during setup.

    node services/results/scoring/setup.mjs
    npm run typecheck
    npm run build

Restart npm run dev in the first terminal. Wait for Scoring worker ready. In the second terminal run

    npm run scores:check
    npm run scores:report -- TEST-1

By default this uses the newest complete PH07- test exam. Set SCORE_EXAM in the second terminal to pin a specific batch. The CLI check uses a fixed ten-person fixture. The scorer uses the declared candidate and shift list for each exam. No Candidate, Application or Logistics tables are read. The portal requires release and candidate login for access to marks. Run report with TEST-1 through TEST-10 to inspect the evidence. Both scripts are local operator tools.

## Rules

The JSON files contain independent 150-question papers for each of three shifts. Keys are synthetic, not official. V2 replaces Q5 in shift 1, accepts A or D on Q1 of shift 2, replaces Q8 in shift 3 and drops Q13 in shift 2. A dropped item earns +1 even if blank. Other blanks earn 0, correct answers +1 and incorrect answers -0.25. Raw arithmetic uses quarter units. An accepted alternative earns one mark total.

compute.sql uses the population standard deviation of raw marks for each shift and for all candidates together. Each shift is mapped to the overall mean and spread, rounding only the final mark to two decimals. A shift with zero spread gets the overall mean, a documented demo choice. Each revision records both the policy and the actual statistics. Raw and normalised movements can differ.

## Execution and recovery

check.ts sends a provisional request, two competing revision requests, and one more replay to BullMQ. The jobs have separate IDs. The worker locks the exam row, snapshots all READY sheets, calculates scores and writes the revision and its scores in one PostgreSQL transaction. A crash before commit rolls back the batch. A retry after commit reuses it. The worker rejects changed content under an existing key version or a changed cohort. Database uniqueness and update/delete triggers guard the recorded history. SQL administrators can still change the schema. The test independently checks all scores and reconciles each raw change.

Each audit entry identifies the sheet UUID, MinIO object key, SHA-256 digest, submitted answers, shift, key and normalisation versions, question deltas, job ID, timestamp and revision reason. Reports are generated from the stored history, not from the current JSON files.

## Limits

A trusted operator must declare the expected roster before upload. The scorer checks every candidate and shift against it. Results become visible after manual release. The synthetic portal generator accepts 3 to 50 sheets, default 10. The worker itself uses roster size. Each small cohort fits in one transaction. On failure all computation is repeated. Larger cohorts would need partitioned work, progress tracking and an atomic publication gate.

Use npm run scenario -- 11 to exercise the real grading function with an isolated worker. The tests kill it halfway through grading and just before transaction commit in separate exams. Each replacement receives the stalled job and checks that exactly one complete revision was saved.
