CREATE TABLE saves (
  code_hash TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK (slot IN (1, 2, 3)),
  rev INTEGER NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (code_hash, slot)
) WITHOUT ROWID;
