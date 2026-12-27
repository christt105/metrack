import { beforeEach, describe, expect, it } from 'vitest';
import type { User } from '@metrack/domain';
import type { Authenticator } from '../src/auth/Authenticator.js';
import { emptyMovie } from '../src/media/emptyEntities.js';
import { SqliteBookRepository } from '../src/storage/sqlite/SqliteBookRepository.js';
import { SqliteMovieRepository } from '../src/storage/sqlite/SqliteMovieRepository.js';
import { SqliteSeasonEpisodesRepository } from '../src/storage/sqlite/SqliteSeasonEpisodesRepository.js';
import { SqliteSeasonRepository } from '../src/storage/sqlite/SqliteSeasonRepository.js';
import { SqliteSeriesRepository } from '../src/storage/sqlite/SqliteSeriesRepository.js';
import { SqliteVideogameRepository } from '../src/storage/sqlite/SqliteVideogameRepository.js';
import { SqliteEpisodeWatchRepository } from '../src/storage/sqlite/SqliteEpisodeWatchRepository.js';
import { SqliteSteamLibraryRepository } from '../src/storage/sqlite/SqliteSteamLibraryRepository.js';
import { SqliteTimeEntryRepository } from '../src/storage/sqlite/SqliteTimeEntryRepository.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { WrappedService } from '../src/wrapped/WrappedService.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { pathFetch } from './support/pathFetch.js';

const OWNER: User = { id: 1, name: 'Owner', email: null, role: 'owner' };
const byHeader: Authenticator = { userFor: async () => OWNER };

let api: TestApi;
let scope: AsyncUserScope;
let today = new Date('2026-12-06T12:00:00Z');

beforeEach(async () => {
  today = new Date('2026-12-06T12:00:00Z');
  scope = new AsyncUserScope();
  api = await createTestApi(pathFetch({}).fetch, {
    scope,
    authenticator: byHeader,
    extend: ({ db, scope: userScope }) => ({
      wrapped: new WrappedService(
        {
          movies: new SqliteMovieRepository(db, userScope),
          series: new SqliteSeriesRepository(db, userScope),
          seasons: new SqliteSeasonRepository(db, userScope),
          videogames: new SqliteVideogameRepository(db, userScope),
          books: new SqliteBookRepository(db, userScope),
          seasonEpisodes: new SqliteSeasonEpisodesRepository(db),
          episodeWatches: new SqliteEpisodeWatchRepository(db, userScope),
          steamLibrary: new SqliteSteamLibraryRepository(db),
          timeEntries: new SqliteTimeEntryRepository(db, userScope),
        },
        userScope,
        null,
        () => today,
      ),
    }),
  });
});

const visitor = (url: string, headers: Record<string, string> = {}) =>
  api.app.inject({ method: 'GET', url, headers });

async function publish(enabled = true): Promise<void> {
  const response = await api.app.inject({
    method: 'PATCH',
    url: '/api/settings/public-page',
    payload: { handle: 'ana', enabled },
  });
  expect(response.statusCode).toBe(200);
}

async function addMovie(fields: Record<string, unknown>): Promise<void> {
  await scope.run(OWNER.id, () =>
    api.movies.create({ ...emptyMovie(), ...fields } as ReturnType<typeof emptyMovie>),
  );
}

const SHOWN = { title: 'Shown Film', status: 'completed', finishedAt: '2026-03-05', rating: 7 };

describe('the public yearly summary', () => {
  it('is served with and without the trailing slash, with its share tags', async () => {
    await publish();
    await addMovie(SHOWN);
    for (const url of ['/u/ana/wrapped/2026/', '/u/ana/wrapped/2026']) {
      const response = await visitor(url);
      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('text/html');
      expect(response.headers['x-robots-tag']).toContain('noindex');
      expect(response.body).toContain('og:title" content="El 2026 de @ana hasta ahora"');
      expect(response.body).toContain('Shown Film');
    }
  });

  it('answers the public 404 when the page is off or the handle is unknown', async () => {
    await addMovie(SHOWN);
    await publish();
    const missing = await visitor('/u/nobody/wrapped/2026/');
    await publish(false);
    const off = await visitor('/u/ana/wrapped/2026/');
    expect(off.statusCode).toBe(404);
    expect(missing.statusCode).toBe(404);
    expect(off.body).toBe(missing.body);
  });

  it('is 404 before November 20 of its year, for a year without dated things and for a bad year', async () => {
    await publish();
    await addMovie(SHOWN);
    expect((await visitor('/u/ana/wrapped/2027/')).statusCode).toBe(404);
    expect((await visitor('/u/ana/wrapped/2024/')).statusCode).toBe(404);
    expect((await visitor('/u/ana/wrapped/26/')).statusCode).toBe(404);
    expect((await visitor('/u/ana/wrapped/abcd/')).statusCode).toBe(404);
    today = new Date('2026-11-19T12:00:00Z');
    expect((await visitor('/u/ana/wrapped/2026/')).statusCode).toBe(404);
  });

  it('says so far up to December 31 and not from January 1', async () => {
    await publish();
    await addMovie(SHOWN);
    today = new Date('2026-12-31T23:00:00Z');
    const running = (await visitor('/u/ana/wrapped/2026/')).body;
    expect(running).toContain('<h1 class="wc-big word">El 2026 de @ana hasta ahora</h1>');
    expect(running).toContain('"title":"El 2026 de @ana hasta ahora"');
    today = new Date('2027-01-01T00:30:00Z');
    const closed = (await visitor('/u/ana/wrapped/2026/')).body;
    expect(closed).toContain('<h1 class="wc-big word">El 2026 de @ana en metrack</h1>');
    expect(closed).not.toContain('hasta ahora');
  });

  it('never shows what is pending review', async () => {
    await publish();
    await addMovie(SHOWN);
    await addMovie({
      title: 'Secret Film',
      status: 'completed',
      finishedAt: '2026-04-05',
      rating: 7,
      pendingReview: true,
    });
    const page = (await visitor('/u/ana/wrapped/2026/')).body;
    expect(page).toContain('Shown Film');
    expect(page).not.toContain('Secret Film');
  });

  it('is 404 when the only dated things are pending review', async () => {
    await publish();
    await addMovie({ ...SHOWN, pendingReview: true });
    expect((await visitor('/u/ana/wrapped/2026/')).statusCode).toBe(404);
  });

  it('is linked from the statistics page for each available year only', async () => {
    await publish();
    await addMovie(SHOWN);
    await addMovie({ title: 'Old Film', status: 'completed', finishedAt: '2025-03-05' });
    const stats = (await visitor('/u/ana/stats/')).body;
    expect(stats).toContain('href="/u/ana/wrapped/2026/"');
    expect(stats).toContain('href="/u/ana/wrapped/2025/"');
    expect(stats).not.toContain('/u/ana/wrapped/2027/');
    today = new Date('2026-06-01T12:00:00Z');
    const early = (await visitor('/u/ana/stats/')).body;
    expect(early).toContain('href="/u/ana/wrapped/2025/"');
    expect(early).not.toContain('/u/ana/wrapped/2026/');
  });
});
