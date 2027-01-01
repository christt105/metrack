import type {
  ImportApplyResponse,
  ImportArtworkRequest,
  ImportArtworkResponse,
  ImportEpisodesResponse,
  ImportItem,
  ImportRef,
  ImportSeasonPartResponse,
  ImportSeriesResponse,
  ImportTitleMatch,
  ImportTitlesResponse,
  ImportWorkMatch,
  ImportWorkMatchRequest,
  SourceEpisodesResponse,
} from '@metrack/domain';
import type { HttpTransport } from '../HttpTransport';

/** Importing a history from another service: the reads of its dry run, and the write. */
export class ImportApi {
  constructor(private readonly transport: HttpTransport) {}

  /** Finds titles on TMDB by references such as `series:tvmaze:1`, up to `IMPORT_MATCH_BATCH_SIZE`. */
  matchTitles(refs: readonly string[]): Promise<ImportTitlesResponse> {
    return this.transport.request('GET', `/import/titles?refs=${refs.join(',')}`);
  }

  /** Finds the first animated title TMDB has by that name. */
  async search(kind: ImportRef['kind'], title: string): Promise<ImportTitleMatch> {
    const query = new URLSearchParams({ kind, title });
    const { titles } = await this.transport.request<{ titles: [ImportTitleMatch] }>(
      'GET',
      `/import/search?${query}`,
    );
    return titles[0];
  }

  /** `regular` asks for TMDB's own seasons even when the user follows an episode group. */
  series(tmdbId: number, regular = false): Promise<ImportSeriesResponse> {
    return this.transport.request(
      'GET',
      `/import/series/${tmdbId}${regular ? '?regular=true' : ''}`,
    );
  }

  /** The episodes of up to `IMPORT_SEASONS_PER_READ` seasons. */
  episodes(
    tmdbId: number,
    seasons: readonly number[],
    regular = false,
  ): Promise<ImportEpisodesResponse> {
    return this.transport.request(
      'GET',
      `/import/series/${tmdbId}/episodes?seasons=${seasons.join(',')}${regular ? '&regular=true' : ''}`,
    );
  }

  /** Some episodes of a season too large to read at once, from one number on. */
  seasonPart(tmdbId: number, season: number, from: number): Promise<ImportSeasonPartResponse> {
    return this.transport.request(
      'GET',
      `/import/series/${tmdbId}/seasons/${season}/episodes?from=${from}`,
    );
  }

  tvmazeEpisodes(showId: number): Promise<SourceEpisodesResponse> {
    return this.transport.request('GET', `/import/tvmaze/${showId}/episodes`);
  }

  /** Finds a game or book by what a history says of it. */
  matchWork({ kind, title, year, author }: ImportWorkMatchRequest): Promise<ImportWorkMatch> {
    const query = new URLSearchParams({ kind, title });
    if (year !== null) query.set('year', String(year));
    if (author !== null) query.set('author', author);
    return this.transport.request('GET', `/import/works?${query}`);
  }

  /** Copies some of the artwork an import left linked. */
  artwork(request: ImportArtworkRequest): Promise<ImportArtworkResponse> {
    return this.transport.request('POST', '/import/artwork', request);
  }

  apply(items: readonly ImportItem[]): Promise<ImportApplyResponse> {
    return this.transport.request('POST', '/import/apply', { items });
  }
}
