import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  countWatchedEpisodes,
  numberedEpisodes,
  seasonTimeSpent,
  type SeasonEpisodes,
  type Viewing,
} from '@metrack/domain';
import { emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { TmdbClient } from '../src/providers/tmdb/TmdbClient.js';
import { CatalogWatchRekeyer } from '../src/seasons/CatalogWatchRekeyer.js';
import { SeasonCatalogBackfill } from '../src/seasons/SeasonCatalogBackfill.js';
import { SeasonCatalogFetcher } from '../src/seasons/SeasonCatalogFetcher.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { createBackends } from './support/backends.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import type { StorageHarness } from './support/StorageHarness.js';

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

const NOW = new Date('2026-12-06T10:00:00Z');
const DAY_MS = 86_400_000;
const viewing = (finishedAt: string): Viewing => ({ startedAt: null, finishedAt });

const tmdbEpisode = (id: number, number: number, runtime = 24) => ({
  id,
  episode_number: number,
  name: `E${number}`,
  air_date: `2026-01-0${number}`,
  runtime,
});

describe.each(backends)('$name season catalog backfill', (backend) => {
  let harness: StorageHarness;
  let owner: Repositories;
  let friend: Repositories;
  let answers: Map<string, () => Response>;
  let requested: string[];
  let errors: string[];
  let clock: Date;

  beforeEach(async () => {
    harness = await backend.open();
    owner = harness.repositories(OWNER_SCOPE);
    const friendUser = await owner.users.create({ name: 'Friend', email: null });
    friend = harness.repositories(new FixedUserScope(friendUser.id));
    answers = new Map();
    requested = [];
    errors = [];
    clock = NOW;
  });

  function backfill(): SeasonCatalogBackfill {
    const fetchFn = (async (input: string | URL | Request) => {
      const path = new URL(input instanceof Request ? input.url : input.toString()).pathname;
      requested.push(path);
      return answers.get(path)?.() ?? new Response('missing', { status: 404 });
    }) as typeof fetch;
    const tmdb = new TmdbClient(fetchFn, { apiKey: 'key', language: 'es-ES' });
    const now = () => clock;
    return new SeasonCatalogBackfill(
      owner.seasonCatalogBackfill,
      owner.seasonEpisodes,
      new CatalogWatchRekeyer(owner.seasonCatalogBackfill, owner.episodeWatches),
      new SeasonCatalogFetcher(tmdb, now),
      { info: () => undefined, error: (message: string) => errors.push(message) },
      now,
    );
  }

  async function addSeries(tmdbId: number | null) {
    const series = await owner.series.create({ ...emptySeries(), tmdbId, title: `S${tmdbId}` });
    await friend.series.create({ ...emptySeries(), tmdbId, title: `S${tmdbId}` });
    return series.id;
  }

  async function addSeason(
    seriesId: number,
    fields: {
      number?: number;
      finishedAt?: string | null;
      watchedCount?: number;
      users?: Repositories[];
    } = {},
  ) {
    let id = 0;
    for (const user of fields.users ?? [owner]) {
      const season = await user.seasons.create({
        ...emptySeason(),
        seriesId,
        number: fields.number ?? 1,
        tmdbSeasonNumber: fields.number ?? 1,
        episodeCount: 2,
        status: 'completed',
        finishedAt: fields.finishedAt ?? null,
        watchedCount: fields.watchedCount ?? 0,
      });
      id = season.id;
    }
    return id;
  }

  const seasonAnswer = (tmdbId: number, number: number) =>
    answers.set(`/3/tv/${tmdbId}/season/${number}`, () =>
      Response.json({ episodes: [tmdbEpisode(101, 1), tmdbEpisode(102, 2, 30)] }),
    );

  const watchedOf = async (user: Repositories, seriesId: number) =>
    (await user.episodeWatches.get(seriesId)) ?? {};

  it('stores the catalog and moves every user watches of the season to the new ids in one write', async () => {
    const seriesId = await addSeries(1);
    const seasonId = await addSeason(seriesId, {
      finishedAt: '2026-03-01',
      watchedCount: 2,
      users: [owner, friend],
    });
    await owner.episodeWatches.set(
      seriesId,
      {
        s1e1: [viewing('2026-02-01')],
        s1e2: [],
      },
      [],
      ['s1e2'],
    );
    await friend.episodeWatches.set(seriesId, { s1e1: [viewing('2026-02-02')] });
    seasonAnswer(1, 1);

    expect(await backfill().runBatch()).toBe(1);

    expect(await watchedOf(owner, seriesId)).toEqual({
      '101': [viewing('2026-02-01')],
      '102': [],
    });
    expect(await watchedOf(friend, seriesId)).toEqual({ '101': [viewing('2026-02-02')] });
    expect(await owner.episodeWatches.getSkipped(seriesId)).toEqual(['102']);
    const catalog = (await owner.seasonEpisodes.get(seasonId)) as SeasonEpisodes;
    expect(catalog.complete).toBe(true);
    expect(catalog.episodes.map((episode) => episode.tmdbId)).toEqual([101, 102]);
  });

  it('moves only the keys of users whose ordering is the seasons and leaves other orderings alone', async () => {
    const seriesId = await addSeries(1);
    await addSeason(seriesId, { finishedAt: '2026-03-01', users: [owner, friend] });
    await harness.run(
      "INSERT INTO season (series_id, episode_group, number, episode_count) VALUES (?, 'grp', 1, 2)",
      seriesId,
    );
    await harness.run(
      "UPDATE series_entry SET tmdb_episode_group = 'grp' WHERE user_id = ? AND series_id = ?",
      2,
      seriesId,
    );
    await harness.run(
      "INSERT INTO season (series_id, episode_group, number, episode_count) VALUES (?, '', 2, 2)",
      seriesId,
    );
    await owner.episodeWatches.set(seriesId, {
      s1e1: [viewing('2026-02-01')],
      s2e1: [viewing('2026-02-03')],
    });
    await friend.episodeWatches.set(seriesId, { s1e1: [viewing('2026-02-02')] }, [], ['s1e2']);
    seasonAnswer(1, 1);

    await backfill().runBatch();

    expect(await watchedOf(owner, seriesId)).toEqual({
      '101': [viewing('2026-02-01')],
      s2e1: [viewing('2026-02-03')],
    });
    expect(await watchedOf(friend, seriesId)).toEqual({ s1e1: [viewing('2026-02-02')] });
    expect(await friend.episodeWatches.getSkipped(seriesId)).toEqual(['s1e2']);
  });

  it('falls back to the regular seasons for a user whose ordering has no season rows', async () => {
    const seriesId = await addSeries(1);
    await addSeason(seriesId, { finishedAt: '2026-03-01', users: [owner, friend] });
    await harness.run(
      "UPDATE series_entry SET tmdb_episode_group = 'empty' WHERE user_id = ? AND series_id = ?",
      2,
      seriesId,
    );
    await friend.episodeWatches.set(seriesId, { s1e1: [viewing('2026-02-02')] });
    seasonAnswer(1, 1);
    await backfill().runBatch();
    expect(await watchedOf(friend, seriesId)).toEqual({ '101': [viewing('2026-02-02')] });
  });

  it('leaves what every user sees as watched, counted and timed unchanged', async () => {
    const seriesId = await addSeries(1);
    const seasonId = await addSeason(seriesId, {
      finishedAt: '2026-03-01',
      watchedCount: 2,
      users: [owner, friend],
    });
    await owner.episodeWatches.set(seriesId, {
      s1e1: [viewing('2026-02-01')],
      s1e2: [viewing('2026-02-02')],
    });
    await friend.episodeWatches.set(seriesId, { s1e2: [] });
    seasonAnswer(1, 1);
    const numbered = numberedEpisodes(2);
    const before = {
      owner: countWatchedEpisodes(numbered, 1, await watchedOf(owner, seriesId)),
      friend: countWatchedEpisodes(numbered, 1, await watchedOf(friend, seriesId)),
    };

    await backfill().runBatch();

    const { episodes } = (await owner.seasonEpisodes.get(seasonId)) as SeasonEpisodes;
    expect(before).toEqual({ owner: 2, friend: 1 });
    expect({
      owner: countWatchedEpisodes(episodes, 1, await watchedOf(owner, seriesId)),
      friend: countWatchedEpisodes(episodes, 1, await watchedOf(friend, seriesId)),
    }).toEqual(before);
    const entries = (await owner.seasons.list()).concat(await friend.seasons.list());
    expect(entries.map((season) => season.watchedCount)).toEqual([2, 2]);
    const spent = seasonTimeSpent({
      episodes: episodes.map((episode) => ({
        key: String(episode.tmdbId),
        runtime: episode.runtime,
      })),
      watches: await watchedOf(owner, seriesId),
      skipped: new Set(),
      watchedCount: 2,
      finishedAt: '2026-03-01',
      seriesRuntime: null,
    });
    expect(spent).toEqual({ minutes: 54, byYear: { '2026': 54 } });
  });

  it('keeps a season without watch rows counted by its stored watched count', async () => {
    const seriesId = await addSeries(1);
    const seasonId = await addSeason(seriesId, { finishedAt: '2026-03-01', watchedCount: 2 });
    seasonAnswer(1, 1);

    await backfill().runBatch();

    expect(await owner.episodeWatches.get(seriesId)).toBeUndefined();
    expect((await owner.seasons.get(seasonId))?.watchedCount).toBe(2);
    expect((await owner.seasons.get(seasonId))?.episodeCount).toBe(2);
  });

  it('sets the episode count of the season from a complete catalog', async () => {
    const seriesId = await addSeries(1);
    const seasonId = await addSeason(seriesId, { finishedAt: '2026-03-01', watchedCount: 2 });
    answers.set('/3/tv/1/season/1', () =>
      Response.json({ episodes: [tmdbEpisode(1, 1), tmdbEpisode(2, 2), tmdbEpisode(3, 3)] }),
    );
    await backfill().runBatch();
    expect((await owner.seasons.get(seasonId))?.episodeCount).toBe(3);
  });

  it('catch-up counts the seasons handled and tells whether candidates remain', async () => {
    const seriesId = await addSeries(1);
    for (const number of [1, 2, 3]) {
      await addSeason(seriesId, { number, finishedAt: `2026-0${number}-01` });
      seasonAnswer(1, number);
    }
    const job = backfill();
    expect(await job.runCatchUp(2)).toEqual({ processed: 2, more: true });
    expect(requested).toHaveLength(2);
    expect(await job.runCatchUp(2)).toEqual({ processed: 1, more: false });
    expect(await job.runCatchUp(2)).toEqual({ processed: 0, more: false });
  });

  it('catch-up counts a season TMDB cannot answer as handled', async () => {
    const seriesId = await addSeries(1);
    await addSeason(seriesId, { number: 1, finishedAt: '2026-03-01' });
    answers.set('/3/tv/1/season/1', () => new Response('gone', { status: 404 }));
    expect(await backfill().runCatchUp(2)).toEqual({ processed: 1, more: false });
    expect(await backfill().runCatchUp(2)).toEqual({ processed: 0, more: false });
  });

  it('picks watched seasons first, the most recently finished first, then other tracked ones', async () => {
    const seriesId = await addSeries(1);
    const planned = await addSeason(seriesId, { number: 1 });
    const old = await addSeason(seriesId, { number: 2, finishedAt: '2025-01-01' });
    const recent = await addSeason(seriesId, { number: 3, finishedAt: '2026-06-01' });
    const watching = await addSeason(seriesId, { number: 4, watchedCount: 1 });
    const candidates = await owner.seasonCatalogBackfill.listCandidates(10, '2000-01-01');
    expect(candidates.map(({ seasonId }) => seasonId)).toEqual([recent, old, watching, planned]);
    expect(await owner.seasonCatalogBackfill.listCandidates(2, '2000-01-01')).toHaveLength(2);
  });

  it('ignores seasons nobody tracks, series without a TMDB id and seasons with a complete catalog', async () => {
    const noTmdb = await addSeries(null);
    await addSeason(noTmdb, { finishedAt: '2026-03-01' });
    const seriesId = await addSeries(1);
    const done = await addSeason(seriesId, { finishedAt: '2026-03-01' });
    await owner.seasonEpisodes.put({
      seasonId: done,
      episodes: [],
      source: 'tmdb',
      fetchedAt: NOW.toISOString(),
      complete: true,
    });
    await harness.run(
      "INSERT INTO season (series_id, episode_group, number, episode_count) VALUES (?, '', 9, 2)",
      seriesId,
    );
    expect(await owner.seasonCatalogBackfill.listCandidates(10, '2000-01-01')).toEqual([]);
  });

  it('includes an incomplete catalog and keeps its episodes when TMDB cannot answer', async () => {
    const seriesId = await addSeries(1);
    const seasonId = await addSeason(seriesId, { finishedAt: '2026-03-01' });
    const partial: SeasonEpisodes = {
      seasonId,
      episodes: [
        {
          number: 1,
          title: 'One',
          airDate: null,
          runtime: 20,
          tmdbId: 101,
          overview: null,
          stillPath: null,
        },
      ],
      source: 'tmdb',
      fetchedAt: '2026-01-01T00:00:00.000Z',
      complete: false,
    };
    await owner.seasonEpisodes.put(partial);
    expect(await backfill().runBatch()).toBe(1);
    expect(await owner.seasonEpisodes.get(seasonId)).toEqual(partial);
  });

  it('does not ask again for a season TMDB could not answer until the retry delay passed', async () => {
    const seriesId = await addSeries(1);
    const seasonId = await addSeason(seriesId, { finishedAt: '2026-03-01', watchedCount: 2 });
    await owner.episodeWatches.set(seriesId, { s1e1: [viewing('2026-02-01')] });
    const job = backfill();

    expect(await job.runBatch()).toBe(1);
    expect(requested).toHaveLength(1);
    expect(await job.runBatch()).toBe(0);
    expect(requested).toHaveLength(1);

    clock = new Date(NOW.getTime() + 4 * DAY_MS);
    seasonAnswer(1, 1);
    expect(await job.runBatch()).toBe(1);
    expect(requested).toHaveLength(2);
    expect(await watchedOf(owner, seriesId)).toEqual({ '101': [viewing('2026-02-01')] });
    expect(await owner.seasonEpisodes.get(seasonId)).toBeDefined();
    expect(await harness.query('SELECT season_id FROM season_catalog_attempt')).toEqual([]);
  });

  it('skips a failing season and goes on with the next one', async () => {
    const seriesId = await addSeries(1);
    await addSeason(seriesId, { number: 1, finishedAt: '2026-06-01' });
    const second = await addSeason(seriesId, { number: 2, finishedAt: '2026-05-01' });
    answers.set('/3/tv/1/season/2', () =>
      Response.json({ episodes: [tmdbEpisode(201, 1), tmdbEpisode(202, 2)] }),
    );
    expect(await backfill().runBatch()).toBe(2);
    expect(await owner.seasonEpisodes.get(second)).toBeDefined();
  });

  it('counts the requests of a season that failed so the tick does not run more jobs on top', async () => {
    const seriesId = await addSeries(1);
    const season = await addSeason(seriesId, { number: 1, finishedAt: '2026-06-01' });
    answers.set('/3/tv/1/season/1', () => new Response('down', { status: 500 }));
    const job = backfill();

    expect(await job.runBatch()).toBe(1);
    expect(requested.length).toBeGreaterThan(0);
    expect(await owner.seasonEpisodes.get(season)).toBeUndefined();
    expect(await job.runCatchUp()).toEqual({ processed: 0, more: false });
  });

  it('stores at most the batch size and continues with the rest next time', async () => {
    const seriesId = await addSeries(1);
    for (const number of [1, 2, 3]) {
      await addSeason(seriesId, { number, finishedAt: `2026-0${number}-01` });
      seasonAnswer(1, number);
    }
    const job = backfill();
    expect(await job.runBatch()).toBe(2);
    expect(requested).toHaveLength(2);
    expect(await job.runBatch()).toBe(1);
    expect(await job.runBatch()).toBe(0);
  });
});
