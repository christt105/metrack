import { beforeEach, describe, expect, it } from 'vitest';
import { emptyMovie } from '../src/media/emptyEntities.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { pathFetch, type PathFetch } from './support/pathFetch.js';

const TMDB = 'https://api.themoviedb.org/3';

let api: TestApi;
let net: PathFetch;

beforeEach(async () => {
  net = pathFetch({
    [`${TMDB}/search/multi`]: {
      results: [
        { id: 603, media_type: 'movie', title: 'Matrix', release_date: '1999-03-31' },
        { id: 1, media_type: 'tv', name: 'Lupin', first_air_date: '2021-01-08' },
        { id: 77, media_type: 'person', name: 'Keanu Reeves' },
        { id: 604, media_type: 'movie', title: 'Reloaded', release_date: '2003-05-15' },
      ],
    },
    [`${TMDB}/movie/603`]: { id: 603, title: 'Matrix', release_date: '1999-03-31' },
    [`${TMDB}/movie/604`]: { id: 604, title: 'Reloaded', release_date: '2003-05-15' },
    [`${TMDB}/tv/1`]: {
      id: 1,
      name: 'Lupin',
      seasons: [
        { season_number: 0, name: 'Specials' },
        { season_number: 1, name: 'Part 1', episode_count: 5, air_date: '2021-01-08' },
        { season_number: 2, name: 'Part 2', episode_count: 5 },
      ],
    },
  });
  api = await createTestApi(net.fetch);
});

const get = (url: string) => api.app.inject({ method: 'GET', url });
const post = (payload: object) => api.app.inject({ method: 'POST', url: '/api/titles', payload });

describe('search across movies and series', () => {
  it('asks TMDB once, keeps movies and series and flags what the library holds', async () => {
    await api.movies.create({ ...emptyMovie(), tmdbId: 603, title: 'Matrix' });
    const response = await get('/api/search?type=all&q=matrix');
    expect(response.statusCode).toBe(200);
    expect(
      response
        .json()
        .results.map((r: { type: string; externalId: string; existingId: number | null }) => [
          r.type,
          r.externalId,
          r.existingId,
        ]),
    ).toEqual([
      ['movie', '603', 1],
      ['series', '1', null],
      ['movie', '604', null],
    ]);
    expect(net.calls).toHaveLength(1);
    expect(net.calls[0]).toContain('/search/multi');
  });

  it('refuses a scope that does not exist', async () => {
    expect((await get('/api/search?type=music&q=x')).statusCode).toBe(400);
  });
});

describe('adding a title with its state', () => {
  it('adds a movie as watched on the given day', async () => {
    const response = await post({
      type: 'movie',
      externalId: '603',
      status: 'completed',
      finishedAt: '2024-12-20',
    });
    expect(response.statusCode).toBe(201);
    expect((await get('/api/movies/1')).json()).toMatchObject({
      status: 'completed',
      finishedAt: '2024-12-20',
    });
  });

  it('finishes today when an older client sends no finish date', async () => {
    await post({ type: 'movie', externalId: '603', status: 'completed' });
    expect((await get('/api/movies/1')).json().finishedAt).toBe('2026-03-05');
  });

  it('leaves a completed movie or season undated when the finish date is null', async () => {
    await post({ type: 'movie', externalId: '603', status: 'completed', finishedAt: null });
    await post({ type: 'series', externalId: '1', status: 'completed', finishedAt: null });
    expect((await get('/api/movies/1')).json()).toMatchObject({
      status: 'completed',
      finishedAt: null,
    });
    expect((await get('/api/series/1')).json().seasons[0]).toMatchObject({
      status: 'completed',
      finishedAt: null,
    });
  });

  it('adds a movie as being watched from the given day', async () => {
    await post({
      type: 'movie',
      externalId: '603',
      status: 'in_progress',
      startedAt: '2024-12-21',
    });
    expect((await get('/api/movies/1')).json()).toMatchObject({
      status: 'in_progress',
      startedAt: '2024-12-21',
      finishedAt: null,
    });
  });

  it('leaves the title planned when asked for planned or for no state', async () => {
    await post({ type: 'movie', externalId: '603', status: 'planned' });
    await post({ type: 'movie', externalId: '604' });
    expect((await get('/api/movies/1')).json().status).toBe('planned');
    expect((await get('/api/movies/2')).json().status).toBe('planned');
  });

  it('puts the state of a series on its first season', async () => {
    await post({ type: 'series', externalId: '1', status: 'in_progress', startedAt: '2024-12-21' });
    const { seasons } = (await get('/api/series/1')).json();
    expect(seasons[0]).toMatchObject({ number: 1, status: 'in_progress', startedAt: '2024-12-21' });
    expect(seasons[1]).toMatchObject({ number: 2, status: 'planned', startedAt: null });
  });

  it('refuses bad dates and unusable statuses before adding anything', async () => {
    const bad = [
      { status: 'completed', finishedAt: '2024-02-31' },
      { status: 'completed', startedAt: '2024-12-21', finishedAt: '2024-12-20' },
      { status: 'paused' },
      { status: 'completed', finishedAt: 'today' },
    ];
    for (const extra of bad) {
      const response = await post({ type: 'movie', externalId: '603', ...extra });
      expect(response.statusCode).toBe(400);
    }
    expect((await get('/api/movies/1')).statusCode).toBe(404);
  });

  it('still answers already_added with the existing id', async () => {
    await post({ type: 'movie', externalId: '603' });
    const again = await post({ type: 'movie', externalId: '603', status: 'completed' });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: 'already_added', details: { existingId: 1 } });
  });
});
