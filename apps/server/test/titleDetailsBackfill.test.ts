import { beforeEach, describe, expect, it } from 'vitest';
import { TitleDetailsBackfill } from '../src/backfill/TitleDetailsBackfill.js';
import { TitleDetailsScheduler } from '../src/backfill/TitleDetailsScheduler.js';
import { emptyMovie, emptySeries } from '../src/media/emptyEntities.js';
import { TmdbClient } from '../src/providers/tmdb/TmdbClient.js';
import { SqliteTitleDetailsRepository } from '../src/storage/sqlite/SqliteTitleDetailsRepository.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { pathFetch } from './support/pathFetch.js';

let api: TestApi;
let repository: SqliteTitleDetailsRepository;
let requested: string[];
let responses: Record<string, unknown>;
const logs: string[] = [];
const logger = { info: (m: string) => logs.push(m), error: (m: string) => logs.push(m) };

beforeEach(async () => {
  api = await createTestApi(pathFetch({}).fetch);
  repository = new SqliteTitleDetailsRepository(api.db);
  requested = [];
  responses = {};
  logs.length = 0;
});

function backfill(): TitleDetailsBackfill {
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    requested.push(url.pathname);
    const body = responses[url.pathname];
    if (body === undefined) return new Response('gone', { status: 404 });
    return typeof body === 'number'
      ? new Response('failed', { status: body })
      : Response.json(body);
  }) as typeof fetch;
  return new TitleDetailsBackfill(
    repository,
    new TmdbClient(fetchFn, { apiKey: 'key', language: 'es-ES' }),
    logger,
  );
}

async function addMovie(title: string, tmdbId: number | null): Promise<number> {
  return (await api.movies.create({ ...emptyMovie(), title, tmdbId })).id;
}

async function addSeries(title: string, tmdbId: number | null): Promise<number> {
  return (await api.series.create({ ...emptySeries(), title, tmdbId })).id;
}

describe('the title details backfill', () => {
  it('stores the missing details of movies and then series, a batch at a time', async () => {
    const ids = [await addMovie('A', 1), await addMovie('B', 2)];
    const shows = [await addSeries('Frieren', 3), await addSeries('Hand made', null)];
    responses = {
      '/3/movie/1': { id: 1, runtime: 100, original_language: 'en' },
      '/3/movie/2': { id: 2, runtime: 0 },
      '/3/tv/3': { id: 3, original_language: 'ja' },
    };
    const job = backfill();
    expect(await job.runBatch(2)).toBe(2);
    expect(await api.movies.get(ids[0] as number)).toMatchObject({
      runtime: 100,
      originalLanguage: 'en',
    });
    expect(await api.movies.get(ids[1] as number)).toMatchObject({
      runtime: 0,
      originalLanguage: 'xx',
    });
    expect((await api.series.get(shows[0] as number))?.originalLanguage).toBeNull();
    expect(await job.runBatch(2)).toBe(1);
    expect(await job.runBatch(2)).toBe(0);
    expect((await api.series.get(shows[0] as number))?.originalLanguage).toBe('ja');
    expect((await api.series.get(shows[1] as number))?.originalLanguage).toBeNull();
    expect(requested).toEqual(['/3/movie/1', '/3/movie/2', '/3/tv/3']);
  });

  it('keeps a stored running time and the fields the user edited', async () => {
    const id = (await api.movies.create({ ...emptyMovie(), title: 'Old', tmdbId: 5, runtime: 90 }))
      .id;
    await api.movies.override(id, { title: 'Mine', genres: ['Anime'] });
    responses = { '/3/movie/5': { id: 5, title: 'New', runtime: 100, original_language: 'fr' } };
    expect(await backfill().runBatch()).toBe(1);
    expect(await api.movies.get(id)).toMatchObject({
      title: 'Mine',
      genres: ['Anime'],
      runtime: 90,
      originalLanguage: 'fr',
    });
  });

  it('does not ask again for a title TMDB no longer knows', async () => {
    const gone = await addMovie('Gone', 7);
    const fine = await addSeries('Fine', 8);
    responses = { '/3/tv/8': { id: 8, original_language: 'ko' } };
    const job = backfill();
    expect(await job.runBatch()).toBe(2);
    expect(await job.runBatch()).toBe(0);
    expect(await api.movies.get(gone)).toMatchObject({ runtime: 0, originalLanguage: 'xx' });
    expect((await api.series.get(fine))?.originalLanguage).toBe('ko');
    expect(requested).toEqual(['/3/movie/7', '/3/tv/8']);
  });

  it('leaves a failing title for the next batch', async () => {
    const lone = await addMovie('Hand made', null);
    const broken = await addMovie('Broken', 7);
    await addMovie('Fine', 8);
    responses = { '/3/movie/7': 500 };
    const job = backfill();
    expect(await job.runBatch()).toBe(0);
    expect(logs[0]).toContain(`movie ${broken}`);
    expect(requested).toEqual(['/3/movie/7']);
    expect((await api.movies.get(lone))?.originalLanguage).toBeNull();
    expect((await api.movies.get(broken))?.originalLanguage).toBeNull();
  });

  it('is filled in by a metadata refresh too', async () => {
    const fetchFn = pathFetch({
      'https://api.themoviedb.org/3/movie/603': {
        id: 603,
        title: 'Matrix',
        runtime: 136,
        original_language: 'en',
      },
    }).fetch;
    const other = await createTestApi(fetchFn);
    const movie = await other.movies.create({ ...emptyMovie(), title: 'Matrix', tmdbId: 603 });
    await other.cache.refresh('movie', movie.id, true);
    expect(await other.movies.get(movie.id)).toMatchObject({
      runtime: 136,
      originalLanguage: 'en',
    });
  });

  it('the scheduler runs one batch and survives a failing one', async () => {
    await addMovie('A', 1);
    responses = { '/3/movie/1': { id: 1, runtime: 50 } };
    const scheduler = new TitleDetailsScheduler(backfill(), logger);
    expect(await scheduler.tick()).toBe(1);
    expect(await scheduler.tick()).toBe(0);
    const broken = new TitleDetailsScheduler(
      { runBatch: () => Promise.reject(new Error('boom')) } as unknown as TitleDetailsBackfill,
      logger,
    );
    expect(await broken.tick()).toBe(0);
    expect(logs.at(-1)).toContain('boom');
  });
});
