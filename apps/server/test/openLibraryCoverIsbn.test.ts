import { describe, expect, it } from 'vitest';
import type { FetchFn } from '../src/http/FetchFn.js';
import { OpenLibraryClient } from '../src/providers/openlibrary/OpenLibraryClient.js';

function answering(response: () => Response | Promise<Response>) {
  const requests: { url: string; init: RequestInit | undefined }[] = [];
  const fetchFn = ((input: string | URL, init?: RequestInit) => {
    requests.push({ url: input.toString(), init });
    return Promise.resolve(response());
  }) as FetchFn;
  return { client: new OpenLibraryClient(fetchFn, 'es'), requests };
}

const redirect =
  (location: string | null, status = 302) =>
  () =>
    new Response(null, { status, headers: location === null ? {} : { Location: location } });

describe('OpenLibraryClient.coverIdForIsbn', () => {
  it('reads the cover id from the redirect without following it', async () => {
    const { client, requests } = answering(
      redirect('https://covers.openlibrary.org/b/id/14133232.json'),
    );
    expect(await client.coverIdForIsbn('978-84-9174-766 6')).toBe(14133232);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe('https://covers.openlibrary.org/b/isbn/9788491747666.json');
    expect(requests[0]?.init?.redirect).toBe('manual');
    expect(requests[0]?.init?.headers).toMatchObject({ 'User-Agent': expect.any(String) });
  });

  it('accepts a relative Location', async () => {
    const { client } = answering(redirect('/b/id/7.json'));
    expect(await client.coverIdForIsbn('843760494X')).toBe(7);
  });

  it('answers null when the book has no cover', async () => {
    const { client } = answering(() => new Response('{}', { status: 404 }));
    expect(await client.coverIdForIsbn('9788467957440')).toBeNull();
  });

  it('answers null for other statuses', async () => {
    expect(
      await answering(() => new Response('{}', { status: 200 })).client.coverIdForIsbn(
        '9788491747666',
      ),
    ).toBeNull();
    expect(
      await answering(() => new Response('x', { status: 503 })).client.coverIdForIsbn(
        '9788491747666',
      ),
    ).toBeNull();
  });

  it('answers null for a missing or unparseable Location', async () => {
    for (const location of [
      null,
      'https://covers.openlibrary.org/b/olid/OL1M.json',
      'https://covers.openlibrary.org/b/id/0.json',
      'https://evil.test/b/id/5.json',
    ]) {
      const { client } = answering(redirect(location));
      expect(await client.coverIdForIsbn('9788491747666')).toBeNull();
    }
  });

  it('answers null when the request fails', async () => {
    const { client } = answering(() => Promise.reject(new Error('offline')));
    expect(await client.coverIdForIsbn('9788491747666')).toBeNull();
  });

  it('skips values that are not ISBNs without asking', async () => {
    const { client, requests } = answering(redirect('/b/id/7.json'));
    expect(await client.coverIdForIsbn('not an isbn')).toBeNull();
    expect(await client.coverIdForIsbn('')).toBeNull();
    expect(requests).toHaveLength(0);
  });
});
