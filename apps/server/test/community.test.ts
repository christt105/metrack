import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planSync, type CommunityFeed, type SyncPlan } from '@metrack/domain';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountDeletionService } from '../src/account/AccountDeletionService.js';
import { AccountExporter } from '../src/account/AccountExporter.js';
import { SessionCookieAuthenticator } from '../src/auth/SessionCookieAuthenticator.js';
import { SessionService } from '../src/auth/SessionService.js';
import { createD1Repositories } from '../src/storage/d1/createD1Repositories.js';
import { D1Harness } from './support/D1Harness.js';
import { PausingD1 } from './support/PausingD1.js';
import { CommunityService } from '../src/community/CommunityService.js';
import { FriendProgressService } from '../src/community/FriendProgressService.js';
import { DiskImageBlobStore } from '../src/images/DiskImageBlobStore.js';
import { ImageStore } from '../src/images/ImageStore.js';
import { SharpImageEncoder } from '../src/images/SharpImageEncoder.js';
import { buildMediaKinds } from '../src/media/buildMediaKinds.js';
import { emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { MediaEditor } from '../src/media/MediaEditor.js';
import { SeasonEpisodesService } from '../src/seasons/SeasonEpisodesService.js';
import { MemoryContentVersions } from '../src/site/MemoryContentVersions.js';
import { EntryWriteConflict } from '../src/storage/EntryWriteConflict.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { SequentialTransactionRunner } from '../src/storage/SequentialTransactionRunner.js';
import { SyncApplier } from '../src/sync/SyncApplier.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { ScheduledTick } from '../src/worker/ScheduledTick.js';
import { createBackends } from './support/backends.js';
import { buildTestApp } from './support/buildTestApp.js';
import { NO_CATALOG_VERSION } from './support/NO_CATALOG_VERSION.js';
import type { StorageHarness } from './support/StorageHarness.js';
import type { TestApp } from './support/TestApp.js';
import { testUrlGuard } from './support/testUrlGuard.js';

const TODAY = '2026-12-21';
const NOW = new Date(`${TODAY}T10:00:00Z`);
const logger = { info: () => {}, error: () => {} };
const hash = 'a'.repeat(64);

describe.each(createBackends())('$name community', (backend) => {
  const scope = new AsyncUserScope();
  let db: StorageHarness;
  let repos: Repositories;
  let app: TestApp;
  let versions: MemoryContentVersions;
  let editor: MediaEditor;
  let clock = NOW;
  const now = () => clock;
  const cookies = new Map<number, string>();

  const episodesService = () =>
    new SeasonEpisodesService({
      seasons: repos.seasons,
      series: repos.series,
      catalog: repos.seasonEpisodes,
      catalogStore: repos.seasonCatalogBackfill,
      watches: repos.episodeWatches,
      filler: repos.seasonFiller,
      now,
    });

  async function addSeason(episodeCount = 6) {
    const series = await repos.series.create({ ...emptySeries(), title: 'Severance' });
    return repos.seasons.create({ ...emptySeason(), seriesId: series.id, episodeCount });
  }

  async function publish(id: number, handle: string, enabled = true): Promise<void> {
    await repos.profiles.save(id, {
      ...(await repos.profiles.get(id)),
      handle,
      enabled,
      avatar: `/api/images/${hash}`,
    });
  }

  beforeEach(async () => {
    clock = NOW;
    cookies.clear();
    db = await backend.open();
    repos = db.repositories(scope);
    await repos.users.create({ name: 'Ana', email: 'ana@example.test' });
    await repos.users.create({ name: 'Luis', email: null });
    await publish(1, 'owner');
    await publish(2, 'ana');
    await publish(3, 'luis', false);
    versions = new MemoryContentVersions(NO_CATALOG_VERSION);
    editor = new MediaEditor(
      buildMediaKinds(repos, repos.seasonEpisodes),
      repos.metadataStates,
      now,
    );
    const sessions = new SessionService(repos.sessions, repos.users, now);
    for (const id of [1, 2, 3])
      cookies.set(id, `metrack_session=${(await sessions.start(id)).token}`);
    app = buildTestApp({
      appVersion: 'test',
      scope,
      migrationRunner: { currentVersion: async () => 54 },
      authenticator: new SessionCookieAuthenticator(sessions),
      contentVersions: versions,
      community: new CommunityService(
        repos.community,
        new FriendProgressService(repos.friendProgress, now),
        now,
      ),
    });
  });

  afterAll(() => backend.dispose());

  const request = (method: string, path: string, user = 1, headers?: Record<string, string>) =>
    app.request(path, { method, headers: { cookie: cookies.get(user) ?? '', ...headers } });

  const follow = (user = 1, target = 2) => request('PUT', `/api/community/follows/${target}`, user);
  const feed = async (from?: string): Promise<CommunityFeed> =>
    (await request('GET', `/api/community/feed${from ? `?from=${from}` : ''}`)).json();

  it('lists only visible people, follows idempotently and validates targets without bumping the library', async () => {
    expect((await request('GET', '/api/community/users', 999)).status).toBe(401);
    expect((await follow(1, 1)).status).toBe(404);
    expect((await follow(1, 3)).status).toBe(404);
    expect((await follow(1, 9)).status).toBe(404);
    expect((await follow(1, 0)).status).toBe(400);
    expect((await follow(2, 1)).status).toBe(204);
    expect((await follow()).status).toBe(204);
    expect((await follow()).status).toBe(204);
    expect(await (await request('GET', '/api/community/users')).json()).toEqual([
      {
        id: 2,
        name: 'Ana',
        handle: 'ana',
        avatar: expect.stringMatching(new RegExp(`^/u/ana/images/${hash}\\?w=`)),
        following: true,
        followsYou: true,
        notify: true,
      },
    ]);
    expect(await (await request('GET', '/api/community/users/ANA')).json()).toMatchObject({
      person: { id: 2, following: true },
      feed: { entries: [] },
    });
    expect((await request('GET', '/api/community/users/luis')).status).toBe(404);
    expect((await request('DELETE', '/api/community/follows/2')).status).toBe(204);
    expect((await request('DELETE', '/api/community/follows/2')).status).toBe(204);
    expect(await versions.current(1)).toBe(0);
    expect(await repos.community.follows(1)).toEqual([]);
  });

  it('turns the notifications of one person on and off without touching the follow', async () => {
    const put = (body?: unknown) =>
      app.request('/api/community/follows/2', {
        method: 'PUT',
        headers: {
          cookie: cookies.get(1) ?? '',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const state = async () => {
      const [person] = await (await request('GET', '/api/community/users')).json();
      const profile = await (await request('GET', '/api/community/users/ana')).json();
      expect(profile.person.notify).toBe(person.notify);
      return [person.following, person.notify];
    };
    expect(await state()).toEqual([false, false]);
    expect((await put()).status).toBe(204);
    expect(await state()).toEqual([true, true]);
    clock = new Date(NOW.getTime() + 60_000);
    expect((await put({ notify: false })).status).toBe(204);
    expect(await state()).toEqual([true, false]);
    expect((await follow()).status).toBe(204);
    expect((await put({})).status).toBe(204);
    expect(await state()).toEqual([true, false]);
    expect(await repos.community.follows(1)).toEqual([
      { userId: 2, createdAt: NOW.toISOString(), notify: false },
    ]);
    expect((await put({ notify: true })).status).toBe(204);
    expect(await state()).toEqual([true, true]);
    for (const body of [{ notify: 'no' }, { other: true }, []])
      expect((await put(body)).status).toBe(400);
    expect((await request('DELETE', '/api/community/follows/2')).status).toBe(204);
    expect((await put({ notify: false })).status).toBe(204);
    expect(await state()).toEqual([true, false]);
  });

  it('groups finishes and reviews and revalidates the feed after an entry or profile stops being public', async () => {
    const movieId = await scope.run(2, async () => {
      const movie = await editor.create('movies', {
        title: 'Dune',
        status: 'completed',
        startedAt: TODAY,
        finishedAt: TODAY,
        pendingReview: true,
      });
      return movie.id;
    });
    await follow();
    expect((await feed()).entries).toEqual([]);

    await scope.run(2, async () => {
      await editor.patch('movies', movieId, { pendingReview: false, review: 'Great' });
      await editor.setImage('movies', movieId, 'cover', `/api/images/${hash}`);
    });
    const first = await request('GET', '/api/community/feed');
    const etag = first.headers.get('etag') ?? '';
    expect(etag).toMatch(/^W\//);
    expect(first.headers.get('cache-control')).toBe('private, no-store');
    expect((await first.json()).entries).toMatchObject([
      {
        title: 'Dune',
        cover: expect.stringMatching(new RegExp(`^/u/ana/images/${hash}\\?w=`)),
        actions: [{ kind: 'finished' }, { kind: 'reviewed' }],
      },
    ]);
    expect((await request('GET', '/api/community/feed', 1, { 'if-none-match': etag })).status).toBe(
      304,
    );
    expect((await request('GET', '/api/community/feed?from=2026-02-31')).status).toBe(400);

    await publish(2, 'ana', false);
    expect((await request('GET', '/api/community/feed', 1, { 'if-none-match': etag })).status).toBe(
      200,
    );
    expect((await feed()).entries).toEqual([]);
    expect(await (await request('GET', '/api/community/users')).json()).toEqual([]);
    expect((await follow()).status).toBe(404);
    expect((await request('DELETE', '/api/community/follows/2')).status).toBe(404);
    await publish(2, 'ana');
    expect((await feed()).entries).toHaveLength(1);
    await scope.run(2, () => editor.remove('movies', movieId));
    expect((await feed()).entries).toEqual([]);
    expect(await repos.community.activity(2)).toEqual([]);
  });

  it('updates a single line when episodes are marked, unmarked and published', async () => {
    const service = new SeasonEpisodesService({
      seasons: repos.seasons,
      series: repos.series,
      catalog: repos.seasonEpisodes,
      catalogStore: repos.seasonCatalogBackfill,
      watches: repos.episodeWatches,
      filler: repos.seasonFiller,
      now,
    });
    const ids = await scope.run(2, async () => {
      const series = await repos.series.create({ ...emptySeries(), title: 'Severance' });
      const season = await repos.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        episodeCount: 6,
        pendingReview: true,
      });
      await service.update(season.id, { op: 'mark', keys: ['s1e1', 's1e2', 's1e3'], date: TODAY });
      return { seriesId: series.id, seasonId: season.id };
    });
    await follow();
    expect((await feed()).entries).toEqual([]);
    await scope.run(2, () => editor.patch('seasons', ids.seasonId, { pendingReview: false }));
    expect((await feed()).entries).toMatchObject([
      {
        title: 'Severance',
        itemId: ids.seriesId,
        actions: [{ kind: 'episodes', season: 1, range: [1, 3], episodeCount: 3 }],
      },
    ]);
    await scope.run(2, () => service.update(ids.seasonId, { op: 'unmark', keys: ['s1e2'] }));
    expect((await feed()).entries[0]?.actions).toMatchObject([{ range: null, episodeCount: 2 }]);
    await scope.run(2, () =>
      service.update(ids.seasonId, { op: 'unmark', keys: ['s1e1', 's1e3'] }),
    );
    expect((await feed()).entries).toEqual([]);
  });

  it('hides a series review until the current ordering has a published season', async () => {
    await follow();
    await scope.run(2, async () => {
      const series = await repos.series.create({ ...emptySeries(), title: 'Severance' });
      const season = await repos.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        pendingReview: true,
      });
      await repos.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        episodeGroup: 'alternate-order',
        pendingReview: false,
      });
      await editor.patch('series', series.id, { review: 'A great series' });
      expect((await feed()).entries).toEqual([]);
      await editor.patch('seasons', season.id, { pendingReview: false });
      expect((await feed()).entries).toMatchObject([
        {
          title: 'Severance',
          itemId: series.id,
          actions: [{ kind: 'reviewed', season: null }],
        },
      ]);
      await editor.patch('series', series.id, { review: null });
      expect((await feed()).entries).toEqual([]);
    });
  });

  it('keeps the first sync in the feed when a manual mark is made before the catalog arrives', async () => {
    const episodes = Array.from({ length: 8 }, (_, index) => ({
      number: index + 1,
      tmdbId: 100 + index,
      seasonNumber: 1,
      airDate: null,
    }));
    const plan = planSync({
      movies: [],
      series: [
        {
          jellyfinId: 'show',
          tmdbId: 7,
          tvdbId: null,
          title: 'New series',
          year: null,
          seasons: [
            {
              jellyfinId: 'j-season',
              number: 1,
              title: null,
              episodes: episodes.map((episode) => ({
                ...episode,
                jellyfinId: `j-${episode.tmdbId}`,
                available: true,
                runtimeSeconds: 2400,
              })),
            },
          ],
        },
      ],
      indexes: new Map([
        [
          'show',
          {
            tmdbId: 7,
            name: 'New series',
            episodeIds: {},
            foreignEpisodes: {},
            seasons: [{ number: 1, title: null, firstAirDate: null }],
            episodes,
          },
        ],
      ]),
      plays: episodes.slice(0, 6).map(({ tmdbId }) => ({
        itemId: `j-${tmdbId}`,
        playedAt: NOW.toISOString(),
        watchedSeconds: 2400,
        title: 'New series',
      })),
      state: { movies: [], series: [], seasons: [], unlinked: [] },
      today: TODAY,
      now: NOW.toISOString(),
      timeZone: 'Europe/Madrid',
    });
    expect(plan.series[0]).toMatchObject({
      seriesId: null,
      episodePositions: episodes.slice(0, 6).map(({ tmdbId, number }) => ({
        key: String(tmdbId),
        season: 1,
        number,
      })),
    });
    const applier = new SyncApplier(
      backend.name === 'd1' ? new SequentialTransactionRunner() : repos.transactions,
      repos,
      now,
    );
    await follow();
    await scope.run(2, async () => {
      await applier.apply(plan);
      const [series] = await repos.series.list();
      const [season] = await repos.seasons.listBySeries(series!.id);
      expect(await repos.seasonEpisodes.listForSeries(series!.id)).toEqual([]);
      expect(Object.keys((await repos.episodeWatches.get(series!.id)) ?? {})).toHaveLength(6);
      expect((await feed()).entries).toMatchObject([
        {
          title: 'New series',
          actions: [{ kind: 'episodes', range: [1, 6], episodeCount: 6 }],
        },
      ]);
      const entry = await repos.episodeWatches.getEntry(series!.id);
      const activity = await repos.community.activity(2);
      const change = plan.series[0]!;
      clock = new Date(`${TODAY}T11:00:00Z`);
      await applier.apply({
        ...plan,
        series: [{ ...change, seriesId: series!.id, seasons: [] }],
      });
      expect(await repos.episodeWatches.getEntry(series!.id)).toEqual(entry);
      expect(await repos.community.activity(2)).toEqual(activity);

      const service = episodesService();
      await service.update(season!.id, { op: 'mark', keys: ['s1e7'], date: TODAY });
      expect(Object.keys((await repos.episodeWatches.get(series!.id)) ?? {})).toHaveLength(7);
      expect((await feed()).entries).toMatchObject([
        { actions: [{ kind: 'episodes', range: [1, 7], episodeCount: 7 }] },
      ]);

      await repos.seasonEpisodes.put({
        seasonId: season!.id,
        source: 'tmdb',
        fetchedAt: NOW.toISOString(),
        episodes: episodes.map((episode) => ({
          ...episode,
          title: null,
          runtime: null,
          overview: null,
          stillPath: null,
        })),
        complete: true,
      });
      await service.update(season!.id, { op: 'unmark', keys: ['106'] });
      expect((await repos.episodeWatches.getEntry(series!.id))?.positions).toEqual({});
    });
    expect((await feed()).entries).toMatchObject([
      {
        title: 'New series',
        actions: [{ kind: 'episodes', range: [1, 6], episodeCount: 6 }],
      },
    ]);
  });

  it.each(['sync', 'manual', 'sync tracking'] as const)(
    'keeps the feed and library in step when a %s write races another episode write',
    async (heldWrite) => {
      await follow();
      await scope.run(2, async () => {
        const season = await addSeason();
        const plan: SyncPlan = {
          movies: [],
          unlinked: [],
          warnings: [],
          ignoredPlays: 0,
          unmatchedTitles: [],
          series: [
            {
              seriesId: season.seriesId,
              jellyfinId: 'show',
              tmdbId: null,
              tvdbId: null,
              title: 'Severance',
              year: null,
              seasons: [
                {
                  seasonId: season.id,
                  matchedBy: 'number',
                  jellyfinSeasonId: 'show-s1',
                  number: 1,
                  tmdbSeasonNumber: null,
                  title: null,
                  firstAirDate: null,
                  episodeCount: 6,
                  status: 'in_progress',
                  startedAt: '2026-12-20',
                  finishedAt: null,
                  completes: false,
                  missingRating: false,
                  watchedEpisodes: 1,
                },
              ],
              watches: { s1e1: [{ startedAt: null, finishedAt: '2026-12-20' }] },
              watchVersion: null,
            },
          ],
        };
        const applier = new SyncApplier(new SequentialTransactionRunner(), repos, now);
        const service = episodesService();
        const mark = () => service.update(season.id, { op: 'mark', keys: ['s1e2'], date: TODAY });
        const sync = () => applier.apply(plan);
        const write = heldWrite === 'manual' ? mark : sync;
        const otherWrite = heldWrite === 'manual' ? sync : mark;
        let waiting: Promise<() => void>;
        if (db instanceof D1Harness) {
          const paused = new PausingD1(db.db);
          const delayed = createD1Repositories(paused, scope);
          waiting = paused.holdNextBatch();
          if (heldWrite === 'sync tracking') {
            vi.spyOn(repos.seasons, 'update').mockImplementationOnce((...args) =>
              delayed.seasons.update(...args),
            );
          } else {
            vi.spyOn(repos.episodeWatches, 'set').mockImplementationOnce((...args) =>
              delayed.episodeWatches.set(...args),
            );
          }
        } else if (heldWrite === 'sync tracking') {
          const update = repos.seasons.update.bind(repos.seasons);
          waiting = new Promise((reached) => {
            vi.spyOn(repos.seasons, 'update').mockImplementationOnce(async (...args) => {
              await new Promise<void>(reached);
              return update(...args);
            });
          });
        } else {
          const set = repos.episodeWatches.set.bind(repos.episodeWatches);
          waiting = new Promise((reached) => {
            vi.spyOn(repos.episodeWatches, 'set').mockImplementationOnce(async (...args) => {
              await new Promise<void>(reached);
              return set(...args);
            });
          });
        }
        const first = write();
        const resume = await waiting;
        try {
          await otherWrite();
        } finally {
          resume();
        }
        if (heldWrite !== 'manual') {
          await expect(first).rejects.toBeInstanceOf(EntryWriteConflict);
          if (heldWrite === 'sync') {
            expect((await feed()).entries).toMatchObject([
              { day: TODAY, actions: [{ kind: 'episodes', range: [2, 2] }] },
            ]);
          } else {
            expect(await repos.seasons.get(season.id)).toMatchObject({ watchedCount: 2 });
          }
          const entry = await repos.episodeWatches.getEntry(season.seriesId);
          plan.series[0]!.watchVersion = entry!.version;
          plan.series[0]!.seasons[0]!.watchedEpisodes = 2;
          await applier.apply(plan);
        } else {
          await first;
        }
        expect(await repos.episodeWatches.get(season.seriesId)).toMatchObject({
          s1e1: [{ finishedAt: '2026-12-20' }],
          s1e2: [{ finishedAt: TODAY }],
        });
        expect(await repos.seasons.get(season.id)).toMatchObject({ watchedCount: 2 });
        expect((await feed()).entries).toMatchObject([
          { day: TODAY, actions: [{ kind: 'episodes', range: [2, 2] }] },
          { day: '2026-12-20', actions: [{ kind: 'episodes', range: [1, 1] }] },
        ]);
      });
    },
  );

  it.each(['no conflict', 'stale watches', 'late season conflict'] as const)(
    'keeps a sync completion private until publication with %s',
    async (conflict) => {
      await follow();
      await scope.run(2, async () => {
        const season = await addSeason(2);
        const previousDay = '2026-12-20';
        await episodesService().update(season.id, {
          op: 'mark',
          keys: ['s1e1'],
          date: previousDay,
        });
        const watches = (await repos.episodeWatches.getEntry(season.seriesId))!;
        expect((await feed()).entries).toMatchObject([
          { day: previousDay, actions: [{ kind: 'episodes', range: [1, 1] }] },
        ]);
        const plan: SyncPlan = {
          movies: [],
          unlinked: [],
          warnings: [],
          ignoredPlays: 0,
          unmatchedTitles: [],
          series: [
            {
              seriesId: season.seriesId,
              jellyfinId: 'show',
              tmdbId: null,
              tvdbId: null,
              title: 'Severance',
              year: null,
              watchVersion: watches.version,
              watches: { s1e2: [{ startedAt: null, finishedAt: TODAY }] },
              seasons: [
                {
                  seasonId: season.id,
                  matchedBy: 'number',
                  jellyfinSeasonId: 'show-s1',
                  number: 1,
                  tmdbSeasonNumber: null,
                  title: null,
                  firstAirDate: null,
                  episodeCount: 2,
                  status: 'completed',
                  startedAt: previousDay,
                  finishedAt: TODAY,
                  completes: true,
                  missingRating: true,
                  watchedEpisodes: 2,
                },
              ],
            },
          ],
        };
        const applier = new SyncApplier(new SequentialTransactionRunner(), repos, now);
        const bumpWatchVersion = async () => {
          const current = (await repos.episodeWatches.get(season.seriesId))!;
          await repos.episodeWatches.set(season.seriesId, current);
        };
        if (conflict === 'stale watches') {
          let waiting: Promise<() => void>;
          if (db instanceof D1Harness) {
            const paused = new PausingD1(db.db);
            const delayed = createD1Repositories(paused, scope);
            waiting = paused.holdNextBatch();
            vi.spyOn(repos.episodeWatches, 'set').mockImplementationOnce((...args) =>
              delayed.episodeWatches.set(...args),
            );
          } else {
            const set = repos.episodeWatches.set.bind(repos.episodeWatches);
            waiting = new Promise((reached) => {
              vi.spyOn(repos.episodeWatches, 'set').mockImplementationOnce(async (...args) => {
                await new Promise<void>(reached);
                return set(...args);
              });
            });
          }
          const applying = applier.apply(plan);
          const resume = await waiting;
          try {
            await bumpWatchVersion();
          } finally {
            resume();
          }
          await expect(applying).rejects.toBeInstanceOf(EntryWriteConflict);
          expect(await repos.seasons.get(season.id)).toMatchObject({ pendingReview: false });
          expect(await repos.episodeWatches.get(season.seriesId)).toEqual(watches.watched);
          expect(await repos.community.activity(2)).toMatchObject([{ day: previousDay }]);
          expect((await feed()).entries).toMatchObject([{ day: previousDay }]);
          return;
        }

        const updateSeason = repos.seasons.update.bind(repos.seasons);
        const lateUpdate = vi
          .spyOn(repos.seasons, 'update')
          .mockImplementationOnce(async (...args) => {
            expect(await repos.seasons.get(season.id)).toMatchObject({ pendingReview: true });
            expect(await repos.community.activity(2)).toMatchObject([
              { kind: 'episodes', day: TODAY },
              { kind: 'episodes', day: previousDay },
            ]);
            expect((await feed()).entries).toEqual([]);
            if (conflict === 'late season conflict') await bumpWatchVersion();
            return updateSeason(...args);
          });
        if (conflict === 'late season conflict') {
          await expect(applier.apply(plan)).rejects.toBeInstanceOf(EntryWriteConflict);
        } else {
          await expect(applier.apply(plan)).resolves.toMatchObject({
            pending: [{ type: 'season', id: season.id }],
          });
          expect(await repos.seasons.get(season.id)).toMatchObject({
            status: 'completed',
            finishedAt: TODAY,
          });
        }
        expect(lateUpdate).toHaveBeenCalledOnce();
        expect(await repos.seasons.get(season.id)).toMatchObject({ pendingReview: true });
        expect((await feed()).entries).toEqual([]);
        await editor.patch('seasons', season.id, { pendingReview: false });
        expect((await feed()).entries).toMatchObject([
          {
            day: TODAY,
            actions: expect.arrayContaining([
              { kind: 'episodes', season: 1, range: [2, 2], episodeCount: 1 },
            ]),
          },
          { day: previousDay },
        ]);
      });
    },
  );

  it('retries overlapping movie edits and records only the final finish date', async () => {
    await follow();
    await scope.run(2, async () => {
      const movie = await repos.movies.create({ ...emptyMovie(), title: 'Dune' });
      let delayed: MediaEditor;
      let waiting: Promise<() => void>;
      if (db instanceof D1Harness) {
        const paused = new PausingD1(db.db);
        const pausedRepos = createD1Repositories(paused, scope);
        delayed = new MediaEditor(
          buildMediaKinds(pausedRepos, pausedRepos.seasonEpisodes),
          repos.metadataStates,
          now,
        );
        waiting = paused.holdNextBatch();
      } else {
        const kinds = buildMediaKinds(repos, repos.seasonEpisodes);
        const check = kinds.movies.checkChanges;
        let gate: ((release: () => void) => void) | undefined;
        waiting = new Promise((resolve) => {
          gate = resolve;
        });
        kinds.movies.checkChanges = async (id, changes) => {
          if (gate) {
            const held = gate;
            gate = undefined;
            await new Promise<void>((release) => held(release));
          }
          await check?.(id, changes);
        };
        delayed = new MediaEditor(kinds, repos.metadataStates, now);
      }
      const first = delayed.patch('movies', movie.id, { finishedAt: '2026-12-20' });
      const resume = await waiting;
      try {
        await editor.patch('movies', movie.id, { finishedAt: TODAY });
      } finally {
        resume();
        await first;
      }
      expect(await repos.movies.get(movie.id)).toMatchObject({ finishedAt: '2026-12-20' });
      expect(await repos.community.activity(2)).toMatchObject([
        { kind: 'finished', day: '2026-12-20' },
      ]);
    });
    expect((await feed()).entries).toMatchObject([{ title: 'Dune', day: '2026-12-20' }]);
  });

  it('keeps relationship responses private for two sessions and revalidates after unfollowing', async () => {
    const policy = 'private, no-store';
    await publish(3, 'luis');
    await scope.run(2, () => editor.create('movies', { title: 'Dune', finishedAt: TODAY }));
    expect((await follow()).headers.get('cache-control')).toBe(policy);
    await follow(2, 3);
    for (const [user, following, followsYou] of [
      [1, true, false],
      [3, false, true],
    ] as const) {
      const people = await request('GET', '/api/community/users', user);
      expect(people.headers.get('cache-control')).toBe(policy);
      expect(await people.json()).toContainEqual(
        expect.objectContaining({ handle: 'ana', following, followsYou }),
      );
      const profile = await request('GET', '/api/community/users/ana', user);
      expect(profile.headers.get('cache-control')).toBe(policy);
      expect(await profile.json()).toMatchObject({ person: { following } });
    }
    const before = await request('GET', '/api/community/feed');
    expect(before.headers.get('cache-control')).toBe(policy);
    const tag = before.headers.get('etag') ?? '';
    const unchanged = await request('GET', '/api/community/feed', 1, { 'if-none-match': tag });
    expect(unchanged.status).toBe(304);
    expect(unchanged.headers.get('cache-control')).toBe(policy);
    expect((await request('DELETE', '/api/community/follows/2')).headers.get('cache-control')).toBe(
      policy,
    );
    const changed = await request('GET', '/api/community/feed', 1, { 'if-none-match': tag });
    expect(changed.status).toBe(200);
    expect(changed.headers.get('cache-control')).toBe(policy);
    expect(await changed.json()).toMatchObject({ entries: [] });
    await publish(2, 'ana', false);
    const missing = await request('GET', '/api/community/users/ana', 3);
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBe(policy);
  });

  it('keeps the provenance for undoing a restart while leaving older unrecorded viewings out', async () => {
    await follow();
    const service = episodesService();
    await scope.run(2, async () => {
      const season = await addSeason();
      clock = new Date('2026-12-17T10:00:00Z');
      await service.update(season.id, { op: 'mark', keys: ['s1e1'], date: '2026-12-17' });
      clock = NOW;
      await service.update(season.id, { op: 'mark', keys: ['s1e2'], date: '2026-12-16' });
      expect((await feed()).entries).toMatchObject([{ day: '2026-12-17' }]);
      await service.restart(season.id);
      expect((await feed()).entries).toEqual([]);
      expect(await repos.community.activity(2)).toEqual([]);
      await service.undoRestart(season.id);
      expect((await feed()).entries).toMatchObject([
        {
          day: '2026-12-17',
          actions: [{ kind: 'episodes', range: [1, 1] }],
        },
      ]);
    });
  });

  it('records finishes and episodes dated tomorrow locally and shows them when Madrid reaches that day', async () => {
    await follow();
    clock = new Date('2026-12-20T15:30:00Z');
    const localDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(clock);
    expect(localDay).toBe(TODAY);
    await scope.run(2, async () => {
      const movie = await repos.movies.create({ ...emptyMovie(), title: 'Dune' });
      await editor.patch('movies', movie.id, { finishedAt: localDay });
      const season = await addSeason();
      await episodesService().update(season.id, { op: 'mark', keys: ['s1e1'], date: localDay });
    });
    expect(await repos.community.activity(2)).toMatchObject([{ day: TODAY }, { day: TODAY }]);
    expect((await feed(TODAY)).entries).toEqual([]);
    clock = new Date('2026-12-20T23:00:00Z');
    expect((await feed()).entries.map(({ title }) => title).sort()).toEqual(['Dune', 'Severance']);
  });

  it('records a sync of six recent episodes with catalog IDs and skips historical episodes', async () => {
    const applier = new SyncApplier(
      backend.name === 'd1' ? new SequentialTransactionRunner() : repos.transactions,
      repos,
      now,
    );
    await follow();
    const episodes = Array.from({ length: 8 }, (_, index) => ({
      number: index + 1,
      tmdbId: 100 + index,
      title: null,
      airDate: null,
      runtime: null,
      overview: null,
      stillPath: null,
    }));
    await scope.run(2, async () => {
      const series = await repos.series.create({ ...emptySeries(), title: 'Synced series' });
      const season = await repos.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        episodeCount: 8,
      });
      await repos.seasonEpisodes.put({
        seasonId: season.id,
        source: 'tmdb',
        fetchedAt: NOW.toISOString(),
        episodes,
        complete: true,
      });
      const plan: SyncPlan = {
        movies: [],
        unlinked: [],
        warnings: [],
        ignoredPlays: 0,
        unmatchedTitles: [],
        series: [
          {
            seriesId: series.id,
            jellyfinId: 'show',
            tmdbId: null,
            tvdbId: null,
            title: series.title,
            year: null,
            seasons: [],
            watches: { '106': [{ startedAt: null, finishedAt: '2025-12-21' }] },
          },
        ],
      };
      await applier.apply(plan);
      expect(await repos.community.activity(2)).toEqual([]);
      plan.series[0]!.watches = Object.fromEntries(
        episodes
          .slice(0, 6)
          .map(({ tmdbId }) => [String(tmdbId), [{ startedAt: null, finishedAt: TODAY }]]),
      );
      await applier.apply(plan);
      await applier.apply(plan);
    });
    expect((await feed()).entries).toMatchObject([
      {
        title: 'Synced series',
        actions: [{ kind: 'episodes', season: 1, range: [1, 6], episodeCount: 6 }],
      },
    ]);
    expect(await repos.community.activity(2)).toHaveLength(1);
  });

  it('reads a dense day once, signals truncation beyond the cap, and progresses to older days', async () => {
    await follow();
    const reads = vi.spyOn(repos.community, 'rows');
    await db.run(`WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < 1205)
      INSERT INTO movie (id, title) SELECT n, 'Movie ' || n FROM numbers`);
    await db.run('INSERT INTO movie_entry (user_id, movie_id) SELECT 2, id FROM movie');
    await db.run(
      `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at)
      SELECT 2, 'finished', 'movie', id, ?, ? FROM movie WHERE id <= 1000`,
      '2026-12-20',
      NOW.toISOString(),
    );
    await db.run(
      `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at)
      VALUES (2, 'reviewed', 'movie', 1, ?, ?)`,
      TODAY,
      NOW.toISOString(),
    );
    const first = await feed();
    expect(first.entries).toHaveLength(1);
    expect(first.next).toBe('2026-12-20');
    const second = await feed(first.next ?? undefined);
    expect(second.entries).toHaveLength(1000);
    expect(second.entries.every(({ day }) => day === '2026-12-20')).toBe(true);
    expect(second.next).toBe('2026-12-19');
    expect(reads).toHaveBeenCalledTimes(2);
    await db.run(
      `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at)
      SELECT 2, 'finished', 'movie', id, ?, ? FROM movie WHERE id > 1000`,
      '2026-12-20',
      NOW.toISOString(),
    );
    const capped = await feed('2026-12-20');
    expect(capped.entries).toHaveLength(1200);
    expect(capped).toMatchObject({ truncatedDay: '2026-12-20', next: '2026-12-19' });
    expect(reads).toHaveBeenCalledTimes(3);
    expect(await feed('2026-10-21')).toEqual({ entries: [], next: null });
  });

  it('prunes a bounded batch of expired activity per tick, including suppressed rows', async () => {
    await db.run(
      `WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < 501)
      INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at, suppressed)
      SELECT 2, 'episodes', 'season', n, '2026-10-21', ?, 1 FROM numbers`,
      NOW.toISOString(),
    );
    await db.run(
      `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at)
      VALUES (2, 'episodes', 'season', 1, '2026-10-22', ?)`,
      NOW.toISOString(),
    );
    const deletion = new AccountDeletionService(
      repos.accounts,
      repos.users,
      null,
      null,
      logger,
      now,
    );
    const tick = new ScheduledTick({ accounts: deletion, community: repos.community, logger });
    await tick.run(NOW.getTime());
    expect(await db.query('SELECT item_id, day FROM activity ORDER BY day')).toEqual([
      { item_id: 501, day: '2026-10-21' },
      { item_id: 1, day: '2026-10-22' },
    ]);
    await tick.run(NOW.getTime());
    expect(await db.query('SELECT day FROM activity')).toEqual([{ day: '2026-10-22' }]);
  });

  it('writes activity atomically, exports outgoing follows and activity, and removes both on deletion', async () => {
    await follow();
    await follow(2, 1);
    const images = new ImageStore(
      repos.images,
      new DiskImageBlobStore(mkdtempSync(join(tmpdir(), 'metrack-community-'))),
      fetch,
      now,
      { encoder: new SharpImageEncoder(), urlGuard: testUrlGuard },
    );
    const exporter = new AccountExporter({ ...repos, images }, now);
    await scope.run(2, async () => {
      const movie = await repos.movies.create({ ...emptyMovie(), title: 'Dune' });
      await expect(
        repos.movies.update(
          movie.id,
          { finishedAt: TODAY },
          {
            recordActivity: () => ({
              updatedAt: NOW.toISOString(),
              changes: [{ day: null, kind: 'finished', value: { episodeCount: 0, episodes: [] } }],
            }),
          },
        ),
      ).rejects.toThrow();
      expect((await repos.movies.get(movie.id))?.finishedAt).toBeNull();
      await editor.patch('movies', movie.id, { finishedAt: TODAY });
      const data = await exporter.data(2);
      expect(data.follows).toEqual([{ userId: 1, createdAt: NOW.toISOString(), notify: true }]);
      expect(data.activity).toMatchObject([{ kind: 'finished', itemId: movie.id, day: TODAY }]);
    });

    await db.run(
      `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at)
      VALUES (2, 'reviewed', 'movie', 1, '2026-10-21', ?)`,
      NOW.toISOString(),
    );
    const deletion = new AccountDeletionService(
      repos.accounts,
      repos.users,
      null,
      null,
      logger,
      now,
    );
    const tick = new ScheduledTick({ accounts: deletion, community: repos.community, logger });
    await tick.run(NOW.getTime());
    expect(await repos.community.activity(2)).toHaveLength(1);
    await deletion.request(2);
    expect((await feed()).entries).toEqual([]);
    expect((await request('GET', '/api/community/users/ana')).status).toBe(404);
    await db.run("UPDATE user SET deletion_requested_at = '2026-12-01T10:00:00Z' WHERE id = 2");
    expect(await deletion.eraseDue()).toEqual([2]);
    expect(await db.query('SELECT * FROM follow')).toEqual([]);
    expect(await db.query('SELECT * FROM activity')).toEqual([]);
  });
});
