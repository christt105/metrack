import type { Migration } from '../Migration.js';

export const episodeOrderingMigration: Migration = {
  version: 41,
  name: 'episode-ordering',
  rebuildsTables: true,
  up: (db) => {
    db.exec(`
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

      DROP TABLE season;
      ALTER TABLE season_new RENAME TO season;

      CREATE INDEX season_banner ON season (banner);
      CREATE INDEX season_cover ON season (cover);

      ALTER TABLE series_entry ADD COLUMN tmdb_episode_group TEXT;

      UPDATE series_entry
      SET tmdb_episode_group = (SELECT tmdb_episode_group FROM series WHERE id = series_entry.series_id);
    `);
  },
};
