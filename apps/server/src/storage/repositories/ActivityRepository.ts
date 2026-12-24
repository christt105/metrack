import type { ActivityCollection, ActivityRow, CommunityPerson } from '@metrack/domain';
import type { DatedEntry } from './DatedEntry.js';
import type { ExportedFollow } from './ExportedFollow.js';
import type { MissingActivity } from './MissingActivity.js';
import type { StoredActivity } from './StoredActivity.js';

export interface ActivityRepository {
  people(viewer: number): Promise<CommunityPerson[]>;
  person(viewer: number, handle: string): Promise<CommunityPerson | undefined>;
  /** False when the user is not visible. `notify` turns their notifications on or off; without it they stay as they are. */
  setFollowing(
    viewer: number,
    userId: number,
    following: boolean,
    createdAt: string,
    notify?: boolean,
  ): Promise<boolean>;
  rows(
    viewer: number,
    userId: number | null,
    from: string,
    through: string,
  ): Promise<ActivityRow[]>;
  follows(userId: number): Promise<ExportedFollow[]>;
  activity(userId: number): Promise<StoredActivity[]>;
  /**
   * The user's entries of one collection that mention any of the days, in id order after `after`. Of `series` it
   * lists the ones whose watched episodes mention them, without dates of their own.
   */
  datedEntries(
    userId: number,
    source: ActivityCollection,
    days: readonly string[],
    after: number,
    limit: number,
  ): Promise<DatedEntry[]>;
  /**
   * Adds the rows that are not stored, leaving the stored ones (suppressed included) untouched, and answers how
   * many. With `dryRun` it only counts them.
   */
  addMissing(
    userId: number,
    source: ActivityCollection,
    rows: readonly MissingActivity[],
    dryRun: boolean,
  ): Promise<number>;
  prune(before: string): Promise<void>;
}
