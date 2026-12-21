import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CommunityFeed, SyncPlan } from '@metrack/domain';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AccountDeletionService } from '../src/account/AccountDeletionService.js';
import { AccountExporter } from '../src/account/AccountExporter.js';
import { CommunityService } from '../src/community/CommunityService.js';
import { DiskImageBlobStore } from '../src/images/DiskImageBlobStore.js';
import { ImageStore } from '../src/images/ImageStore.js';
import { SharpImageEncoder } from '../src/images/SharpImageEncoder.js';
import { buildMediaKinds } from '../src/media/buildMediaKinds.js';
import { emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { MediaEditor } from '../src/media/MediaEditor.js';
import { SeasonEpisodesService } from '../src/seasons/SeasonEpisodesService.js';
import { MemoryContentVersions } from '../src/site/MemoryContentVersions.js';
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
const now = () => NOW;
const logger = { info: () => {}, error: () => {} };
const hash = 'a'.repeat(64);

describe.each(createBackends())('$name community', (backend) => {
  const scope = new AsyncUserScope();
  let db: StorageHarness;
  let repos: Repositories;
  let app: TestApp;
  let versions: MemoryContentVersions;
  let editor: MediaEditor;

  async function publish(id: number, handle: string, enabled = true): Promise<void> {
    await repos.profiles.save(id, {
      ...(await repos.profiles.get(id)),
      handle,
      enabled,
      avatar: `/api/images/${hash}`,
    });
  }

  beforeEach(async () => {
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
    app = buildTestApp({
      appVersion: 'test',
      scope,
      migrationRunner: { currentVersion: async () => 53 },
      authenticator: { userFor: (headers) => repos.users.get(Number(headers.get('x-user'))) },
      contentVersions: versions,
      community: new CommunityService(repos.community, now),
    });
  });

  afterAll(() => backend.dispose());

  const request = (method: string, path: string, user = 1, headers?: Record<string, string>) =>
    app.request(path, { method, headers: { 'x-user': String(user), ...headers } });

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
    expect(first.headers.get('cache-control')).toBe('private, no-cache');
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

  it('paginates on whole days and keeps all entries from a day larger than a batch', async () => {
    await follow();
    await db.run(`WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < 125)
      INSERT INTO movie (id, title) SELECT n, 'Movie ' || n FROM numbers`);
    await db.run('INSERT INTO movie_entry (user_id, movie_id) SELECT 2, id FROM movie');
    await db.run(
      `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at)
      SELECT 2, 'finished', 'movie', id, ?, ? FROM movie`,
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
    expect(second.entries).toHaveLength(125);
    expect(second.entries.every(({ day }) => day === '2026-12-20')).toBe(true);
    expect(second.next).toBe('2026-12-19');
    expect(await feed('2026-10-21')).toEqual({ entries: [], next: null });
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
            activity: {
              updatedAt: NOW.toISOString(),
              changes: [{ day: null, kind: 'finished', value: { episodeCount: 0, episodes: [] } }],
            },
          },
        ),
      ).rejects.toThrow();
      expect((await repos.movies.get(movie.id))?.finishedAt).toBeNull();
      await editor.patch('movies', movie.id, { finishedAt: TODAY });
      const data = await exporter.data(2);
      expect(data.follows).toEqual([{ userId: 1, createdAt: NOW.toISOString() }]);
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
