import { DatabaseSync } from 'node:sqlite';
import { Miniflare } from 'miniflare';
import { afterAll, describe, expect, it } from 'vitest';
import { MigrationRunner } from '../src/storage/MigrationRunner.js';
import { migrations } from '../src/storage/migrations/index.js';
import { LATEST_SCHEMA_VERSION } from './support/latestSchemaVersion.js';
import { applyD1Migrations } from './support/d1Migrations.js';

const SEED = `
  INSERT INTO user (id, name, role, created_at) VALUES (7, 'Nia', 'normal', '2026-01-01T00:00:00.000Z');
  INSERT INTO user_setting (user_id, jellyfin_user, ntfy_topic, mirror_dir, language, steam_id)
    VALUES (1, 'owner-jf', 'old-topic', '/vault/Media', 'es', '76561198000000000'),
           (7, NULL, 'metrack-nia', NULL, NULL, NULL);
`;

type Query = (sql: string) => Promise<Record<string, unknown>[]>;

async function check(query: Query): Promise<void> {
  const columns = (await query('PRAGMA table_info(user_setting)')).map((c) => c.name);
  expect(columns).toContain('ntfy_topic');
  expect(await query('SELECT * FROM user_setting ORDER BY user_id')).toEqual([
    expect.objectContaining({
      user_id: 1,
      jellyfin_user: 'owner-jf',
      mirror_dir: '/vault/Media',
      language: 'es',
      steam_id: '76561198000000000',
    }),
    expect.objectContaining({ user_id: 7, jellyfin_user: null }),
  ]);
  expect(await query('PRAGMA foreign_key_check')).toEqual([]);
  const table = await query('PRAGMA table_info(push_subscription)');
  expect(table.map((c) => c.name)).toEqual([
    'id',
    'user_id',
    'endpoint',
    'p256dh',
    'auth',
    'user_agent',
    'created_at',
    'last_success_at',
  ]);
}

describe('push subscription migration', () => {
  it('creates the table keeping every setting in SQLite', async () => {
    const db = new DatabaseSync(':memory:');
    new MigrationRunner(
      db,
      migrations.filter(({ version }) => version <= 41),
    ).run();
    db.exec(SEED);
    expect(new MigrationRunner(db, migrations).run()).toBe(LATEST_SCHEMA_VERSION);
    await check(async (sql) => db.prepare(sql).all());
    db.exec(
      "INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, created_at) VALUES (7, 'https://p/a', 'k', 'a', 't')",
    );
    expect(() =>
      db.exec(
        "INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, created_at) VALUES (1, 'https://p/a', 'k', 'a', 't')",
      ),
    ).toThrow(/UNIQUE/);
    db.exec('DELETE FROM user WHERE id = 7');
    expect(db.prepare('SELECT COUNT(*) AS n FROM push_subscription').get()).toEqual({ n: 0 });
  });

  describe('in D1', () => {
    const miniflare = new Miniflare({
      modules: true,
      script: 'export default { fetch() { return new Response(null); } };',
      d1Databases: { DB: 'metrack-migrations' },
    });
    afterAll(() => miniflare.dispose());

    it('does the same from 0027 to 0028', async () => {
      const db = await miniflare.getD1Database('DB');
      await applyD1Migrations(db, { through: 27 });
      await db
        .prepare(
          "INSERT OR IGNORE INTO user (id, name, role, created_at) VALUES (1, 'Owner', 'owner', '2026-01-01T00:00:00.000Z')",
        )
        .run();
      await db.batch(
        SEED.split(';')
          .map((sql) => sql.trim())
          .filter(Boolean)
          .map((sql) => db.prepare(sql)),
      );
      await applyD1Migrations(db, { after: 27 });
      await check(async (sql) => (await db.prepare(sql).all()).results);
    });
  });
});
