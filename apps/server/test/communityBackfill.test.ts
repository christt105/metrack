import { shiftDay, type ActivityCollection } from '@metrack/domain';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { CommunityActivityBackfill } from '../src/community/CommunityActivityBackfill.js';
import type { CommunityBackfillBatch } from '../src/community/CommunityBackfillBatch.js';
import type { CommunityBackfillLimits } from '../src/community/CommunityBackfillLimits.js';
import type { CommunityBackfillRequest } from '../src/community/CommunityBackfillRequest.js';
import { CommunityService } from '../src/community/CommunityService.js';
import { FriendProgressService } from '../src/community/FriendProgressService.js';
import { createCommunityActivityBackfill } from '../src/community/createCommunityActivityBackfill.js';
import {
  emptyBook,
  emptyMovie,
  emptySeason,
  emptySeries,
  emptyVideogame,
} from '../src/media/emptyEntities.js';
import type { MissingActivity } from '../src/storage/repositories/MissingActivity.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { CATCH_UP_LIMITS } from '../src/sync/CATCH_UP_LIMITS.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { createBackends } from './support/backends.js';
import type { StorageHarness } from './support/StorageHarness.js';

const TODAY = '2026-12-22';
const NOW = new Date(`${TODAY}T10:00:00Z`);
const FIRST_DAY = shiftDay(TODAY, -13);
const TOO_OLD = shiftDay(TODAY, -14);
const seen = (finishedAt: string | null) => [{ startedAt: null, finishedAt }];

describe.each(createBackends())('$name community backfill', { timeout: 20_000 }, (backend) => {
  const scope = new AsyncUserScope();
  let db: StorageHarness;
  let repos: Repositories;
  let backfill: CommunityActivityBackfill;

  beforeEach(async () => {
    db = await backend.open();
    repos = db.repositories(scope);
    await repos.users.create({ name: 'Ana', email: null });
    await repos.users.create({ name: 'Luis', email: null });
    await repos.profiles.save(2, {
      ...(await repos.profiles.get(2)),
      handle: 'ana',
      enabled: true,
    });
    backfill = createCommunityActivityBackfill(repos, scope, () => NOW);
  });

  afterAll(() => backend.dispose());

  async function run(
    request: Partial<CommunityBackfillRequest> = {},
    limits: CommunityBackfillLimits = CATCH_UP_LIMITS.communityActivity,
  ): Promise<{ created: number; batches: CommunityBackfillBatch[] }> {
    const batches: CommunityBackfillBatch[] = [];
    let cursor: CommunityBackfillRequest['cursor'];
    do {
      const batch = await backfill.runCatchUp(
        { dryRun: false, ...request, ...(cursor ? { cursor } : {}) },
        limits,
      );
      batches.push(batch);
      expect(batch.more).toBe(batch.next !== null);
      cursor = batch.next ?? undefined;
    } while (cursor);
    return { created: batches.reduce((sum, { activities }) => sum + activities, 0), batches };
  }

  const stored = () => db.query('SELECT * FROM activity ORDER BY id');
  const movie = (title: string, values: object, user = 2) =>
    scope.run(user, () => repos.movies.create({ ...emptyMovie(), title, ...values }));

  async function series(title: string, watched: Record<string, ReturnType<typeof seen>>) {
    return scope.run(2, async () => {
      const { id } = await repos.series.create({ ...emptySeries(), title });
      const season = await repos.seasons.create({ ...emptySeason(), seriesId: id });
      await repos.episodeWatches.set(id, watched);
      return { id, season };
    });
  }

  it('fills fourteen days of episodes and finishes, and leaves older and undated ones out', async () => {
    const [first, again, { season }, videogame, book] = await Promise.all([
      movie('First day', { finishedAt: FIRST_DAY }),
      movie('Rewatched', {
        finishedAt: '2020-01-01',
        rewatches: [...seen(TODAY), ...seen(TOO_OLD)],
      }),
      series('Severance', {
        s1e1: seen(FIRST_DAY),
        s1e2: seen(FIRST_DAY),
        s1e3: seen(TOO_OLD),
        s1e4: seen(null),
      }),
      scope.run(2, () =>
        repos.videogames.create({ ...emptyVideogame(), title: 'Hades', finishedAt: TODAY }),
      ),
      scope.run(2, () => repos.books.create({ ...emptyBook(), title: 'Emma', finishedAt: TODAY })),
      movie('Too old', { finishedAt: TOO_OLD }),
      movie('Undated', { status: 'completed', review: 'No date' }),
    ]);
    const finished = await scope.run(2, () =>
      repos.seasons.create({
        ...emptySeason(),
        seriesId: season.seriesId,
        number: 2,
        finishedAt: TODAY,
      }),
    );

    expect((await run({ userId: 2, dryRun: true })).created).toBe(6);
    expect(await stored()).toEqual([]);

    expect((await run({ userId: 2 })).created).toBe(6);
    const row = (
      kind: string,
      collection: ActivityCollection,
      itemId: number,
      day: string,
      episodes: number[] = [],
    ) => ({
      kind,
      collection,
      itemId,
      day,
      episodeCount: episodes.length,
      episodes,
      updatedAt: day === TODAY ? NOW.toISOString() : `${day}T12:00:00.000Z`,
    });
    const rows = await repos.community.activity(2);
    expect(rows).toHaveLength(6);
    expect(rows).toEqual(
      expect.arrayContaining([
        row('finished', 'movie', first.id, FIRST_DAY),
        row('finished', 'movie', again.id, TODAY),
        row('episodes', 'season', season.id, FIRST_DAY, [1, 2]),
        row('finished', 'season', finished.id, TODAY),
        row('finished', 'videogame', videogame.id, TODAY),
        row('finished', 'book', book.id, TODAY),
      ]),
    );

    const before = await stored();
    expect((await run({ userId: 2, dryRun: true })).created).toBe(0);
    expect((await run({ userId: 2 })).created).toBe(0);
    expect(await stored()).toEqual(before);
  });

  it('numbers the episodes of a season with a catalog', async () => {
    const { season } = await series('Catalogued', { '101': seen(TODAY), '102': seen(TODAY) });
    await repos.seasonEpisodes.put({
      seasonId: season.id,
      source: 'tmdb',
      fetchedAt: NOW.toISOString(),
      complete: true,
      episodes: [1, 2].map((number) => ({
        number,
        tmdbId: 100 + number,
        title: null,
        airDate: null,
        runtime: null,
        overview: null,
        stillPath: null,
      })),
    });
    await run();
    expect(await repos.community.activity(2)).toMatchObject([
      { itemId: season.id, episodeCount: 2, episodes: [1, 2] },
    ]);
  });

  it('keeps stored rows, suppressed ones included, exactly as they are', async () => {
    const { season } = await series('Severance', { s1e1: seen(FIRST_DAY), s1e2: seen(TODAY) });
    const dune = await movie('Dune', { finishedAt: TODAY });
    const insert = `INSERT INTO activity (user_id, kind, collection, item_id, day, episode_count, episodes, updated_at, suppressed)
      VALUES (2, ?, ?, ?, ?, ?, ?, '2026-12-01T00:00:00.000Z', ?)`;
    await db.run(insert, 'episodes', 'season', season.id, FIRST_DAY, 9, '[9]', 1);
    await db.run(insert, 'finished', 'movie', dune.id, TODAY, 0, '[]', 0);
    const before = await stored();
    expect((await run({ dryRun: true })).created).toBe(1);
    expect((await run()).created).toBe(1);
    expect((await stored()).slice(0, 2)).toEqual(before);
  });

  it('keeps titles pending review and people without a public page out of the feed', async () => {
    const feed = async () =>
      (
        await new CommunityService(
          repos.community,
          new FriendProgressService(repos.friendProgress, () => NOW),
          () => NOW,
        ).feed(1)
      ).entries
        .map(({ title }) => title)
        .sort();
    await repos.community.setFollowing(1, 2, true, NOW.toISOString());
    await movie('Shown', { finishedAt: TODAY });
    const pending = await movie('Pending', { finishedAt: TODAY, pendingReview: true });
    expect((await run()).created).toBe(2);
    expect(await feed()).toEqual(['Shown']);
    await scope.run(2, () => repos.movies.update(pending.id, { pendingReview: false }));
    expect(await feed()).toEqual(['Pending', 'Shown']);
    await repos.profiles.save(2, { ...(await repos.profiles.get(2)), enabled: false });
    expect(await feed()).toEqual([]);
  });

  it('walks every user in capped pages and acts on a single one when asked', async () => {
    await Promise.all([
      ...['A', 'B', 'C'].map((title) => movie(title, { finishedAt: TODAY })),
      ...['D', 'E', 'F'].map((title) => series(title, { s1e1: seen(TODAY) })),
      movie('G', { finishedAt: TODAY }, 3),
    ]);
    const only = await run({ userId: 3, dryRun: true });
    expect(only.created).toBe(1);
    expect(only.batches.every(({ user }) => user?.id === 3)).toBe(true);
    const all = await run({}, { entries: 2, series: 2 });
    expect(all.created).toBe(7);
    expect(all.batches.every(({ processed }) => processed <= 2)).toBe(true);
    expect(await stored()).toHaveLength(7);
    await expect(run({ userId: 99 })).rejects.toMatchObject({ status: 404 });
  });

  it('adds nothing for an entry whose dates changed after it was read', async () => {
    const dune = await movie('Dune', { finishedAt: TODAY });
    const severance = await series('Severance', { s1e1: seen(TODAY) });
    const [film] = await repos.community.datedEntries(2, 'movie', [TODAY], 0, 5);
    const [show] = await repos.community.datedEntries(2, 'series', [TODAY], 0, 5);
    await scope.run(2, async () => {
      await repos.movies.update(dune.id, { finishedAt: null });
      await repos.episodeWatches.set(severance.id, {});
    });
    const row: Omit<MissingActivity, 'collection' | 'itemId' | 'sourceId' | 'sourceVersion'> = {
      kind: 'finished',
      day: TODAY,
      episodeCount: 0,
      episodes: [],
      updatedAt: NOW.toISOString(),
    };
    for (const dryRun of [true, false]) {
      const added = [
        await repos.community.addMissing(
          2,
          'movie',
          [
            {
              ...row,
              collection: 'movie',
              itemId: dune.id,
              sourceId: dune.id,
              sourceVersion: film!.version,
            },
          ],
          dryRun,
        ),
        await repos.community.addMissing(
          2,
          'series',
          [
            {
              ...row,
              kind: 'episodes',
              collection: 'season',
              itemId: severance.season.id,
              sourceId: severance.id,
              sourceVersion: show!.version,
            },
          ],
          dryRun,
        ),
      ];
      expect(added).toEqual([0, 0]);
    }
    expect(await stored()).toEqual([]);
  });
});
