CREATE SCHEMA IF NOT EXISTS results;
CREATE TABLE IF NOT EXISTS results.sheet (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam text NOT NULL, candidate text NOT NULL,
  shift int NOT NULL CHECK (shift BETWEEN 1 AND 3),
  digest text NOT NULL, parts text[] NOT NULL,
  hub text NOT NULL, batch text NOT NULL,
  state text NOT NULL DEFAULT 'UPLOADING'
    CHECK(state IN ('UPLOADING','QUEUED','READY','REVIEW')),
  answers text CHECK (answers ~ '^[ABCD_]{150}$'),
  object_key text UNIQUE, reason text,
  received_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
  UNIQUE(exam,candidate), UNIQUE(exam,digest),
  CHECK(state <> 'READY' OR (answers IS NOT NULL AND object_key IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS sheet_pending ON results.sheet(received_at) WHERE state='QUEUED';

-- A closed list of expected candidate IDs and shifts, independent of upload progress.
CREATE TABLE IF NOT EXISTS results.roster (
  exam text PRIMARY KEY,
  members jsonb NOT NULL CHECK (jsonb_typeof(members)='object' AND members <> '{}'::jsonb),
  expected integer NOT NULL CHECK (expected>0)
);
-- Adopt only prior fixed-size batches. Partial historical batches register on resume.
INSERT INTO results.roster(exam,members,expected)
SELECT exam,jsonb_object_agg(candidate,shift),count(*)::int FROM results.sheet
WHERE exam LIKE 'PH07-%' AND NOT EXISTS (SELECT 1 FROM results.roster r WHERE r.exam=sheet.exam)
GROUP BY exam HAVING count(*)=10 AND count(DISTINCT shift)=3
ON CONFLICT DO NOTHING;
