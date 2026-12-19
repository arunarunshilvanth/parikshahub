CREATE TABLE IF NOT EXISTS logistics.card (
  exam text, candidate text, token uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  name text NOT NULL, photo text, verification_base text NOT NULL,
  issued_at timestamptz, revoked_at timestamptz,
  PRIMARY KEY (exam, candidate),
  FOREIGN KEY (exam, candidate) REFERENCES logistics.assignment (exam, candidate)
);
