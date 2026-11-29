import type { Movie, Series } from '@metrack/domain';
import type { TvdbClient } from './TvdbClient.js';

/** Finds the TheTVDB id of a series or movie: the stored one, else the title TheTVDB lists for its TMDB id. */
export class TvdbIdResolver {
  constructor(private readonly client: TvdbClient) {}

  async series(series: Series): Promise<number | null> {
    if (series.tvdbId !== null) return series.tvdbId;
    if (series.tmdbId === null) return null;
    return (await this.client.findByTmdbId(series.tmdbId)).series;
  }

  async movie(movie: Movie): Promise<number | null> {
    if (movie.tmdbId === null) return null;
    return (await this.client.findByTmdbId(movie.tmdbId)).movie;
  }
}
