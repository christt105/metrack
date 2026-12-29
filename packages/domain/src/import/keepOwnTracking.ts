import type { SeasonEntryUpdate } from '../SeasonEntryUpdate.js';
import type { SeasonTracking } from '../SeasonTracking.js';

/**
 * The update of a season entry without what would replace the user's own tracking. A season not started yet takes
 * the derived status and dates. One the user already started keeps its status, dates and rewatches: a missing date is
 * filled in, and a season in progress completes once every episode is watched. A derived date that contradicts a
 * stored one is left out.
 */
export function keepOwnTracking(
  stored: SeasonTracking,
  update: SeasonEntryUpdate,
): SeasonEntryUpdate {
  const derived = update.tracking;
  if (stored.status === 'planned' && stored.startedAt === null && stored.finishedAt === null) {
    return update;
  }
  const open = stored.status === 'in_progress' || stored.status === 'planned';
  const status = open ? derived.status : stored.status;
  let startedAt = stored.startedAt ?? derived.startedAt;
  let finishedAt = stored.finishedAt ?? (status === 'completed' ? derived.finishedAt : null);
  if (startedAt !== null && finishedAt !== null && startedAt > finishedAt) {
    if (stored.finishedAt === null) finishedAt = null;
    else if (stored.startedAt === null) startedAt = null;
  }
  return {
    ...update,
    tracking: {
      ...derived,
      status,
      startedAt,
      finishedAt,
      rewatches: stored.rewatches,
      wantsRewatch: stored.wantsRewatch,
    },
    completes: status === 'completed' && stored.status !== 'completed',
  };
}
