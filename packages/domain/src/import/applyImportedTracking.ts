import type { SeasonEntryUpdate } from '../SeasonEntryUpdate.js';
import type { SeasonTracking } from '../SeasonTracking.js';
import { fillTrackingDates } from './fillTrackingDates.js';
import type { ImportedTracking } from './ImportedTracking.js';

/**
 * Adds to the update of a season entry what a history says of the season as a whole, or answers null when that and the
 * update change nothing. Only a season not started yet takes the status: dropped as it is, in progress and paused
 * unless its episodes complete it, while completed is only ever told by the episodes. Dates and rating fill in what is
 * missing, whatever the status.
 */
export function applyImportedTracking(
  stored: SeasonTracking,
  rating: number | null,
  update: SeasonEntryUpdate,
  imported: ImportedTracking,
): SeasonEntryUpdate | null {
  const unstarted =
    stored.status === 'planned' && stored.startedAt === null && stored.finishedAt === null;
  let { status } = update.tracking;
  if (unstarted) {
    const { status: wanted } = imported;
    if (wanted === 'dropped') status = 'dropped';
    else if (status !== 'completed' && (wanted === 'in_progress' || wanted === 'paused')) {
      status = wanted;
    }
  }
  const dates = fillTrackingDates({ ...update.tracking, status }, imported);
  const next: SeasonEntryUpdate = {
    ...update,
    tracking: { ...update.tracking, status, ...dates },
    completes: status === 'completed' && stored.status !== 'completed',
    ...(rating === null && imported.rating !== null ? { rating: imported.rating } : {}),
  };
  const changes =
    next.rating !== undefined ||
    next.tracking.status !== stored.status ||
    next.tracking.startedAt !== stored.startedAt ||
    next.tracking.finishedAt !== stored.finishedAt;
  return changes ? next : null;
}
