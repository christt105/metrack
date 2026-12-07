import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { reconcileSeasons } from '../src/alerts/reconcileSeasons.js';
import type { SeriesRelease } from '../src/alerts/SeriesRelease.js';
import { emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import type { SeasonRepository } from '../src/storage/repositories/SeasonRepository.js';
import { createBackends } from './support/backends.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import type { StorageHarness } from './support/StorageHarness.js';

const RELEASE: SeriesRelease = {
  posterUrl: null,
  numberOfSeasons: 2,
  seasons: [
    { number: 1, name: 'One', overview: null, airDate: '2024-01-01', episodeCount: 10 },
    { number: 2, name: 'Two', overview: null, airDate: '2026-04-01', episodeCount: 12 },
  ],
  nextEpisode: null,
  flatrateEs: false,
};
const ORDERING = { episodeGroup: null, updatesNextEpisode: false };

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

describe.each(backends)('$name: a release check racing other season writes', (backend) => {
  let harness: StorageHarness;
  let repos: Repositories;
  let seriesId: number;
  let dated: number;
  let unlinked: number;

  const season = async (id: number) => (await repos.seasons.get(id))!;
  const seasonCount = async () =>
    Number((await harness.query('SELECT COUNT(*) AS n FROM season'))[0]?.n);

  beforeEach(async () => {
    harness = await backend.open();
    repos = harness.repositories(OWNER_SCOPE);
    seriesId = (await repos.series.create({ ...emptySeries(), tmdbId: 50, title: 'Show' })).id;
    dated = (
      await repos.seasons.create({ ...emptySeason(), seriesId, number: 1, tmdbSeasonNumber: 1 })
    ).id;
    unlinked = (
      await repos.seasons.create({
        ...emptySeason(),
        seriesId,
        number: 2,
        tmdbSeasonNumber: null,
        firstAirDate: '2026-04-01',
      })
    ).id;
  });

  it('skips the seasons renamed while it links and fills them in, and does them on the next check', async () => {
    const renaming: SeasonRepository = Object.assign(Object.create(repos.seasons), {
      updateCatalog: async (...args: Parameters<SeasonRepository['updateCatalog']>) => {
        await harness.run('UPDATE season SET title = ? WHERE id = ?', 'Renamed', args[0]);
        return repos.seasons.updateCatalog(...args);
      },
    });

    const raced = await reconcileSeasons(seriesId, RELEASE, '2026-04-05', ORDERING, {
      series: repos.series,
      seasons: renaming,
    });
    expect(raced.changed).toBe(false);
    expect(raced.seasons.map((r) => r.season.id)).toEqual([dated]);
    expect(await season(dated)).toMatchObject({ title: 'Renamed', firstAirDate: null });
    expect(await season(unlinked)).toMatchObject({ title: 'Renamed', tmdbSeasonNumber: null });
    expect(await seasonCount()).toBe(2);

    const next = await reconcileSeasons(seriesId, RELEASE, '2026-04-05', ORDERING, repos);
    expect(next.changed).toBe(true);
    expect((await season(dated)).firstAirDate).toBe('2024-01-01');
    expect((await season(unlinked)).tmdbSeasonNumber).toBe(2);
    expect(await seasonCount()).toBe(2);
  });
});
