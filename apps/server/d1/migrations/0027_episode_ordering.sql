CREATE TABLE season_new (
  id INTEGER PRIMARY KEY,
  series_id INTEGER NOT NULL REFERENCES series (id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  tmdb_season_number INTEGER,
  title TEXT,
  overview TEXT,
  first_air_date TEXT,
  episode_count INTEGER,
  cover TEXT,
  banner TEXT,
  fetched_at TEXT,
  metadata_hash TEXT,
  episode_group TEXT NOT NULL DEFAULT '',
  UNIQUE (series_id, episode_group, number)
);

INSERT INTO season_new (
  id, series_id, number, tmdb_season_number, title, overview, first_air_date,
  episode_count, cover, banner, fetched_at, metadata_hash, episode_group
)
SELECT
  s.id, s.series_id, s.number, s.tmdb_season_number, s.title, s.overview, s.first_air_date,
  s.episode_count, s.cover, s.banner, s.fetched_at, s.metadata_hash, COALESCE(c.tmdb_episode_group, '')
FROM season s LEFT JOIN series c ON c.id = s.series_id;

CREATE TABLE season_entry_new (
  user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
  season_id INTEGER NOT NULL REFERENCES season_new (id) ON DELETE CASCADE,
  jellyfin_id TEXT,
  slug TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','paused','dropped','completed')),
  started_at TEXT,
  finished_at TEXT,
  rating REAL CHECK (rating IS NULL OR (rating >= 0 AND rating <= 10)),
  review TEXT,
  rewatches TEXT NOT NULL DEFAULT '[]',
  pending_review INTEGER NOT NULL DEFAULT 0 CHECK (pending_review IN (0, 1)),
  overrides TEXT NOT NULL DEFAULT '{}',
  watched_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  wants_rewatch INTEGER NOT NULL DEFAULT 0 CHECK (wants_rewatch IN (0,1)),
  manual_tracking TEXT,
  PRIMARY KEY (user_id, season_id),
  UNIQUE (user_id, jellyfin_id)
);

CREATE TABLE season_episodes_new (
  season_id INTEGER PRIMARY KEY REFERENCES season_new (id) ON DELETE CASCADE,
  episodes TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL CHECK (source IN ('tmdb','jellyfin')),
  fetched_at TEXT NOT NULL,
  complete INTEGER NOT NULL DEFAULT 1 CHECK (complete IN (0, 1)),
  refill TEXT
);

CREATE TABLE season_filler_new (
  season_id INTEGER PRIMARY KEY REFERENCES season_new (id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  categories TEXT NOT NULL DEFAULT '{}'
);

INSERT INTO season_entry_new (
  user_id, season_id, jellyfin_id, slug, tags, status, started_at, finished_at, rating, review,
  rewatches, pending_review, overrides, watched_count, skipped_count, wants_rewatch, manual_tracking
)
SELECT
  user_id, season_id, jellyfin_id, slug, tags, status, started_at, finished_at, rating, review,
  rewatches, pending_review, overrides, watched_count, skipped_count, wants_rewatch, manual_tracking
FROM season_entry;

INSERT INTO season_episodes_new (
  season_id, episodes, source, fetched_at, complete, refill
)
SELECT
  season_id, episodes, source, fetched_at, complete, refill
FROM season_episodes;

INSERT INTO season_filler_new (
  season_id, slug, categories
)
SELECT
  season_id, slug, categories
FROM season_filler;

DROP TABLE season_entry;
DROP TABLE season_episodes;
DROP TABLE season_filler;
DROP TABLE season;

ALTER TABLE season_new RENAME TO season;
ALTER TABLE season_entry_new RENAME TO season_entry;
ALTER TABLE season_episodes_new RENAME TO season_episodes;
ALTER TABLE season_filler_new RENAME TO season_filler;

CREATE INDEX season_banner ON season (banner);
CREATE INDEX season_cover ON season (cover);
CREATE INDEX season_entry_catalog ON season_entry (season_id);

ALTER TABLE series_entry ADD COLUMN tmdb_episode_group TEXT;

UPDATE series_entry
SET tmdb_episode_group = (SELECT tmdb_episode_group FROM series WHERE id = series_entry.series_id);
