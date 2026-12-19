CREATE SCHEMA IF NOT EXISTS logistics;
CREATE TABLE IF NOT EXISTS logistics.exam (
  exam text PRIMARY KEY,
  roster jsonb
);
-- One physical seat per centre and shift. Capacity is the number of rows.
CREATE TABLE IF NOT EXISTS logistics.seat (
  exam text REFERENCES logistics.exam, centre text, district text NOT NULL,
  shift int CHECK (shift BETWEEN 1 AND 3), number int CHECK (number > 0),
  ground boolean NOT NULL, scribe boolean NOT NULL CHECK (NOT scribe OR ground),
  PRIMARY KEY (exam, centre, shift, number)
);
CREATE TABLE IF NOT EXISTS logistics.assignment (
  exam text, candidate text, application text NOT NULL,
  centre text NOT NULL, shift int NOT NULL, number int NOT NULL,
  rank int NOT NULL CHECK (rank BETWEEN 1 AND 3),
  PRIMARY KEY (exam, candidate), UNIQUE (exam, application),
  UNIQUE (exam, centre, shift, number),
  FOREIGN KEY (exam, centre, shift, number)
    REFERENCES logistics.seat (exam, centre, shift, number)
);
