CREATE TABLE season_catalog_attempt (
  season_id INTEGER PRIMARY KEY REFERENCES season (id) ON DELETE CASCADE,
  attempted_at TEXT NOT NULL
);
