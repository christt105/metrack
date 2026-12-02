import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import type { SeriesRelease } from '../src/alerts/SeriesRelease.js';
import type { ScheduledReleaseChecks } from '../src/alerts/ScheduledReleaseChecks.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import type { D1PreparedStatement } from '../src/storage/d1/D1PreparedStatement.js';
import { createWorkerHandler } from '../src/worker/createWorkerHandler.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { createScheduledReleaseChecks } from '../src/worker/createScheduledReleaseChecks.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { NO_SETTINGS } from '../src/users/NO_SETTINGS.js';
import { createD1Backend } from './support/d1Backend.js';
import type { D1Harness } from './support/D1Harness.js';
import { FakeReleaseSource } from './support/FakeReleaseSource.js';
import { RecordingNotifier } from './support/RecordingNotifier.js';

const backend = createD1Backend();
afterAll(() => backend.dispose());

const NOON = new Date('2026-12-01T11:00:00Z');
const MINUTE_MS = 60_000;

function lupin(): SeriesRelease {
  return {
    posterUrl: 'https://image.tmdb.org/t/p/w500/lupin.jpg',
    numberOfSeasons: 2,
    seasons: [
      { number: 1, name: 'Part 1', overview: null, airDate: '2021-01-08', episodeCount: 5 },
      { number: 2, name: 'Part 2', overview: null, airDate: '2026-12-02', episodeCount: 8 },
    ],
    nextEpisode: { seasonNumber: 2, episodeNumber: 1, airDate: '2026-12-02', name: 'Back' },
    flatrateEs: false,
  };
}

interface Calls {
  queries: string[];
  batches: number;
}

function counting(db: D1Database, calls: Calls): D1Database {
  const real = new WeakMap<D1PreparedStatement, D1PreparedStatement>();
  const wrap = (statement: D1PreparedStatement, sql: string): D1PreparedStatement => {
    const wrapper: D1PreparedStatement = {
      bind: (...values) => wrap(statement.bind(...values), sql),
      all: () => {
        calls.queries.push(sql);
        return statement.all();
      },
      first: () => {
        calls.queries.push(sql);
        return statement.first();
      },
      run: () => {
        calls.queries.push(sql);
        return statement.run();
      },
    };
    real.set(wrapper, statement);
    return wrapper;
  };
  return {
    prepare: (sql) => wrap(db.prepare(sql), sql),
    batch(statements) {
      calls.batches += 1;
      return db.batch(statements.map((statement) => real.get(statement) ?? statement));
    },
  };
}

describe('ScheduledReleaseChecks over D1', () => {
  let harness: D1Harness;
  let scope: AsyncUserScope;
  let source: FakeReleaseSource;
  let notifier: RecordingNotifier;
  let calls: Calls;
  let checks: ScheduledReleaseChecks;
  let errors: string[];
  const ids: number[] = [];

  const build = (batchSize: number, notifyFromHour = 0): ScheduledReleaseChecks =>
    createScheduledReleaseChecks({
      db: counting(harness.db, calls),
      scope,
      repositories: harness.repositories(scope),
      source,
      notifierFor: () => notifier,
      logger: { info: () => {}, error: (m) => errors.push(m) },
      timeZone: 'Europe/Madrid',
      notifyFromHour,
      batchSize,
    });

  async function follow(tmdbId: number, userId = 1): Promise<number> {
    const { series } = harness.repositories(scope);
    return scope.run(userId, async () => {
      const created = await series.create({
        ...emptySeries(),
        tmdbId,
        title: `Show ${tmdbId}`,
        follow: true,
      });
      return created.id;
    });
  }

  async function checkRows(): Promise<Record<string, unknown>[]> {
    return harness.query('SELECT * FROM release_check ORDER BY subject_id');
  }

  beforeEach(async () => {
    harness = (await backend.open()) as D1Harness;
    scope = new AsyncUserScope();
    source = new FakeReleaseSource();
    notifier = new RecordingNotifier();
    calls = { queries: [], batches: 0 };
    errors = [];
    ids.length = 0;
    await harness.repositories(scope).settings.save(1, { ...NO_SETTINGS, ntfyTopic: 'owner' });
    checks = build(10);
  });

  it('creates the announced season, alerts once and schedules the next check', async () => {
    const id = await follow(10);
    source.seriesById.set(10, lupin());
    await scope.run(1, async () => {
      await harness.repositories(scope).seasons.create({
        ...emptySeason(),
        seriesId: id,
        number: 1,
        tmdbSeasonNumber: 1,
        firstAirDate: '2021-01-08',
      });
    });

    const summary = await checks.run(NOON);

    expect(summary).toEqual({ checked: 1, seasonsCreated: 1, alertsSent: 1, failures: 0 });
    expect(notifier.sent.map((n) => n.title)).toEqual(['Show 10, season 2']);
    const rows = await checkRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ user_id: 1, subject_type: 'series', subject_id: id });
    expect(Date.parse(String(rows[0]?.next_check_at))).toBeGreaterThan(NOON.getTime());
    const stored = await harness.query(
      'SELECT next_episode_season, next_episode_number, next_episode_air_date, next_episode_name, next_episode_checked_at FROM series WHERE id = ?',
      id,
    );
    expect(stored[0]).toEqual({
      next_episode_season: 2,
      next_episode_number: 1,
      next_episode_air_date: '2026-12-02',
      next_episode_name: 'Back',
      next_episode_checked_at: expect.any(String),
    });

    expect(await checks.run(new Date(NOON.getTime() + MINUTE_MS))).toMatchObject({ checked: 0 });
    expect(source.calls).toEqual(['series:10']);
  });

  it('does not send an alert twice when the title is due again', async () => {
    await follow(10);
    source.seriesById.set(10, lupin());
    await checks.run(NOON);
    await harness.run("UPDATE release_check SET next_check_at = '2000-01-01T00:00:00.000Z'");

    const summary = await checks.run(new Date(NOON.getTime() + 3_600_000));

    expect(summary).toMatchObject({ checked: 1, seasonsCreated: 0, alertsSent: 0 });
    expect(notifier.sent).toHaveLength(1);
  });

  it('reads the due titles once, then everything else in two batches, whatever the number of series', async () => {
    for (const tmdbId of [10, 11, 12, 13]) {
      await follow(tmdbId);
      source.seriesById.set(tmdbId, lupin());
    }
    calls.queries.length = 0;
    calls.batches = 0;

    const summary = await checks.run(NOON);

    expect(summary.checked).toBe(4);
    expect(calls.queries).toHaveLength(1);
    expect(calls.batches).toBe(2);
    expect(await checkRows()).toHaveLength(4);
  });

  it('checks at most one batch, the titles never checked first, then the most overdue', async () => {
    for (const tmdbId of [10, 11, 12]) {
      await follow(tmdbId);
      source.seriesById.set(tmdbId, lupin());
    }
    const small = build(2);

    expect(await small.run(NOON)).toMatchObject({ checked: 2 });
    expect(await small.run(NOON)).toMatchObject({ checked: 1 });
    expect(await small.run(NOON)).toMatchObject({ checked: 0 });
    expect(source.calls.sort()).toEqual(['series:10', 'series:11', 'series:12']);
  });

  it('retries a failed title in 30 minutes without affecting the others', async () => {
    const failing = await follow(10);
    await follow(11);
    source.seriesById.set(11, lupin());

    const summary = await checks.run(NOON);

    expect(summary).toMatchObject({ checked: 2, failures: 1 });
    const retry = (await checkRows()).find((row) => row.subject_id === failing);
    expect(retry?.next_check_at).toBe(new Date(NOON.getTime() + 30 * MINUTE_MS).toISOString());
    expect(errors.some((m) => m.includes('no series 10'))).toBe(true);
  });

  it('keeps the alert pending and retries when it could not be delivered', async () => {
    await follow(10);
    source.seriesById.set(10, lupin());
    notifier.fails = () => true;

    expect(await checks.run(NOON)).toMatchObject({ failures: 1, alertsSent: 0 });
    const [row] = await checkRows();
    expect(row?.next_check_at).toBe(new Date(NOON.getTime() + 30 * MINUTE_MS).toISOString());

    notifier.fails = () => false;
    await harness.run("UPDATE release_check SET next_check_at = '2000-01-01T00:00:00.000Z'");
    expect(await checks.run(new Date(NOON.getTime() + 3_600_000))).toMatchObject({
      alertsSent: 1,
      failures: 0,
    });
  });

  it('checks nothing before the notify hour', async () => {
    await follow(10);
    source.seriesById.set(10, lupin());
    const late = build(10, 13);

    expect(await late.run(NOON)).toMatchObject({ checked: 0 });
    expect(source.calls).toEqual([]);
    expect(await checkRows()).toEqual([]);
  });

  it('skips users without an ntfy topic and titles without a TMDB id', async () => {
    await harness.repositories(scope).users.create({ name: 'Friend', email: null });
    await follow(10, 2);
    await scope.run(1, async () => {
      await harness
        .repositories(scope)
        .series.create({ ...emptySeries(), title: 'Local', follow: true });
    });
    source.seriesById.set(10, lupin());

    expect(await checks.run(NOON)).toMatchObject({ checked: 0 });
  });
});

describe('Worker scheduled handler with release checks', () => {
  let harness: D1Harness;
  let requested: string[];

  const tmdbSeries = {
    poster_path: '/p.jpg',
    number_of_seasons: 1,
    seasons: [{ season_number: 1, name: 'S1', air_date: '2021-01-08', episode_count: 5 }],
    next_episode_to_air: null,
    'watch/providers': { results: {} },
  };

  beforeEach(async () => {
    harness = (await backend.open()) as D1Harness;
    requested = [];
    vi.stubGlobal('fetch', async (input: string | URL | Request) => {
      requested.push(String(input instanceof Request ? input.url : input));
      return new Response(JSON.stringify(tmdbSeries));
    });
    const scope = new AsyncUserScope();
    const repositories = harness.repositories(scope);
    await repositories.settings.save(1, { ...NO_SETTINGS, ntfyTopic: 'owner' });
    await scope.run(1, async () => {
      await repositories.series.create({
        ...emptySeries(),
        tmdbId: 10,
        title: 'Lupin',
        follow: true,
      });
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  const env = (extra: Record<string, string>): WorkerEnv =>
    ({
      DB: harness.db,
      IMAGES: {},
      TMDB_API_KEY: 'key',
      ALERTS_NOTIFY_FROM_HOUR: '0',
      ...extra,
    }) as unknown as WorkerEnv;

  it('runs the release checks, and nothing else, on the trigger named in RELEASE_CHECK_CRON', async () => {
    const bindings = env({ RELEASE_CHECK_BATCH: '5', RELEASE_CHECK_CRON: '*/5 * * * *' });
    const handler = createWorkerHandler();

    await handler.scheduled(
      { scheduledTime: NOON.getTime(), cron: '*/5 * * * *' },
      bindings,
      {} as never,
    );

    expect(requested.filter((url) => url.includes('/tv/10'))).toHaveLength(1);
    expect(await harness.query('SELECT subject_id FROM release_check')).toHaveLength(1);
  });

  it('runs the usual tick on any other trigger and checks no release', async () => {
    const bindings = env({ RELEASE_CHECK_BATCH: '5', RELEASE_CHECK_CRON: '*/5 * * * *' });
    const handler = createWorkerHandler();

    await handler.scheduled(
      { scheduledTime: NOON.getTime(), cron: '0 * * * *' },
      bindings,
      {} as never,
    );

    expect(requested.filter((url) => url.includes('/tv/10'))).toEqual([]);
    expect(await harness.query('SELECT subject_id FROM release_check')).toEqual([]);
  });

  it('never checks releases when RELEASE_CHECK_BATCH is not set', async () => {
    const bindings = env({ RELEASE_CHECK_CRON: '*/5 * * * *' });
    const handler = createWorkerHandler();

    await handler.scheduled(
      { scheduledTime: NOON.getTime(), cron: '*/5 * * * *' },
      bindings,
      {} as never,
    );

    expect(await harness.query('SELECT subject_id FROM release_check')).toEqual([]);
  });
});
