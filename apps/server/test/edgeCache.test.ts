import { describe, expect, it } from 'vitest';
import type { EdgeCache } from '../src/worker/EdgeCache.js';
import { isPublicAssetPath } from '../src/worker/isPublicAssetPath.js';
import { isPublicImagePath } from '../src/worker/isPublicImagePath.js';
import { serveThroughEdgeCache } from '../src/worker/serveThroughEdgeCache.js';

class MemoryCache implements EdgeCache {
  readonly entries = new Map<string, Response>();

  async match(request: Request): Promise<Response | undefined> {
    return this.entries.get(request.url)?.clone();
  }

  async put(request: Request, response: Response): Promise<void> {
    this.entries.set(request.url, response);
  }
}

const url = `https://metrack.example/u/ana/images/${'a'.repeat(64)}?w=342`;
const immutable = (body: string) =>
  new Response(body, { headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } });

describe('serveThroughEdgeCache', () => {
  it('answers the second request from the cache without calling respond', async () => {
    const cache = new MemoryCache();
    const pending: Promise<unknown>[] = [];
    let calls = 0;
    const respond = () => {
      calls += 1;
      return new Response('bytes', {
        headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
      });
    };
    const first = await serveThroughEdgeCache(
      new Request(url),
      cache,
      (w) => pending.push(w),
      respond,
    );
    await Promise.all(pending);
    expect(await first.text()).toBe('bytes');
    expect(first.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    const second = await serveThroughEdgeCache(
      new Request(url),
      cache,
      (w) => pending.push(w),
      respond,
    );
    expect(await second.text()).toBe('bytes');
    expect(calls).toBe(1);
    expect(second.headers.get('Cache-Control')).toContain('s-maxage=3600');
  });

  it('keeps each width in its own entry and never stores a miss', async () => {
    const cache = new MemoryCache();
    const pending: Promise<unknown>[] = [];
    await serveThroughEdgeCache(
      new Request(url),
      cache,
      (w) => pending.push(w),
      () => immutable('a'),
    );
    await serveThroughEdgeCache(
      new Request(url.replace('342', '780')),
      cache,
      (w) => pending.push(w),
      () => immutable('b'),
    );
    await serveThroughEdgeCache(
      new Request(url.replace('342', '1280')),
      cache,
      (w) => pending.push(w),
      () => new Response('gone', { status: 404 }),
    );
    await Promise.all(pending);
    expect(cache.entries.size).toBe(2);
  });

  it('never stores an answer that is not immutable', async () => {
    const cache = new MemoryCache();
    const pending: Promise<unknown>[] = [];
    const response = await serveThroughEdgeCache(
      new Request(url),
      cache,
      (w) => pending.push(w),
      () => new Response('original', { headers: { 'Cache-Control': 'public, max-age=3600' } }),
    );
    await Promise.all(pending);
    expect(await response.text()).toBe('original');
    expect(cache.entries.size).toBe(0);
  });

  it('goes straight to respond when there is no cache or the request is not a GET', async () => {
    const answer = () => new Response('x');
    expect(
      await (await serveThroughEdgeCache(new Request(url), undefined, () => {}, answer)).text(),
    ).toBe('x');
    const cache = new MemoryCache();
    await serveThroughEdgeCache(new Request(url, { method: 'HEAD' }), cache, () => {}, answer);
    expect(cache.entries.size).toBe(0);
  });
});

describe('isPublicImagePath', () => {
  it('matches only the published image path', () => {
    expect(isPublicImagePath(`/u/ana/images/${'b'.repeat(64)}`)).toBe(true);
    expect(isPublicImagePath(`/api/images/${'b'.repeat(64)}`)).toBe(false);
    expect(isPublicImagePath('/u/ana/images/short')).toBe(false);
  });
});

describe('isPublicAssetPath', () => {
  it('matches only the shared theme files', () => {
    expect(isPublicAssetPath('/u/assets/site.css')).toBe(true);
    expect(isPublicAssetPath('/u/ana/')).toBe(false);
    expect(isPublicAssetPath('/assets/app.js')).toBe(false);
  });
});
