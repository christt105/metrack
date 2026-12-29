/**
 * What happened to one title: something was written, there was nothing to add, it failed, it was not reached because
 * the request ran out of its subrequest budget (send it again), or only part of it was done (send it again with the
 * seasons in `pendingSeasons`).
 */
export interface ImportOutcome {
  key: string;
  result: 'imported' | 'skipped' | 'failed' | 'deferred' | 'partial';
  /** Viewings written: 1 for a movie, one per episode for a series. */
  added: number;
  /** Episodes that are not in the season they were sent for, so nothing was written for them. */
  rejected: number;
  /** The season numbers still to be done; only for `partial`. */
  pendingSeasons?: number[];
  error?: string;
}
