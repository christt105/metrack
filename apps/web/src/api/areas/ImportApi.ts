import type {
  ImportApplyResponse,
  ImportEpisodesResponse,
  ImportItem,
  ImportSeriesResponse,
  ImportTitlesResponse,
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

  series(tmdbId: number): Promise<ImportSeriesResponse> {
    return this.transport.request('GET', `/import/series/${tmdbId}`);
  }

  /** The episodes of up to `IMPORT_SEASONS_PER_READ` seasons. */
  episodes(tmdbId: number, seasons: readonly number[]): Promise<ImportEpisodesResponse> {
    return this.transport.request(
      'GET',
      `/import/series/${tmdbId}/episodes?seasons=${seasons.join(',')}`,
    );
  }

  tvmazeEpisodes(showId: number): Promise<SourceEpisodesResponse> {
    return this.transport.request('GET', `/import/tvmaze/${showId}/episodes`);
  }

  apply(items: readonly ImportItem[]): Promise<ImportApplyResponse> {
    return this.transport.request('POST', '/import/apply', { items });
  }
}
