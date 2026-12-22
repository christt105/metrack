import type { Series } from '@metrack/domain';
import type { UserScope } from '../../users/UserScope.js';
import { nextMarks } from '../mapping/nextMarks.js';
import { seriesTable } from '../mapping/seriesTable.js';
import type { NextMarks } from '../repositories/NextMarks.js';
import type { SeriesRepository } from '../repositories/SeriesRepository.js';
import type { D1Database } from './D1Database.js';
import { D1TableRepository } from './D1TableRepository.js';
import { execute, queryAll } from './d1Query.js';

export class D1SeriesRepository extends D1TableRepository<Series> implements SeriesRepository {
  constructor(db: D1Database, scope: UserScope) {
    super(db, scope, seriesTable);
  }

  async findByTmdbId(tmdbId: number): Promise<Series | undefined> {
    return this.findOneBy('tmdb_id', tmdbId);
  }

  async findByTmdbIds(tmdbIds: readonly number[]): Promise<Series[]> {
    return this.findAllBy('tmdb_id', tmdbIds);
  }

  async findByTvdbId(tvdbId: number): Promise<Series | undefined> {
    return this.findOneBy('tvdb_id', tvdbId);
  }

  async listFollowed(): Promise<Series[]> {
    return this.where('e.follow = 1 ORDER BY c.id');
  }

  async listNextMarks(): Promise<Map<number, NextMarks>> {
    const rows = await queryAll(
      this.db,
      'SELECT series_id, next_hidden_at, next_pinned_at FROM series_entry WHERE user_id = ? AND (next_hidden_at IS NOT NULL OR next_pinned_at IS NOT NULL)',
      this.scope.userId(),
    );
    return new Map(rows.map((row) => [Number(row.series_id), nextMarks(row)]));
  }

  async setNextHidden(seriesId: number, at: string | null): Promise<boolean> {
    const meta = await execute(
      this.db,
      'UPDATE series_entry SET next_hidden_at = ? WHERE user_id = ? AND series_id = ?',
      at,
      this.scope.userId(),
      seriesId,
    );
    return meta.changes > 0;
  }

  async setNextPinned(seriesId: number, at: string | null): Promise<boolean> {
    const meta = await execute(
      this.db,
      'UPDATE series_entry SET next_pinned_at = ?1, next_hidden_at = CASE WHEN ?1 IS NULL THEN next_hidden_at ELSE NULL END WHERE user_id = ?2 AND series_id = ?3',
      at,
      this.scope.userId(),
      seriesId,
    );
    return meta.changes > 0;
  }
}
