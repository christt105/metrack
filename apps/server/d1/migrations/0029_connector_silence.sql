CREATE TABLE connector_silence (
  user_id INTEGER PRIMARY KEY REFERENCES user (id) ON DELETE CASCADE,
  alerted_at TEXT NOT NULL
);
