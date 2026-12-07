import type { MovieDateState } from '@metrack/domain';

/** What release checks confirmed about the premiere dates of the shared movie catalog; not scoped to a user. */
export interface MovieDateRepository {
  /** The state of a catalog movie, empty when it was never looked at; undefined for an unknown movie. */
  get(movieId: number): Promise<MovieDateState | undefined>;
  save(movieId: number, state: MovieDateState): Promise<void>;
}
