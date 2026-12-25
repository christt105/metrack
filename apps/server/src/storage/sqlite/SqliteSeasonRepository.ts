import type { DatabaseSync } from 'node:sqlite';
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
import { SqliteTableRepository } from './SqliteTableRepository.js';

export class SqliteSeasonRepository
  extends SqliteTableRepository<Season>
  implements SeasonRepository
{
  constructor(db: DatabaseSync, scope: UserScope) {
    super(db, scope, seasonTable);
  }

  async listSeriesIds(): Promise<number[]> {
    return this.db
      .prepare(SEASON_SERIES_IDS_SQL)
      .all(this.scope.userId())
      .map((row) => Number(row.series_id));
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
    return this.db
      .prepare(AWAITING_SEASON_IDS_SQL)
      .all(this.scope.userId(), JSON.stringify(seasonIds), today)
      .map((row) => Number(row.season_id));
  }

  async listOrderingsInUse(seriesId: number): Promise<(string | null)[]> {
    return orderingsFromRows(this.db.prepare(ORDERINGS_IN_USE_SQL).all(seriesId));
  }

  async deleteUnusedOrderings(limit: number): Promise<number> {
    const rows = this.db.prepare(DELETE_UNUSED_ORDERINGS_SQL).all(limit);
    if (rows.length > 0) this.db.prepare(DELETE_ORPHAN_SEASON_ALERTS_SQL).run();
    return countOrderings(rows);
  }

  async listOtherOrderingNotices(seriesId: number): Promise<SeasonOrderingNotice[]> {
    return this.db
      .prepare(OTHER_ORDERING_NOTICES_SQL)
      .all(this.scope.userId(), seriesId)
      .map(noticeFromRow);
  }

  async listCompletedEntries(seasonId: number): Promise<CompletedSeasonEntry[]> {
    return this.db.prepare(COMPLETED_ENTRIES_SQL).all(seasonId).map(completedEntryFromRow);
  }

  async reopenEntries(seasonId: number, userIds: readonly number[]): Promise<void> {
    for (const userId of userIds) {
      const bump = bumpCatalogVersionWhen(COMPLETED_ENTRY_CONDITION, [seasonId, userId]);
      this.db.prepare(bump.sql).run(...bump.params);
      this.db.prepare(REOPEN_ENTRY_SQL).run(seasonId, userId);
    }
  }
}
