import type { DueRelease } from './DueRelease.js';

/** When each followed title is due for its next release check, for a runtime that keeps nothing in memory. */
export interface ReleaseCheckRepository {
  /** The titles of users with an ntfy topic that are due at `now`, never checked first and then the most overdue, at most `limit`. */
  due(now: string, limit: number): Promise<DueRelease[]>;
}
