import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Miniflare } from 'miniflare';
import { describe, expect, it } from 'vitest';
import { dumpToSql } from '../src/cloudbackup/dumpToSql.js';
import { importD1Dump } from '../src/cloudbackup/importD1Dump.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { MigrationRunner } from '../src/storage/MigrationRunner.js';
import { migrations } from '../src/storage/migrations/index.js';
import { applyD1Migrations, applyD1MigrationsToSqlite } from './support/d1Migrations.js';

const SEED = `
  INSERT INTO user (id, name, created_at) VALUES
    (4, 'Ada', '2026-01-01'), (7, 'Nia', '2026-02-01');
  INSERT INTO series (id, tmdb_id, title, tmdb_episode_group) VALUES
    (12, 124, 'Grouped', 'seasons-group'), (23, 230, 'Regular', NULL);
  INSERT INTO series_entry (user_id, series_id, note, review, next_hidden_at) VALUES
    (4, 12, 'Watch again', 'Series review', '2026-08-02'),
    (7, 12, 'Another note', NULL, NULL),
    (7, 23, NULL, NULL, NULL);
  INSERT INTO season
    (id, series_id, number, tmdb_season_number, title, overview, first_air_date, episode_count,
     cover, banner, fetched_at, metadata_hash) VALUES
    (41, 12, 1, 1, 'First', 'A description', '2026-08-01', 3, 'cover', 'banner', 'now', 'hash'),
    (53, 12, 2, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (62, 23, 1, 1, 'Regular first', NULL, NULL, 24, NULL, NULL, NULL, NULL);
  INSERT INTO season_entry
    (user_id, season_id, jellyfin_id, slug, tags, status, started_at, finished_at, rating,
     review, rewatches, pending_review, overrides, watched_count, skipped_count, wants_rewatch,
     manual_tracking) VALUES
    (4, 41, 'jf41', 'first', '["anime"]', 'completed', '2026-08-01', '2026-08-02', 9,
     'Ada''s review', '[{"finishedAt":"2026-08-04"}]', 1, '{"title":"Edited"}', 2, 1, 1,
     '{"status":"planned"}'),
    (7, 41, 'jf41', 'other-first', '["shared"]', 'in_progress', '2026-08-01', NULL, 8,
     'Nia''s review', '[]', 0, '{}', 1, 0, 0, NULL),
    (7, 53, NULL, NULL, '[]', 'paused', NULL, NULL, NULL, NULL, '[]', 0, '{}', 0, 0, 0, NULL),
    (7, 62, NULL, NULL, '[]', 'planned', NULL, NULL, NULL, NULL, '[]', 0, '{}', 0, 0, 0, NULL);
  INSERT INTO season_episodes (season_id, episodes, source, fetched_at, complete, refill) VALUES
    (41, '[{"number":1}]', 'tmdb', '2026-08-01', 0, '{"next":2}'),
    (62, '[{"number":3}]', 'jellyfin', '2026-08-02', 1, NULL);
  INSERT INTO season_filler (season_id, slug, categories) VALUES
    (41, 'grouped', '{"2":"filler"}'), (62, 'regular', '{"3":"mixed"}');
  INSERT INTO series_episode_entry (user_id, series_id, watched, skipped, last_activity_at) VALUES
    (4, 12, '{"123":[]}', '["456"]', '2026-08-04');
  INSERT INTO release_alert (user_id, subject_type, subject_id, kind, title, message, sent_at) VALUES
    (4, 'season', 41, 'releases_today', 'First', 'Available', '2026-08-01');
`;

const TABLES = {
  user: 'id',
  series: 'id',
  series_entry: 'user_id, series_id',
  season: 'id',
  season_entry: 'user_id, season_id',
  season_episodes: 'season_id',
  season_filler: 'season_id',
  series_episode_entry: 'user_id, series_id',
  release_alert: 'id',
};

type Query = (sql: string) => Record<string, unknown>[] | Promise<Record<string, unknown>[]>;

async function withSqlite<T>(path: string, work: (db: DatabaseSync) => Promise<T>): Promise<T> {
  const db = new DatabaseSync(path);
  try {
    return await work(db);
  } finally {
    db.close();
  }
}

async function snapshot(query: Query) {
  const entries = await Promise.all(
    Object.entries(TABLES).map(
      async ([table, order]) =>
        [table, await query(`SELECT * FROM ${table} ORDER BY ${order}`)] as const,
    ),
  );
  return Object.fromEntries(entries);
}

async function expectPreserved(query: Query, before: Awaited<ReturnType<typeof snapshot>>) {
  const after = await snapshot(query);
  expect(after).toEqual({
    ...before,
    season: before.season!.map((row) => ({
      ...row,
      episode_group: row.series_id === 12 ? 'seasons-group' : '',
    })),
    series_entry: before.series_entry!.map((row) => ({
      ...row,
      tmdb_episode_group: row.series_id === 12 ? 'seasons-group' : null,
    })),
  });
  expect(await query('PRAGMA foreign_key_check')).toEqual([]);
}

describe('episode ordering migration', () => {
  it('preserves every row and the season ids when upgrading SQLite from 40 to 41', async () => {
    await withSqlite(':memory:', async (db) => {
      new MigrationRunner(
        db,
        migrations.filter(({ version }) => version <= 40),
      ).run();
      db.exec(SEED);
      const query: Query = (sql) => db.prepare(sql).all();
      const before = await snapshot(query);

      expect(
        new MigrationRunner(
          db,
          migrations.filter(({ version }) => version <= 41),
        ).run(),
      ).toBe(41);

      await expectPreserved(query, before);
      expect(await query('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
      expect(() => db.exec('INSERT INTO season (series_id, number) VALUES (23, 1)')).toThrow(
        /UNIQUE constraint failed/,
      );
      db.exec("INSERT INTO season (series_id, number, episode_group) VALUES (23, 1, 'another')");
      expect(
        await query('SELECT episode_group FROM season WHERE series_id = 23 ORDER BY id'),
      ).toEqual([{ episode_group: '' }, { episode_group: 'another' }]);
    });
  });

  it('preserves every row and the season ids when upgrading local D1 from 0026 to 0027', async () => {
    const miniflare = new Miniflare({
      modules: true,
      script: 'export default { fetch() { return new Response(null); } };',
      d1Databases: { DB: 'ordering-migration' },
    });
    try {
      const db = (await miniflare.getD1Database('DB')) as unknown as D1Database;
      const query: Query = async (sql) => (await db.prepare(sql).all()).results;
      await applyD1Migrations(db, { through: 26 });
      await db.batch([db.prepare(SEED)]);
      const before = await snapshot(query);

      await applyD1Migrations(db, { after: 26, through: 27 });

      await expectPreserved(query, before);
      expect(await query('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
      await expect(query('INSERT INTO season (series_id, number) VALUES (23, 1)')).rejects.toThrow(
        /UNIQUE constraint failed/,
      );
      await query(
        "INSERT INTO season (series_id, number, episode_group) VALUES (23, 1, 'another')",
      );
      expect(
        await query('SELECT episode_group FROM season WHERE series_id = 23 ORDER BY id'),
      ).toEqual([{ episode_group: '' }, { episode_group: 'another' }]);

      await db.batch([
        db.prepare('PRAGMA defer_foreign_keys = ON'),
        db.prepare('DROP TABLE season'),
      ]);
      for (const table of ['season_entry', 'season_episodes', 'season_filler']) {
        expect(await query(`SELECT count(*) AS count FROM ${table}`)).toEqual([{ count: 0 }]);
      }
    } finally {
      await miniflare.dispose();
    }
  });

  it('round-trips a cloud backup and upgrades one without the ordering columns', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'ordering-dump-'));
    try {
      const legacyPath = join(directory, 'legacy.db');
      const before = await withSqlite(legacyPath, async (legacy) => {
        applyD1MigrationsToSqlite(legacy, { through: 26 });
        legacy.exec(SEED);
        return snapshot((sql) => legacy.prepare(sql).all());
      });

      const upgradedPath = join(directory, 'upgraded.db');
      importD1Dump(dumpToSql(legacyPath), upgradedPath);
      const after = await withSqlite(upgradedPath, async (upgraded) => {
        applyD1MigrationsToSqlite(upgraded, { after: 26, through: 27 });
        const query: Query = (sql) => upgraded.prepare(sql).all();
        await expectPreserved(query, before);
        return snapshot(query);
      });

      const restoredPath = join(directory, 'restored.db');
      importD1Dump(dumpToSql(upgradedPath), restoredPath);
      await withSqlite(restoredPath, async (restored) => {
        expect(await snapshot((sql) => restored.prepare(sql).all())).toEqual(after);
        expect(restored.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
      });
    } finally {
      rmSync(directory, { recursive: true });
    }
  });
});
