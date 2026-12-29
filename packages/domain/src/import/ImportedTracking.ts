import type { MediaStatus } from '../MediaStatus.js';

/** What a history says about a season or a movie as a whole, for services that keep more than viewings. */
export interface ImportedTracking {
  status: MediaStatus;
  /** ISO `YYYY-MM-DD`, or null when the history has no day. */
  startedOn: string | null;
  finishedOn: string | null;
  /** From 1 to 7, or null when it has none. */
  rating: number | null;
}
