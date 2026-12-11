import { Miniflare } from 'miniflare';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Episode } from '@metrack/domain';
import { hashSecret } from '../src/auth/hashSecret.js';
import { emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { CATCH_UP_LIMITS } from '../src/sync/CATCH_UP_LIMITS.js';
import { createD1Repositories } from '../src/storage/d1/createD1Repositories.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import { createWorkerServices } from '../src/worker/createWorkerServices.js';
import { TICK_CATALOG_REFRESH } from '../src/worker/ScheduledTick.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { D1_OWNER } from './support/d1Backend.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import { SubrequestCounter } from './support/SubrequestCounter.js';

const FREE_PLAN_SUBREQUESTS = 50;
const FREE_PLAN_D1_QUERIES = 50;
const SECRET = 'mt_catalog-refresh-connector';
const SERIES = 4;
const USERS = 6;
const NOW = new Date('2026-12-11T10:00:00Z');

const episode = (season: number, number: number): Episode => ({
  number,
  title: `E${number}`,
  airDate: new Date(Date.parse('2026-09-01') + number * 7 * 86_400_000).toISOString().slice(0, 10),
  runtime: 24,
  tmdbId: season * 1000 + number,
  overview: null,
  stillPath: null,
});

const counter = new SubrequestCounter();
let miniflare: Miniflare;
let env: WorkerEnv;

async function network(input: string | URL | Request): Promise<Response> {
  counter.fetch += 1;
  const path = new URL(input instanceof Request ? input.url : input.toString()).pathname;
  const season = /^\/3\/tv\/\d+\/season\/(\d+)$/.exec(path);
  if (season) {
    const number = Number(season[1]);
    return Response.json({
      episodes: Array.from({ length: 13 }, (_, i) => {
        const e = episode(number, i + 1);
        return {
          id: e.tmdbId,
          episode_number: e.number,
          name: e.title,
          air_date: e.airDate,
          runtime: 24,
        };
      }),
    });
  }
  if (/^\/3\/tv\/\d+$/.test(path)) {
    return Response.json({
      status: 'Returning Series',
      last_episode_to_air: { air_date: '2026-12-01' },
      next_episode_to_air: null,
      seasons: [1, 2].map((season_number) => ({ season_number, episode_count: 13 })),
    });
  }
  return new Response('missing', { status: 404 });
}

/**
 * The worst case for one series: six users with every episode of two seasons watched under numbering keys, both
 * seasons completed, and TMDB now listing a 13th episode that already aired, so each season is fetched again, every
 * user's watches move, every entry reopens and the episode count changes.
 */
async function seed(db: D1Database): Promise<void> {
  const scope = new AsyncUserScope();
  const repos = createD1Repositories(db, scope);
  const users = [1];
  for (let i = 2; i <= USERS; i += 1) {
    users.push((await scope.run(1, () => repos.users.create({ name: `U${i}`, email: null }))).id);
  }
  for (let s = 0; s < SERIES; s += 1) {
    for (const userId of users) {
      await scope.run(userId, async () => {
        const series = await repos.series.create({
          ...emptySeries(),
          tmdbId: 500 + s,
          title: `S${s}`,
        });
        const watched: Record<string, { startedAt: null; finishedAt: string }[]> = {};
        for (const number of [1, 2]) {
          const season = await repos.seasons.create({
            ...emptySeason(),
            seriesId: series.id,
            number,
            tmdbSeasonNumber: number,
            episodeCount: 12,
            status: 'completed',
            startedAt: '2026-01-01',
            finishedAt: '2026-12-02',
            watchedCount: 12,
          });
          await repos.seasonEpisodes.put({
            seasonId: season.id,
            episodes: Array.from({ length: 12 }, (_, i) => episode(number, i + 1)),
            source: 'tmdb',
            fetchedAt: '2026-11-01T00:00:00.000Z',
            complete: true,
          });
          for (let e = 1; e <= 12; e += 1) {
            watched[`s${number}e${e}`] = [{ startedAt: null, finishedAt: '2026-12-02' }];
          }
        }
        await repos.episodeWatches.set(series.id, watched);
      });
    }
  }
}

beforeEach(async () => {
  vi.stubGlobal('fetch', network);
  miniflare = new Miniflare({
    modules: true,
    script: 'export default { fetch() { return new Response(null); } };',
    d1Databases: { DB: 'metrack-catalog-refresh-budget' },
  });
  const DB = await miniflare.getD1Database('DB');
  await applyD1Migrations(DB);
  await DB.batch(
    [
      D1_OWNER,
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'connector', '${hashSecret(SECRET)}', 'connector', '2026-01-01T00:00:00.000Z')`,
    ].map((sql) => DB.prepare(sql)),
  );
  await seed(DB as unknown as D1Database);
  env = {
    DB: counter.database(DB as never),
    IMAGES: {},
    IMAGE_ENCODED_BY: 'client',
    TMDB_API_KEY: 'tmdb-key',
  } as unknown as WorkerEnv;
  counter.reset();
}, 60_000);

afterEach(async () => {
  vi.unstubAllGlobals();
  await miniflare.dispose();
});

const d1Queries = (): number => counter.d1 - counter.batches + counter.batched;

describe('season catalog refresh against the Workers free plan limits', { timeout: 60_000 }, () => {
  it('keeps every connector request under 50 subrequests and 50 D1 queries until all series are checked', async () => {
    const app = createWorkerApp(env, () => NOW);
    const steps: string[] = [];
    let processed = 0;
    for (let step = 0; step < 20; step += 1) {
      counter.reset();
      const response = await app.request(
        'http://localhost/api/connector/maintenance/season-catalog-refresh',
        { method: 'POST', headers: { authorization: `Bearer ${SECRET}` } },
      );
      expect(response.status).toBe(200);
      const body = (await response.json()) as { processed: number; more: boolean };
      steps.push(`${counter.fetch}/${d1Queries()}`);
      expect(counter.fetch, steps.join(' ')).toBeLessThanOrEqual(
        CATCH_UP_LIMITS.catalogRefresh.requests,
      );
      expect(d1Queries(), `${steps.join(' ')}\n${counter.sql.join('\n')}`).toBeLessThanOrEqual(
        FREE_PLAN_D1_QUERIES,
      );
      processed += body.processed;
      if (!body.more) break;
    }
    expect(processed).toBeGreaterThanOrEqual(SERIES);
    const reopened = await miniflare.getD1Database('DB');
    const checked = await reopened
      .prepare('SELECT COUNT(*) AS n FROM series WHERE catalog_refresh_at IS NOT NULL')
      .first<{ n: number }>();
    expect(Number(checked?.n)).toBe(SERIES);
    const open = await reopened
      .prepare("SELECT COUNT(*) AS n FROM season_entry WHERE status = 'in_progress'")
      .first<{ n: number }>();
    expect(Number(open?.n)).toBe(SERIES * 2 * USERS);
  });

  it('keeps a scheduled tick that refreshes catalogs under the same limits', async () => {
    const services = createWorkerServices(env, () => NOW);
    await services.scheduled.run(NOW.getTime());
    expect(counter.fetch).toBeLessThanOrEqual(TICK_CATALOG_REFRESH.requests);
    expect(counter.fetch).toBeLessThanOrEqual(FREE_PLAN_SUBREQUESTS);
    expect(d1Queries(), counter.sql.join('\n')).toBeLessThanOrEqual(FREE_PLAN_D1_QUERIES);
    const fetched = await (
      await miniflare.getD1Database('DB')
    )
      .prepare('SELECT COUNT(*) AS n FROM season_episodes WHERE fetched_at = ?')
      .bind(NOW.toISOString())
      .first<{ n: number }>();
    expect(Number(fetched?.n)).toBe(1);
  });
});
