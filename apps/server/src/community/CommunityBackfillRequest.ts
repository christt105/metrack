import type { CommunityBackfillCursor } from './CommunityBackfillCursor.js';

export interface CommunityBackfillRequest {
  /** Counts the missing activity without writing it. */
  dryRun: boolean;
  /** The only user to backfill; every user when left out. */
  userId?: number;
  /** The `next` of the previous batch; left out, the backfill starts over. */
  cursor?: CommunityBackfillCursor;
}
