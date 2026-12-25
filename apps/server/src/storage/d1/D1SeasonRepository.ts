import type { Season, SeasonOrderingNotice } from '@metrack/domain';
import type { UserScope } from '../../users/UserScope.js';
import { AWAITING_SEASON_IDS_SQL } from '../mapping/awaitingSeasonsSql.js';
import { completedEntryFromRow } from '../mapping/completedEntryFromRow.js';
import { bumpCatalogVersionWhen } from '../mapping/catalogVersionSql.js';
import {
  COMPLETED_ENTRIES_SQL,
  COMPLETED_ENTRY_CONDITION,
  REOPEN_ENTRY_SQL,
} from '../mapping/completedEntriesSql.js';
import { countOrderings, noticeFromRow, orderingsFromRows } from '../mapping/orderingsFromRows.js';
import {
  ORDERINGS_IN_USE_SQL,
  OTHER_ORDERING_NOTICES_SQL,
} from '../mapping/seasonOrderingQueries.js';
import {
  DELETE_ORPHAN_SEASON_ALERTS_SQL,
  DELETE_UNUSED_ORDERINGS_SQL,
} from '../mapping/unusedOrderingsSql.js';
import { USER_ORDERING_SQL } from '../mapping/seasonOrderingSql.js';
import { SEASON_SERIES_IDS_SQL } from '../mapping/seasonSeriesIdsSql.js';
import { seasonTable } from '../mapping/seasonTable.js';
import type { CompletedSeasonEntry } from '../repositories/CompletedSeasonEntry.js';
import type { SeasonRepository } from '../repositories/SeasonRepository.js';
import type { D1Database } from './D1Database.js';
import { D1TableRepository } from './D1TableRepository.js';
import { execute, queryAll, statement } from './d1Query.js';

export class D1SeasonRepository extends D1TableRepository<Season> implements SeasonRepository {
  constructor(db: D1Database, scope: UserScope) {
    super(db, scope, seasonTable);
  }

  async listSeriesIds(): Promise<number[]> {
    return (await queryAll(this.db, SEASON_SERIES_IDS_SQL, this.scope.userId())).map((row) =>
      Number(row.series_id),
    );
  }

  protected override readonly slugCondition: string = ` AND ${USER_ORDERING_SQL}`;

  override async list(): Promise<Season[]> {
    return this.where(`${USER_ORDERING_SQL} ORDER BY c.id`);
  }

  async listAllOrderings(): Promise<Season[]> {
    return this.where('1 = 1 ORDER BY c.id');
  }

  async listBySeries(seriesId: number): Promise<Season[]> {
    return this.where(`c.series_id = ? AND ${USER_ORDERING_SQL} ORDER BY c.number`, seriesId);
  }

  async listByOrdering(seriesId: number, episodeGroup: string | null): Promise<Season[]> {
    return this.where(
      'c.series_id = ? AND c.episode_group = ? ORDER BY c.number',
      seriesId,
      episodeGroup ?? '',
    );
  }

  async listAwaitingIds(seasonIds: readonly number[], today: string): Promise<number[]> {
    const rows = await queryAll(
      this.db,
      AWAITING_SEASON_IDS_SQL,
      this.scope.userId(),
      JSON.stringify(seasonIds),
      today,
    );
    return rows.map((row) => Number(row.season_id));
  }

  async listOrderingsInUse(seriesId: number): Promise<(string | null)[]> {
    return orderingsFromRows(await queryAll(this.db, ORDERINGS_IN_USE_SQL, seriesId));
  }

  async deleteUnusedOrderings(limit: number): Promise<number> {
    const rows = await queryAll(this.db, DELETE_UNUSED_ORDERINGS_SQL, limit);
    if (rows.length > 0) await execute(this.db, DELETE_ORPHAN_SEASON_ALERTS_SQL);
    return countOrderings(rows);
  }

  async listOtherOrderingNotices(seriesId: number): Promise<SeasonOrderingNotice[]> {
    return (await queryAll(this.db, OTHER_ORDERING_NOTICES_SQL, this.scope.userId(), seriesId)).map(
      noticeFromRow,
    );
  }

  async listCompletedEntries(seasonId: number): Promise<CompletedSeasonEntry[]> {
    return (await queryAll(this.db, COMPLETED_ENTRIES_SQL, seasonId)).map(completedEntryFromRow);
  }

  async reopenEntries(seasonId: number, userIds: readonly number[]): Promise<void> {
    if (userIds.length === 0) return;
    await this.db.batch(
      userIds.flatMap((userId) => {
        const bump = bumpCatalogVersionWhen(COMPLETED_ENTRY_CONDITION, [seasonId, userId]);
        return [
          statement(this.db, bump.sql, bump.params),
          statement(this.db, REOPEN_ENTRY_SQL, [seasonId, userId]),
        ];
      }),
    );
  }
}
