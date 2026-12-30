import { DatabaseSync } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';
import { MigrationRunner } from '../src/storage/MigrationRunner.js';
import { migrations } from '../src/storage/migrations/index.js';
import { LATEST_SCHEMA_VERSION } from './support/latestSchemaVersion.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import { localMiniflare } from './support/localMiniflare.js';

const SEED = `
  INSERT INTO user (id, name, role, created_at) VALUES (7, 'Nia', 'normal', '2026-01-01T00:00:00.000Z');
  INSERT INTO user_setting (user_id, jellyfin_user, ntfy_topic, mirror_dir, mirror_link_prefix, language, steam_id,
    public_page, public_intro, review_alerts, next_stale_after_days, community_alerts, comment_alerts,
    community_notified_at, thread_notified_at)
  VALUES (7, 'nia-jf', 'old-topic', '/vault/Media', 'Media/', 'es', '76561198000000000',
    1, 'Hello', 0, 90, 0, 0, '2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z');
`;

type Query = (sql: string) => Promise<Record<string, unknown>[]>;

const settings = (query: Query) => query('SELECT * FROM user_setting WHERE user_id = 7');

async function columns(query: Query): Promise<string[]> {
  return (await query('PRAGMA table_info(user_setting)')).map((column) => String(column.name));
}

async function check(query: Query, migrate: () => Promise<void>): Promise<void> {
  const [before] = await settings(query);
  expect(before).toMatchObject({ ntfy_topic: 'old-topic', jellyfin_user: 'nia-jf' });
  await migrate();
  expect(await columns(query)).not.toContain('ntfy_topic');
  const kept = Object.entries(before!).filter(([name]) => name !== 'ntfy_topic');
  expect(await settings(query)).toEqual([Object.fromEntries(kept)]);
  expect(await query('PRAGMA foreign_key_check')).toEqual([]);
}

describe('ntfy topic removal migration', () => {
  it('drops the column keeping every other setting in SQLite', async () => {
    const db = new DatabaseSync(':memory:');
    new MigrationRunner(
      db,
      migrations.filter(({ version }) => version <= 59),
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
    const miniflare = localMiniflare({ d1: 'metrack-drop-ntfy-topic' });
    afterAll(() => miniflare.dispose());

    it('does the same from 0045 to 0046', async () => {
      const db = await miniflare.getD1Database('DB');
      await applyD1Migrations(db, { through: 45 });
      await db.batch(
        SEED.split(';')
          .map((sql) => sql.trim())
          .filter(Boolean)
          .map((sql) => db.prepare(sql)),
      );
      await check(
        async (sql) => (await db.prepare(sql).all()).results,
        () => applyD1Migrations(db, { after: 45 }),
      );
    });
  });
});
