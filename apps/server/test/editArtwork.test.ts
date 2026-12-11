import { beforeEach, describe, expect, it } from 'vitest';
import { insertSeason } from './support/insertSeason.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { pathFetch } from './support/pathFetch.js';
import { png, solidImage } from './support/sampleImages.js';
import { signedInAs } from './support/signedInAs.js';
import { emptyBook, emptyMovie } from '../src/media/emptyEntities.js';

const TMDB = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/original';
const W780 = 'https://image.tmdb.org/t/p/w780';
const W1280 = 'https://image.tmdb.org/t/p/w1280';
const OL = 'https://covers.openlibrary.org/b/id';
const GRID = 'https://cdn2.steamgriddb.com/grid/a.png';

let api: TestApi;

beforeEach(async () => {
  api = await createTestApi(
    pathFetch({
      [`${TMDB}/movie/603/images`]: {
        posters: [
          { file_path: '/a.jpg', width: 1000, height: 1500, vote_average: 5.2, iso_639_1: 'en' },
        ],
        backdrops: [
          { file_path: '/b.jpg', width: 1920, height: 1080, vote_average: 4, iso_639_1: null },
        ],
      },
      [`${TMDB}/tv/1/season/2/images`]: {
        posters: [{ file_path: '/s2.jpg', width: 500, height: 750 }],
      },
      [`${TMDB}/tv/1/season/1/images`]: {
        posters: [{ file_path: '/s1.jpg', width: 500, height: 750 }],
      },
      [`${TMDB}/tv/1/images`]: {
        posters: [{ file_path: '/series.jpg', width: 1000, height: 1500 }],
      },
      [`${TMDB}/tv/episode_group/g1`]: {
        id: 'g1',
        name: 'Seasons',
        type: 6,
        groups: [
          {
            id: 'a',
            name: 'Season 1',
            order: 1,
            episodes: [{ season_number: 1, episode_number: 1 }],
          },
          {
            id: 'b',
            name: 'Season 2',
            order: 2,
            episodes: [{ season_number: 1, episode_number: 29 }],
          },
        ],
      },
      'https://www.steamgriddb.com/api/v2/grids/game/77': {
        data: [
          {
            url: GRID,
            thumb: 'https://cdn2.steamgriddb.com/thumb/a.png',
            width: 600,
            height: 900,
            score: 3,
          },
        ],
      },
      'https://www.steamgriddb.com/api/v2/search/autocomplete/Sorrow': {
        data: [{ id: 5, name: 'Sorrowful' }],
      },
      [`${W780}/a.jpg`]: png(1000, 1500, 1),
      [`${W1280}/b.jpg`]: png(1920, 1080, 2),
      [`${W780}/s2.jpg`]: png(500, 750, 3),
      'https://openlibrary.org/works/OL1W.json': { covers: [7] },
      'https://openlibrary.org/works/OL1W/editions.json': {
        entries: [{ covers: [8], languages: [{ key: '/languages/spa' }] }],
      },
      [`${OL}/8-L.jpg`]: await solidImage(300, 450),
      [GRID]: await solidImage(600, 900),
    }).fetch,
  );
});

const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, payload?: object) =>
  api.app.inject({ method, url, payload });

async function movie(): Promise<number> {
  return (
    await api.app.inject({
      method: 'POST',
      url: '/api/movies',
      payload: { title: 'Matrix', tmdbId: 603 },
    })
  ).json().id;
}

describe('image candidates', () => {
  it('lists TMDB posters for covers and backdrops for banners', async () => {
    const id = await movie();
    const covers = (await call('GET', `/api/movies/${id}/images/cover`)).json();
    expect(covers.failures).toEqual([]);
    expect(covers.candidates).toEqual([
      {
        provider: 'tmdb',
        url: `${IMG}/a.jpg`,
        thumbUrl: 'https://image.tmdb.org/t/p/w342/a.jpg',
        width: 1000,
        height: 1500,
        score: 5.2,
        language: 'en',
      },
    ]);
    const banners = (await call('GET', `/api/movies/${id}/images/banner`)).json();
    expect(banners.candidates[0]).toMatchObject({ url: `${IMG}/b.jpg`, language: null });
  });

  it('lists season posters from the series TMDB id and the TMDB season number', async () => {
    const series = (
      await api.app.inject({
        method: 'POST',
        url: '/api/series',
        payload: { title: 'Lupin', tmdbId: 1 },
      })
    ).json();
    const season = await insertSeason(api, series.id, { number: 4, tmdbSeasonNumber: 2 });
    const covers = (await call('GET', `/api/seasons/${season.id}/images/cover`)).json();
    expect(covers.candidates.map((c: { url: string }) => c.url)).toEqual([
      `${IMG}/s2.jpg`,
      `${IMG}/series.jpg`,
    ]);
    expect(
      (await call('GET', `/api/seasons/${season.id}/images/banner`)).json().candidates,
    ).toEqual([]);
  });

  it('asks for the posters of the TMDB season where an episode group season falls', async () => {
    const series = (
      await api.app.inject({
        method: 'POST',
        url: '/api/series',
        payload: { title: 'Frieren', tmdbId: 1 },
      })
    ).json();
    await api.series.updateCatalog(series.id, { tmdbEpisodeGroup: 'g1' });
    const season = await insertSeason(api, series.id, {
      number: 2,
      tmdbSeasonNumber: 2,
      episodeGroup: 'g1',
    });
    const covers = (await call('GET', `/api/seasons/${season.id}/images/cover`)).json();
    expect(covers.candidates.map((c: { url: string }) => c.url)).toEqual([
      `${IMG}/s1.jpg`,
      `${IMG}/series.jpg`,
    ]);
  });

  it('still offers the series posters when TMDB has no such season', async () => {
    const series = (
      await api.app.inject({
        method: 'POST',
        url: '/api/series',
        payload: { title: 'Lupin', tmdbId: 1 },
      })
    ).json();
    const season = await insertSeason(api, series.id, { number: 9 });
    const covers = (await call('GET', `/api/seasons/${season.id}/images/cover`)).json();
    expect(covers.candidates.map((c: { url: string }) => c.url)).toEqual([`${IMG}/series.jpg`]);
  });

  it('lists SteamGridDB images for games and nothing for a game without its id', async () => {
    const game = (
      await api.app.inject({
        method: 'POST',
        url: '/api/games',
        payload: { title: 'Hades', steamGridDbId: 77 },
      })
    ).json();
    const covers = (await call('GET', `/api/games/${game.id}/images/cover`)).json();
    expect(covers.candidates[0]).toMatchObject({ provider: 'steamgriddb', url: GRID, score: 3 });
    const bare = (
      await api.app.inject({ method: 'POST', url: '/api/games', payload: { title: 'Other' } })
    ).json();
    expect((await call('GET', `/api/games/${bare.id}/images/cover`)).json().candidates).toEqual([]);
  });

  it('offers a DLC the images of its base game after its own, marked as such', async () => {
    const base = (
      await call('POST', '/api/games', { title: 'Silksong', steamGridDbId: 77 })
    ).json();
    const dlc = (await call('POST', '/api/games', { title: 'Sorrow', parentId: base.id })).json();
    const covers = (await call('GET', `/api/games/${dlc.id}/images/cover`)).json();
    expect(covers.failures).toEqual([]);
    expect(covers.candidates).toEqual([
      expect.objectContaining({ provider: 'steamgriddb', url: GRID, baseGame: true }),
    ]);
    const chosen = await call('PUT', `/api/games/${dlc.id}/images/cover`, { url: GRID });
    expect(chosen.statusCode).toBe(200);
    expect((await call('GET', `/api/games/${base.id}/images/cover`)).json().candidates).toEqual([
      expect.not.objectContaining({ baseGame: true }),
    ]);
  });

  it('lists Open Library covers for books, edition language first', async () => {
    const book = (
      await api.app.inject({
        method: 'POST',
        url: '/api/books',
        payload: { title: 'Akira', openLibraryId: 'OL1W' },
      })
    ).json();
    const covers = (await call('GET', `/api/books/${book.id}/images/cover`)).json();
    expect(covers.failures).toEqual([]);
    expect(covers.candidates.map((c: { url: string }) => c.url)).toEqual([
      `${OL}/8-L.jpg?default=false`,
      `${OL}/7-L.jpg?default=false`,
    ]);
    expect(covers.candidates[0]).toMatchObject({ provider: 'openlibrary', language: 'es' });
  });

  it('keeps the other providers when one fails', async () => {
    const game = (
      await api.app.inject({
        method: 'POST',
        url: '/api/games',
        payload: { title: 'Hades', steamGridDbId: 404 },
      })
    ).json();
    const result = (await call('GET', `/api/games/${game.id}/images/cover`)).json();
    expect(result.candidates).toEqual([]);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0].provider).toBe('steamgriddb');
  });

  it('rejects books asking for a banner', async () => {
    const book = (
      await api.app.inject({ method: 'POST', url: '/api/books', payload: { title: 'Dune' } })
    ).json();
    const response = await call('GET', `/api/books/${book.id}/images/banner`);
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('unsupported_image_kind');
    expect((await call('GET', '/api/movies/99/images/cover')).statusCode).toBe(404);
  });
});

describe('choosing and removing images', () => {
  it('links a TMDB image, archives the original and protects it from refreshes', async () => {
    const id = await movie();
    const response = await call('PUT', `/api/movies/${id}/images/cover`, { url: `${IMG}/a.jpg` });
    expect(response.statusCode).toBe(200);
    const detail = response.json();
    expect(detail.cover).toBe(`${IMG}/a.jpg`);
    expect(detail.editedFields).toContain('cover');
    const [archived] = await api.store.list();
    expect(archived?.sourceUrl).toBe(`${IMG}/a.jpg`);
    const served = await call('GET', archived?.ref ?? '');
    expect(served.rawPayload.equals(png(1000, 1500, 1))).toBe(true);
  });

  it('copies a SteamGridDB image as WebP that belongs to nobody', async () => {
    const game = (
      await api.app.inject({
        method: 'POST',
        url: '/api/games',
        payload: { title: 'Hades', steamGridDbId: 77 },
      })
    ).json();
    const detail = (await call('PUT', `/api/games/${game.id}/images/cover`, { url: GRID })).json();
    expect(detail.cover).toMatch(/^\/api\/images\/[0-9a-f]{64}$/);
    const [copy] = await api.store.list();
    expect(copy).toMatchObject({ mimeType: 'image/webp', sourceUrl: GRID });
    expect(await api.store.usage(1)).toMatchObject({ usedBytes: 0 });
  });

  it('refuses addresses that are not web images or point into the home network', async () => {
    const id = await movie();
    for (const url of ['not a url', 'ftp://files.test/a.jpg', 'https://nas.internal/a.jpg']) {
      const response = await call('PUT', `/api/movies/${id}/images/cover`, { url });
      expect(response.statusCode).toBe(400);
      expect(response.json().code).toBe('url_not_allowed');
    }
    expect(await api.store.list()).toEqual([]);
  });

  it('refuses a normal user anything but a candidate of the right provider', async () => {
    api = await createTestApi(pathFetch({}).fetch, {
      authenticator: signedInAs({ id: 1, name: 'Normal', email: null, role: 'normal' }),
    });
    const { id } = await api.movies.create({ ...emptyMovie(), title: 'Matrix', tmdbId: 603 });
    for (const url of [
      'http://image.tmdb.org/t/p/original/a.jpg',
      'https://evil.test/a.jpg',
      GRID,
      '/api/images/' + '0'.repeat(64),
    ]) {
      const response = await call('PUT', `/api/movies/${id}/images/cover`, { url });
      expect(response.statusCode).toBe(403);
      expect(response.json().code).toBe('trusted_only');
    }
    expect(await api.store.list()).toEqual([]);
  });

  it('lets a normal user choose an Open Library cover for a book', async () => {
    api = await createTestApi(pathFetch({ [`${OL}/8-L.jpg`]: await solidImage(300, 450) }).fetch, {
      authenticator: signedInAs({ id: 1, name: 'Normal', email: null, role: 'normal' }),
    });
    const { id } = await api.books.create({
      ...emptyBook(),
      title: 'Akira',
      openLibraryId: 'OL1W',
    });
    const response = await call('PUT', `/api/books/${id}/images/cover`, {
      url: `${OL}/8-L.jpg?default=false`,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().cover).toMatch(/^\/api\/images\/[0-9a-f]{64}$/);
  });

  it('reports a failed download as 502 and leaves the entity alone', async () => {
    const id = await movie();
    const response = await call('PUT', `/api/movies/${id}/images/cover`, {
      url: `${IMG}/missing.jpg`,
    });
    expect(response.statusCode).toBe(502);
    expect((await api.movies.get(id))?.cover).toBeNull();
  });

  it('removes an image from the entity and leaves its file in the store', async () => {
    const id = await movie();
    await call('PUT', `/api/movies/${id}/images/cover`, { url: `${IMG}/a.jpg` });
    const response = await call('DELETE', `/api/movies/${id}/images/cover`);
    expect(response.json()).toMatchObject({ cover: null });
    expect(await api.store.list()).toHaveLength(1);
  });

  it('keeps the file for the other entity that uses it', async () => {
    const first = await movie();
    const second = (
      await api.app.inject({ method: 'POST', url: '/api/movies', payload: { title: 'Copy' } })
    ).json().id;
    await call('PUT', `/api/movies/${first}/images/cover`, { url: `${IMG}/a.jpg` });
    await call('PUT', `/api/movies/${second}/images/cover`, { url: `${IMG}/a.jpg` });
    await call('DELETE', `/api/movies/${first}/images/cover`);
    expect(await api.store.list()).toHaveLength(1);
    expect((await api.movies.get(second))?.cover).not.toBeNull();
  });
});
