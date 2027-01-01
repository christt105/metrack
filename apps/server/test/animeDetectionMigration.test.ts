import { DatabaseSync } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';
import { MigrationRunner } from '../src/storage/MigrationRunner.js';
import { migrations } from '../src/storage/migrations/index.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import { LATEST_SCHEMA_VERSION } from './support/latestSchemaVersion.js';
import { localMiniflare } from './support/localMiniflare.js';

const SEED = `
  INSERT INTO user (id, name, role, created_at) VALUES (7, 'Nia', 'normal', '2026-01-01T00:00:00.000Z');
  INSERT INTO movie (id, tmdb_id, title) VALUES (1, 10, 'Movie');
  INSERT INTO movie_entry (user_id, movie_id, tags) VALUES (7, 1, '["anime"]');
  INSERT INTO series (id, tmdb_id, title) VALUES (2, 20, 'Series');
  INSERT INTO series_entry (user_id, series_id, tags) VALUES (7, 2, '["cine"]');
`;

const TABLES = ['movie', 'movie_entry', 'series', 'series_entry'];
const ADDED: Record<string, string> = {
  movie: 'original_language',
  series: 'original_language',
  movie_entry: 'anime_override',
  series_entry: 'anime_override',
};

type Query = (sql: string) => Promise<Record<string, unknown>[]>;

const rows = (query: Query) => Promise.all(TABLES.map((table) => query(`SELECT * FROM ${table}`)));

async function check(query: Query, migrate: () => Promise<void>): Promise<void> {
  const before = await rows(query);
  await migrate();
  expect(await rows(query)).toEqual(
    before.map((table, index) => table.map((row) => ({ ...row, [ADDED[TABLES[index]!]!]: null }))),
  );
  await expect(
    query('UPDATE series_entry SET anime_override = 2 WHERE user_id = 7'),
  ).rejects.toThrow();
  expect(await query('PRAGMA foreign_key_check')).toEqual([]);
}

describe('anime detection migration', () => {
  it('only adds empty columns in SQLite', async () => {
    const db = new DatabaseSync(':memory:');
    new MigrationRunner(
      db,
      migrations.filter(({ version }) => version <= 60),
    ).run();
    db.exec(SEED);
    await check(
      async (sql) => db.prepare(sql).all(),
      async () => {
        expect(new MigrationRunner(db, migrations).run()).toBe(LATEST_SCHEMA_VERSION);
      },
    );
  });

  describe('in D1', () => {
    const miniflare = localMiniflare({ d1: 'metrack-anime-detection' });
    afterAll(() => miniflare.dispose());

    it('does the same from 0046 to 0047', async () => {
      const db = await miniflare.getD1Database('DB');
      await applyD1Migrations(db, { through: 46 });
      await db.batch(
        SEED.split(';')
          .map((sql) => sql.trim())
          .filter(Boolean)
          .map((sql) => db.prepare(sql)),
      );
      await check(
        async (sql) => (await db.prepare(sql).all()).results,
        () => applyD1Migrations(db, { after: 46 }),
      );
    });
  });
});
