import { afterEach, describe, expect, it, vi } from 'vitest';
import { HardcoverClient } from '../src/providers/hardcover/HardcoverClient.js';
import { hardcoverFetch } from './support/hardcoverFetch.js';

afterEach(() => vi.restoreAllMocks());

const EDITIONS = [{ id: 1, language: { code2: 'es' }, image: null, book: null }];

describe('HardcoverClient', () => {
  it('posts one ISBN-13 query to the GraphQL endpoint with the token and a user agent', async () => {
    const hardcover = hardcoverFetch({ body: { data: { editions: EDITIONS } } });
    const editions = await new HardcoverClient(hardcover.fetch, { apiKey: 'tok' }).editionsByIsbn(
      '978-84-6794-065-7',
    );
    expect(editions).toEqual(EDITIONS);
    expect(hardcover.calls).toHaveLength(1);
    const call = hardcover.calls[0]!;
    expect(call.url).toBe('https://api.hardcover.app/v1/graphql');
    expect(call.method).toBe('POST');
    expect(call.authorization).toBe('Bearer tok');
    expect(call.userAgent).toContain('metrack');
    expect(call.query).toContain('isbn_13: {_in: ["9788467940657"]}');
    expect(call.query).toContain('image { url width height }');
    expect(call.query.match(/\beditions\(/g)).toHaveLength(2);
  });

  it('looks an ISBN-10 up in isbn_10', async () => {
    const hardcover = hardcoverFetch({ body: { data: { editions: [] } } });
    await new HardcoverClient(hardcover.fetch, { apiKey: 'tok' }).editionsByIsbn('950644174x');
    expect(hardcover.calls[0]!.query).toContain('isbn_10: {_in: ["950644174X"]}');
  });

  it.each(['Bearer tok', 'bearer  tok', ' tok '])(
    'accepts the token written as %j',
    async (key) => {
      const hardcover = hardcoverFetch({ body: { data: { editions: [] } } });
      await new HardcoverClient(hardcover.fetch, { apiKey: key }).editionsByIsbn('9788467940657');
      expect(hardcover.calls[0]!.authorization).toBe('Bearer tok');
    },
  );

  it('does not call the API for text that is not an ISBN', async () => {
    const hardcover = hardcoverFetch();
    const client = new HardcoverClient(hardcover.fetch, { apiKey: 'tok' });
    expect(await client.editionsByIsbn('1" }) { x')).toEqual([]);
    expect(hardcover.calls).toHaveLength(0);
  });

  it.each([401, 429, 500])('answers nothing and logs when Hardcover answers %i', async (status) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const hardcover = hardcoverFetch({ status, body: { error: 'x' } });
    expect(
      await new HardcoverClient(hardcover.fetch, { apiKey: 'tok' }).editionsByIsbn('9788467940657'),
    ).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(String(status)));
  });

  it('answers nothing and logs when the network fails or GraphQL reports errors', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const offline = hardcoverFetch({ networkError: true });
    expect(
      await new HardcoverClient(offline.fetch, { apiKey: 't' }).editionsByIsbn('9788467940657'),
    ).toEqual([]);
    const failing = hardcoverFetch({ body: { errors: [{ message: 'bad' }] } });
    expect(
      await new HardcoverClient(failing.fetch, { apiKey: 't' }).editionsByIsbn('9788467940657'),
    ).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
