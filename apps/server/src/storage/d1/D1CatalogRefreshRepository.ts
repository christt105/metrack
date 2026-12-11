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
import type { D1Database } from './D1Database.js';
import { queryAll, statement } from './d1Query.js';

export class D1CatalogRefreshRepository implements CatalogRefreshRepository {
  constructor(private readonly db: D1Database) {}

  async listDue(dueBy: string, limit: number): Promise<CatalogRefreshCandidate[]> {
    return (await queryAll(this.db, SELECT_DUE_SERIES_SQL, dueBy, limit)).map(
      catalogRefreshCandidateFromRow,
    );
  }

  async listSeasons(seriesId: number): Promise<RefreshableSeason[]> {
    return (await queryAll(this.db, SELECT_REFRESHABLE_SEASONS_SQL, seriesId)).map(
      refreshableSeasonFromRow,
    );
  }

  async markChecked(
    seriesId: number,
    checkedAt: string,
    dueAt: string,
    nextEpisode?: NextEpisode | null,
  ): Promise<void> {
    await this.db.batch(
      markCheckedStatements(seriesId, checkedAt, dueAt, nextEpisode).map(({ sql, params }) =>
        statement(this.db, sql, params),
      ),
    );
  }
}
