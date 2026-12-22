import type { SearchResult } from '@metrack/domain';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { MovieRepository } from '../storage/repositories/MovieRepository.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import { tmdbMovieResult } from './tmdbMovieResult.js';
import { tmdbSeriesResult } from './tmdbSeriesResult.js';

/** One TMDB request for the movies and series matching a text, marked with what the library already holds. */
export class TmdbMultiSearch {
  constructor(
    private readonly client: TmdbClient,
    private readonly movies: MovieRepository,
    private readonly series: SeriesRepository,
  ) {}

  async search(query: string): Promise<SearchResult[]> {
    const found = ((await this.client.searchMulti(query)).results ?? []).filter(
      (r) => r.media_type === 'movie' || r.media_type === 'tv',
    );
    const [held, followed] = await Promise.all([
      this.movies.findByTmdbIds(found.filter((r) => r.media_type === 'movie').map((r) => r.id)),
      this.series.findByTmdbIds(found.filter((r) => r.media_type === 'tv').map((r) => r.id)),
    ]);
    const movieIds = new Map(held.map((m) => [m.tmdbId, m.id]));
    const seriesIds = new Map(followed.map((s) => [s.tmdbId, s.id]));
    return found.map((r) =>
      r.media_type === 'movie'
        ? tmdbMovieResult(r, movieIds.get(r.id) ?? null)
        : tmdbSeriesResult(r, seriesIds.get(r.id) ?? null),
    );
  }
}
