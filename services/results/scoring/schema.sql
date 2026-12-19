CREATE TABLE IF NOT EXISTS results.scoring_exam (
  exam text PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS results.score_revision (
  exam text REFERENCES results.scoring_exam,
  version integer CHECK(version > 0),
  norm_version integer NOT NULL,
  definition jsonb NOT NULL,
  cohort jsonb NOT NULL,
  job text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (exam, version)
);
CREATE TABLE IF NOT EXISTS results.score (
  exam text, version integer, sheet_id uuid REFERENCES results.sheet(id),
  candidate text NOT NULL, shift integer NOT NULL, image_key text NOT NULL,
  image_digest text NOT NULL, answers text NOT NULL CHECK(length(answers)=150),
  raw numeric(7,2) NOT NULL, normalised numeric(9,2) NOT NULL,
  wrong integer NOT NULL, stats jsonb NOT NULL, changes jsonb NOT NULL,
  PRIMARY KEY (exam, version, sheet_id), UNIQUE (exam, version, candidate),
  FOREIGN KEY(exam,version) REFERENCES results.score_revision(exam,version)
);
-- Protect the history from accidental edits by application queries.
CREATE OR REPLACE FUNCTION results.keep_marks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Append a new score revision instead of changing history'; END; $$;
CREATE OR REPLACE TRIGGER keep_scores BEFORE UPDATE OR DELETE ON results.score
FOR EACH ROW EXECUTE FUNCTION results.keep_marks();
CREATE OR REPLACE TRIGGER keep_keys BEFORE UPDATE OR DELETE ON results.score_revision
FOR EACH ROW EXECUTE FUNCTION results.keep_marks();
