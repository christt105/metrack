import type { ImportedTracking } from './ImportedTracking.js';
import type { ImportMovieLibrary } from './ImportMovieLibrary.js';

/**
 * The dates of a season or movie with the missing ones taken from a history: a start once it is not just planned,
 * and a finish once it is completed. A day that would put the start after the finish is left out.
 */
export function fillTrackingDates(
  current: Pick<ImportMovieLibrary, 'status' | 'startedAt' | 'finishedAt'>,
  imported: Pick<ImportedTracking, 'startedOn' | 'finishedOn'>,
): Pick<ImportMovieLibrary, 'startedAt' | 'finishedAt'> {
  const { status } = current;
  let { startedAt, finishedAt } = current;
  if (finishedAt === null && status === 'completed') {
    const { finishedOn } = imported;
    if (startedAt === null || finishedOn === null || startedAt <= finishedOn) {
      finishedAt = finishedOn;
    }
  }
  if (startedAt === null && status !== 'planned') {
    const { startedOn } = imported;
    if (finishedAt === null || startedOn === null || startedOn <= finishedAt) startedAt = startedOn;
  }
  return { startedAt, finishedAt };
}
