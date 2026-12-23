import type {
  CommunityProfile,
  Episode,
  EpisodeWatches,
  MediaStatus,
  Season,
  TitleFriend,
} from '@metrack/domain';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { SessionCookieAuthenticator } from '../src/auth/SessionCookieAuthenticator.js';
import { SessionService } from '../src/auth/SessionService.js';
import { CommunityService } from '../src/community/CommunityService.js';
import { FriendProgressService } from '../src/community/FriendProgressService.js';
import { emptyBook, emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import type { FriendProgressRepository } from '../src/storage/repositories/FriendProgressRepository.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { createBackends } from './support/backends.js';
import { buildTestApp } from './support/buildTestApp.js';
import type { StorageHarness } from './support/StorageHarness.js';
import type { TestApp } from './support/TestApp.js';
import { trackCalls } from './support/trackCalls.js';

const NOW = new Date('2026-12-21T10:00:00Z');
const VIEWER = 1;
const ANA = 2;
const LUIS = 3;
const EVA = 4;

describe.each(createBackends())('$name friend progress', (backend) => {
  const scope = new AsyncUserScope();
  let db: StorageHarness;
  let repos: Repositories;
  let app: TestApp;
  let cookie: string;
  let queries: number;

  const setPage = async (id: number, handle: string | null, enabled = true) =>
    repos.profiles.save(id, { ...(await repos.profiles.get(id)), handle, enabled });

  beforeEach(async () => {
    db = await backend.open();
    repos = db.repositories(scope);
    for (const name of ['Ana', 'Luis', 'Eva']) await repos.users.create({ name, email: null });
    await setPage(ANA, 'ana');
    await setPage(LUIS, 'luis');
    await setPage(EVA, 'eva');
    for (const id of [ANA, LUIS]) await repos.community.setFollowing(VIEWER, id, true, 'now');
    const sessions = new SessionService(repos.sessions, repos.users, () => NOW);
    cookie = `metrack_session=${(await sessions.start(VIEWER)).token}`;
    queries = 0;
    const counted = trackCalls(repos.friendProgress, {
      add: (name: string) => {
        if (name.endsWith('.read')) queries += 1;
      },
    } as unknown as Set<string>) as FriendProgressRepository;
    app = buildTestApp({
      appVersion: 'test',
      scope,
      migrationRunner: { currentVersion: async () => 58 },
      authenticator: new SessionCookieAuthenticator(sessions),
      community: new CommunityService(
        repos.community,
        new FriendProgressService(counted, () => NOW),
        () => NOW,
      ),
    });
  });

  afterAll(() => backend.dispose());

  const get = (path: string, headers: Record<string, string> = {}) =>
    app.request(`/api/community/${path}`, { headers: { cookie, ...headers } });
  const friends = async (collection: string, id: number): Promise<TitleFriend[]> => {
    const response = await get(`titles/${collection}/${id}/friends`);
    expect(response.status).toBe(200);
    return response.json();
  };
  const watching = async (handle = 'ana'): Promise<CommunityProfile['watching']> =>
    ((await (await get(`users/${handle}`)).json()) as CommunityProfile).watching;
  const shown = async (collection: string, id: number) =>
    (await friends(collection, id)).map(({ person, progress }) => [
      person.name,
      progress?.state,
      progress?.season,
      progress?.episode,
    ]);

  const episodes = (season: number, count: number, from = 1): Episode[] =>
    Array.from({ length: count }, (_, index) => ({
      number: from + index,
      title: `Episode ${index}`,
      airDate: '2020-01-01',
      runtime: 24,
      tmdbId: season * 1000 + from + index,
      overview: 'x',
      stillPath: null,
    }));

  interface Entry {
    number?: number;
    status: MediaStatus;
    watched?: number[];
    seenOn?: string | null;
    patch?: Partial<Season>;
  }

  async function track(
    user: number,
    tmdbId: number,
    entries: Entry[],
    activityAt = '2026-12-20T10:00:00.000Z',
  ): Promise<{ seriesId: number; seasonIds: number[] }> {
    return scope.run(user, async () => {
      const series = await repos.series.create({
        ...emptySeries(),
        tmdbId,
        title: `Show ${tmdbId}`,
        cover: `https://image.tmdb.org/t/p/w500/${tmdbId}.jpg`,
      });
      const seasonIds: number[] = [];
      const watches: EpisodeWatches = {};
      for (const [
        index,
        { number = index + 1, status, watched = [], seenOn = '2026-12-01', patch },
      ] of entries.entries()) {
        const season = await repos.seasons.create({
          ...emptySeason(),
          seriesId: series.id,
          number,
          status,
          episodeCount: 5,
          watchedCount: status === 'completed' ? 5 : watched.length,
          firstAirDate: '2020-01-01',
          ...patch,
        });
        seasonIds.push(season.id);
        const prefix = tmdbId * 10 + number;
        await repos.seasonEpisodes.put({
          seasonId: season.id,
          episodes: episodes(prefix, 5),
          source: 'tmdb',
          fetchedAt: 'now',
          complete: true,
        });
        for (const episode of watched) {
          watches[String(prefix * 1000 + episode)] =
            seenOn === null ? [] : [{ startedAt: null, finishedAt: seenOn }];
        }
      }
      await repos.episodeWatches.set(series.id, watches, [], undefined, activityAt);
      return { seriesId: series.id, seasonIds };
    });
  }

  it('says how far each followed person is, reading catalogs and watches once', async () => {
    const { seriesId, seasonIds } = await track(ANA, 7, [
      { status: 'completed' },
      { status: 'in_progress', watched: [1, 2, 4] },
    ]);
    await track(LUIS, 7, [{ status: 'completed' }, { status: 'completed' }]);
    await track(EVA, 7, [{ status: 'in_progress', watched: [1] }]);
    await track(VIEWER, 7, [{ status: 'in_progress', watched: [1] }]);
    const answer = await friends('series', seriesId);
    expect(answer).toEqual([
      {
        person: { id: ANA, name: 'Ana', handle: 'ana', avatar: null },
        progress: { state: 'watching', season: 2, episode: 4, rewatch: false },
        status: null,
        rating: null,
      },
      {
        person: { id: LUIS, name: 'Luis', handle: 'luis', avatar: null },
        progress: { state: 'finished', season: 2, episode: 5, rewatch: false },
        status: null,
        rating: null,
      },
    ]);
    expect(queries).toBe(3);
    expect(await friends('seasons', seasonIds[0]!)).toEqual(answer);
  });

  it('needs a session, revalidates and refuses a title that cannot be', async () => {
    const { seriesId } = await track(ANA, 7, [{ status: 'in_progress', watched: [1] }]);
    const path = `titles/series/${seriesId}/friends`;
    expect((await app.request(`/api/community/${path}`)).status).toBe(401);
    const first = await get(path);
    expect(first.headers.get('cache-control')).toBe('private, no-store');
    const again = await get(path, { 'if-none-match': first.headers.get('etag')! });
    expect(again.status).toBe(304);
    for (const bad of ['titles/films/1/friends', 'titles/series/x/friends']) {
      expect((await get(bad)).status).toBe(404);
    }
    expect(await friends('series', 999)).toEqual([]);
    expect(await friends('seasons', 999)).toEqual([]);
  });

  it.each<[string, () => Promise<unknown>]>([
    ['their public page is off', () => setPage(ANA, 'ana', false)],
    ['they have no handle', () => db.run('UPDATE user SET handle = NULL WHERE id = 2')],
    [
      'their account waits for deletion',
      () => db.run("UPDATE user SET deletion_requested_at = '2026-12-20' WHERE id = 2"),
    ],
  ])('hides a person everywhere while %s', async (_reason, hide) => {
    const { seriesId, seasonIds } = await track(ANA, 7, [{ status: 'in_progress', watched: [1] }]);
    const movieId = await scope.run(
      ANA,
      async () => (await repos.movies.create({ ...emptyMovie(), title: 'Dune' })).id,
    );
    const titles: [string, number][] = [
      ['series', seriesId],
      ['seasons', seasonIds[0]!],
      ['movies', movieId],
    ];
    for (const [collection, id] of titles) expect(await friends(collection, id)).toHaveLength(1);
    expect(await watching()).toHaveLength(1);
    await hide();
    for (const [collection, id] of titles) expect(await friends(collection, id)).toEqual([]);
    expect((await get('users/ana')).status).toBe(404);
    expect(await new FriendProgressService(repos.friendProgress, () => NOW).watching(ANA)).toEqual(
      [],
    );
  });

  it('gives nothing away of a season pending review', async () => {
    const pending = { patch: { pendingReview: true, rating: 6, finishedAt: '2026-12-20' } };
    const only = await track(ANA, 7, [{ status: 'completed', ...pending }]);
    expect(await friends('series', only.seriesId)).toEqual([]);
    expect(await friends('seasons', only.seasonIds[0]!)).toEqual([]);

    const last = await track(ANA, 8, [
      { status: 'completed' },
      { status: 'completed', ...pending },
    ]);
    expect(await friends('series', last.seriesId)).toEqual([]);
    expect(await friends('seasons', last.seasonIds[0]!)).toEqual([]);
    expect(await friends('seasons', last.seasonIds[1]!)).toEqual([]);

    const later = await track(ANA, 9, [
      { status: 'completed', ...pending },
      { status: 'in_progress', watched: [1, 2] },
    ]);
    expect(await shown('series', later.seriesId)).toEqual([['Ana', 'watching', 2, 2]]);
    expect(await friends('seasons', later.seasonIds[0]!)).toEqual([]);
    expect((await watching()).map(({ id }) => id)).toEqual([later.seriesId]);

    await scope.run(ANA, () => repos.seasons.update(last.seasonIds[1]!, { pendingReview: false }));
    expect(await shown('series', last.seriesId)).toEqual([['Ana', 'finished', 2, 5]]);
  });

  it('tells the status and rating of the other titles, never while pending review', async () => {
    const add = (user: number, status: MediaStatus, rating: number | null, hidden = false) =>
      scope.run(user, async () => {
        const tracking = { status, rating, pendingReview: hidden };
        const movie = await repos.movies.create({
          ...emptyMovie(),
          tmdbId: 5,
          title: 'Dune',
          ...tracking,
        });
        const book = await repos.books.create({
          ...emptyBook(),
          openLibraryId: 'OL1W',
          title: 'Dune',
          ...tracking,
        });
        return { movie: movie.id, book: book.id };
      });
    const ids = await add(ANA, 'completed', 6);
    await add(LUIS, 'completed', 2, true);
    await add(EVA, 'completed', 3);
    for (const [collection, id] of [
      ['movies', ids.movie],
      ['books', ids.book],
    ] as const) {
      expect(await friends(collection, id)).toEqual([
        {
          person: { id: ANA, name: 'Ana', handle: 'ana', avatar: null },
          progress: null,
          status: 'completed',
          rating: 6,
        },
      ]);
    }
    expect(await friends('games', ids.movie)).toEqual([]);
  });

  it('numbers the episodes in the order the friend follows', async () => {
    const { seriesId, seasonIds } = await track(ANA, 7, [
      { status: 'in_progress', watched: [1, 2, 3] },
    ]);
    await track(LUIS, 7, [{ status: 'in_progress', watched: [1, 2, 3] }]);
    const grouped = await scope.run(ANA, async () => {
      await repos.series.update(seriesId, { entryTmdbEpisodeGroup: 'group' });
      const ids: number[] = [];
      for (const [number, status] of [
        [1, 'completed'],
        [2, 'in_progress'],
      ] as const) {
        const season = await repos.seasons.create({
          ...emptySeason(),
          seriesId,
          number,
          episodeGroup: 'group',
          status,
          watchedCount: number === 1 ? 2 : 1,
        });
        await repos.seasonEpisodes.put({
          seasonId: season.id,
          episodes: episodes(71, 5)
            .slice(number === 1 ? 0 : 2, number === 1 ? 2 : 5)
            .map((episode, index) => ({ ...episode, number: index + 1 })),
          source: 'tmdb',
          fetchedAt: 'now',
          complete: true,
        });
        ids.push(season.id);
      }
      return ids;
    });
    expect(await shown('series', seriesId)).toEqual([
      ['Ana', 'watching', 2, 1],
      ['Luis', 'watching', 1, 3],
    ]);
    expect(await shown('seasons', seasonIds[0]!)).toEqual([['Luis', 'watching', 1, 3]]);
    expect(await shown('seasons', grouped[1]!)).toEqual([['Ana', 'watching', 2, 1]]);
    expect(await watching()).toMatchObject([{ id: seriesId, progress: { season: 2, episode: 1 } }]);
  });

  it('reads abandoned viewings and rewatches as the season page does', async () => {
    const { seriesId, seasonIds } = await track(ANA, 7, [{ status: 'in_progress' }]);
    const day = { startedAt: null, finishedAt: '2026-12-01' };
    const again = { startedAt: null, finishedAt: '2026-12-10' };
    const set = (watches: EpisodeWatches) =>
      scope.run(ANA, () => repos.episodeWatches.set(seriesId, watches, [], ['71003']));
    await set({
      71001: [],
      71002: [{ ...day, abandonedAt: '2026-12-02' }, again],
      71004: [{ ...day, abandonedAt: '2026-12-02' }],
    });
    expect(await shown('series', seriesId)).toEqual([['Ana', 'watching', 1, 2]]);
    await scope.run(ANA, () =>
      repos.seasons.update(seasonIds[0]!, {
        status: 'completed',
        rewatches: [{ startedAt: '2026-12-10', finishedAt: null }],
      }),
    );
    await set({ 71001: [day, again], 71002: [day], 71004: [day, again], 71005: [day] });
    expect((await friends('series', seriesId))[0]?.progress).toEqual({
      state: 'watching',
      season: 1,
      episode: 4,
      rewatch: true,
    });
    expect((await watching())[0]?.progress).toMatchObject({ episode: 4, rewatch: true });
  });

  it('lists the ten series in progress watched last, without places lost to the hidden ones', async () => {
    const at = (index: number) => `2026-12-${String(index).padStart(2, '0')}T10:00:00.000Z`;
    for (let index = 1; index <= 11; index += 1) {
      await track(ANA, index, [{ status: 'in_progress', watched: [1] }], at(index));
    }
    for (let index = 12; index <= 13; index += 1) {
      await track(
        ANA,
        index,
        [{ status: 'in_progress' }, { status: 'completed', patch: { pendingReview: true } }],
        at(index),
      );
    }
    await track(ANA, 14, [{ status: 'paused', watched: [1] }], at(14));
    await track(ANA, 15, [{ status: 'completed' }, { status: 'planned' }], at(15));
    const list = await watching();
    expect(list.map(({ title }) => title)).toEqual(
      Array.from({ length: 10 }, (_, index) => `Show ${11 - index}`),
    );
    expect(list[0]).toEqual({
      id: expect.any(Number),
      title: 'Show 11',
      cover: expect.stringContaining('11.jpg'),
      progress: { state: 'watching', season: 1, episode: 1, rewatch: false },
    });
    expect(queries).toBe(2);
    const older = (await (await get('users/ana?from=2026-12-01')).json()) as CommunityProfile;
    expect(older.watching).toEqual([]);
    expect(queries).toBe(2);
  }, 20_000);

  it('goes by the furthest episode in the last season in progress, on both routes', async () => {
    const { seriesId } = await track(ANA, 7, [
      { status: 'in_progress', watched: [1, 2] },
      { status: 'in_progress', watched: [1, 5] },
      { status: 'in_progress' },
    ]);
    await track(LUIS, 7, [
      { status: 'completed' },
      { status: 'paused', watched: [1, 3] },
      { status: 'planned' },
    ]);
    expect(await shown('series', seriesId)).toEqual([
      ['Ana', 'watching', 2, 5],
      ['Luis', 'paused', 2, 3],
    ]);
    expect(await watching()).toMatchObject([
      { progress: { state: 'watching', season: 2, episode: 5 } },
    ]);
  });

  it('orders by the latest viewing, then the series without a date by their last change', async () => {
    const at = (day: number) => `2026-12-${day}T10:00:00.000Z`;
    await track(ANA, 1, [{ status: 'in_progress', watched: [1], seenOn: '2026-11-01' }], at(20));
    await track(ANA, 2, [{ status: 'in_progress', watched: [1], seenOn: '2026-12-05' }], at(10));
    await track(ANA, 3, [{ status: 'in_progress', watched: [1], seenOn: null }], at(18));
    await track(ANA, 4, [{ status: 'in_progress', watched: [1], seenOn: null }], at(19));
    await track(
      ANA,
      5,
      [
        { status: 'in_progress', watched: [2], seenOn: '2026-12-06' },
        { status: 'in_progress', watched: [1], seenOn: '2026-10-01' },
      ],
      at(11),
    );
    await track(
      ANA,
      6,
      [
        { status: 'completed', patch: { finishedAt: '2026-12-04' } },
        { status: 'in_progress', watched: [1], seenOn: null },
      ],
      at(12),
    );
    const bare = await track(ANA, 7, [{ status: 'in_progress', watched: [1] }], at(13));
    await scope.run(ANA, () =>
      repos.seasonEpisodes.put({
        seasonId: bare.seasonIds[0]!,
        episodes: [],
        source: 'tmdb',
        fetchedAt: 'now',
        complete: false,
      }),
    );
    expect((await watching()).map(({ title }) => title)).toEqual(
      [5, 2, 6, 7, 1, 4, 3].map((id) => `Show ${id}`),
    );
  }, 20_000);

  it('keeps abandoned viewings and seasons pending review out of the order', async () => {
    const at = (day: number) => `2026-12-${day}T10:00:00.000Z`;
    const pending = { pendingReview: true, finishedAt: '2026-12-20' };
    const abandoned = await track(ANA, 1, [{ status: 'in_progress', watched: [1] }], at(12));
    await scope.run(ANA, () =>
      repos.episodeWatches.set(abandoned.seriesId, {
        11001: [{ startedAt: null, finishedAt: '2026-11-01' }],
        11002: [{ startedAt: null, finishedAt: '2026-12-19', abandonedAt: '2026-12-20' }],
        11003: [
          { startedAt: null, finishedAt: '2026-11-02' },
          { startedAt: null, finishedAt: '2026-12-18', abandonedAt: '2026-12-20' },
        ],
      }),
    );
    await track(ANA, 2, [{ status: 'in_progress', watched: [1], seenOn: '2026-11-15' }], at(11));
    await track(
      ANA,
      3,
      [
        { status: 'completed', watched: [1, 2], seenOn: '2026-12-20', patch: pending },
        { status: 'in_progress', watched: [1], seenOn: '2026-10-01' },
      ],
      at(20),
    );
    const bare = await track(
      ANA,
      4,
      [
        { status: 'completed', watched: [1, 2], seenOn: '2026-12-20', patch: pending },
        { status: 'in_progress', watched: [1], seenOn: '2026-12-20' },
      ],
      at(20),
    );
    await scope.run(ANA, () =>
      repos.seasonEpisodes.put({
        seasonId: bare.seasonIds[1]!,
        episodes: [],
        source: 'tmdb',
        fetchedAt: 'now',
        complete: false,
      }),
    );
    await track(ANA, 5, [{ status: 'in_progress', watched: [1], seenOn: null }], at(10));
    const list = await watching();
    expect(list.map(({ title }) => title)).toEqual([2, 1, 3, 5, 4].map((id) => `Show ${id}`));
    expect(list[1]?.progress).toMatchObject({ season: 1, episode: 3 });
  }, 20_000);
});
