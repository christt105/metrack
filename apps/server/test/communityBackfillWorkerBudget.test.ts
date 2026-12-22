import type { Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashSecret } from '../src/auth/hashSecret.js';
import { runCommunityBackfillCommand } from '../src/connector/runCommunityBackfillCommand.js';
import type { FetchFn } from '../src/http/FetchFn.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import { D1_OWNER } from './support/d1Backend.js';
import { localMiniflare } from './support/localMiniflare.js';
import { SubrequestCounter } from './support/SubrequestCounter.js';

const FREE_PLAN_D1_QUERIES = 50;
const SECRET = 'mt_community-backfill';
const NOW = new Date('2026-12-22T10:00:00Z');
const MOVIES = 60;
const SERIES = 12;
const range = (from: number, to: number) =>
  `WITH RECURSIVE ids(id) AS (SELECT ${from} UNION ALL SELECT id + 1 FROM ids WHERE id < ${to})`;

const counter = new SubrequestCounter();
const spent: number[] = [];
let miniflare: Miniflare;
let fetchFn: FetchFn;

beforeAll(async () => {
  miniflare = localMiniflare({ d1: 'metrack-community-backfill' });
  const DB = await miniflare.getD1Database('DB');
  await applyD1Migrations(DB);
  await DB.batch(
    [
      D1_OWNER,
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'connector', '${hashSecret(SECRET)}', 'connector', '2026-01-01T00:00:00.000Z')`,
      "INSERT INTO user (id, name, created_at) VALUES (2, 'Ana', '2026-01-01T00:00:00.000Z'), (3, 'Luis', '2026-01-01T00:00:00.000Z')",
      `${range(1, MOVIES)} INSERT INTO movie (id, title) SELECT id, 'Movie ' || id FROM ids`,
      "INSERT INTO movie_entry (user_id, movie_id, finished_at) SELECT 2, id, '2026-12-15' FROM movie",
      `${range(1, SERIES)} INSERT INTO series (id, title) SELECT id, 'Series ' || id FROM ids`,
      'INSERT INTO series_entry (user_id, series_id) SELECT 2, id FROM series',
      'INSERT INTO season (id, series_id, number) SELECT id * 10 + 1, id, 1 FROM series UNION ALL SELECT id * 10 + 2, id, 2 FROM series',
      'INSERT INTO season_entry (user_id, season_id) SELECT 2, id FROM season',
      `INSERT INTO series_episode_entry (user_id, series_id, watched)
        SELECT 2, id, '{"s1e1":[{"startedAt":null,"finishedAt":"2026-12-14"}],"s2e1":[{"startedAt":null,"finishedAt":"2026-12-15"}]}' FROM series`,
    ].map((sql) => DB.prepare(sql)),
  );
  const app = createWorkerApp(
    {
      DB: counter.database(DB as never),
      IMAGES: {},
      IMAGE_ENCODED_BY: 'client',
    } as unknown as WorkerEnv,
    () => NOW,
  );
  fetchFn = async (input, init) => {
    counter.reset();
    const response = await app.request(input.toString(), init);
    spent.push(counter.billed);
    return response;
  };
}, 60_000);

afterAll(() => miniflare.dispose());

describe('community backfill against the Workers free plan limits', { timeout: 60_000 }, () => {
  const config = { cloudUrl: 'http://localhost', token: SECRET };
  const total = MOVIES + SERIES * 2;

  it('counts, creates and then finds nothing to add, with every request under 50 D1 queries', async () => {
    const run = (apply: boolean, user?: string) =>
      runCommunityBackfillCommand(config, { apply, ...(user ? { user } : {}) }, fetchFn, 0);
    expect(await run(false)).toContain(
      `2 Ana: ${total}\n3 Luis: 0\n${total} activities are missing`,
    );
    expect(await run(true, '3')).toContain('Created 0 activities');
    expect(await run(true)).toContain(`Created ${total} activities`);
    expect(await run(true, '2')).toContain('2 Ana: 0\nCreated 0 activities');
    const stored = await (
      await miniflare.getD1Database('DB')
    )
      .prepare('SELECT COUNT(*) AS n FROM activity')
      .first<{ n: number }>();
    expect(stored?.n).toBe(total);
    expect(Math.max(...spent), spent.join(' ')).toBeLessThanOrEqual(FREE_PLAN_D1_QUERIES);
  });
});
