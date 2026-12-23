import type { FetchFn } from '../../http/FetchFn.js';
import { HttpError } from '../../http/HttpError.js';
import type { TvdbArtwork } from './TvdbArtwork.js';
import type { TvdbArtworkRecordType } from './TvdbArtworkRecordType.js';
import type { TvdbArtworkType } from './TvdbArtworkType.js';
import type { TvdbCharacter } from './TvdbCharacter.js';
import type { TvdbClientOptions } from './TvdbClientOptions.js';
import type { TvdbEnvelope } from './TvdbEnvelope.js';
import type { TvdbSearchResult } from './TvdbSearchResult.js';
import type { TvdbSeasonSummary } from './TvdbSeasonSummary.js';

const BASE = 'https://api4.thetvdb.com/v4';

/**
 * TheTVDB API v4. The bearer token comes from `/login` on first use and is kept in the instance; a request
 * answered 401 logs in again and is retried once.
 */
export class TvdbClient {
  private token: string | null = null;
  private login: Promise<string> | null = null;
  private types: Promise<TvdbArtworkType[]> | null = null;

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly options: TvdbClientOptions,
  ) {}

  /** The TheTVDB ids of the series and the movie that carry the given TMDB id; null where there is none. */
  async findByTmdbId(tmdbId: number): Promise<{ series: number | null; movie: number | null }> {
    const results = await this.get<TvdbSearchResult[]>(`/search/remoteid/${tmdbId}`).catch(
      (error: unknown) => {
        if (error instanceof HttpError && error.status === 404) return [];
        throw error;
      },
    );
    const series = results.find((r) => r.series?.id !== undefined)?.series?.id;
    const movie = results.find((r) => r.movie?.id !== undefined)?.movie?.id;
    return {
      series: series === undefined ? null : Number(series),
      movie: movie === undefined ? null : Number(movie),
    };
  }

  /** The id TheTVDB gives artwork of a kind (`Poster`, `Background`) of a record type, or null when it has none. */
  async artworkTypeId(recordType: TvdbArtworkRecordType, name: string): Promise<number | null> {
    this.types ??= this.get<TvdbArtworkType[]>('/artwork/types').catch((error: unknown) => {
      this.types = null;
      throw error;
    });
    const types = await this.types;
    return types.find((t) => t.recordType === recordType && t.name === name)?.id ?? null;
  }

  async seriesArtworks(seriesId: number, typeId: number): Promise<TvdbArtwork[]> {
    const series = await this.get<{ artworks?: TvdbArtwork[] | null }>(
      `/series/${seriesId}/artworks`,
      { type: typeId },
    );
    return series.artworks ?? [];
  }

  async seriesSeasons(seriesId: number): Promise<TvdbSeasonSummary[]> {
    const series = await this.get<{ seasons?: TvdbSeasonSummary[] | null }>(
      `/series/${seriesId}/extended`,
      { short: 'true' },
    );
    return series.seasons ?? [];
  }

  async seasonArtworks(seasonId: number): Promise<TvdbArtwork[]> {
    const season = await this.get<{ artwork?: TvdbArtwork[] | null }>(
      `/seasons/${seasonId}/extended`,
    );
    return season.artwork ?? [];
  }

  async movieArtworks(movieId: number): Promise<TvdbArtwork[]> {
    const movie = await this.get<{ artworks?: TvdbArtwork[] | null }>(
      `/movies/${movieId}/extended`,
    );
    return movie.artworks ?? [];
  }

  async seriesCharacters(seriesId: number): Promise<TvdbCharacter[]> {
    const series = await this.get<{ characters?: TvdbCharacter[] | null }>(
      `/series/${seriesId}/extended`,
    );
    return series.characters ?? [];
  }

  async movieCharacters(movieId: number): Promise<TvdbCharacter[]> {
    const movie = await this.get<{ characters?: TvdbCharacter[] | null }>(
      `/movies/${movieId}/extended`,
    );
    return movie.characters ?? [];
  }

  private async get<T>(
    path: string,
    params: Record<string, string | number> = {},
    retried = false,
  ): Promise<T> {
    const url = new URL(`${BASE}${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
    const response = await this.fetchFn(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${await this.accessToken()}` },
    });
    if (response.status === 401 && !retried) {
      this.token = null;
      return this.get<T>(path, params, true);
    }
    if (!response.ok) {
      throw new HttpError(
        `Request failed (${response.status}) for ${url.origin}${url.pathname}`,
        response.status,
      );
    }
    const body = (await response.json()) as TvdbEnvelope<T>;
    return body.data as T;
  }

  private async accessToken(): Promise<string> {
    if (this.token) return this.token;
    this.login ??= this.authenticate().finally(() => {
      this.login = null;
    });
    this.token = await this.login;
    return this.token;
  }

  private async authenticate(): Promise<string> {
    const response = await this.fetchFn(`${BASE}/login`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ apikey: this.options.apiKey, pin: this.options.pin || undefined }),
    });
    if (!response.ok) {
      throw new HttpError(`TheTVDB authentication failed (${response.status})`, response.status);
    }
    const auth = (await response.json()) as TvdbEnvelope<{ token?: string }>;
    if (!auth.data?.token) throw new Error('TheTVDB authentication returned no token');
    return auth.data.token;
  }
}
