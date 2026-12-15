import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Episode, SeasonEpisodes, Viewing } from '@metrack/domain';
import { emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { TmdbClient } from '../src/providers/tmdb/TmdbClient.js';
import { createSeasonCatalogRefresh } from '../src/seasons/createSeasonCatalogRefresh.js';
import type { SeasonCatalogRefresh } from '../src/seasons/SeasonCatalogRefresh.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import type { AccountDeletionService } from '../src/account/AccountDeletionService.js';
import { ScheduledTick, TICK_CATALOG_REFRESH_GRACE_HOURS } from '../src/worker/ScheduledTick.js';
import { createBackends } from './support/backends.js';
import type { StorageHarness } from './support/StorageHarness.js';

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

const NOW = new Date('2026-12-11T10:00:00Z');
const DAY_MS = 86_400_000;
const LIMITS = { series: 5, requests: 37 };
const viewing: Viewing = { startedAt: null, finishedAt: '2025-12-30' };

const episode = (number: number, airDate: string | null): Episode => ({
  number,
  title: `E${number}`,
  airDate,
  runtime: 24,
  tmdbId: 3000 + number,
  overview: null,
  stillPath: null,
});

const tmdbEpisode = (number: number, airDate: string | null) => ({
  id: 3000 + number,
  episode_number: number,
  name: `E${number}`,
  air_date: airDate,
  runtime: 24,
});

const weekly = (count: number): Episode[] =>
  Array.from({ length: count }, (_, i) =>
    episode(i + 1, new Date(Date.parse('2025-10-05') + i * 7 * DAY_MS).toISOString().slice(0, 10)),
  );

interface Details {
  status?: string;
  next?: { season: number; episode: number; airDate: string } | null;
  lastAirDate?: string | null;
  seasons?: [number, number][];
}

describe.each(backends)('$name season catalog refresh', (backend) => {
  let harness: StorageHarness;
  let scope: AsyncUserScope;
  let repos: Repositories;
  let friendId: number;
  let answers: Map<string, () => Response>;
  let requested: string[];
  let errors: string[];
  let clock: Date;

  beforeEach(async () => {
    harness = await backend.open();
    scope = new AsyncUserScope();
    repos = harness.repositories(scope);
    friendId = (await scope.run(1, () => repos.users.create({ name: 'Friend', email: null }))).id;
    answers = new Map();
    requested = [];
    errors = [];
    clock = NOW;
  });

  function refresh(): SeasonCatalogRefresh {
    const fetchFn = (async (input: string | URL | Request) => {
      const path = new URL(input instanceof Request ? input.url : input.toString()).pathname;
      requested.push(path);
      return answers.get(path)?.() ?? new Response('missing', { status: 404 });
    }) as typeof fetch;
    return createSeasonCatalogRefresh(
      new TmdbClient(fetchFn, { apiKey: 'key', language: 'es-ES' }),
      repos,
      scope,
      { info: () => undefined, error: (message: string) => errors.push(message) },
      () => clock,
    );
  }

  const as = <T>(userId: number, work: () => Promise<T>) => scope.run(userId, work);

  async function addSeries(tmdbId: number, users: number[] = [1]): Promise<number> {
    let id = 0;
    for (const userId of users) {
      id = (
        await as(userId, () =>
          repos.series.create({ ...emptySeries(), tmdbId, title: `S${tmdbId}` }),
        )
      ).id;
    }
    return id;
  }

  async function addSeason(
    seriesId: number,
    number: number,
    episodes: Episode[] | undefined,
    fields: { users?: number[]; status?: 'completed' | 'in_progress'; fetchedAt?: string } = {},
  ): Promise<number> {
    let id = 0;
    for (const userId of fields.users ?? [1]) {
      id = (
        await as(userId, () =>
          repos.seasons.create({
            ...emptySeason(),
            seriesId,
            number,
            tmdbSeasonNumber: number,
            episodeCount: episodes?.length ?? null,
            status: fields.status ?? 'in_progress',
            startedAt: '2025-10-05',
            finishedAt: fields.status === 'completed' ? '2025-12-30' : null,
            watchedCount: fields.status === 'completed' ? (episodes?.length ?? 0) : 0,
          }),
        )
      ).id;
    }
    if (episodes) {
      await harness.run(
        "INSERT INTO season_episodes (season_id, episodes, source, fetched_at, complete) VALUES (?, ?, 'tmdb', ?, 1)",
        id,
        JSON.stringify(episodes),
        fields.fetchedAt ?? '2026-12-01T00:00:00.000Z',
      );
    }
    return id;
  }

  function details(tmdbId: number, answer: Details): void {
    answers.set(`/3/tv/${tmdbId}`, () =>
      Response.json({
        status: answer.status ?? 'Returning Series',
        last_episode_to_air:
          answer.lastAirDate === undefined ? null : { air_date: answer.lastAirDate },
        next_episode_to_air: answer.next
          ? {
              season_number: answer.next.season,
              episode_number: answer.next.episode,
              air_date: answer.next.airDate,
              name: 'Next',
            }
          : null,
        seasons: (answer.seasons ?? []).map(([season_number, episode_count]) => ({
          season_number,
          episode_count,
        })),
      }),
    );
  }

  function seasonAnswer(tmdbId: number, number: number, episodes: Episode[]): void {
    answers.set(`/3/tv/${tmdbId}/season/${number}`, () =>
      Response.json({ episodes: episodes.map((e) => tmdbEpisode(e.number, e.airDate)) }),
    );
  }

  const catalogOf = async (seasonId: number) =>
    (await repos.seasonEpisodes.get(seasonId)) as SeasonEpisodes;

  const entryOf = async (userId: number, seasonId: number) =>
    (
      await harness.query(
        'SELECT status, finished_at FROM season_entry WHERE user_id = ? AND season_id = ?',
        userId,
        seasonId,
      )
    )[0];

  const seriesRow = async (seriesId: number) =>
    (
      await harness.query(
        'SELECT catalog_refresh_at, next_episode_season, next_episode_number, next_episode_air_date, next_episode_checked_at FROM series WHERE id = ?',
        seriesId,
      )
    )[0];

  const catalogVersion = async () =>
    Number(
      (await harness.query('SELECT version FROM catalog_version WHERE id = 1'))[0]?.version ?? 0,
    );

  it('adds an announced episode to a completed season and reopens it once that episode airs', async () => {
    const seriesId = await addSeries(63926, [1, friendId]);
    const twelve = weekly(12);
    const seasonId = await addSeason(seriesId, 3, twelve, {
      users: [1, friendId],
      status: 'completed',
    });
    const watched = Object.fromEntries(twelve.map((e) => [String(e.tmdbId), [viewing]]));
    await as(1, () => repos.episodeWatches.set(seriesId, watched));
    await as(friendId, () => repos.episodeWatches.set(seriesId, { s3e1: [viewing] }));
    const thirteen = [...twelve, episode(13, '2027-01-09')];
    details(63926, {
      next: { season: 3, episode: 13, airDate: '2027-01-09' },
      lastAirDate: '2025-12-21',
      seasons: [[3, 13]],
    });
    seasonAnswer(63926, 3, thirteen);

    expect(await refresh().runCatchUp(LIMITS)).toEqual({ processed: 1, more: false });

    expect(requested).toEqual(['/3/tv/63926', '/3/tv/63926/season/3']);
    const catalog = await catalogOf(seasonId);
    expect(catalog.episodes.map((e) => [e.number, e.airDate]).at(-1)).toEqual([13, '2027-01-09']);
    expect(catalog.fetchedAt).toBe(NOW.toISOString());
    expect(
      (await harness.query('SELECT episode_count FROM season WHERE id = ?', seasonId))[0],
    ).toEqual({ episode_count: 13 });
    expect(await entryOf(1, seasonId)).toEqual({ status: 'completed', finished_at: '2025-12-30' });
    expect(await as(friendId, () => repos.episodeWatches.get(seriesId))).toEqual({
      '3001': [viewing],
    });
    expect(await seriesRow(seriesId)).toEqual({
      catalog_refresh_at: new Date(NOW.getTime() + DAY_MS).toISOString(),
      next_episode_season: 3,
      next_episode_number: 13,
      next_episode_air_date: '2027-01-09',
      next_episode_checked_at: NOW.toISOString(),
    });

    clock = new Date('2026-12-12T11:00:00Z');
    requested.length = 0;
    expect(await refresh().runCatchUp(LIMITS)).toEqual({ processed: 1, more: false });
    expect(requested).toEqual(['/3/tv/63926', '/3/tv/63926/season/3']);
    expect(await entryOf(1, seasonId)).toMatchObject({ status: 'completed' });

    clock = new Date('2027-01-10T12:00:00Z');
    requested.length = 0;
    details(63926, { lastAirDate: '2027-01-09', seasons: [[3, 13]] });
    await refresh().runBatch(LIMITS);
    expect(requested).toEqual(['/3/tv/63926', '/3/tv/63926/season/3']);
    expect(await entryOf(1, seasonId)).toEqual({ status: 'in_progress', finished_at: null });
    expect((await seriesRow(seriesId))?.next_episode_season).toBeNull();

    clock = new Date('2027-01-11T13:00:00Z');
    requested.length = 0;
    await refresh().runBatch(LIMITS);
    expect(requested).toEqual(['/3/tv/63926']);
  });

  it('leaves the series due recently to the connector in the scheduled tick and takes the overdue ones', async () => {
    const recent = await addSeries(31);
    await addSeason(recent, 1, weekly(2));
    const overdue = await addSeries(32);
    await addSeason(overdue, 1, weekly(2));
    const never = await addSeries(33);
    await addSeason(never, 1, weekly(2));
    for (const tmdbId of [31, 32, 33]) details(tmdbId, { seasons: [[1, 2]] });
    const HOUR_MS = 3_600_000;
    await harness.run(
      'UPDATE series SET catalog_refresh_at = ? WHERE id = ?',
      new Date(NOW.getTime() - HOUR_MS).toISOString(),
      recent,
    );
    await harness.run(
      'UPDATE series SET catalog_refresh_at = ? WHERE id = ?',
      new Date(NOW.getTime() - 8 * HOUR_MS).toISOString(),
      overdue,
    );
    const lines: string[] = [];
    const tick = new ScheduledTick({
      accounts: { eraseDue: async () => [] } as unknown as AccountDeletionService,
      catalogRefresh: refresh(),
      logger: { info: (m: string) => lines.push(m), error: (m: string) => lines.push(`E ${m}`) },
    });

    await tick.run(NOW.getTime());

    expect(TICK_CATALOG_REFRESH_GRACE_HOURS).toBe(7);
    expect(requested).toEqual(['/3/tv/33', '/3/tv/32']);
    expect(lines.at(-1)).toContain('catalogRefresh=2');
    expect((await seriesRow(recent))?.catalog_refresh_at).toBe(
      new Date(NOW.getTime() - HOUR_MS).toISOString(),
    );

    requested.length = 0;
    expect(await refresh().runCatchUp(LIMITS)).toEqual({ processed: 1, more: false });
    expect(requested).toEqual(['/3/tv/31']);
  });

  it('checks an ended series again after 30 days and an active one the next day', async () => {
    const ended = await addSeries(1);
    await addSeason(ended, 1, weekly(2));
    const active = await addSeries(2);
    await addSeason(active, 1, weekly(2));
    details(1, { status: 'Ended', lastAirDate: '2025-10-12', seasons: [[1, 2]] });
    details(2, { status: 'Returning Series', lastAirDate: '2025-10-12', seasons: [[1, 2]] });

    expect(await refresh().runBatch(LIMITS)).toBe(2);
    expect(requested).toEqual(['/3/tv/1', '/3/tv/2']);
    expect((await seriesRow(ended))?.catalog_refresh_at).toBe(
      new Date(NOW.getTime() + 30 * DAY_MS).toISOString(),
    );

    clock = new Date(NOW.getTime() + 2 * DAY_MS);
    requested.length = 0;
    expect(await refresh().runBatch(LIMITS)).toBe(1);
    expect(requested).toEqual(['/3/tv/2']);
  });

  it('leaves unchanged seasons, the catalog version and series nobody has alone', async () => {
    const seriesId = await addSeries(5);
    const seasonId = await addSeason(seriesId, 1, weekly(3));
    await harness.run("INSERT INTO series (tmdb_id, title) VALUES (99, 'Orphan')");
    details(5, { status: 'Ended', lastAirDate: '2025-10-19', seasons: [[1, 3]] });
    const before = await catalogVersion();

    await refresh().runBatch(LIMITS);

    expect(requested).toEqual(['/3/tv/5']);
    expect((await catalogOf(seasonId)).fetchedAt).toBe('2026-12-01T00:00:00.000Z');
    expect(await catalogVersion()).toBe(before);
  });

  it('fetches a season again when TMDB lists another number of episodes', async () => {
    const seriesId = await addSeries(6);
    const seasonId = await addSeason(seriesId, 1, weekly(3));
    details(6, { status: 'Ended', lastAirDate: '2025-10-19', seasons: [[1, 4]] });
    seasonAnswer(6, 1, weekly(4));
    const before = await catalogVersion();

    await refresh().runBatch(LIMITS);

    expect((await catalogOf(seasonId)).episodes).toHaveLength(4);
    expect(await catalogVersion()).toBeGreaterThan(before);
  });

  it('leaves untracked seasons and seasons of an episode group alone', async () => {
    const seriesId = await addSeries(7);
    const tracked = await addSeason(seriesId, 1, weekly(2));
    await harness.run(
      "INSERT INTO season (series_id, episode_group, number, tmdb_season_number, episode_count) VALUES (?, 'grp', 1, 1, 2)",
      seriesId,
    );
    await harness.run(
      "INSERT INTO season (series_id, episode_group, number, tmdb_season_number, episode_count) VALUES (?, '', 2, 2, 2)",
      seriesId,
    );
    for (const row of await harness.query(
      'SELECT id FROM season WHERE series_id = ? AND id <> ?',
      seriesId,
      tracked,
    )) {
      await harness.run(
        "INSERT INTO season_episodes (season_id, episodes, source, fetched_at, complete) VALUES (?, ?, 'tmdb', '2026-12-01T00:00:00.000Z', 1)",
        Number(row.id),
        JSON.stringify([episode(1, null)]),
      );
    }
    details(7, {
      seasons: [
        [1, 2],
        [2, 5],
      ],
    });

    await refresh().runBatch(LIMITS);

    expect(requested).toEqual(['/3/tv/7']);
  });

  it('does not store the next episode of a series someone follows in another ordering', async () => {
    const seriesId = await addSeries(8, [1, friendId]);
    await addSeason(seriesId, 1, weekly(2));
    await harness.run(
      "UPDATE series_entry SET tmdb_episode_group = 'grp' WHERE user_id = ? AND series_id = ?",
      friendId,
      seriesId,
    );
    details(8, { next: { season: 2, episode: 1, airDate: '2027-02-01' }, seasons: [[1, 2]] });

    await refresh().runBatch(LIMITS);

    expect(await seriesRow(seriesId)).toMatchObject({
      next_episode_season: null,
      next_episode_checked_at: null,
    });
    expect((await seriesRow(seriesId))?.catalog_refresh_at).not.toBeNull();
  });

  it('takes up a series whose seasons did not fit the request budget in the next batch', async () => {
    const seriesId = await addSeries(9);
    const first = await addSeason(seriesId, 1, weekly(2));
    const second = await addSeason(seriesId, 2, weekly(2));
    details(9, {
      status: 'Ended',
      lastAirDate: '2025-10-12',
      seasons: [
        [1, 3],
        [2, 3],
      ],
    });
    seasonAnswer(9, 1, weekly(3));
    seasonAnswer(9, 2, weekly(3));
    const limits = { series: 5, requests: 20 };

    expect(await refresh().runCatchUp(limits)).toEqual({
      processed: 0,
      progressed: true,
      more: true,
    });
    expect(requested).toEqual(['/3/tv/9', '/3/tv/9/season/1']);
    expect((await seriesRow(seriesId))?.catalog_refresh_at).toBeNull();

    requested.length = 0;
    expect(await refresh().runCatchUp(limits)).toEqual({ processed: 1, more: false });
    expect(requested).toEqual(['/3/tv/9', '/3/tv/9/season/2']);
    expect((await catalogOf(first)).episodes).toHaveLength(3);
    expect((await catalogOf(second)).episodes).toHaveLength(3);
    expect((await seriesRow(seriesId))?.catalog_refresh_at).not.toBeNull();
  });

  it('caps the series of one batch and says when more are due', async () => {
    for (const tmdbId of [11, 12, 13]) {
      const seriesId = await addSeries(tmdbId);
      await addSeason(seriesId, 1, weekly(2));
      details(tmdbId, { seasons: [[1, 2]] });
    }
    expect(await refresh().runCatchUp({ series: 2, requests: 37 })).toEqual({
      processed: 2,
      more: true,
    });
    expect(await refresh().runCatchUp({ series: 2, requests: 37 })).toEqual({
      processed: 1,
      more: false,
    });
  });

  it('stops at a series TMDB cannot answer and tries it again a day later', async () => {
    const broken = await addSeries(21);
    await addSeason(broken, 1, weekly(2));
    const fine = await addSeries(22);
    await addSeason(fine, 1, weekly(2));
    details(22, { seasons: [[1, 2]] });

    expect(await refresh().runCatchUp(LIMITS)).toEqual({ processed: 0, more: true });
    expect(errors).toHaveLength(1);
    expect((await seriesRow(broken))?.catalog_refresh_at).toBe(
      new Date(NOW.getTime() + DAY_MS).toISOString(),
    );
    expect(await refresh().runCatchUp(LIMITS)).toEqual({ processed: 1, more: false });
  });

  it('postpones a series whose refresh fails so the next ones are not held up', async () => {
    const broken = await addSeries(24);
    await addSeason(broken, 1, weekly(2));
    const fine = await addSeries(25);
    await addSeason(fine, 1, weekly(2));
    details(24, { seasons: [[1, 2]] });
    details(25, { seasons: [[1, 2]] });
    const store = repos.catalogRefresh;
    const listSeasons = store.listSeasons.bind(store);
    store.listSeasons = async (seriesId) => {
      if (seriesId === broken) throw new Error('storage failed');
      return listSeasons(seriesId);
    };

    expect(await refresh().runCatchUp(LIMITS)).toEqual({ processed: 0, more: true });
    expect(errors).toHaveLength(1);
    expect((await seriesRow(broken))?.catalog_refresh_at).toBe(
      new Date(NOW.getTime() + DAY_MS).toISOString(),
    );
    expect(await refresh().runCatchUp(LIMITS)).toEqual({ processed: 1, more: false });
    expect((await seriesRow(fine))?.catalog_refresh_at).not.toBeNull();
  });

  it('leaves a season TMDB no longer lists alone instead of failing to fetch it on every batch', async () => {
    const seriesId = await addSeries(26);
    const gone = await addSeason(seriesId, 1, [episode(1, '2015-01-01'), episode(2, null)]);
    const airing = await addSeason(seriesId, 2, weekly(2));
    details(26, { next: { season: 2, episode: 3, airDate: '2027-01-01' }, seasons: [[2, 3]] });
    seasonAnswer(26, 2, weekly(3));

    expect(await refresh().runCatchUp({ series: 5, requests: 21 })).toEqual({
      processed: 1,
      more: false,
    });
    expect(requested).toEqual(['/3/tv/26', '/3/tv/26/season/2']);
    expect((await catalogOf(gone)).episodes).toHaveLength(2);
    expect((await catalogOf(airing)).episodes).toHaveLength(3);
    expect((await seriesRow(seriesId))?.catalog_refresh_at).not.toBeNull();
  });

  it('keeps the stored catalog when TMDB cannot answer for the season', async () => {
    const seriesId = await addSeries(23);
    const seasonId = await addSeason(seriesId, 1, weekly(2));
    details(23, { seasons: [[1, 3]] });

    expect(await refresh().runCatchUp(LIMITS)).toEqual({ processed: 1, more: false });
    expect(requested).toEqual(['/3/tv/23', '/3/tv/23/season/1']);
    expect((await catalogOf(seasonId)).episodes).toHaveLength(2);
  });
});
