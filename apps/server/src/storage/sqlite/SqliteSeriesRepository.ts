import type { DatabaseSync } from 'node:sqlite';
import type { NextEpisode, Series } from '@metrack/domain';
import type { UserScope } from '../../users/UserScope.js';
import { seriesTable } from '../mapping/seriesTable.js';
import type { SeriesRepository } from '../repositories/SeriesRepository.js';
import { SqliteTableRepository } from './SqliteTableRepository.js';

export class SqliteSeriesRepository
  extends SqliteTableRepository<Series>
  implements SeriesRepository
{
  constructor(db: DatabaseSync, scope: UserScope) {
    super(db, scope, seriesTable);
  }

  async findByTmdbId(tmdbId: number): Promise<Series | undefined> {
    return this.findOneBy('tmdb_id', tmdbId);
  }

  async findByTvdbId(tvdbId: number): Promise<Series | undefined> {
    return this.findOneBy('tvdb_id', tvdbId);
  }

  async listFollowed(): Promise<Series[]> {
    return this.where('e.follow = 1 ORDER BY c.id');
  }

  async setNextEpisode(
    seriesId: number,
    next: NextEpisode | null,
    checkedAt: string,
  ): Promise<void> {
    this.db
      .prepare(
        'UPDATE series SET next_episode_season = ?, next_episode_number = ?, next_episode_air_date = ?, next_episode_name = ?, next_episode_checked_at = ?, owner_id = NULL WHERE id = ?',
      )
      .run(
        next?.seasonNumber ?? null,
        next?.episodeNumber ?? null,
        next?.airDate ?? null,
        next?.name ?? null,
        checkedAt,
        seriesId,
      );
  }

  async listNextHidden(): Promise<Map<number, string>> {
    const rows = this.db
      .prepare(
        'SELECT series_id, next_hidden_at FROM series_entry WHERE user_id = ? AND next_hidden_at IS NOT NULL',
      )
      .all(this.scope.userId());
    return new Map(rows.map((row) => [Number(row.series_id), String(row.next_hidden_at)]));
  }

  async setNextHidden(seriesId: number, at: string | null): Promise<boolean> {
    const result = this.db
      .prepare('UPDATE series_entry SET next_hidden_at = ? WHERE user_id = ? AND series_id = ?')
      .run(at, this.scope.userId(), seriesId);
    return Number(result.changes) > 0;
  }
}
