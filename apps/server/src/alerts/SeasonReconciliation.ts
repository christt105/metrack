import type { ReconciledSeason } from './ReconciledSeason.js';

/** What `reconcileSeasons` linked and created, and whether it changed any stored row beyond the time of the check. */
export interface SeasonReconciliation {
  seasons: ReconciledSeason[];
  changed: boolean;
}
