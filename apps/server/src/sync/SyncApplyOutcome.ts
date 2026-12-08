import type { EntityRef, SyncApplyResult } from '@metrack/domain';
import type { ReviewSubject } from '../storage/repositories/ReviewSubject.js';

/**
 * What a sync apply wrote: the counts, and the movies and series it created, plus the TMDB series it added seasons to,
 * whose metadata is fetched again. `pending` lists the movies and seasons it moved from not pending review to pending.
 */
export interface SyncApplyOutcome {
  result: SyncApplyResult;
  created: EntityRef[];
  pending: ReviewSubject[];
}
