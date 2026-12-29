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

const ANIMATION_GENRE = 16;

function yearOf(date: string | undefined): number | null {
  const year = Number(date?.slice(0, 4));
  return Number.isInteger(year) && year > 0 ? year : null;
}

/**
 * Finds on TMDB the titles another service names by their IMDb or TVmaze id. A TVmaze series is looked up by the IMDb
 * id TVmaze has for it and then by its TheTVDB id. A movie may also come with its TMDB id. Writes nothing.
 */
export class ImportTitleMatcher {
  constructor(
    private readonly tmdb: TmdbClient,
    private readonly tvmaze: TvmazeClient,
    private readonly movies: MovieRepository,
  ) {}

  async match(refs: readonly ImportRef[]): Promise<ImportTitleMatch[]> {
    const matches = await Promise.all(
      refs.map((ref) =>
        this.answer(importRefKey(ref), () =>
          ref.kind === 'movie' ? this.movie(ref) : this.series(ref),
        ),
      ),
    );
    return this.withLibrary(matches, (_, i) => refs[i]?.kind === 'movie');
  }

  /** The first animated title TMDB finds by name, which may well be another one: the user has to confirm it. */
  async searchAnimation(kind: ImportRef['kind'], title: string): Promise<ImportTitleMatch> {
    const match = await this.answer(title, async () => {
      const { results } = await this.tmdb.search(kind === 'movie' ? 'movie' : 'tv', title, null);
      const found = results?.find(({ genre_ids }) => genre_ids?.includes(ANIMATION_GENRE));
      if (!found) return null;
      return {
        tmdbId: found.id,
        title: found.title ?? found.name ?? null,
        year: yearOf(found.release_date ?? found.first_air_date),
        tvmazeId: null,
      };
    });
    const [checked = match] = await this.withLibrary([match], () => kind === 'movie');
    return checked;
  }

  private async withLibrary(
    matches: readonly ImportTitleMatch[],
    isMovie: (match: ImportTitleMatch, index: number) => boolean,
  ): Promise<ImportTitleMatch[]> {
    const ids = matches.flatMap((match, i) =>
      isMovie(match, i) && match.tmdbId !== null ? [match.tmdbId] : [],
    );
    if (ids.length === 0) return [...matches];
    const stored = new Map(
      (await this.movies.findByTmdbIds(ids)).map((movie) => [movie.tmdbId, movie]),
    );
    return matches.map((match, i) => {
      const movie = isMovie(match, i) ? stored.get(match.tmdbId) : undefined;
      if (!movie) return match;
      const { status, startedAt, finishedAt, rating } = movie;
      return {
        ...match,
        tracked: !acceptsImportedViewing(movie),
        library: { status, startedAt, finishedAt, rating },
      };
    });
  }

  private async answer(ref: string, find: () => Promise<Found | null>): Promise<ImportTitleMatch> {
    const none = { tmdbId: null, title: null, year: null, tvmazeId: null };
    const answer = (result: ImportTitleMatch['result'], found: Found = none) => ({
      ref,
      result,
      ...found,
      tracked: false,
    });
    try {
      const found = await find();
      return found ? answer('found', found) : answer('not_found');
    } catch (error) {
      return answer(error instanceof HttpError && error.status === 429 ? 'busy' : 'unavailable');
    }
  }

  private async movie(ref: ImportRef): Promise<Found | null> {
    const movie = ref.source === 'tmdb' ? await this.movieById(ref.id) : await this.movieBy(ref.id);
    if (!movie) return null;
    return {
      tmdbId: movie.id,
      title: movie.title ?? null,
      year: yearOf(movie.release_date),
      tvmazeId: null,
    };
  }

  private async movieBy(imdbId: string) {
    return (await this.tmdb.find(imdbId, 'imdb_id')).movie_results?.[0];
  }

  private async movieById(tmdbId: string) {
    try {
      return await this.tmdb.movie(Number(tmdbId));
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return undefined;
      throw error;
    }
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
