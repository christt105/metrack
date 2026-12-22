import type { Movie } from '@metrack/domain';
import type { MediaEntityRepository } from './MediaEntityRepository.js';

export interface MovieRepository extends MediaEntityRepository<Movie> {
  findByTmdbId(tmdbId: number): Promise<Movie | undefined>;
  /** The entities of the library holding any of these TMDB ids, in one query. */
  findByTmdbIds(tmdbIds: readonly number[]): Promise<Movie[]>;
  listFollowed(): Promise<Movie[]>;
}
