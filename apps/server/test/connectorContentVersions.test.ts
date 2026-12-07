import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Series } from '@metrack/domain';
import type { ReconcileSeasonsRequest } from '../src/alerts/ReconcileSeasonsRequest.js';
import type { ImageStore } from '../src/images/ImageStore.js';
import { emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { MetadataCache } from '../src/metadata/MetadataCache.js';
import { seriesLifecycle } from '../src/metadata/seriesLifecycle.js';
import type { Notifier } from '../src/notify/Notifier.js';
import { D1ContentVersions } from '../src/storage/d1/D1ContentVersions.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { ConnectorService } from '../src/sync/ConnectorService.js';
import { SyncApplier } from '../src/sync/SyncApplier.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { createD1Backend } from './support/d1Backend.js';
import type { D1Harness } from './support/D1Harness.js';
import { ScriptedMetadataSource } from './support/ScriptedMetadataSource.js';

const backend = createD1Backend();

afterAll(async () => {
  await backend.dispose();
});

const OWNER = 1;
const FRIEND = 2;
const images = { reference: async (url: string) => url } as unknown as ImageStore;

const release = (
  nextEpisode: ReconcileSeasonsRequest['release']['nextEpisode'],
  seasons: ReconcileSeasonsRequest['release']['seasons'] = [
    { number: 1, name: 'One', overview: null, airDate: '2021-01-08', episodeCount: 5 },
  ],
): ReconcileSeasonsRequest['release'] => ({
  posterUrl: null,
  numberOfSeasons: seasons.length,
  seasons,
  nextEpisode,
  flatrateEs: false,
});

describe('d1 connector content versions', () => {
  let scope: AsyncUserScope;
  let repositories: Repositories;
  let versions: D1ContentVersions;
  let source: ScriptedMetadataSource<Series>;
  let service: ConnectorService;
  let seriesId: number;

  beforeEach(async () => {
    const harness = (await backend.open()) as D1Harness;
    await harness.run(
      "INSERT INTO user (id, name, email, created_at, role) VALUES (?, 'Friend', NULL, '2026-01-01', 'normal')",
      FRIEND,
    );
    scope = new AsyncUserScope();
    repositories = harness.repositories(scope);
    versions = new D1ContentVersions(harness.db);
    source = new ScriptedMetadataSource<Series>({ overview: 'Plot' });
    const metadata = new MetadataCache(repositories.metadataStates, images);
    metadata.register('series', {
      repository: repositories.series,
      source,
      lifecycle: seriesLifecycle,
    });
    const { movies, series, seasons, unlinked, episodeWatches } = repositories;
    const targets = { movies, series, seasons, unlinked, episodeWatches };
    service = new ConnectorService({
      users: repositories.users,
      settings: repositories.settings,
      targets,
      applier: new SyncApplier(repositories.transactions, targets),
      versions,
      alerts: repositories.releaseAlerts,
      movieDates: repositories.movieDates,
      dateAlerts: repositories.releaseDateAlerts,
      subscriptions: repositories.pushSubscriptions,
      notifierFor: () => ({}) as Notifier,
      scope,
      states: repositories.metadataStates,
      metadata,
    });
    seriesId = await scope.run(OWNER, async () => {
      const created = await series.create({ ...emptySeries(), tmdbId: 10, title: 'Lupin' });
      await seasons.create({
        ...emptySeason(),
        seriesId: created.id,
        number: 1,
        tmdbSeasonNumber: 1,
        firstAirDate: '2021-01-08',
      });
      return created.id;
    });
  });

  const reconcile = (
    next: ReconcileSeasonsRequest['release']['nextEpisode'],
    seasons?: ReconcileSeasonsRequest['release']['seasons'],
  ) => service.reconcile(OWNER, { seriesId, release: release(next, seasons), today: '2026-10-20' });

  it('keeps the version when a reconcile only records that it checked', async () => {
    const before = await versions.current(OWNER);

    await reconcile(null);

    expect(await versions.current(OWNER)).toBe(before);
    const stored = await scope.run(OWNER, () => repositories.series.get(seriesId));
    expect(stored?.nextEpisodeCheckedAt).not.toBeNull();
  });

  it('bumps the version once when the next episode changes and not when it is announced again', async () => {
    const next = { seasonNumber: 1, episodeNumber: 6, airDate: '2026-10-30', name: 'Six' };
    const before = await versions.current(OWNER);

    await reconcile(next);
    expect(await versions.current(OWNER)).toBe(before + 1);
    await reconcile(next);
    expect(await versions.current(OWNER)).toBe(before + 1);
    await reconcile({ ...next, airDate: '2026-11-06' });
    expect(await versions.current(OWNER)).toBe(before + 2);
    await reconcile(null);
    expect(await versions.current(OWNER)).toBe(before + 3);
    expect(await versions.current(FRIEND)).toBe(0);
  });

  it('bumps the version when a season is created and not when it is linked again', async () => {
    const seasons = [
      { number: 1, name: 'One', overview: null, airDate: '2021-01-08', episodeCount: 5 },
      { number: 2, name: 'Two', overview: null, airDate: '2026-10-23', episodeCount: 8 },
    ];
    const before = await versions.current(OWNER);

    const created = await reconcile(null, seasons);
    expect(created.seasons.map((s) => s.created)).toEqual([false, true]);
    expect(await versions.current(OWNER)).toBe(before + 1);
    await reconcile(null, seasons);
    expect(await versions.current(OWNER)).toBe(before + 1);
  });

  it('bumps the version when a refresh updates a field and not when nothing changed', async () => {
    const before = await versions.current(OWNER);

    expect(await service.refresh(OWNER, 'series', seriesId)).toEqual({
      outcome: 'updated',
      fields: ['overview'],
    });
    expect(await versions.current(OWNER)).toBe(before + 1);
    expect(await service.refresh(OWNER, 'series', seriesId)).toEqual({ outcome: 'unchanged' });
    expect(await versions.current(OWNER)).toBe(before + 1);
    source.failing.add('Lupin');
    expect((await service.refresh(OWNER, 'series', seriesId)).outcome).toBe('failed');
    expect(await versions.current(OWNER)).toBe(before + 1);
    source.failing.clear();
    source.fields = { overview: 'New plot' };
    await service.refresh(OWNER, 'series', seriesId);
    expect(await versions.current(OWNER)).toBe(before + 2);
  });

  it('keeps the version when the refreshed title does not exist', async () => {
    const before = await versions.current(OWNER);

    await expect(service.refresh(OWNER, 'series', seriesId + 1000)).rejects.toMatchObject({
      status: 404,
    });
    expect(await versions.current(OWNER)).toBe(before);
  });
});
