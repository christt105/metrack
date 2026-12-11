import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Season } from '@metrack/domain';
import { reconcileSeasons } from '../src/alerts/reconcileSeasons.js';
import type { SeriesRelease } from '../src/alerts/SeriesRelease.js';
import type { ImageStore } from '../src/images/ImageStore.js';
import { emptySeason } from '../src/media/emptyEntities.js';
import type { MetadataCache } from '../src/metadata/MetadataCache.js';
import { TmdbClient } from '../src/providers/tmdb/TmdbClient.js';
import { EpisodeGroupService } from '../src/seasons/EpisodeGroupService.js';
import { SeasonEpisodesService } from '../src/seasons/SeasonEpisodesService.js';
import { SeasonRefresher } from '../src/seasons/SeasonRefresher.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { TmdbSeriesProvider } from '../src/titles/TmdbSeriesProvider.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { createBackends } from './support/backends.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import { pathFetch } from './support/pathFetch.js';
import type { StorageHarness } from './support/StorageHarness.js';
import {
  DANDADAN_ID,
  DANDADAN_SEASONS_GROUP as GROUP,
  danDaDanDetails,
  danDaDanGroups,
  danDaDanSeasonsGroup,
  TMDB,
} from './support/tmdbGroupFixtures.js';

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

const images = { reference: async (url: string) => url } as unknown as ImageStore;
const cache = { refresh: async () => undefined } as unknown as MetadataCache;
const day = (date: string) => ({ startedAt: date, finishedAt: date });

describe.each(backends)('$name per-user season orderings', (backend) => {
  let harness: StorageHarness;
  let routes: Record<string, object>;
  let tmdb: TmdbClient;
  let a: Repositories;
  let b: Repositories;
  let seriesId: number;

  const refresher = (repos: Repositories) => new SeasonRefresher(tmdb, repos.seasons, images);

  const groups = (repos: Repositories) =>
    new EpisodeGroupService(
      tmdb,
      repos.series,
      repos.seasons,
      refresher(repos),
      new SeasonEpisodesService({
        seasons: repos.seasons,
        series: repos.series,
        catalog: repos.seasonEpisodes,
        catalogStore: repos.seasonCatalogBackfill,
        watches: repos.episodeWatches,
        filler: repos.seasonFiller,
        tmdb,
      }),
    );

  const adder = (repos: Repositories) =>
    new TmdbSeriesProvider(tmdb, repos.series, refresher(repos), cache);

  const entries = async () =>
    Number((await harness.query('SELECT COUNT(*) AS n FROM season_entry'))[0]?.n);

  const view = async (repos: Repositories) =>
    (await repos.seasons.listBySeries(seriesId)).map((s: Season) => [
      s.id,
      s.episodeGroup,
      s.number,
      s.status,
      s.startedAt,
      s.watchedCount,
      s.rating,
      s.review,
      s.tags,
    ]);

  const watched = (userId: number) =>
    harness.run(
      'INSERT INTO series_episode_entry (user_id, series_id, watched) VALUES (?, ?, ?)',
      userId,
      seriesId,
      JSON.stringify({
        s1e1: [day('2026-03-01')],
        s1e2: [day('2026-03-02')],
        s2e1: [day('2026-03-05')],
      }),
    );

  beforeEach(async () => {
    harness = await backend.open();
    await harness.run("INSERT INTO user (id, name, created_at) VALUES (2, 'Other', 'now')");
    a = harness.repositories(OWNER_SCOPE);
    b = harness.repositories(new FixedUserScope(2));
    const groupFixture = danDaDanSeasonsGroup() as {
      groups: { name: string }[];
    };
    groupFixture.groups[0]!.name = 'Arc One';
    groupFixture.groups[1]!.name = 'Arc Two';
    routes = {
      [`${TMDB}/tv/${DANDADAN_ID}`]: {
        ...danDaDanDetails(),
        seasons: [
          { season_number: 1, name: 'Regular One', episode_count: 24, air_date: '2024-10-04' },
        ],
      },
      [`${TMDB}/tv/${DANDADAN_ID}/episode_groups`]: danDaDanGroups(),
      [`${TMDB}/tv/episode_group/${GROUP}`]: groupFixture,
    };
    tmdb = new TmdbClient(pathFetch(routes).fetch, { apiKey: 'key', language: 'en-US' });
    seriesId = (await adder(a).add(String(DANDADAN_ID))).id;
    await adder(b).add(String(DANDADAN_ID));
  });

  it('switches one user and leaves the other, their notes and the regular seasons as they were', async () => {
    const mine = (await a.seasons.listBySeries(seriesId))[0] as Season;
    await a.seasons.update(mine.id, { rating: 6, review: 'Mine', tags: ['t'] });
    await watched(2);
    const firstBefore = await view(a);

    await groups(b).apply(seriesId, GROUP);

    const second = await b.seasons.listBySeries(seriesId);
    expect(second.map((s) => [s.episodeGroup, s.number, s.title, s.status, s.startedAt])).toEqual([
      [GROUP, 1, 'Arc One', 'in_progress', '2026-03-01'],
      [GROUP, 2, 'Arc Two', 'in_progress', '2026-03-05'],
    ]);
    expect(second.map((s) => s.watchedCount)).toEqual([2, 1]);
    expect(await view(a)).toEqual(firstBefore);
    expect(await a.series.get(seriesId)).toMatchObject({
      tmdbEpisodeGroup: null,
      entryTmdbEpisodeGroup: null,
    });
    const regular = await harness.query("SELECT id FROM season WHERE episode_group = ''");
    expect(regular).toHaveLength(1);
  });

  it('goes to a group and back keeping every entry, and finds what was written in the group again', async () => {
    const regular = (await b.seasons.listBySeries(seriesId))[0] as Season;
    await b.seasons.update(regular.id, { rating: 5, review: 'Regular', tags: ['r'] });
    let count = await entries();

    await groups(b).apply(seriesId, GROUP);
    expect(await entries()).toBeGreaterThanOrEqual(count);
    count = await entries();
    const inGroup = (await b.seasons.listBySeries(seriesId))[0] as Season;
    await b.seasons.update(inGroup.id, { rating: 3, review: 'Group', tags: ['g', 'h'] });

    await groups(b).apply(seriesId, null);
    expect(await entries()).toBe(count);
    expect(await b.seasons.listBySeries(seriesId)).toMatchObject([
      { id: regular.id, rating: 5, review: 'Regular', tags: ['r'] },
    ]);

    await groups(b).apply(seriesId, GROUP);
    expect(await entries()).toBe(count);
    expect((await b.seasons.listBySeries(seriesId))[0]).toMatchObject({
      id: inGroup.id,
      rating: 3,
      review: 'Group',
      tags: ['g', 'h'],
    });
  });

  it('tells what the user wrote in the orderings they do not follow', async () => {
    expect(await b.seasons.listOtherOrderingNotices(seriesId)).toEqual([]);
    const regular = (await b.seasons.listBySeries(seriesId))[0] as Season;
    await b.seasons.update(regular.id, { rating: 5, review: 'Regular', tags: ['r', 's'] });
    expect(await b.seasons.listOtherOrderingNotices(seriesId)).toEqual([]);

    await groups(b).apply(seriesId, GROUP);
    expect(await b.seasons.listOtherOrderingNotices(seriesId)).toEqual([
      { episodeGroup: null, ratings: 1, reviews: 1, tags: 2 },
    ]);
    expect(await a.seasons.listOtherOrderingNotices(seriesId)).toEqual([]);
  });

  it('suggests a group on refresh without moving anyone or touching a row', async () => {
    const extra = await a.seasons.create({
      ...emptySeason(),
      seriesId,
      episodeGroup: null,
      number: 2,
      firstAirDate: '2025-07-03',
    });
    const before = await harness.query('SELECT * FROM season ORDER BY id');
    const entriesBefore = await harness.query(
      'SELECT * FROM season_entry ORDER BY season_id, user_id',
    );
    const series = (await a.series.get(seriesId))!;
    const details = await tmdb.tv(DANDADAN_ID);

    expect(await refresher(a).refresh(series, details)).toBe(GROUP);
    expect(extra.episodeGroup).toBeNull();
    expect(await harness.query('SELECT * FROM season ORDER BY id')).toEqual(before);
    expect(await harness.query('SELECT * FROM season_entry ORDER BY season_id, user_id')).toEqual(
      entriesBefore,
    );
    expect(await a.series.get(seriesId)).toMatchObject({ entryTmdbEpisodeGroup: null });
    expect(await b.series.get(seriesId)).toMatchObject({ entryTmdbEpisodeGroup: null });
  });

  it('starts a new user in the suggested group and creates its rows when they are missing', async () => {
    await harness.run('UPDATE series SET tmdb_episode_group = ? WHERE id = ?', GROUP, seriesId);
    await harness.run("INSERT INTO user (id, name, created_at) VALUES (3, 'Third', 'now')");
    const c = harness.repositories(new FixedUserScope(3));
    expect(await harness.query('SELECT id FROM season WHERE episode_group = ?', GROUP)).toEqual([]);

    await adder(c).add(String(DANDADAN_ID));

    expect(await c.series.get(seriesId)).toMatchObject({ entryTmdbEpisodeGroup: GROUP });
    expect(
      (await c.seasons.listBySeries(seriesId)).map((s) => [s.episodeGroup, s.number, s.title]),
    ).toEqual([
      [GROUP, 1, 'Arc One'],
      [GROUP, 2, 'Arc Two'],
    ]);
    expect((await a.seasons.listBySeries(seriesId)).map((s) => s.episodeGroup)).toEqual([null]);
  });

  it('refreshes each ordering in use against its own provider', async () => {
    await groups(a).apply(seriesId, GROUP);
    await harness.run("UPDATE season SET title = 'stale'");
    const series = (await a.series.get(seriesId))!;
    const details = await tmdb.tv(DANDADAN_ID);

    await refresher(a).refresh(series, details);

    expect(await a.seasons.listOrderingsInUse(seriesId)).toEqual([null, GROUP]);
    const titles = (ordering: string | null) =>
      a.seasons.listByOrdering(seriesId, ordering).then((rows) => rows.map((s) => s.title));
    expect(await titles(null)).toEqual(['Regular One']);
    expect(await titles(GROUP)).toEqual(['Arc One', 'Arc Two']);
  });

  it('reconciles announced seasons in one ordering without creating rows in the other', async () => {
    await groups(a).apply(seriesId, GROUP);
    const release: SeriesRelease = {
      posterUrl: null,
      numberOfSeasons: 3,
      seasons: [
        { number: 3, name: 'Arc Three', overview: null, airDate: '2026-10-23', episodeCount: 6 },
      ],
      nextEpisode: null,
      flatrateEs: false,
    };

    const result = await reconcileSeasons(
      seriesId,
      release,
      '2026-10-22',
      { episodeGroup: GROUP, updatesNextEpisode: false },
      a,
    );

    expect(result.seasons.map((r) => [r.season.episodeGroup, r.season.number, r.created])).toEqual([
      [GROUP, 3, true],
    ]);
    expect((await a.seasons.listByOrdering(seriesId, null)).map((s) => s.number)).toEqual([1]);
    expect((await a.seasons.listByOrdering(seriesId, GROUP)).map((s) => s.number)).toEqual([
      1, 2, 3,
    ]);
  });
});
