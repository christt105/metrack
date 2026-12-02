CREATE TABLE release_check (
  user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('series', 'movie')),
  subject_id INTEGER NOT NULL,
  next_check_at TEXT NOT NULL,
  PRIMARY KEY (user_id, subject_type, subject_id)
) WITHOUT ROWID;

CREATE INDEX release_check_due ON release_check (next_check_at);
