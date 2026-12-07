import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Season } from '@metrack/domain';
import { reconcileSeasons } from '../src/alerts/reconcileSeasons.js';
import type { ImageStore } from '../src/images/ImageStore.js';
import { emptySeason } from '../src/media/emptyEntities.js';
import type { MetadataCache } from '../src/metadata/MetadataCache.js';
import { TmdbClient } from '../src/providers/tmdb/TmdbClient.js';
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

const first = { season_number: 1, name: 'One', episode_count: 24, air_date: '2024-10-04' };
const second = {
  season_number: 2,
  name: 'Two',
  episode_count: 12,
  air_date: '2026-04-01',
  poster_path: '/two.jpg',
};
const special = { season_number: 0, name: 'Specials', episode_count: 3, air_date: '2024-01-01' };

describe.each(backends)('$name refresh creates the missing seasons', (backend) => {
  let harness: StorageHarness;
  let routes: Record<string, object>;
  let tmdb: TmdbClient;
  let a: Repositories;
  let b: Repositories;
  let seriesId: number;
  let fetched: string[];

  const details = (seasons: object[]) => ({
    id: DANDADAN_ID,
    name: 'DAN DA DAN',
    number_of_seasons: seasons.length,
    seasons,
  });
  const refresher = (repos: Repositories) => new SeasonRefresher(tmdb, repos.seasons, images);
  const refresh = async (repos: Repositories) =>
    refresher(repos).refresh((await repos.series.get(seriesId))!, await tmdb.tv(DANDADAN_ID));
  const numbers = async (repos: Repositories, ordering: string | null) =>
    (await repos.seasons.listByOrdering(seriesId, ordering)).map((s) => [
      s.number,
      s.tmdbSeasonNumber,
    ]);
  const count = async (table: string) =>
    Number((await harness.query(`SELECT COUNT(*) AS n FROM ${table}`))[0]?.n);

  beforeEach(async () => {
    harness = await backend.open();
    await harness.run("INSERT INTO user (id, name, created_at) VALUES (2, 'Other', 'now')");
    a = harness.repositories(OWNER_SCOPE);
    b = harness.repositories(new FixedUserScope(2));
    fetched = [];
    routes = {
      [`${TMDB}/tv/${DANDADAN_ID}`]: details([special, first]),
      [`${TMDB}/tv/${DANDADAN_ID}/episode_groups`]: danDaDanGroups(),
      [`${TMDB}/tv/episode_group/${GROUP}`]: danDaDanSeasonsGroup(),
    };
    const route = pathFetch(routes).fetch;
    tmdb = new TmdbClient(
      (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        fetched.push(String(input));
        return route(input, init);
      }) as typeof fetch,
      { apiKey: 'key', language: 'en-US' },
    );
    seriesId = (
      await new TmdbSeriesProvider(tmdb, a.series, refresher(a), cache).add(String(DANDADAN_ID))
    ).id;
  });

  const listProvider = (seasons: object[]) => {
    routes[`${TMDB}/tv/${DANDADAN_ID}`] = details(seasons);
  };

  it('creates the season TMDB lists and the user lacks, as adding by hand does', async () => {
    listProvider([special, first, second]);
    const entriesBefore = await count('season_entry');

    await refresh(a);

    const created = (await a.seasons.listByOrdering(seriesId, null)).find(
      (s) => s.tmdbSeasonNumber === 2,
    ) as Season;
    expect(created).toMatchObject({
      number: 2,
      episodeGroup: null,
      title: 'Two',
      firstAirDate: '2026-04-01',
      episodeCount: 12,
      status: emptySeason().status,
    });
    expect(created.cover).toContain('/two.jpg');
    expect(await numbers(a, null)).toEqual([
      [1, 1],
      [2, 2],
    ]);
    expect(await count('season_entry')).toBe(entriesBefore + 1);
    expect(await count('season')).toBe(2);

    await refresh(a);
    expect(await count('season')).toBe(2);
  });

  it('links a season without a provider number by its first air date instead of duplicating it', async () => {
    const stored = (await a.seasons.listByOrdering(seriesId, null))[0] as Season;
    await a.seasons.update(stored.id, {
      tmdbSeasonNumber: null,
      number: 5,
      firstAirDate: '2026-04-01',
      title: 'Jellyfin',
    });
    listProvider([first, second]);

    await refresh(a);

    const rows = await a.seasons.listByOrdering(seriesId, null);
    const linked = rows.find((s) => s.id === stored.id) as Season;
    expect(linked).toMatchObject({ tmdbSeasonNumber: 2, title: 'Two' });
    expect(rows.map((s) => s.tmdbSeasonNumber).sort()).toEqual([1, 2]);
    expect(rows).toHaveLength(2);
  });

  it('leaves other users, other orderings and existing rows alone and deletes nothing', async () => {
    await new TmdbSeriesProvider(tmdb, b.series, refresher(b), cache).add(String(DANDADAN_ID));
    const notes = (await b.seasons.listByOrdering(seriesId, null))[0] as Season;
    await b.seasons.update(notes.id, { rating: 7, review: 'Theirs' });
    const otherBefore = await b.seasons.listBySeries(seriesId);
    listProvider([first, second]);

    await refresh(a);

    expect(await b.seasons.listBySeries(seriesId)).toEqual(otherBefore);
    expect(await numbers(a, null)).toEqual([
      [1, 1],
      [2, 2],
    ]);
    expect(await a.seasons.listOrderingsInUse(seriesId)).toEqual([null]);
    expect(await count('season')).toBe(2);
  });

  it('does not fetch or create anything in an ordering the user holds no rows in', async () => {
    listProvider([first, second]);
    fetched.length = 0;

    await refresh(a);

    expect(fetched.filter((url) => url.includes('episode_group'))).toEqual([]);
    expect(await numbers(a, GROUP)).toEqual([]);
    expect(await a.seasons.listOrderingsInUse(seriesId)).toEqual([null]);
  });

  it('is linked later by its stored number and raises no new season when reconciled', async () => {
    listProvider([first, second]);
    await refresh(a);
    const before = await count('season');

    const result = await reconcileSeasons(
      seriesId,
      {
        posterUrl: null,
        numberOfSeasons: 2,
        seasons: [
          { number: 2, name: 'Two', overview: null, airDate: '2026-04-01', episodeCount: 12 },
        ],
        nextEpisode: null,
        flatrateEs: false,
      },
      '2026-04-05',
      { episodeGroup: null, updatesNextEpisode: false },
      a,
    );

    expect(result.seasons.map((r) => [r.season.number, r.created])).toEqual([[2, false]]);
    expect(await count('season')).toBe(before);
  });
});
