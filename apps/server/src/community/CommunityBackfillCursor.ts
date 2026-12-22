import type { ActivityCollection } from '@metrack/domain';

/** Where the next backfill batch starts: after the title `after` of `source` for the user. */
export interface CommunityBackfillCursor {
  userId: number;
  /** The entries to read; `series` stands for the episodes watched of each series. */
  source: ActivityCollection;
  after: number;
}
