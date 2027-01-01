import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { imageRef } from '../src/images/imageRef.js';
import {
  emptyMovie,
  emptySeason,
  emptySeries,
  emptyVideogame,
} from '../src/media/emptyEntities.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { createBackends } from './support/backends.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import type { StorageHarness } from './support/StorageHarness.js';

const FRIEND = 2;
const HASH = 'b'.repeat(64);

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

describe.each(backends)('$name: catalog version', (backend) => {
  let harness: StorageHarness;
  let owner: Repositories;
  let friend: Repositories;

  const catalogVersion = async (): Promise<number> =>
    Number(
      (await harness.query('SELECT version FROM catalog_version WHERE id = 1'))[0]?.version ?? 0,
    );

  const expectBumps = async (count: number, write: () => Promise<unknown>): Promise<void> => {
    const before = await catalogVersion();
    await write();
    expect(await catalogVersion()).toBe(before + count);
  };

  beforeEach(async () => {
    harness = await backend.open();
    await harness.run(
      "INSERT INTO user (id, name, email, created_at, role) VALUES (?, 'Friend', NULL, '2026-01-01', 'normal')",
      FRIEND,
    );
    owner = harness.repositories(OWNER_SCOPE);
    friend = harness.repositories(new FixedUserScope(FRIEND));
  });

  it('starts at 0 and is not moved by personal writes, new titles or deleting them', async () => {
    expect(await catalogVersion()).toBe(0);
    await expectBumps(0, async () => {
      const movie = await owner.movies.create({ ...emptyMovie(), tmdbId: 1, title: 'Film' });
      await friend.movies.create({ ...emptyMovie(), tmdbId: 1, title: 'Film' });
      await owner.movies.update(movie.id, { status: 'completed', rating: 8 });
      await owner.movies.override(movie.id, { title: 'My title' });
      await owner.movies.clearOverride(movie.id, 'title');
      await friend.movies.delete(movie.id);
      await owner.movies.delete(movie.id);
    });
  });

  it('moves when a catalog row changes, whoever writes it, and not when the values are the same', async () => {
    const movie = await owner.movies.create({ ...emptyMovie(), tmdbId: 2, title: 'Film' });
    await friend.movies.create({ ...emptyMovie(), tmdbId: 2, title: 'Film' });
    await expectBumps(1, () => owner.movies.updateCatalog(movie.id, { title: 'Renamed' }));
    await expectBumps(0, () => owner.movies.updateCatalog(movie.id, { title: 'Renamed' }));
    await expectBumps(1, () =>
      friend.movies.update(movie.id, { overview: 'Plot' }, { allowSharedCatalog: true }),
    );
    await expectBumps(0, () =>
      friend.movies.update(movie.id, { overview: 'Plot' }, { allowSharedCatalog: true }),
    );
  });

  it('ignores the bookkeeping columns', async () => {
    const series = await owner.series.create({ ...emptySeries(), tmdbId: 3, title: 'Show' });
    await expectBumps(0, async () => {
      await owner.series.updateCatalog(series.id, {
        nextEpisodeCheckedAt: '2026-12-01T00:00:00.000Z',
      });
      await owner.metadataStates.markFetched('series', series.id, '2026-12-01', 'hash');
    });
    await expectBumps(1, () =>
      owner.series.updateCatalog(series.id, {
        nextEpisode: { seasonNumber: 1, episodeNumber: 1, airDate: '2026-12-10', name: 'Pilot' },
        nextEpisodeCheckedAt: '2026-12-02T00:00:00.000Z',
      }),
    );
  });

  it('moves when completed seasons of other users are reopened, and only then', async () => {
    const series = await owner.series.create({ ...emptySeries(), tmdbId: 4, title: 'Show' });
    const season = await owner.seasons.create({
      ...emptySeason(),
      seriesId: series.id,
      status: 'in_progress',
    });
    await friend.seasons.create({ ...emptySeason(), seriesId: series.id, status: 'completed' });
    await expectBumps(0, () => owner.seasons.reopenEntries(season.id, [1]));
    await expectBumps(1, () => owner.seasons.reopenEntries(season.id, [1, FRIEND]));
    await expectBumps(0, () => owner.seasons.reopenEntries(season.id, [FRIEND]));
    await expectBumps(0, () => owner.seasons.reopenEntries(season.id, []));
  });

  it('moves when the season catalog backfill changes the episode count', async () => {
    const series = await owner.series.create({ ...emptySeries(), tmdbId: 5, title: 'Show' });
    const season = await owner.seasons.create({
      ...emptySeason(),
      seriesId: series.id,
      episodeCount: 10,
    });
    const catalog = {
      seasonId: season.id,
      episodes: [],
      source: 'tmdb' as const,
      fetchedAt: '2026-12-01T00:00:00.000Z',
      complete: true,
    };
    await expectBumps(0, () => owner.seasonCatalogBackfill.store(catalog, []));
    await expectBumps(0, () => owner.seasonCatalogBackfill.store(catalog, [], 10));
    await expectBumps(1, () => owner.seasonCatalogBackfill.store(catalog, [], 12));
    expect((await owner.seasons.get(season.id))?.episodeCount).toBe(12);
  });

  it('moves when the artwork backfill changes the artwork, not when it only clears the pending mark', async () => {
    const game = await owner.videogames.create({ ...emptyVideogame(), igdbId: 6, title: 'Game' });
    await owner.gameArtwork.markPending(game.id);
    await expectBumps(0, () =>
      owner.gameArtwork.complete(game.id, { cover: null, banner: null, steamGridDbId: null }),
    );
    expect(await owner.gameArtwork.countPending()).toBe(0);
    await owner.gameArtwork.markPending(game.id);
    await expectBumps(0, () => owner.gameArtwork.markPending(game.id));
    await expectBumps(1, () =>
      owner.gameArtwork.complete(game.id, {
        cover: imageRef(HASH),
        banner: null,
        steamGridDbId: 9,
      }),
    );
  });

  it('moves when the runtime backfill sets a running time', async () => {
    const movie = await owner.movies.create({ ...emptyMovie(), tmdbId: 7, title: 'Film' });
    await expectBumps(1, () => owner.titleDetails.set('movie', movie.id, { runtime: 95 }));
    await expectBumps(0, () => owner.titleDetails.set('movie', movie.id, { runtime: 95 }));
  });

  it('moves when deleting an image clears a reference to it', async () => {
    await expectBumps(0, () => owner.images.delete(HASH));
    await owner.movies.create({ ...emptyMovie(), tmdbId: 8, title: 'Film', cover: imageRef(HASH) });
    await expectBumps(1, () => owner.images.delete(HASH));
    await expectBumps(0, () => owner.images.delete(HASH));
  });
});
