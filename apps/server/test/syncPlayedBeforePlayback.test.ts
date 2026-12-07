import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LibraryEpisode, PlayRecord } from '@metrack/domain';
import { MigrationRunner } from '../src/storage/MigrationRunner.js';
import { migrations } from '../src/storage/migrations/index.js';
import { openDatabase } from '../src/storage/sqlite/openDatabase.js';
import { SqliteEpisodeWatchRepository } from '../src/storage/sqlite/SqliteEpisodeWatchRepository.js';
import { SqliteMovieRepository } from '../src/storage/sqlite/SqliteMovieRepository.js';
import { SqliteSeasonRepository } from '../src/storage/sqlite/SqliteSeasonRepository.js';
import { SqliteSeriesRepository } from '../src/storage/sqlite/SqliteSeriesRepository.js';
import { SqliteTransactionRunner } from '../src/storage/sqlite/SqliteTransactionRunner.js';
import { SqliteUnlinkedTitleRepository } from '../src/storage/sqlite/SqliteUnlinkedTitleRepository.js';
import { SyncApplier } from '../src/sync/SyncApplier.js';
import { SyncService } from '../src/sync/SyncService.js';
import { OWNER_SCOPE } from './support/ownerScope.js';

const RUNTIME = 1500;

interface World {
  episodes: LibraryEpisode[];
  plays: PlayRecord[];
  now: Date;
}

function setup(world: World) {
  const dir = mkdtempSync(join(tmpdir(), 'metrack-sync-race-'));
  const db = openDatabase(join(dir, 'metrack.db'));
  new MigrationRunner(db, migrations).run();
  const targets = {
    movies: new SqliteMovieRepository(db, OWNER_SCOPE),
    series: new SqliteSeriesRepository(db, OWNER_SCOPE),
    seasons: new SqliteSeasonRepository(db, OWNER_SCOPE),
    unlinked: new SqliteUnlinkedTitleRepository(db, OWNER_SCOPE),
    episodeWatches: new SqliteEpisodeWatchRepository(db, OWNER_SCOPE),
  };
  const service = new SyncService(
    {
      load: async () => ({
        movies: [],
        series: [
          {
            jellyfinId: 's1',
            title: 'Edgerunners',
            year: 2026,
            tmdbId: 10,
            tvdbId: null,
            seasons: [{ jellyfinId: 'sn2', number: 2, title: null, episodes: world.episodes }],
          },
        ],
      }),
    },
    { listPlays: async () => world.plays, listCompanionPlays: async () => [] },
    undefined,
    targets,
    new SyncApplier(new SqliteTransactionRunner(db), targets),
    { timeZone: 'UTC', now: () => world.now },
  );
  return { db, targets, service };
}

function episode(number: number, over: Partial<LibraryEpisode> = {}): LibraryEpisode {
  return {
    jellyfinId: `e${number}`,
    number,
    airDate: '2026-11-01',
    runtimeSeconds: RUNTIME,
    available: true,
    ...over,
  };
}

const play = (itemId: string, playedAt: string, watchedSeconds = RUNTIME): PlayRecord => ({
  itemId,
  playedAt,
  watchedSeconds,
});

const view = (day: string) => ({ startedAt: day, finishedAt: day });

describe('an episode Jellyfin marks as played before Jellystat records its playback', () => {
  const earlier = [
    episode(1, { played: true, playedAt: '2026-12-02T21:00:00Z' }),
    episode(2, { played: true, playedAt: '2026-12-03T21:00:00Z' }),
  ];
  const earlierPlays = [play('e1', '2026-12-02T20:35:00Z'), play('e2', '2026-12-03T20:35:00Z')];

  it('waits for the playback and records one dated viewing that finishes the season that day', async () => {
    const world: World = {
      episodes: [...earlier, episode(3)],
      plays: earlierPlays,
      now: new Date('2026-12-04T03:30:00Z'),
    };
    const { db, targets, service } = setup(world);
    await service.apply();
    const [series] = await targets.series.list();
    const [before] = await targets.seasons.list();
    expect(before).toMatchObject({ status: 'in_progress', finishedAt: null, watchedCount: 2 });

    world.episodes = [...earlier, episode(3, { played: true, playedAt: '2026-12-07T14:25:00Z' })];
    world.now = new Date('2026-12-07T14:25:46Z');
    const during = await service.apply();
    expect(during.plan.series).toEqual([]);
    expect(await targets.seasons.get(before!.id)).toEqual(before);
    expect(await targets.episodeWatches.get(series!.id)).toEqual({
      s2e1: [view('2026-12-02')],
      s2e2: [view('2026-12-03')],
    });

    world.plays = [...earlierPlays, play('e3', '2026-12-07T14:26:48Z', 1729)];
    world.now = new Date('2026-12-07T14:27:52Z');
    await service.apply();
    expect(await targets.episodeWatches.get(series!.id)).toEqual({
      s2e1: [view('2026-12-02')],
      s2e2: [view('2026-12-03')],
      s2e3: [view('2026-12-07')],
    });
    expect(await targets.seasons.get(before!.id)).toMatchObject({
      status: 'completed',
      finishedAt: '2026-12-07',
      watchedCount: 3,
      rewatches: [],
    });
    db.close();
  });

  it('records the episode as watched on an unknown day when no playback shows up in 6 hours', async () => {
    const world: World = {
      episodes: [...earlier, episode(3, { played: true, playedAt: '2026-12-07T14:25:00Z' })],
      plays: earlierPlays,
      now: new Date('2026-12-07T14:25:46Z'),
    };
    const { db, targets, service } = setup(world);
    await service.apply();
    const [series] = await targets.series.list();
    expect((await targets.episodeWatches.get(series!.id))?.s2e3).toBeUndefined();
    world.now = new Date('2026-12-07T20:25:00Z');
    await service.apply();
    expect((await targets.episodeWatches.get(series!.id))?.s2e3).toEqual([]);
    expect((await targets.seasons.list())[0]).toMatchObject({
      status: 'completed',
      finishedAt: '2026-12-03',
    });
    db.close();
  });
});
