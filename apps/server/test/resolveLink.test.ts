import { beforeEach, describe, expect, it } from 'vitest';
import { emptyBook, emptyMovie, emptySeries, emptyVideogame } from '../src/media/emptyEntities.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { pathFetch, type PathFetch } from './support/pathFetch.js';

const TMDB = 'https://api.themoviedb.org/3';
const IGDB = 'https://api.igdb.com/v4';
const OPEN_LIBRARY = 'https://openlibrary.org/search.json';
const TWITCH = 'https://id.twitch.tv/oauth2/token';

const game = {
  id: 72,
  name: 'Portal 2',
  first_release_date: 1303171200,
  cover: { url: '//images.igdb.com/igdb/image/upload/t_thumb/co1.jpg' },
};

const routes = {
  [`${TMDB}/movie/603`]: {
    id: 603,
    title: 'Matrix',
    release_date: '1999-03-31',
    poster_path: '/m.jpg',
  },
  [`${TMDB}/tv/1396`]: { id: 1396, name: 'Breaking Bad', first_air_date: '2008-01-20' },
  [`${TMDB}/find/tt0133093`]: {
    movie_results: [{ id: 603, title: 'Matrix', release_date: '1999-03-31' }],
    tv_results: [],
  },
  [`${TMDB}/find/tt0903747`]: {
    movie_results: [],
    tv_results: [{ id: 1396, name: 'Breaking Bad', first_air_date: '2008-01-20' }],
  },
  [`${TMDB}/find/tt0000001`]: { movie_results: [], tv_results: [] },
  [`${IGDB}/external_games`]: [{ id: 5, game }],
  [`${IGDB}/games`]: [game],
  [OPEN_LIBRARY]: {
    docs: [{ key: '/works/OL45804W', title: 'Fantastic Mr Fox', author_name: ['Roald Dahl'] }],
  },
  [TWITCH]: { access_token: 'token', expires_in: 3600 },
};

let api: TestApi;
let net: PathFetch;

beforeEach(async () => {
  net = pathFetch(routes);
  api = await createTestApi(net.fetch);
});

const resolve = (link: string, headers: Record<string, string> = {}) =>
  api.app.inject({
    method: 'GET',
    url: `/api/resolve-link?url=${encodeURIComponent(link)}`,
    headers,
  });
const providerCalls = () => net.calls.filter((url) => !url.startsWith(TWITCH));

const cases = [
  {
    name: 'a TMDB movie',
    link: 'https://www.themoviedb.org/movie/603-the-matrix?language=es-ES',
    type: 'movie',
    externalId: '603',
    title: 'Matrix',
    collection: 'movies',
    seed: () => api.movies.create({ ...emptyMovie(), tmdbId: 603, title: 'Matrix' }),
    callsWhenHeld: 0,
  },
  {
    name: 'a TMDB series',
    link: 'https://www.themoviedb.org/tv/1396',
    type: 'series',
    externalId: '1396',
    title: 'Breaking Bad',
    collection: 'series',
    seed: () => api.series.create({ ...emptySeries(), tmdbId: 1396, title: 'Breaking Bad' }),
    callsWhenHeld: 0,
  },
  {
    name: 'an IMDb movie',
    link: 'https://www.imdb.com/title/tt0133093/?ref_=ext_shr_lnk',
    type: 'movie',
    externalId: '603',
    title: 'Matrix',
    collection: 'movies',
    seed: () => api.movies.create({ ...emptyMovie(), tmdbId: 603, title: 'Matrix' }),
    callsWhenHeld: 1,
  },
  {
    name: 'an IMDb series',
    link: 'https://m.imdb.com/title/tt0903747/',
    type: 'series',
    externalId: '1396',
    title: 'Breaking Bad',
    collection: 'series',
    seed: () => api.series.create({ ...emptySeries(), tmdbId: 1396, title: 'Breaking Bad' }),
    callsWhenHeld: 1,
  },
  {
    name: 'a Steam game',
    link: 'https://store.steampowered.com/app/620/Portal_2/',
    type: 'videogame',
    externalId: '72',
    title: 'Portal 2',
    collection: 'games',
    seed: () =>
      api.videogames.create({
        ...emptyVideogame(),
        igdbId: 72,
        steamAppId: '620',
        title: 'Portal 2',
      }),
    callsWhenHeld: 0,
  },
  {
    name: 'an IGDB game',
    link: 'https://www.igdb.com/games/portal-2',
    type: 'videogame',
    externalId: '72',
    title: 'Portal 2',
    collection: 'games',
    seed: () => api.videogames.create({ ...emptyVideogame(), igdbId: 72, title: 'Portal 2' }),
    callsWhenHeld: 1,
  },
  {
    name: 'an Open Library book',
    link: 'https://openlibrary.org/works/OL45804W/Fantastic_Mr_Fox',
    type: 'book',
    externalId: 'OL45804W',
    title: 'Fantastic Mr Fox',
    collection: 'books',
    seed: () =>
      api.books.create({ ...emptyBook(), openLibraryId: 'OL45804W', title: 'Fantastic Mr Fox' }),
    callsWhenHeld: 0,
  },
];

describe.each(cases)('resolving $name', (entry) => {
  it('names the title with at most one provider request', async () => {
    const response = await resolve(entry.link);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      type: entry.type,
      externalId: entry.externalId,
      inLibrary: null,
      preview: { title: entry.title },
    });
    expect(providerCalls()).toHaveLength(1);
    expect(net.calls.some((url) => url.startsWith(entry.link))).toBe(false);
  });

  it('points at the library entry when the user has it', async () => {
    const { id } = await entry.seed();
    expect((await resolve(entry.link)).json()).toEqual({
      type: entry.type,
      externalId: entry.externalId,
      inLibrary: { collection: entry.collection, id },
      preview: null,
    });
    expect(providerCalls()).toHaveLength(entry.callsWhenHeld);
  });
});

describe('resolving other links', () => {
  it('turns a Letterboxd film into a search without asking anyone', async () => {
    const response = await resolve('https://letterboxd.com/film/the-matrix-1999/');
    expect(response.json()).toEqual({ search: { type: 'movie', q: 'the matrix', year: 1999 } });
    expect(net.calls).toHaveLength(0);
  });

  it('reads the link among other words', async () => {
    const response = await resolve('Mira https://www.themoviedb.org/movie/603 ');
    expect(response.json()).toMatchObject({ externalId: '603' });
  });

  it.each(['https://themoviedb.org.evil.com/movie/603', 'https://boxd.it/2a9q', 'The Matrix'])(
    'answers 422 to %s without asking anyone',
    async (link) => {
      const response = await resolve(link);
      expect(response.statusCode).toBe(422);
      expect(response.json().code).toBe('unrecognized_link');
      expect(net.calls).toHaveLength(0);
    },
  );

  it.each(['https://www.themoviedb.org/movie/999', 'https://www.imdb.com/title/tt0000001/'])(
    'answers 404 when the provider does not know %s',
    async (link) => {
      const response = await resolve(link);
      expect(response.statusCode).toBe(404);
      expect(response.json().code).toBe('provider_not_found');
    },
  );

  it('answers 502 when the provider fails', async () => {
    const failing = await createTestApi(async () => new Response('boom', { status: 500 }));
    for (const link of [
      'https://www.themoviedb.org/movie/603',
      'https://store.steampowered.com/app/620',
      'https://openlibrary.org/works/OL45804W',
    ]) {
      const response = await failing.app.inject({
        method: 'GET',
        url: `/api/resolve-link?url=${encodeURIComponent(link)}`,
      });
      expect(response.statusCode).toBe(502);
      expect(response.json().code).toBe('provider_error');
    }
  });

  it('does not count another user’s library as held', async () => {
    await api.movies.create({ ...emptyMovie(), tmdbId: 603, title: 'Matrix' });
    api.db.exec(
      "INSERT INTO user (id, name, created_at) VALUES (2, 'Friend', '2026-01-01'); UPDATE movie_entry SET user_id = 2",
    );
    expect((await resolve('https://www.themoviedb.org/movie/603')).json().inLibrary).toBeNull();
  });

  it('accepts a write token and refuses a read one', async () => {
    const write = await api.tokens.create(1, { name: 'w', scope: 'write', expiresInDays: null });
    const read = await api.tokens.create(1, { name: 'r', scope: 'read', expiresInDays: null });
    const link = 'https://letterboxd.com/film/the-matrix/';
    const allowed = await resolve(link, { authorization: `Bearer ${write.secret}` });
    expect(allowed.statusCode).toBe(200);
    const refused = await resolve(link, { authorization: `Bearer ${read.secret}` });
    expect(refused.statusCode).toBe(403);
    expect(refused.json().code).toBe('read_only_token');
  });
});
