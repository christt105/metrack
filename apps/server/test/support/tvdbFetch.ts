import type { FetchFn } from '../../src/http/FetchFn.js';

export const TVDB = 'https://api4.thetvdb.com/v4';

export interface TvdbFetch {
  fetch: FetchFn;
  calls: { method: string; path: string; query: string; authorization: string | null }[];
  logins: number;
  /** Answers the next request to this path with 401 once. */
  expire(path: string): void;
  fail(path: string, status: number): void;
}

/** A TheTVDB fake: `/login` hands out numbered tokens, other paths are served from `routes` as `{ data }`. */
export function tvdbFetch(routes: Record<string, unknown>): TvdbFetch {
  const expired = new Set<string>();
  const failing = new Map<string, number>();
  const state: TvdbFetch = {
    calls: [],
    logins: 0,
    expire: (path) => void expired.add(path),
    fail: (path, status) => void failing.set(path, status),
    fetch: ((input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      const path = url.pathname.replace('/v4', '');
      const headers = new Headers(init?.headers);
      state.calls.push({
        method: init?.method ?? 'GET',
        path,
        query: url.search,
        authorization: headers.get('authorization'),
      });
      if (path === '/login' && failing.has(path)) {
        return Promise.resolve(new Response('', { status: failing.get(path) }));
      }
      if (path === '/login') {
        state.logins += 1;
        return Promise.resolve(Response.json({ data: { token: `token-${state.logins}` } }));
      }
      if (expired.delete(path)) return Promise.resolve(new Response('', { status: 401 }));
      const status = failing.get(path);
      if (status) return Promise.resolve(new Response('', { status }));
      const body = routes[path];
      if (body === undefined) return Promise.resolve(new Response('', { status: 404 }));
      return Promise.resolve(Response.json({ data: body }));
    }) as FetchFn,
  };
  return state;
}
