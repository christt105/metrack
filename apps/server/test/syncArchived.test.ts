import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ArchivedLibrary } from '@metrack/domain';
import { emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { TmdbClient } from '../src/providers/tmdb/TmdbClient.js';
import { MigrationRunner } from '../src/storage/MigrationRunner.js';
import { migrations } from '../src/storage/migrations/index.js';
import { openDatabase } from '../src/storage/sqlite/openDatabase.js';
import { SqliteEpisodeWatchRepository } from '../src/storage/sqlite/SqliteEpisodeWatchRepository.js';
import { SqliteMovieRepository } from '../src/storage/sqlite/SqliteMovieRepository.js';
import { SqliteSeasonRepository } from '../src/storage/sqlite/SqliteSeasonRepository.js';
import { SqliteSeriesRepository } from '../src/storage/sqlite/SqliteSeriesRepository.js';
import { SqliteTransactionRunner } from '../src/storage/sqlite/SqliteTransactionRunner.js';
import { SqliteUnlinkedTitleRepository } from '../src/storage/sqlite/SqliteUnlinkedTitleRepository.js';
import { PostgresPlaybackSource } from '../src/sync/jellystat/PostgresPlaybackSource.js';
import { SeriesIndexBuilder } from '../src/sync/SeriesIndexBuilder.js';
import { SyncApplier } from '../src/sync/SyncApplier.js';
import { SyncService } from '../src/sync/SyncService.js';
import { TvdbEpisodeIdCache } from '../src/sync/TvdbEpisodeIdCache.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import { pathFetch } from './support/pathFetch.js';

const API = 'https://api.themoviedb.org/3';

const routes = {
  [`${API}/tv/30991/episode_groups`]: { results: [] },
  [`${API}/tv/30991`]: {
    id: 30991,
    seasons: [{ season_number: 1, name: 'Season 1', episode_count: 3 }],
    'season/1': {
      episodes: [
        { id: 501, name: 'Asteroid Blues', episode_number: 1, air_date: '1998-10-23' },
        { id: 502, name: 'Stray Dog Strut', episode_number: 2, air_date: '1998-04-03' },
        { id: 503, name: 'Honky Tonk Women', episode_number: 3, air_date: '1998-04-10' },
      ],
    },
  },
};

const archived: ArchivedLibrary = {
  movies: [
    {
      jellyfinId: 'oldm',
      title: 'Mamá te quiere',
      year: 2020,
      tmdbId: null,
      runtimeSeconds: 5375,
    },
  ],
  series: [
    {
      jellyfinId: 'ja',
      title: 'Cowboy Bebop',
      year: 1998,
      tmdbId: null,
      tvdbId: null,
      seasons: [
        {
          jellyfinId: 'ja1',
          number: 1,
          title: 'Temporada 1',
          episodes: ['1998-04-03', '1998-04-10', '1998-04-17'].map((airDate, i) => ({
            jellyfinId: `old${i + 1}`,
            number: i + 1,
            name: null,
            airDate,
            runtimeSeconds: 1500,
            available: false,
            tvdbId: null,
            tmdbId: null,
            archived: true,
          })),
        },
      ],
    },
  ],
};

const playback = {
  listPlays: async () => [
    {
      itemId: 'old1',
      title: 'Cowboy Bebop',
      playedAt: '2026-04-12T20:00:00Z',
      watchedSeconds: 1500,
    },
    {
      itemId: 'old2',
      title: 'Cowboy Bebop',
      playedAt: '2026-04-13T20:00:00Z',
      watchedSeconds: 1500,
    },
    {
      itemId: 'old3',
      title: 'Cowboy Bebop',
      playedAt: '2026-04-14T20:00:00Z',
      watchedSeconds: 42,
    },
    {
      itemId: 'oldm',
      title: 'Mamá te quiere',
      playedAt: '2026-02-06T20:00:00Z',
      watchedSeconds: 5300,
    },
  ],
  listArchivedItems: async () => archived,
};

async function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'metrack-archived-sync-'));
  const db = openDatabase(join(dir, 'metrack.db'));
  new MigrationRunner(db, migrations).run();
  const targets = {
    movies: new SqliteMovieRepository(db, OWNER_SCOPE),
    series: new SqliteSeriesRepository(db, OWNER_SCOPE),
    seasons: new SqliteSeasonRepository(db, OWNER_SCOPE),
    unlinked: new SqliteUnlinkedTitleRepository(db, OWNER_SCOPE),
    episodeWatches: new SqliteEpisodeWatchRepository(db, OWNER_SCOPE),
  };
  const series = await targets.series.create({
    ...emptySeries(),
    tmdbId: 30991,
    title: 'Cowboy Bebop',
    firstAirDate: '1998-04-03',
  });
  const season = await targets.seasons.create({
    ...emptySeason(),
    seriesId: series.id,
    number: 1,
    tmdbSeasonNumber: 1,
    episodeCount: 3,
    watchedCount: 3,
    status: 'completed',
    finishedAt: '2026-04-14',
    rating: 9,
  });
  const movie = await targets.movies.create({
    ...emptyMovie(),
    tmdbId: 546121,
    title: 'Mamá te quiere',
    releaseDate: '2020-11-20',
  });
  const tmdb = new TmdbClient(pathFetch(routes).fetch, { apiKey: 'key', language: 'en-US' });
  const service = new SyncService(
    { load: async () => ({ movies: [], series: [] }) },
    playback,
    new SeriesIndexBuilder(tmdb, new TvdbEpisodeIdCache(join(dir, 'ids.json'))),
    targets,
    new SyncApplier(new SqliteTransactionRunner(db), targets),
    { timeZone: 'UTC', now: () => new Date('2026-11-18T12:00:00Z') },
  );
  return { targets, service, series, season, movie };
}

describe('syncing playback of items deleted from Jellyfin', () => {
  it('dates the episodes of a season completed by hand and the stored movie, once', async () => {
    const t = await setup();
    const { plan } = await t.service.apply();
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.unlinked).toEqual([]);
    expect(await t.targets.episodeWatches.get(t.series.id)).toEqual({
      '501': [],
      '502': [{ startedAt: '2026-04-12', finishedAt: '2026-04-12' }],
      '503': [{ startedAt: '2026-04-13', finishedAt: '2026-04-13' }],
    });
    expect(await t.targets.seasons.get(t.season.id)).toMatchObject({
      status: 'completed',
      watchedCount: 3,
      startedAt: null,
      finishedAt: '2026-04-14',
      rating: 9,
    });
    expect(await t.targets.series.list()).toHaveLength(1);
    expect(await t.targets.seasons.listBySeries(t.series.id)).toHaveLength(1);
    expect(await t.targets.movies.get(t.movie.id)).toMatchObject({
      status: 'completed',
      finishedAt: '2026-02-06',
    });
    const again = await t.service.apply();
    expect(again.plan.series).toEqual([]);
    expect(again.plan.movies).toEqual([]);
  });
});

describe('PostgresPlaybackSource.listArchivedItems', () => {
  it('groups the archived episodes by series and season in read-only queries', async () => {
    const calls: string[] = [];
    const db = {
      query: async (text: string) => {
        calls.push(text);
        if (text.includes('jf_library_episodes')) {
          return {
            rows: [
              {
                id: 'e1',
                name: 'Strut perro callejero',
                number: 1,
                season_number: 1,
                season_id: 's1',
                season_name: 'Temporada 1',
                air_date: new Date('1998-04-03T00:00:00Z'),
                ticks: '14830000000',
                series_id: 'ja',
                series_name: 'Cowboy Bebop',
                year: 1998,
              },
              {
                id: 'e2',
                name: null,
                number: 2,
                season_number: 1,
                season_id: 's1',
                season_name: 'Temporada 1',
                air_date: null,
                ticks: null,
                series_id: 'ja',
                series_name: 'Cowboy Bebop',
                year: 1998,
              },
              {
                id: 'e3',
                name: 'Lost',
                number: 1,
                season_number: null,
                season_id: 's9',
                season_name: null,
                air_date: null,
                ticks: '1',
                series_id: 'ja',
                series_name: 'Cowboy Bebop',
                year: 1998,
              },
            ],
          };
        }
        return { rows: [{ id: 'm1', name: 'Spider-Man 2', year: 2004, ticks: '76476800000' }] };
      },
    };
    const library = await new PostgresPlaybackSource(db, 'admin').listArchivedItems();
    expect(library).toEqual({
      movies: [
        { jellyfinId: 'm1', title: 'Spider-Man 2', year: 2004, tmdbId: null, runtimeSeconds: 7648 },
      ],
      series: [
        {
          jellyfinId: 'ja',
          title: 'Cowboy Bebop',
          year: 1998,
          tmdbId: null,
          tvdbId: null,
          seasons: [
            {
              jellyfinId: 's1',
              number: 1,
              title: 'Temporada 1',
              episodes: [
                {
                  jellyfinId: 'e1',
                  number: 1,
                  name: 'Strut perro callejero',
                  airDate: '1998-04-03',
                  runtimeSeconds: 1483,
                  available: false,
                  tvdbId: null,
                  tmdbId: null,
                  archived: true,
                },
                {
                  jellyfinId: 'e2',
                  number: 2,
                  name: null,
                  airDate: null,
                  runtimeSeconds: null,
                  available: false,
                  tvdbId: null,
                  tmdbId: null,
                  archived: true,
                },
              ],
            },
          ],
        },
      ],
    });
    expect(calls).toHaveLength(2);
    for (const text of calls) {
      expect(text).toMatch(/^\s*SELECT/);
      expect(text).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/i);
    }
  });
});
