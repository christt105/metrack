import type { MediaStatus } from '../MediaStatus.js';

/**
 * Whether a season is completed without saying which episodes were watched. It already counts as all watched, so an
 * import has nothing to add to it.
 */
export function isSettledSeason(status: MediaStatus, recordsEpisodes: boolean): boolean {
  return status === 'completed' && !recordsEpisodes;
}
