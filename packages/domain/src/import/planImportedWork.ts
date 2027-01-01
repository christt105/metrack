import type { ImportedWorkItem } from './ImportedWorkItem.js';
import type { ImportWorkLibrary } from './ImportWorkLibrary.js';
import { planImportedMovie } from './planImportedMovie.js';

/**
 * The status, dates and rating an imported game or book would be left with, or null when nothing changes. It follows
 * `planImportedMovie`: finished ones are completed on their day, the others planned, and what the user recorded stays.
 * A marked game also completes one left paused or in progress without a finish date, as a Steam import leaves them.
 */
export function planImportedWork(
  stored: ImportWorkLibrary | null,
  item: Pick<ImportedWorkItem, 'kind' | 'completed' | 'completedOn'>,
): ImportWorkLibrary | null {
  if (
    item.kind === 'game' &&
    item.completed &&
    stored !== null &&
    (stored.status === 'paused' || stored.status === 'in_progress') &&
    stored.finishedAt === null
  ) {
    const { startedAt } = stored;
    const day = item.completedOn;
    const finishedAt = startedAt === null || day === null || startedAt <= day ? day : null;
    return { status: 'completed', startedAt, finishedAt, rating: stored.rating };
  }
  const tracking = {
    status: item.completed ? ('completed' as const) : ('planned' as const),
    startedOn: null,
    finishedOn: item.completed ? item.completedOn : null,
    rating: null,
  };
  return planImportedMovie(stored, { watchedOn: null, tracking });
}
