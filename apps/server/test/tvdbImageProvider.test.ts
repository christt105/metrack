import { describe, expect, it } from 'vitest';
import { TvdbImageProvider } from '../src/artwork/TvdbImageProvider.js';
import { emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { TvdbClient } from '../src/providers/tvdb/TvdbClient.js';
import { tvdbFetch } from './support/tvdbFetch.js';

const IMG = 'https://artworks.thetvdb.com/banners';

const TYPES = [
  { id: 2, name: 'Poster', recordType: 'series' },
  { id: 3, name: 'Background', recordType: 'series' },
  { id: 7, name: 'Poster', recordType: 'season' },
  { id: 14, name: 'Poster', recordType: 'movie' },
  { id: 15, name: 'Background', recordType: 'movie' },
];

function art(id: number, type: number, score: number, language: string | null = 'eng') {
  return {
    id,
    type,
    score,
    language,
    image: `${IMG}/${id}.jpg`,
    thumbnail: `${IMG}/${id}_t.jpg`,
    width: 680,
    height: 1000,
  };
}

const ROUTES = {
  '/artwork/types': TYPES,
  '/search/remoteid/1396': [{ series: { id: 81189 } }],
  '/search/remoteid/603': [{ movie: { id: 169 } }],
  '/series/81189/artworks': { artworks: [art(1, 2, 10, 'spa'), art(2, 2, 50, null), art(3, 3, 5)] },
  '/series/81189/extended': {
    seasons: [
      { id: 500, number: 2, type: { type: 'dvd' } },
      { id: 501, number: 2, type: { type: 'official' } },
      { id: 502, number: 1, type: { type: 'official' } },
    ],
  },
  '/seasons/501/extended': { artwork: [art(20, 7, 1), art(21, 2, 99), art(22, 7, 9, 'jpn')] },
  '/seasons/502/extended': { artwork: [] },
  '/movies/169/extended': { artworks: [art(30, 14, 3), art(31, 15, 8), art(32, 14, 4)] },
};

function setup(routes: Record<string, unknown> = ROUTES) {
  const fake = tvdbFetch(routes);
  return { fake, provider: new TvdbImageProvider(new TvdbClient(fake.fetch, { apiKey: 'k' })) };
}

const series = { id: 1, ...emptySeries(), tmdbId: 1396 };
const movie = { id: 1, ...emptyMovie(), tmdbId: 603 };
const season = { id: 4, ...emptySeason(), seriesId: 1, number: 2 };

describe('TvdbImageProvider', () => {
  it('supports movies, series and seasons', () => {
    const { provider } = setup();
    expect(provider.name).toBe('tvdb');
    for (const type of ['movie', 'series', 'season'] as const) {
      expect(provider.supports(type)).toBe(true);
    }
    expect(provider.supports('videogame')).toBe(false);
    expect(provider.supports('book')).toBe(false);
  });

  it('owns only https artworks.thetvdb.com', () => {
    const { provider } = setup();
    expect(provider.owns(`${IMG}/1.jpg`)).toBe(true);
    expect(provider.owns('http://artworks.thetvdb.com/a.jpg')).toBe(false);
    expect(provider.owns('https://evil.example/artworks.thetvdb.com')).toBe(false);
    expect(provider.owns('https://thetvdb.com/a.jpg')).toBe(false);
    expect(provider.owns('not a url')).toBe(false);
  });

  it('offers series posters by score with mapped language and no score', async () => {
    const { provider, fake } = setup();
    const result = await provider.candidates({ type: 'series', entity: series }, 'cover');
    expect(result.map((c) => c.url)).toEqual([`${IMG}/2.jpg`, `${IMG}/1.jpg`]);
    expect(result[1]).toEqual({
      provider: 'tvdb',
      url: `${IMG}/1.jpg`,
      thumbUrl: `${IMG}/1_t.jpg`,
      width: 680,
      height: 1000,
      score: null,
      language: 'es',
    });
    expect(result[0]?.language).toBeNull();
    expect(
      fake.calls.some((c) => c.path === '/series/81189/artworks' && c.query === '?type=2'),
    ).toBe(true);
  });

  it('offers series backgrounds as banners', async () => {
    const { provider } = setup();
    const result = await provider.candidates({ type: 'series', entity: series }, 'banner');
    expect(result.map((c) => c.url)).toEqual([`${IMG}/3.jpg`]);
  });

  it('skips the search when the series has a stored TVDB id', async () => {
    const { provider, fake } = setup();
    await provider.candidates(
      { type: 'series', entity: { ...series, tmdbId: null, tvdbId: 81189 } },
      'cover',
    );
    expect(fake.calls.some((c) => c.path.startsWith('/search'))).toBe(false);
  });

  it('offers movie posters and backgrounds from the TMDB match', async () => {
    const { provider } = setup();
    const covers = await provider.candidates({ type: 'movie', entity: movie }, 'cover');
    expect(covers.map((c) => c.url)).toEqual([`${IMG}/32.jpg`, `${IMG}/30.jpg`]);
    const banners = await provider.candidates({ type: 'movie', entity: movie }, 'banner');
    expect(banners.map((c) => c.url)).toEqual([`${IMG}/31.jpg`]);
  });

  it('offers nothing when there is no TVDB match or id', async () => {
    const { provider } = setup({
      '/artwork/types': TYPES,
      '/search/remoteid/603': [{ series: { id: 1 } }],
    });
    expect(await provider.candidates({ type: 'movie', entity: movie }, 'cover')).toEqual([]);
    expect(
      await provider.candidates({ type: 'movie', entity: { ...movie, tmdbId: null } }, 'cover'),
    ).toEqual([]);
    expect(
      await provider.candidates({ type: 'series', entity: { ...series, tmdbId: 404 } }, 'cover'),
    ).toEqual([]);
    expect(
      await provider.candidates(
        { type: 'season', entity: season, series: { ...series, tmdbId: null } },
        'cover',
      ),
    ).toEqual([]);
  });

  it('puts the official season posters before the series posters', async () => {
    const { provider } = setup();
    const result = await provider.candidates({ type: 'season', entity: season, series }, 'cover');
    expect(result.map((c) => c.url)).toEqual([
      `${IMG}/22.jpg`,
      `${IMG}/20.jpg`,
      `${IMG}/2.jpg`,
      `${IMG}/1.jpg`,
    ]);
  });

  it('uses the TMDB season number when it differs', async () => {
    const { provider } = setup();
    const result = await provider.candidates(
      { type: 'season', entity: { ...season, number: 9, tmdbSeasonNumber: 1 }, series },
      'cover',
    );
    expect(result.map((c) => c.url)).toEqual([`${IMG}/2.jpg`, `${IMG}/1.jpg`]);
  });

  it('offers only series posters for a season with an episode group', async () => {
    const { provider, fake } = setup();
    const result = await provider.candidates(
      { type: 'season', entity: { ...season, episodeGroup: 'g1' }, series },
      'cover',
    );
    expect(result.map((c) => c.url)).toEqual([`${IMG}/2.jpg`, `${IMG}/1.jpg`]);
    expect(fake.calls.some((c) => c.path.startsWith('/seasons'))).toBe(false);
  });

  it('offers no season banners', async () => {
    const { provider } = setup();
    expect(await provider.candidates({ type: 'season', entity: season, series }, 'banner')).toEqual(
      [],
    );
  });

  it('throws on a real HTTP failure', async () => {
    const { provider, fake } = setup();
    fake.fail('/series/81189/artworks', 500);
    await expect(
      provider.candidates({ type: 'series', entity: series }, 'cover'),
    ).rejects.toMatchObject({ status: 500 });
  });
});
