import type { MovieDateState } from '@metrack/domain';
import {
  movieDateParams,
  movieDateStateFromRow,
  SAVE_MOVIE_DATES_SQL,
  SELECT_MOVIE_DATES_SQL,
} from '../mapping/movieDateSql.js';
import type { MovieDateRepository } from '../repositories/MovieDateRepository.js';
import type { D1Database } from './D1Database.js';
import { execute, queryFirst } from './d1Query.js';

export class D1MovieDateRepository implements MovieDateRepository {
  constructor(private readonly db: D1Database) {}

  async get(movieId: number): Promise<MovieDateState | undefined> {
    const row = await queryFirst(this.db, SELECT_MOVIE_DATES_SQL, movieId);
    return row ? movieDateStateFromRow(row) : undefined;
  }

  async save(movieId: number, state: MovieDateState): Promise<void> {
    await execute(this.db, SAVE_MOVIE_DATES_SQL, ...movieDateParams(movieId, state));
  }
}
