import type { DatabaseSync } from 'node:sqlite';
import type { MovieDateState } from '@metrack/domain';
import {
  movieDateParams,
  movieDateStateFromRow,
  SAVE_MOVIE_DATES_SQL,
  SELECT_MOVIE_DATES_SQL,
} from '../mapping/movieDateSql.js';
import type { MovieDateRepository } from '../repositories/MovieDateRepository.js';

export class SqliteMovieDateRepository implements MovieDateRepository {
  constructor(private readonly db: DatabaseSync) {}

  async get(movieId: number): Promise<MovieDateState | undefined> {
    const row = this.db.prepare(SELECT_MOVIE_DATES_SQL).get(movieId);
    return row ? movieDateStateFromRow(row) : undefined;
  }

  async save(movieId: number, state: MovieDateState): Promise<void> {
    this.db.prepare(SAVE_MOVIE_DATES_SQL).run(...movieDateParams(movieId, state));
  }
}
