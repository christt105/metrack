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
import type { D1Database } from './D1Database.js';
import { execute, queryAll, statement } from './d1Query.js';

export class D1SeasonCatalogBackfillRepository implements SeasonCatalogBackfillRepository {
  constructor(private readonly db: D1Database) {}

  async listCandidates(limit: number, attemptedSince: string): Promise<CatalogCandidate[]> {
    const rows = await queryAll(this.db, SELECT_CATALOG_CANDIDATES_SQL, attemptedSince, limit);
    return rows.map(candidateFromRow);
  }

  async listOrderingUsers(seriesId: number, episodeGroup: string | null): Promise<number[]> {
    const rows = await queryAll(this.db, SELECT_ORDERING_USERS_SQL, seriesId, episodeGroup ?? '');
    return rows.map((row) => Number(row.user_id));
  }

  async markAttempted(seasonId: number, at: string): Promise<void> {
    await execute(this.db, MARK_CATALOG_ATTEMPT_SQL, seasonId, at);
  }

  async store(
    catalog: SeasonEpisodes,
    rekeyed: readonly RekeyedWatches[],
    episodeCount?: number,
  ): Promise<void> {
    const bump =
      episodeCount === undefined
        ? undefined
        : bumpCatalogVersionIfRowChanges('season', catalog.seasonId, {
            episode_count: episodeCount,
          });
    await this.db.batch([
      statement(this.db, UPSERT_CATALOG_SQL, seasonEpisodesToRow(catalog)),
      ...rekeyed.map((row) =>
        statement(this.db, REKEY_WATCHES_SQL, [
          JSON.stringify(row.watched),
          JSON.stringify(row.skipped),
          row.userId,
          row.seriesId,
        ]),
      ),
      ...(bump ? [statement(this.db, bump.sql, bump.params)] : []),
      ...(episodeCount === undefined
        ? []
        : [statement(this.db, UPDATE_SEASON_EPISODE_COUNT_SQL, [episodeCount, catalog.seasonId])]),
      statement(this.db, CLEAR_CATALOG_ATTEMPT_SQL, [catalog.seasonId]),
    ]);
  }
}
