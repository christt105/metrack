import type { FetchFn } from '../../src/http/FetchFn.js';

export interface HardcoverFetch {
  fetch: FetchFn;
  calls: {
    url: string;
    method: string;
    authorization: string | null;
    userAgent: string | null;
    query: string;
  }[];
}

/** A Hardcover fake that answers every request with the given status and JSON body, or fails the network. */
export function hardcoverFetch(
  respond: { status?: number; body?: unknown; networkError?: boolean } = {},
): HardcoverFetch {
  const state: HardcoverFetch = {
    calls: [],
    fetch: ((input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      state.calls.push({
        url: input.toString(),
        method: init?.method ?? 'GET',
        authorization: headers.get('authorization'),
        userAgent: headers.get('user-agent'),
        query: (JSON.parse(String(init?.body ?? '{}')) as { query?: string }).query ?? '',
      });
      if (respond.networkError) return Promise.reject(new Error('offline'));
      return Promise.resolve(Response.json(respond.body ?? {}, { status: respond.status ?? 200 }));
    }) as FetchFn,
  };
  return state;
}
