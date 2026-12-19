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
