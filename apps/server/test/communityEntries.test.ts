import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CommunityEntry, EntryComment, PublicComments } from '@metrack/domain';
import { renderComment } from '@metrack/site';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountDeletionService } from '../src/account/AccountDeletionService.js';
import { AccountExporter } from '../src/account/AccountExporter.js';
import { SessionCookieAuthenticator } from '../src/auth/SessionCookieAuthenticator.js';
import { SessionService } from '../src/auth/SessionService.js';
import { CommunityEntryService } from '../src/community/CommunityEntryService.js';
import { DiskImageBlobStore } from '../src/images/DiskImageBlobStore.js';
import { ImageStore } from '../src/images/ImageStore.js';
import { SharpImageEncoder } from '../src/images/SharpImageEncoder.js';
import {
  emptyBook,
  emptyMovie,
  emptySeason,
  emptySeries,
  emptyVideogame,
} from '../src/media/emptyEntities.js';
import { MemoryContentVersions } from '../src/site/MemoryContentVersions.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { createBackends } from './support/backends.js';
import { buildTestApp } from './support/buildTestApp.js';
import { NO_CATALOG_VERSION } from './support/NO_CATALOG_VERSION.js';
import type { StorageHarness } from './support/StorageHarness.js';
import type { TestApp } from './support/TestApp.js';
import { testUrlGuard } from './support/testUrlGuard.js';

vi.mock('@metrack/site', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@metrack/site')>();
  return { ...actual, renderComment: vi.fn(actual.renderComment) };
});

const NOW = new Date('2026-12-21T10:00:00Z');
const HASH = 'a'.repeat(64);
const logger = { info: () => {}, error: () => {} };

const OWNER = 1;
const ANA = 2;
const LUIS = 3;

describe.each(createBackends())('$name community entries', (backend) => {
  const scope = new AsyncUserScope();
  let db: StorageHarness;
  let repos: Repositories;
  let app: TestApp;
  let versions: MemoryContentVersions;
  let clock = NOW;
  let movieId: number;
  const now = () => clock;
  const cookies = new Map<number, string>();

  async function publish(id: number, handle: string, enabled = true): Promise<void> {
    const page = await repos.profiles.get(id);
    await repos.profiles.save(id, { ...page, handle, enabled, avatar: `/api/images/${HASH}` });
  }

  beforeEach(async () => {
    clock = NOW;
    cookies.clear();
    db = await backend.open();
    repos = db.repositories(scope);
    await repos.users.create({ name: 'Ana', email: 'ana@example.test' });
    await repos.users.create({ name: 'Luis', email: 'luis@example.test' });
    await publish(OWNER, 'owner');
    await publish(ANA, 'ana');
    await publish(LUIS, 'luis', false);
    movieId = await scope.run(ANA, async () => {
      const movie = await repos.movies.create({
        ...emptyMovie(),
        title: 'Dune',
        status: 'completed',
        finishedAt: '2026-12-20',
        rating: 7,
        review: 'Muy **buena**',
      });
      return movie.id;
    });
    versions = new MemoryContentVersions(NO_CATALOG_VERSION);
    const sessions = new SessionService(repos.sessions, repos.users, now);
    for (const id of [OWNER, ANA, LUIS]) {
      cookies.set(id, `metrack_session=${(await sessions.start(id)).token}`);
    }
    app = buildTestApp({
      appVersion: 'test',
      scope,
      migrationRunner: { currentVersion: async () => 58 },
      authenticator: new SessionCookieAuthenticator(sessions),
      contentVersions: versions,
      communityEntries: new CommunityEntryService(
        repos.entryThreads,
        repos,
        repos.profiles,
        scope,
        now,
      ),
      account: {
        users: repos.users,
        exporter: new AccountExporter(
          {
            ...repos,
            images: new ImageStore(
              repos.images,
              new DiskImageBlobStore(mkdtempSync(join(tmpdir(), 'metrack-comments-'))),
              fetch,
              now,
              { encoder: new SharpImageEncoder(), urlGuard: testUrlGuard },
            ),
          },
          now,
        ),
        serverZip: false,
        deletion: new AccountDeletionService(repos.accounts, repos.users, null, null, logger, now),
        profiles: repos.profiles,
      },
      site: {
        profiles: repos.profiles,
        sources: repos,
        publicUrl: null,
        trustForwardedHeaders: false,
        contactEmail: null,
      },
    });
  });

  afterAll(() => backend.dispose());

  const request = (user: number, method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: {
        cookie: cookies.get(user) ?? '',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  const at = (collection: string, id: number) => `/api/community/users/ana/${collection}/${id}`;
  const movie = () => at('movies', movieId);
  const say = async (user: number, body: string, path = movie()): Promise<EntryComment> => {
    const response = await request(user, 'POST', `${path}/comments`, { body });
    expect(response.status).toBe(201);
    return response.json();
  };
  const react = (user: number, emoji: string, path = movie()) =>
    request(user, 'PUT', `${path}/reaction`, { emoji });
  const entryFor = async (user: number, path = movie()): Promise<CommunityEntry> => {
    const response = await request(user, 'GET', path);
    expect(response.status).toBe(200);
    return response.json();
  };
  const visitor = (path: string, headers: Record<string, string> = {}) =>
    app.request(path, { headers });
  const publicPath = (kind = 'movie', id = movieId) => `/api/public/comments/ana/${kind}/${id}`;
  const publicThread = async (): Promise<PublicComments> => (await visitor(publicPath())).json();

  it('shows an entry of a visible person to any signed-in user, without following them', async () => {
    expect((await visitor(movie())).status).toBe(401);
    expect(await entryFor(LUIS)).toMatchObject({
      person: { id: ANA, name: 'Ana', handle: 'ana' },
      collection: 'movies',
      id: movieId,
      title: 'Dune',
      status: 'completed',
      rating: 7,
      finishedAt: '2026-12-20',
      review: 'Muy **buena**',
      comments: [],
      reactions: {},
      myReaction: null,
    });
    const response = await request(LUIS, 'GET', movie());
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });

  it('shows every kind of entry, with the seasons of a series', async () => {
    const ids = await scope.run(ANA, async () => {
      const series = await repos.series.create({ ...emptySeries(), title: 'Lupin' });
      const season = await repos.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        review: 'Ver [[Dune]]',
      });
      const game = await repos.videogames.create({ ...emptyVideogame(), title: 'Celeste' });
      const book = await repos.books.create({ ...emptyBook(), title: 'Fundación' });
      return { series: series.id, seasons: season.id, games: game.id, books: book.id };
    });
    for (const [collection, id] of Object.entries(ids)) {
      const path = at(collection, id);
      await say(OWNER, 'Hola', path);
      expect((await react(OWNER, 'fire', path)).status).toBe(204);
      expect(await entryFor(LUIS, path)).toMatchObject({
        collection,
        id,
        comments: [{ body: 'Hola' }],
        reactions: { fire: 1 },
      });
    }
    expect((await entryFor(LUIS, at('series', ids.series))).related).toMatchObject({
      kind: 'seasons',
      entries: [{ collection: 'seasons', id: ids.seasons }],
    });
  });

  it('stores a comment as typed, trimmed and with its line breaks', async () => {
    const first = await say(OWNER, '  Hola\r\n<b>tú</b>  ');
    expect(first).toEqual({
      id: expect.any(Number),
      author: {
        name: 'Owner',
        handle: 'owner',
        avatar: expect.stringMatching(new RegExp(`^/u/owner/images/${HASH}\\?w=`)),
      },
      body: 'Hola\n<b>tú</b>',
      createdAt: NOW.toISOString(),
      editedAt: null,
      own: true,
      removable: true,
    });
    clock = new Date(NOW.getTime() + 1000);
    await say(LUIS, 'Yo también');
    const { comments } = await entryFor(ANA);
    expect(comments).toMatchObject([
      { body: 'Hola\n<b>tú</b>', own: false, removable: true },
      { author: { name: 'Luis', handle: null, avatar: null }, own: false, removable: true },
    ]);
    expect((await entryFor(LUIS)).comments).toMatchObject([
      { own: false, removable: false },
      { own: true, removable: true },
    ]);
    for (const body of ['', ' \n ', 'x'.repeat(2001)]) {
      const refused = await request(OWNER, 'POST', `${movie()}/comments`, { body });
      expect(refused.status).toBe(400);
    }
    expect((await say(OWNER, '😀'.repeat(2000))).body).toHaveLength(4000);
  });

  it('lets only the author edit, and the author or the owner of the entry delete', async () => {
    const { id } = await say(OWNER, 'Primero');
    const path = `/api/community/comments/${id}`;
    expect((await request(LUIS, 'PATCH', path, { body: 'x' })).status).toBe(403);
    expect((await request(ANA, 'PATCH', path, { body: 'x' })).status).toBe(403);
    expect((await request(LUIS, 'DELETE', path)).status).toBe(403);
    const edited = await request(OWNER, 'PATCH', path, { body: 'Segundo' });
    expect(edited.status).toBe(200);
    expect(await edited.json()).toMatchObject({
      id,
      body: 'Segundo',
      editedAt: NOW.toISOString(),
    });
    expect((await entryFor(LUIS)).comments).toMatchObject([
      { body: 'Segundo', editedAt: NOW.toISOString() },
    ]);
    expect((await request(ANA, 'DELETE', path)).status).toBe(204);
    expect((await request(OWNER, 'DELETE', path)).status).toBe(404);
    expect((await request(OWNER, 'PATCH', path, { body: 'x' })).status).toBe(404);
    const own = await say(OWNER, 'Otro');
    expect((await request(OWNER, 'DELETE', `/api/community/comments/${own.id}`)).status).toBe(204);
    expect((await entryFor(OWNER)).comments).toEqual([]);
  });

  it('keeps one reaction per person, changed and removed with matching counts', async () => {
    expect((await react(OWNER, 'heart')).status).toBe(204);
    expect((await react(LUIS, 'heart')).status).toBe(204);
    expect(await entryFor(OWNER)).toMatchObject({ reactions: { heart: 2 }, myReaction: 'heart' });
    expect((await react(OWNER, 'clap')).status).toBe(204);
    expect(await entryFor(OWNER)).toMatchObject({
      reactions: { heart: 1, clap: 1 },
      myReaction: 'clap',
    });
    expect((await publicThread()).reactions).toEqual({ heart: 1, clap: 1 });
    for (let time = 0; time < 2; time += 1) {
      expect((await request(OWNER, 'DELETE', `${movie()}/reaction`)).status).toBe(204);
    }
    expect(await entryFor(OWNER)).toMatchObject({ reactions: { heart: 1 }, myReaction: null });
    expect((await publicThread()).reactions).toEqual({ heart: 1 });
    expect((await react(OWNER, 'poop')).status).toBe(400);
  });

  it('refuses the 31st comment within an hour, also when they arrive together', async () => {
    await db.run(
      `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 29)
       INSERT INTO comment (owner_id, collection, item_id, author_id, body, created_at)
       SELECT 1, 'book', i, 1, 'Hola', ? FROM n`,
      NOW.toISOString(),
    );
    const send = () => request(OWNER, 'POST', `${movie()}/comments`, { body: 'Hola' });
    const answers = await Promise.all([send(), send(), send()]);
    expect(answers.map(({ status }) => status).sort()).toEqual([201, 429, 429]);
    const refused = await send();
    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({ code: 'comment_limit' });
    await say(LUIS, 'Yo sí puedo');
    clock = new Date(NOW.getTime() + 60 * 60 * 1000);
    await say(OWNER, 'Otra vez');
  });

  const everywhere = async (path = movie(), visible = publicPath()): Promise<number[]> => [
    (await request(OWNER, 'GET', path)).status,
    (await request(OWNER, 'POST', `${path}/comments`, { body: 'x' })).status,
    (await react(OWNER, 'sad', path)).status,
    (await request(OWNER, 'DELETE', `${path}/reaction`)).status,
    (await visitor(visible)).status,
  ];
  const hidden = [404, 404, 404, 404, 404];

  it.each([
    ['the public page is off', () => publish(ANA, 'ana', false), () => publish(ANA, 'ana')],
    [
      'the account is waiting for deletion',
      () => db.run("UPDATE user SET deletion_requested_at = '2026-12-20' WHERE id = 2"),
      () => db.run('UPDATE user SET deletion_requested_at = NULL WHERE id = 2'),
    ],
    [
      'the entry is pending review',
      () => scope.run(ANA, () => repos.movies.update(movieId, { pendingReview: true })),
      () => scope.run(ANA, () => repos.movies.update(movieId, { pendingReview: false })),
    ],
  ])('answers 404 everywhere while %s', async (_reason, hide, show) => {
    const { id } = await say(OWNER, 'Hola');
    await react(OWNER, 'heart');
    await hide();
    expect(await everywhere()).toEqual(hidden);
    const comment = `/api/community/comments/${id}`;
    expect((await request(OWNER, 'PATCH', comment, { body: 'x' })).status).toBe(404);
    expect((await request(OWNER, 'DELETE', comment)).status).toBe(404);
    await show();
    expect(await entryFor(OWNER)).toMatchObject({
      comments: [{ body: 'Hola' }],
      reactions: { heart: 1 },
    });
  });

  it('answers 404 for an entry, a kind, an id or a person that does not exist', async () => {
    expect(await everywhere(at('movies', 999), publicPath('movie', 999))).toEqual(hidden);
    expect(await everywhere(at('films', movieId), publicPath('films'))).toEqual(hidden);
    expect((await visitor('/api/public/comments/ana/movie/1e0')).status).toBe(404);
    expect((await visitor(`/api/public/comments/nobody/movie/${movieId}`)).status).toBe(404);
  });

  it('hides pending seasons and the series that only has pending ones', async () => {
    const { seriesId, seasonId } = await scope.run(ANA, async () => {
      const series = await repos.series.create({ ...emptySeries(), title: 'Lupin' });
      const season = await repos.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        pendingReview: true,
      });
      return { seriesId: series.id, seasonId: season.id };
    });
    const entries: [string, string, number][] = [
      ['series', 'series', seriesId],
      ['seasons', 'season', seasonId],
    ];
    const statuses = async () => {
      const found: number[] = [];
      for (const [collection, kind, id] of entries) {
        found.push(
          (await request(OWNER, 'GET', at(collection, id))).status,
          (await react(OWNER, 'wow', at(collection, id))).status,
          (await visitor(publicPath(kind, id))).status,
          (await visitor(`/u/ana/${kind}/${id}`)).status,
        );
      }
      return found;
    };
    expect(await statuses()).toEqual(Array(8).fill(404));
    await scope.run(ANA, () => repos.seasons.update(seasonId, { pendingReview: false }));
    expect(await statuses()).toEqual([200, 204, 200, 200, 200, 204, 200, 200]);
  });

  it('gives visitors the comments apart from the page, whose HTML never changes with them', async () => {
    const page = await (await visitor(`/u/ana/movie/${movieId}`)).text();
    const { id } = await say(LUIS, '<script>alert(1)</script>');
    await react(OWNER, 'heart');
    const response = await visitor(publicPath());
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(await response.json()).toEqual({
      comments: [
        {
          author: { name: 'Luis', handle: null, avatar: null },
          html: '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
          day: '2026-12-21',
          edited: false,
        },
      ],
      reactions: { heart: 1 },
    });
    const etag = response.headers.get('etag')!;
    const again = await visitor(publicPath(), { 'if-none-match': etag });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe('');
    await request(LUIS, 'PATCH', `/api/community/comments/${id}`, { body: '**Mejor**' });
    const changed = await visitor(publicPath(), { 'if-none-match': etag });
    expect(changed.status).toBe(200);
    expect((await changed.json()).comments).toMatchObject([
      { html: '<p><strong>Mejor</strong></p>', edited: true },
    ]);
    expect(await (await visitor(`/u/ana/movie/${movieId}`)).text()).toBe(page);
  });

  const revalidate = async (etag: string): Promise<{ status: number; etag: string }> => {
    const response = await visitor(publicPath(), { 'if-none-match': etag });
    return { status: response.status, etag: response.headers.get('etag') ?? '' };
  };

  it('answers a 304 without rendering any comment', async () => {
    await say(LUIS, '**Hola**');
    const etag = (await visitor(publicPath())).headers.get('etag')!;
    vi.mocked(renderComment).mockClear();
    expect(await revalidate(etag)).toEqual({ status: 304, etag });
    expect(renderComment).not.toHaveBeenCalled();
    expect((await revalidate('"other"')).status).toBe(200);
    expect(renderComment).toHaveBeenCalledTimes(1);
  });

  it('changes the ETag with every change of the comments and reactions', async () => {
    let etag = (await visitor(publicPath())).headers.get('etag')!;
    const changes = async (change: () => unknown) => {
      await change();
      const answer = await revalidate(etag);
      expect(answer.status).toBe(200);
      expect(answer.etag).not.toBe(etag);
      etag = answer.etag;
      expect((await revalidate(etag)).status).toBe(304);
    };
    let id = 0;
    await changes(async () => ({ id } = await say(LUIS, 'Uno')));
    await changes(() => request(LUIS, 'PATCH', `/api/community/comments/${id}`, { body: 'Dos' }));
    await changes(() => react(OWNER, 'heart'));
    await changes(() => react(OWNER, 'fire'));
    await changes(() => publish(LUIS, 'luis'));
    await changes(() => request(OWNER, 'DELETE', `${movie()}/reaction`));
    await changes(() => request(LUIS, 'DELETE', `/api/community/comments/${id}`));
  });

  it('does not answer a 304 for what visitors may no longer see', async () => {
    await say(LUIS, 'Hola');
    const etag = (await visitor(publicPath())).headers.get('etag')!;
    await db.run("UPDATE user SET deletion_requested_at = '2026-12-20' WHERE id = 3");
    const without = await visitor(publicPath(), { 'if-none-match': etag });
    expect(without.status).toBe(200);
    expect(await without.json()).toEqual({ comments: [], reactions: {} });
    await publish(ANA, 'ana', false);
    for (const tag of [without.headers.get('etag')!, '*']) {
      expect((await revalidate(tag)).status).toBe(404);
    }
  });

  it('shows a series while one season of the ordering its owner follows is not pending', async () => {
    const series = await scope.run(ANA, () =>
      repos.series.create({ ...emptySeries(), title: 'Lupin' }),
    );
    const path = publicPath('series', series.id);
    const status = async () => (await visitor(path)).status;
    expect(await status()).toBe(200);
    const pending = (number: number) =>
      repos.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        number,
        pendingReview: true,
      });
    const second = await scope.run(ANA, async () => {
      await pending(1);
      return pending(2);
    });
    expect(await status()).toBe(404);
    await scope.run(ANA, () => repos.seasons.update(second.id, { pendingReview: false }));
    await say(LUIS, 'Hola', at('series', series.id));
    const response = await visitor(path);
    expect(await response.json()).toEqual({
      comments: [
        {
          author: { name: 'Luis', handle: null, avatar: null },
          html: '<p>Hola</p>',
          day: '2026-12-21',
          edited: false,
        },
      ],
      reactions: {},
    });
    const follow = (group: string | null) =>
      db.run(
        'UPDATE series_entry SET tmdb_episode_group = ? WHERE user_id = 2 AND series_id = ?',
        group,
        series.id,
      );
    await follow('arcs');
    expect(await status()).toBe(200);
    await db.run(
      "INSERT INTO season (series_id, number, episode_group) VALUES (?, 1, 'arcs')",
      series.id,
    );
    expect(await status()).toBe(200);
    await db.run(
      "INSERT INTO season_entry (user_id, season_id, pending_review) SELECT 2, id, 1 FROM season WHERE series_id = ? AND episode_group = 'arcs'",
      series.id,
    );
    expect(await status()).toBe(404);
    await follow(null);
    expect(await status()).toBe(200);
  });

  it('shows the new name of who wrote a comment, in the app and to visitors', async () => {
    await say(LUIS, 'Antes del cambio');
    const etag = (await visitor(publicPath())).headers.get('etag')!;
    const renamed = await request(LUIS, 'PATCH', '/api/account', { name: ' Luisa ' });
    expect(renamed.status).toBe(200);
    expect(await renamed.json()).toMatchObject({ id: LUIS, name: 'Luisa' });
    expect((await entryFor(OWNER)).comments).toMatchObject([
      { body: 'Antes del cambio', author: { name: 'Luisa' } },
    ]);
    const changed = await visitor(publicPath(), { 'if-none-match': etag });
    expect(changed.status).toBe(200);
    expect((await changed.json()).comments).toMatchObject([{ author: { name: 'Luisa' } }]);
    await request(ANA, 'PATCH', '/api/account', { name: 'Ana María' });
    expect((await entryFor(OWNER)).person.name).toBe('Ana María');
    expect(await versions.current(LUIS)).toBe(1);
  });

  it('does not bump the content version of anyone', async () => {
    const { id } = await say(OWNER, 'Hola');
    await request(OWNER, 'PATCH', `/api/community/comments/${id}`, { body: 'x' });
    await react(OWNER, 'heart');
    await request(OWNER, 'DELETE', `${movie()}/reaction`);
    await request(OWNER, 'DELETE', `/api/community/comments/${id}`);
    for (const user of [OWNER, ANA]) expect(await versions.current(user)).toBe(0);
  });

  it('deletes the comments and reactions of an entry with it, and nobody else’s', async () => {
    const { seriesId, seasonId } = await scope.run(ANA, async () => {
      const series = await repos.series.create({ ...emptySeries(), title: 'Lupin' });
      const season = await repos.seasons.create({ ...emptySeason(), seriesId: series.id });
      return { seriesId: series.id, seasonId: season.id };
    });
    const paths = [movie(), at('series', seriesId), at('seasons', seasonId)];
    for (const path of paths) {
      await say(OWNER, 'Hola', path);
      await react(LUIS, 'heart', path);
    }
    await db.run(
      `INSERT INTO comment (owner_id, collection, item_id, author_id, body, created_at)
       VALUES (1, 'movie', ?, 2, 'De otro', 'now')`,
      movieId,
    );
    await scope.run(ANA, () => repos.movies.delete(movieId));
    expect(await db.query('SELECT collection FROM reaction ORDER BY collection')).toEqual([
      { collection: 'season' },
      { collection: 'series' },
    ]);
    await scope.run(ANA, () => repos.series.delete(seriesId));
    expect(await db.query('SELECT owner_id, body FROM comment')).toEqual([
      { owner_id: 1, body: 'De otro' },
    ]);
    expect(await db.query('SELECT * FROM reaction')).toEqual([]);
  });

  it('exports what a user wrote and left, and erases it with what they received', async () => {
    const ownerMovie = await scope.run(
      OWNER,
      async () => (await repos.movies.create({ ...emptyMovie(), title: 'Alien' })).id,
    );
    const elsewhere = `/api/community/users/owner/movies/${ownerMovie}`;
    await say(ANA, 'Escrito', elsewhere);
    await react(ANA, 'clap', elsewhere);
    await say(LUIS, 'De Luis', elsewhere);
    await react(LUIS, 'sad', elsewhere);
    await say(OWNER, 'Recibido');
    await react(OWNER, 'heart');

    const images = new ImageStore(
      repos.images,
      new DiskImageBlobStore(mkdtempSync(join(tmpdir(), 'metrack-comments-'))),
      fetch,
      now,
      { encoder: new SharpImageEncoder(), urlGuard: testUrlGuard },
    );
    const data = await scope.run(ANA, () =>
      new AccountExporter({ ...repos, images }, now).data(ANA),
    );
    const entry = { ownerId: OWNER, collection: 'movie', itemId: ownerMovie };
    expect(data.comments).toEqual([
      {
        ...entry,
        id: expect.any(Number),
        body: 'Escrito',
        createdAt: NOW.toISOString(),
        editedAt: null,
      },
    ]);
    expect(data.reactions).toEqual([{ ...entry, emoji: 'clap', createdAt: NOW.toISOString() }]);

    const deletion = new AccountDeletionService(
      repos.accounts,
      repos.users,
      null,
      null,
      logger,
      now,
    );
    await deletion.request(ANA);
    expect(await entryFor(LUIS, elsewhere)).toMatchObject({
      comments: [{ body: 'De Luis' }],
      reactions: { sad: 1 },
    });
    expect((await entryFor(ANA, elsewhere)).comments).toHaveLength(2);
    await db.run("UPDATE user SET deletion_requested_at = '2026-12-01T10:00:00Z' WHERE id = 2");
    expect(await deletion.eraseDue()).toEqual([ANA]);
    expect(await db.query('SELECT author_id, owner_id FROM comment')).toEqual([
      { author_id: LUIS, owner_id: OWNER },
    ]);
    expect(await db.query('SELECT author_id, owner_id FROM reaction')).toEqual([
      { author_id: LUIS, owner_id: OWNER },
    ]);
  });
});
