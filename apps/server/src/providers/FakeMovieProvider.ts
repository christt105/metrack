import type { EntityRef, SearchResult } from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { emptyMovie } from '../media/emptyEntities.js';
import { FAKE_MOVIE_TITLE, FAKE_MOVIE_TMDB_ID } from './fakeTmdbFixtures.js';
import type { MovieRepository } from '../storage/repositories/MovieRepository.js';
import type { TitleProvider } from '../titles/TitleProvider.js';

const MOVIE = {
  ...emptyMovie(),
  title: FAKE_MOVIE_TITLE,
  overview: 'Una guardafaros investiga una señal en la costa.',
  releaseDate: '2020-01-01',
  tmdbId: FAKE_MOVIE_TMDB_ID,
};

export class FakeMovieProvider implements TitleProvider {
  readonly type = 'movie';
  readonly provider = 'fake';

  constructor(private readonly movies: MovieRepository) {}

  async search(query: string, year: number | null): Promise<SearchResult[]> {
    if (
      !MOVIE.title.toLowerCase().includes(query.toLowerCase()) ||
      (year !== null && year !== 2020)
    )
      return [];
    const existing = await this.movies.findByTmdbId(MOVIE.tmdbId);
    return [
      {
        type: this.type,
        provider: this.provider,
        externalId: String(MOVIE.tmdbId),
        title: MOVIE.title,
        originalTitle: null,
        year: 2020,
        overview: MOVIE.overview,
        posterUrl: null,
        existingId: existing?.id ?? null,
      },
    ];
  }

  async add(externalId: string): Promise<EntityRef> {
    if (externalId !== String(MOVIE.tmdbId)) throw ApiError.notFound();
    const existing = await this.movies.findByTmdbId(MOVIE.tmdbId);
    if (existing) {
      throw ApiError.conflict('already_added', 'That movie is already in the tracker', {
        existingId: existing.id,
      });
    }
    const movie = await this.movies.create(MOVIE);
    return { type: this.type, id: movie.id };
  }
}
