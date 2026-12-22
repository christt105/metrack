import type { CatchUpBatch } from '../sync/CatchUpBatch.js';
import type { CommunityBackfillCursor } from './CommunityBackfillCursor.js';

/** One capped backfill batch, for one user. `processed` counts the titles with a day in the window. */
export interface CommunityBackfillBatch extends CatchUpBatch {
  user: { id: number; name: string } | null;
  /** The activity rows created, or missing in a dry run. */
  activities: number;
  next: CommunityBackfillCursor | null;
}
