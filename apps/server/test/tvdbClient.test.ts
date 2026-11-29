import { describe, expect, it } from 'vitest';
import { TvdbClient } from '../src/providers/tvdb/TvdbClient.js';
import { tvdbLanguage } from '../src/providers/tvdb/tvdbLanguage.js';
import { tvdbFetch } from './support/tvdbFetch.js';

const TYPES = [
  { id: 2, name: 'Poster', recordType: 'series' },
  { id: 3, name: 'Background', recordType: 'series' },
  { id: 7, name: 'Poster', recordType: 'season' },
  { id: 14, name: 'Poster', recordType: 'movie' },
];

describe('TvdbClient', () => {
  it('logs in once with the key and PIN and reuses the token', async () => {
    const fake = tvdbFetch({ '/artwork/types': TYPES, '/series/1/artworks': { artworks: [] } });
    const client = new TvdbClient(fake.fetch, { apiKey: 'key', pin: '1234' });
    await client.artworkTypeId('series', 'Poster');
    await client.seriesArtworks(1, 2);
    expect(fake.logins).toBe(1);
    expect(fake.calls.filter((c) => c.path !== '/login').map((c) => c.authorization)).toEqual([
      'Bearer token-1',
      'Bearer token-1',
    ]);
    expect(fake.calls[0]).toMatchObject({ method: 'POST', path: '/login' });
  });

  it('sends no PIN when there is none', async () => {
    const bodies: string[] = [];
    const fake = tvdbFetch({ '/artwork/types': TYPES });
    const client = new TvdbClient(
      ((input: string | URL | Request, init?: RequestInit) => {
        if (String(input).endsWith('/login')) bodies.push(String(init?.body));
        return fake.fetch(input, init);
      }) as typeof fetch,
      { apiKey: 'key' },
    );
    await client.artworkTypeId('series', 'Poster');
    expect(bodies).toEqual(['{"apikey":"key"}']);
  });

  it('logs in again once on a 401 and retries', async () => {
    const fake = tvdbFetch({
      '/series/1/artworks': { artworks: [{ id: 1, image: 'x', type: 2 }] },
    });
    const client = new TvdbClient(fake.fetch, { apiKey: 'key' });
    await client.seriesArtworks(1, 2);
    fake.expire('/series/1/artworks');
    expect(await client.seriesArtworks(1, 2)).toHaveLength(1);
    expect(fake.logins).toBe(2);
    expect(fake.calls.at(-1)?.authorization).toBe('Bearer token-2');
  });

  it('gives up after a second 401', async () => {
    const fake = tvdbFetch({});
    fake.fail('/series/1/artworks', 401);
    const client = new TvdbClient(fake.fetch, { apiKey: 'key' });
    await expect(client.seriesArtworks(1, 2)).rejects.toMatchObject({ status: 401 });
    expect(fake.logins).toBe(2);
  });

  it('fails when the login is refused', async () => {
    const fake = tvdbFetch({});
    fake.fail('/login', 401);
    const client = new TvdbClient(fake.fetch, { apiKey: 'bad' });
    await expect(client.artworkTypeId('series', 'Poster')).rejects.toThrow(/authentication/);
  });

  it('matches artwork types by record type and name, fetching them once', async () => {
    const fake = tvdbFetch({ '/artwork/types': TYPES });
    const client = new TvdbClient(fake.fetch, { apiKey: 'key' });
    expect(await client.artworkTypeId('series', 'Background')).toBe(3);
    expect(await client.artworkTypeId('season', 'Poster')).toBe(7);
    expect(await client.artworkTypeId('movie', 'Poster')).toBe(14);
    expect(await client.artworkTypeId('movie', 'Background')).toBeNull();
    expect(fake.calls.filter((c) => c.path === '/artwork/types')).toHaveLength(1);
  });

  it('finds the series and the movie of a TMDB id', async () => {
    const fake = tvdbFetch({
      '/search/remoteid/5': [{ movie: { id: '9' } }, { series: { id: 8 } }, { people: {} }],
    });
    const client = new TvdbClient(fake.fetch, { apiKey: 'key' });
    expect(await client.findByTmdbId(5)).toEqual({ series: 8, movie: 9 });
  });
});

describe('TvdbClient movie artworks', () => {
  it('asks for the full movie record, since the short one carries no artworks', async () => {
    const fake = tvdbFetch({
      '/movies/169/extended': { artworks: [{ id: 1, image: 'x', type: 14 }] },
    });
    const client = new TvdbClient(fake.fetch, { apiKey: 'key' });
    expect(await client.movieArtworks(169)).toHaveLength(1);
    expect(fake.calls.find((c) => c.path === '/movies/169/extended')?.query).toBe('');
  });
});

describe('TvdbClient not found', () => {
  it('treats a 404 from the remote id search as no match', async () => {
    const client = new TvdbClient(tvdbFetch({}).fetch, { apiKey: 'key' });
    expect(await client.findByTmdbId(1)).toEqual({ series: null, movie: null });
  });
});

describe('tvdbLanguage', () => {
  it('maps ISO 639-3 codes to ISO 639-1 and drops unknown ones', () => {
    expect(
      ['eng', 'spa', 'jpn', 'fra', 'deu', 'ita', 'por', 'kor', 'zho'].map(tvdbLanguage),
    ).toEqual(['en', 'es', 'ja', 'fr', 'de', 'it', 'pt', 'ko', 'zh']);
    expect(tvdbLanguage('SPA')).toBe('es');
    expect(tvdbLanguage('xyz')).toBeNull();
    expect(tvdbLanguage(null)).toBeNull();
    expect(tvdbLanguage('')).toBeNull();
  });
});
