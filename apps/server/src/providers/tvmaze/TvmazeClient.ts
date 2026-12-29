import type { FetchFn } from '../../http/FetchFn.js';
import { getJson, type QueryParams } from '../../http/getJson.js';
import { HttpError } from '../../http/HttpError.js';
import type { TvmazeEpisode } from './TvmazeEpisode.js';
import type { TvmazeShow } from './TvmazeShow.js';

const BASE = 'https://api.tvmaze.com';

/** Reads the public TVmaze API, which needs no key and answers 429 to more than about 20 requests in 10 seconds. */
export class TvmazeClient {
  constructor(private readonly fetchFn: FetchFn) {}

  /** The show with this TVmaze id, or null when there is none. */
  show(id: number): Promise<TvmazeShow | null> {
    return this.get(`/shows/${id}`);
  }

  /** The show IMDb knows by `imdbId`, or null when TVmaze has no match. TVmaze answers with a redirect. */
  showByImdb(imdbId: string): Promise<TvmazeShow | null> {
    return this.get('/lookup/shows', { imdb: imdbId });
  }

  /** Every regular episode of a show, or null when there is no such show. */
  episodes(id: number): Promise<TvmazeEpisode[] | null> {
    return this.get(`/shows/${id}/episodes`);
  }

  private async get<T>(path: string, params: QueryParams = {}): Promise<T | null> {
    try {
      return await getJson<T>(this.fetchFn, `${BASE}${path}`, params);
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return null;
      throw error;
    }
  }
}
