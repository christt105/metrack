import type { DatabaseSync } from 'node:sqlite';
import type { NextEpisode } from '@metrack/domain';
import {
  markCheckedStatements,
  SELECT_DUE_SERIES_SQL,
  SELECT_REFRESHABLE_SEASONS_SQL,
} from '../mapping/catalogRefreshSql.js';
import { catalogRefreshCandidateFromRow } from '../mapping/catalogRefreshCandidateFromRow.js';
import { refreshableSeasonFromRow } from '../mapping/refreshableSeasonFromRow.js';
import type { CatalogRefreshCandidate } from '../repositories/CatalogRefreshCandidate.js';
import type { CatalogRefreshRepository } from '../repositories/CatalogRefreshRepository.js';
import type { RefreshableSeason } from '../repositories/RefreshableSeason.js';

export class SqliteCatalogRefreshRepository implements CatalogRefreshRepository {
  constructor(private readonly db: DatabaseSync) {}

  async listDue(dueBy: string, limit: number): Promise<CatalogRefreshCandidate[]> {
    return this.db
      .prepare(SELECT_DUE_SERIES_SQL)
      .all(dueBy, limit)
      .map(catalogRefreshCandidateFromRow);
  }

  async listSeasons(seriesId: number): Promise<RefreshableSeason[]> {
    return this.db
      .prepare(SELECT_REFRESHABLE_SEASONS_SQL)
      .all(seriesId)
      .map(refreshableSeasonFromRow);
  }

  async markChecked(
    seriesId: number,
    checkedAt: string,
    dueAt: string,
    nextEpisode?: NextEpisode | null,
  ): Promise<void> {
    this.db.exec('BEGIN');
    try {
      for (const { sql, params } of markCheckedStatements(
        seriesId,
        checkedAt,
        dueAt,
        nextEpisode,
      )) {
        this.db.prepare(sql).run(...params);
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
}
