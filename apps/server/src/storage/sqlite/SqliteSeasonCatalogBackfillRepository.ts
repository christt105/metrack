import type { DatabaseSync } from 'node:sqlite';
import type { SeasonEpisodes } from '@metrack/domain';
import { UPSERT_CATALOG_SQL } from '../mapping/episodeWatchesSql.js';
import {
  CLEAR_CATALOG_ATTEMPT_SQL,
  MARK_CATALOG_ATTEMPT_SQL,
  REKEY_WATCHES_SQL,
  SELECT_CATALOG_CANDIDATES_SQL,
  SELECT_ORDERING_USERS_SQL,
  UPDATE_SEASON_EPISODE_COUNT_SQL,
} from '../mapping/seasonCatalogBackfillSql.js';
import { candidateFromRow } from '../mapping/candidateFromRow.js';
import { bumpCatalogVersionIfRowChanges } from '../mapping/catalogVersionSql.js';
import { seasonEpisodesToRow } from '../mapping/seasonEpisodesFromRow.js';
import type { CatalogCandidate } from '../repositories/CatalogCandidate.js';
import type { RekeyedWatches } from '../repositories/RekeyedWatches.js';
import type { SeasonCatalogBackfillRepository } from '../repositories/SeasonCatalogBackfillRepository.js';

export class SqliteSeasonCatalogBackfillRepository implements SeasonCatalogBackfillRepository {
  constructor(private readonly db: DatabaseSync) {}

  async listCandidates(limit: number, attemptedSince: string): Promise<CatalogCandidate[]> {
    return this.db
      .prepare(SELECT_CATALOG_CANDIDATES_SQL)
      .all(attemptedSince, limit)
      .map(candidateFromRow);
  }

  async listOrderingUsers(seriesId: number, episodeGroup: string | null): Promise<number[]> {
    return this.db
      .prepare(SELECT_ORDERING_USERS_SQL)
      .all(seriesId, episodeGroup ?? '')
      .map((row) => Number(row.user_id));
  }

  async markAttempted(seasonId: number, at: string): Promise<void> {
    this.db.prepare(MARK_CATALOG_ATTEMPT_SQL).run(seasonId, at);
  }

  async store(
    catalog: SeasonEpisodes,
    rekeyed: readonly RekeyedWatches[],
    episodeCount?: number,
  ): Promise<void> {
    this.db.exec('BEGIN');
    try {
      this.db.prepare(UPSERT_CATALOG_SQL).run(...seasonEpisodesToRow(catalog));
      for (const row of rekeyed) {
        this.db
          .prepare(REKEY_WATCHES_SQL)
          .run(JSON.stringify(row.watched), JSON.stringify(row.skipped), row.userId, row.seriesId);
      }
      if (episodeCount !== undefined) {
        const bump = bumpCatalogVersionIfRowChanges('season', catalog.seasonId, {
          episode_count: episodeCount,
        });
        if (bump) this.db.prepare(bump.sql).run(...bump.params);
        this.db.prepare(UPDATE_SEASON_EPISODE_COUNT_SQL).run(episodeCount, catalog.seasonId);
      }
      this.db.prepare(CLEAR_CATALOG_ATTEMPT_SQL).run(catalog.seasonId);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
}
