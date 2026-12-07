import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Movie } from '@metrack/domain';
import type { ImageStore } from '../src/images/ImageStore.js';
import { emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { MetadataCache } from '../src/metadata/MetadataCache.js';
import { movieLifecycle } from '../src/metadata/movieLifecycle.js';
import type { TmdbClient } from '../src/providers/tmdb/TmdbClient.js';
import type { TmdbTitleResponse } from '../src/providers/tmdb/TmdbTitleResponse.js';
import { SeasonRefresher } from '../src/seasons/SeasonRefresher.js';
import { CatalogConflictError } from '../src/storage/CatalogConflictError.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { createBackends } from './support/backends.js';
import { GatedMetadataSource } from './support/GatedMetadataSource.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import type { StorageHarness } from './support/StorageHarness.js';

const referenceAsIs = { reference: async (url: string) => url } as unknown as ImageStore;

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

describe.each(backends)('$name: a metadata refresh racing other writes', (backend) => {
  let harness: StorageHarness;
  let owner: Repositories;
  let source: GatedMetadataSource<Movie>;
  let cache: MetadataCache;
  let movieId: number;

  const catalogVersion = async (): Promise<number> =>
    Number(
      (await harness.query('SELECT version FROM catalog_version WHERE id = 1'))[0]?.version ?? 0,
    );

  beforeEach(async () => {
    harness = await backend.open();
    owner = harness.repositories(OWNER_SCOPE);
    source = new GatedMetadataSource<Movie>({
      fields: { title: 'Provider title', overview: 'Provider plot' },
    });
    cache = new MetadataCache(
      owner.metadataStates,
      referenceAsIs,
      undefined,
      () => new Date('2026-12-07T12:00:00Z'),
    );
    cache.register('movie', { repository: owner.movies, source, lifecycle: movieLifecycle });
    movieId = (await owner.movies.create({ ...emptyMovie(), tmdbId: 7, title: 'Film' })).id;
  });

  it('does not store what it fetched for a title relinked meanwhile, and leaves it to be fetched again', async () => {
    const reached = source.hold({ fields: { title: 'Old link title', overview: 'Old link plot' } });
    const refreshing = cache.refresh('movie', movieId, true, { pinStored: false });
    const release = await reached;
    await owner.movies.update(movieId, { tmdbId: 8 });
    release();

    expect(await refreshing).toMatchObject({ outcome: 'failed' });
    expect(await owner.movies.get(movieId)).toMatchObject({
      tmdbId: 8,
      title: 'Film',
      overview: null,
    });
    expect((await owner.metadataStates.get('movie', movieId)).fetchedAt).toBeNull();
    expect(await owner.metadataStates.unfetched('movie')).toEqual([movieId]);

    expect(await cache.refresh('movie', movieId, true, { pinStored: false })).toMatchObject({
      outcome: 'updated',
    });
    expect(await owner.movies.get(movieId)).toMatchObject({
      tmdbId: 8,
      title: 'Provider title',
      overview: 'Provider plot',
    });
  });

  it('does not revert a newer refresh that finished first, and keeps its bookkeeping', async () => {
    const reached = source.hold({ fields: { title: 'Older title', overview: 'Older plot' } });
    const slow = cache.refresh('movie', movieId, true, { pinStored: false });
    const release = await reached;
    expect(await cache.refresh('movie', movieId, true, { pinStored: false })).toMatchObject({
      outcome: 'updated',
    });
    const state = await owner.metadataStates.get('movie', movieId);
    const version = await catalogVersion();
    release();

    expect(await slow).toMatchObject({ outcome: 'failed' });
    expect(await owner.movies.get(movieId)).toMatchObject({
      title: 'Provider title',
      overview: 'Provider plot',
    });
    expect(await owner.metadataStates.get('movie', movieId)).toEqual(state);
    expect(await catalogVersion()).toBe(version);
  });
});

describe.each(backends)('$name: a season refresh racing other writes', (backend) => {
  it('leaves a season written while its cover downloads as it is', async () => {
    const harness = await backend.open();
    const owner = harness.repositories(OWNER_SCOPE);
    const series = await owner.series.create({ ...emptySeries(), title: 'Show' });
    const season = await owner.seasons.create({
      ...emptySeason(),
      seriesId: series.id,
      number: 1,
      tmdbSeasonNumber: 1,
      title: 'Season 1',
    });
    let downloading: (release: () => void) => void = () => undefined;
    const reached = new Promise<() => void>((resolve) => (downloading = resolve));
    const images = {
      reference: (url: string) => new Promise<string>((resolve) => downloading(() => resolve(url))),
    } as unknown as ImageStore;
    const details = {
      seasons: [
        {
          season_number: 1,
          name: 'Provider one',
          episode_count: 10,
          air_date: '2024-01-01',
          poster_path: '/one.jpg',
        },
      ],
    } as unknown as TmdbTitleResponse;

    const refreshing = new SeasonRefresher({} as TmdbClient, owner.seasons, images).refresh(
      series,
      details,
    );
    const release = await reached;
    await owner.seasons.updateCatalog(season.id, { title: 'Newer title' });
    release();

    await expect(refreshing).rejects.toBeInstanceOf(CatalogConflictError);
    expect(await owner.seasons.get(season.id)).toMatchObject({
      title: 'Newer title',
      episodeCount: season.episodeCount,
      cover: null,
    });
  });
});
