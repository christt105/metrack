import type { EdgeCache } from './EdgeCache.js';

const EDGE_CACHE_CONTROL = 'public, s-maxage=3600, max-age=31536000, immutable';

/**
 * Answers a request from the edge cache when it holds it, and otherwise from `respond`, storing a successful
 * immutable answer for an hour in the background (an original standing in for a missing variant is not stored). Cloudflare only keeps entries on a custom domain; on `workers.dev` the cache
 * never holds anything and every request is answered by `respond`. The hour bounds how long an image stays
 * reachable at the edge after its owner unpublishes it.
 */
export async function serveThroughEdgeCache(
  request: Request,
  cache: EdgeCache | undefined,
  keepInBackground: (work: Promise<unknown>) => void,
  respond: () => Response | Promise<Response>,
): Promise<Response> {
  if (!cache || request.method !== 'GET') return respond();
  const key = new Request(request.url, { method: 'GET' });
  const hit = await cache.match(key);
  if (hit) return hit;
  const response = await respond();
  if (response.status !== 200 || !response.headers.get('Cache-Control')?.includes('immutable'))
    return response;
  const stored = new Response(response.clone().body, response);
  stored.headers.set('Cache-Control', EDGE_CACHE_CONTROL);
  keepInBackground(cache.put(key, stored).catch(() => undefined));
  return response;
}
