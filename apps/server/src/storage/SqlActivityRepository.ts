import type { ActivityCollection, ActivityRow, CommunityPerson } from '@metrack/domain';
import { datedEntriesSql, missingActivitySql } from './mapping/activityBackfillSql.js';
import {
  activityFromRow,
  datedEntryFromRow,
  followFromRow,
  personFromRow,
  storedActivityFromRow,
} from './mapping/communityRows.js';
import {
  ACTIVITY_EXPORT_SQL,
  activityRowsSql,
  FOLLOW_EXPORT_SQL,
  FOLLOW_SQL,
  PEOPLE_SQL,
  PRUNE_ACTIVITY_SQL,
  UNFOLLOW_SQL,
  VISIBLE_TARGET_SQL,
} from './mapping/communitySql.js';
import type { Row } from './mapping/Row.js';
import type { SqlValue } from './mapping/SqlValue.js';
import type { ActivityRepository } from './repositories/ActivityRepository.js';
import type { DatedEntry } from './repositories/DatedEntry.js';
import type { ExportedFollow } from './repositories/ExportedFollow.js';
import type { MissingActivity } from './repositories/MissingActivity.js';
import type { StoredActivity } from './repositories/StoredActivity.js';

export abstract class SqlActivityRepository implements ActivityRepository {
  protected abstract read(sql: string, ...params: SqlValue[]): Promise<Row[]>;
  protected abstract write(sql: string, ...params: SqlValue[]): Promise<void>;

  async people(viewer: number): Promise<CommunityPerson[]> {
    const rows = await this.read(
      `${PEOPLE_SQL} AND u.id <> ? ORDER BY u.name COLLATE NOCASE, u.id`,
      viewer,
      viewer,
      viewer,
    );
    return rows.map(personFromRow);
  }

  async person(viewer: number, handle: string): Promise<CommunityPerson | undefined> {
    const [row] = await this.read(
      `${PEOPLE_SQL} AND u.handle = ? COLLATE NOCASE`,
      viewer,
      viewer,
      handle,
    );
    return row && personFromRow(row);
  }

  async setFollowing(
    viewer: number,
    userId: number,
    following: boolean,
    createdAt: string,
    notify?: boolean,
  ): Promise<boolean> {
    if ((await this.read(VISIBLE_TARGET_SQL, userId, viewer)).length === 0) return false;
    if (following) {
      const alerts = notify === undefined ? null : Number(notify);
      await this.write(FOLLOW_SQL, viewer, createdAt, userId, alerts);
    } else await this.write(UNFOLLOW_SQL, viewer, userId, viewer);
    return true;
  }

  async rows(
    viewer: number,
    userId: number | null,
    from: string,
    through: string,
  ): Promise<ActivityRow[]> {
    return (await this.read(activityRowsSql(userId !== null), userId ?? viewer, from, through)).map(
      activityFromRow,
    );
  }

  async follows(userId: number): Promise<ExportedFollow[]> {
    return (await this.read(FOLLOW_EXPORT_SQL, userId)).map(followFromRow);
  }

  async activity(userId: number): Promise<StoredActivity[]> {
    return (await this.read(ACTIVITY_EXPORT_SQL, userId)).map(storedActivityFromRow);
  }

  async datedEntries(
    userId: number,
    source: ActivityCollection,
    days: readonly string[],
    after: number,
    limit: number,
  ): Promise<DatedEntry[]> {
    const rows = await this.read(
      datedEntriesSql(source),
      userId,
      JSON.stringify(days),
      after,
      limit,
    );
    return rows.map(datedEntryFromRow);
  }

  async addMissing(
    userId: number,
    source: ActivityCollection,
    rows: readonly MissingActivity[],
    dryRun: boolean,
  ): Promise<number> {
    if (rows.length === 0) return 0;
    return (await this.read(missingActivitySql(source, dryRun), userId, JSON.stringify(rows)))
      .length;
  }

  async prune(before: string): Promise<void> {
    await this.write(PRUNE_ACTIVITY_SQL, before);
  }
}
