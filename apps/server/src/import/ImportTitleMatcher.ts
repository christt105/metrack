import {
  acceptsImportedViewing,
  importRefKey,
  type ImportRef,
  type ImportTitleMatch,
} from '@metrack/domain';
import { HttpError } from '../http/HttpError.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { TvmazeClient } from '../providers/tvmaze/TvmazeClient.js';
import type { MovieRepository } from '../storage/repositories/MovieRepository.js';

type Found = Pick<ImportTitleMatch, 'tmdbId' | 'title' | 'year' | 'tvmazeId'>;

function yearOf(date: string | undefined): number | null {
  const year = Number(date?.slice(0, 4));
  return Number.isInteger(year) && year > 0 ? year : null;
}

/**
 * Finds on TMDB the titles another service names by their IMDb or TVmaze id. A TVmaze series is looked up by the IMDb
 * id TVmaze has for it and then by its TheTVDB id. Writes nothing.
 */
export class ImportTitleMatcher {
  constructor(
    private readonly tmdb: TmdbClient,
    private readonly tvmaze: TvmazeClient,
    private readonly movies: MovieRepository,
  ) {}

  async match(refs: readonly ImportRef[]): Promise<ImportTitleMatch[]> {
    const matches = await Promise.all(refs.map((ref) => this.matchOne(ref)));
    const movieIds = matches.flatMap((match, i) =>
      refs[i]?.kind === 'movie' && match.tmdbId !== null ? [match.tmdbId] : [],
    );
    if (movieIds.length === 0) return matches;
    const tracked = new Set(
      (await this.movies.findByTmdbIds(movieIds))
        .filter((movie) => !acceptsImportedViewing(movie))
        .map((movie) => movie.tmdbId),
    );
    return matches.map((match, i) =>
      refs[i]?.kind === 'movie' ? { ...match, tracked: tracked.has(match.tmdbId) } : match,
    );
  }

  private async matchOne(ref: ImportRef): Promise<ImportTitleMatch> {
    const none = { tmdbId: null, title: null, year: null, tvmazeId: null };
    const answer = (result: ImportTitleMatch['result'], found: Found = none) => ({
      ref: importRefKey(ref),
      result,
      ...found,
      tracked: false,
    });
    try {
      const found = ref.kind === 'movie' ? await this.movie(ref.id) : await this.series(ref);
      return found ? answer('found', found) : answer('not_found');
    } catch (error) {
      return answer(error instanceof HttpError && error.status === 429 ? 'busy' : 'unavailable');
    }
  }

  private async movie(imdbId: string): Promise<Found | null> {
    const movie = (await this.tmdb.find(imdbId, 'imdb_id')).movie_results?.[0];
    if (!movie) return null;
    return {
      tmdbId: movie.id,
      title: movie.title ?? null,
      year: yearOf(movie.release_date),
      tvmazeId: null,
    };
  }

  private async series(ref: ImportRef): Promise<Found | null> {
    if (ref.source === 'imdb') {
      const show = await this.tvmaze.showByImdb(ref.id);
      return this.seriesBy(ref.id, 'imdb_id', show?.id ?? null);
    }
    const show = await this.tvmaze.show(Number(ref.id));
    if (!show) return null;
    const { imdb, thetvdb } = show.externals ?? {};
    return (
      (imdb ? await this.seriesBy(imdb, 'imdb_id', show.id) : null) ??
      (thetvdb ? await this.seriesBy(String(thetvdb), 'tvdb_id', show.id) : null)
    );
  }

  private async seriesBy(
    externalId: string,
    source: 'imdb_id' | 'tvdb_id',
    tvmazeId: number | null,
  ): Promise<Found | null> {
    const series = (await this.tmdb.find(externalId, source)).tv_results[0];
    if (!series) return null;
    return {
      tmdbId: series.id,
      title: series.name ?? null,
      year: yearOf(series.first_air_date),
      tvmazeId,
    };
  }
}
