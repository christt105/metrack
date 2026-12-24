import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { CommunityNewsClaimer } from '../src/community/CommunityNewsClaimer.js';
import { CommunityPushJob } from '../src/community/CommunityPushJob.js';
import { MigrationRunner } from '../src/storage/MigrationRunner.js';
import { migrations } from '../src/storage/migrations/index.js';
import { SqliteCommunityPushRepository } from '../src/storage/sqlite/SqliteCommunityPushRepository.js';
import { applyD1MigrationsToSqlite } from './support/d1Migrations.js';

const RECENT = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour')";
const LATER = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+1 minute')";
const SEED = `
  INSERT INTO user (id, name, created_at, handle) VALUES (10, 'Ana', 'x', 'ana'), (11, 'Luis', 'x', 'luis'), (12, 'Eva', 'x', 'eva');
  INSERT INTO user_setting (user_id, public_page, giscus_repo) VALUES (10, 1, 'a/b'), (11, 1, NULL);
  INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, created_at) VALUES (10, 'a', 'k', 'a', 'x'), (12, 'c', 'k', 'a', 'x');
  INSERT INTO movie (id, title) VALUES (1, 'Dune');
  INSERT INTO movie_entry (user_id, movie_id, status) VALUES (10, 1, 'completed'), (11, 1, 'completed');
  INSERT INTO follow (follower_id, followee_id, created_at) VALUES (10, 11, '2026-01-01T00:00:00.000Z');
  INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at) VALUES (11, 'finished', 'movie', 1, date('now'), ${RECENT});
  INSERT INTO comment (owner_id, collection, item_id, author_id, body, created_at)
    VALUES (10, 'movie', 1, 12, 'First', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 hours')), (10, 'movie', 1, 11, 'Second', ${RECENT});
  INSERT INTO reaction (owner_id, collection, item_id, author_id, emoji, created_at) VALUES (10, 'movie', 1, 11, 'fire', ${RECENT});
`;

const databases = {
  'TypeScript migrations': () => {
    const db = new DatabaseSync(':memory:');
    new MigrationRunner(
      db,
      migrations.filter(({ version }) => version < 59),
    ).run();
    db.exec(SEED);
    new MigrationRunner(db, migrations).run();
    return db;
  },
  'D1 migrations': () => {
    const db = new DatabaseSync(':memory:');
    applyD1MigrationsToSqlite(db, { through: 44 });
    db.exec(SEED);
    applyD1MigrationsToSqlite(db, { after: 44, through: 45 });
    return db;
  },
};

describe.each(Object.entries(databases))('community notifications after the %s', (_name, open) => {
  const noon = new Date(new Date().setUTCHours(11, 0, 0, 0));

  it('never tells about what was stored before, and does about what comes later', async () => {
    const db = open();
    const repository = new SqliteCommunityPushRepository(db);
    const oldest = '2000-01-01T00:00:00.000Z';
    expect(await repository.nextFeedback(oldest)).toBeUndefined();
    const far = '2999-01-01T00:00:00.000Z';
    expect(
      await repository.nextActivity({
        oldest,
        settled: far,
        personBefore: far,
        userBefore: far,
        today: '2999-01-01',
      }),
    ).toBeUndefined();
    let sent = 0;
    const job = new CommunityPushJob(new CommunityNewsClaimer(repository), () => ({
      deliver: async () => ({ devices: 1, delivered: (sent += 1) }),
    }));
    expect(await job.run(noon, 5)).toEqual({ processed: 0, more: false });
    expect(sent).toBe(0);

    db.exec(
      `INSERT INTO comment (owner_id, collection, item_id, author_id, body, created_at) VALUES (10, 'movie', 1, 11, 'Third', ${LATER})`,
    );
    const due = await repository.nextFeedback(oldest);
    expect(due).toMatchObject({ userId: 10, items: [{ kind: 'comment', body: 'Third' }] });
    expect(await repository.claimFeedback(due!, far)).toEqual(due!.items);
    expect(await repository.nextFeedback(oldest)).toMatchObject({
      userId: 12,
      items: [{ kind: 'thread', body: 'Third' }],
    });
  });

  it('keeps the settings and drops only the giscus columns', () => {
    const db = open();
    const row = db.prepare('SELECT * FROM user_setting WHERE user_id = 10').get()!;
    expect(row).toMatchObject({ public_page: 1, community_alerts: 1, comment_alerts: 1 });
    expect(Object.keys(row).filter((column) => column.startsWith('giscus'))).toEqual([]);
    expect(db.prepare('SELECT notify FROM follow').get()).toEqual({ notify: 1 });
  });
});
