import { acceptsImportedViewing } from './acceptsImportedViewing.js';
import { fillTrackingDates } from './fillTrackingDates.js';
import type { ImportedMovieItem } from './ImportedMovieItem.js';
import type { ImportMovieLibrary } from './ImportMovieLibrary.js';

/**
 * The status, dates and rating an imported movie would be left with, or null when nothing changes. `stored` is what
 * the library has, null when it lacks the movie. One that is missing or only planned takes what the history says; any
 * other keeps its status and only gets the dates and rating it lacks, when the history has `tracking`.
 */
export function planImportedMovie(
  stored: ImportMovieLibrary | null,
  item: Pick<ImportedMovieItem, 'watchedOn' | 'tracking'>,
): ImportMovieLibrary | null {
  const imported = item.tracking ?? {
    status: 'completed' as const,
    startedOn: item.watchedOn,
    finishedOn: item.watchedOn,
    rating: null,
  };
  const open = stored === null || acceptsImportedViewing(stored);
  if (!open && item.tracking === undefined) return null;
  const status = open ? imported.status : stored.status;
  const next: ImportMovieLibrary = {
    status,
    ...fillTrackingDates(
      { status, startedAt: stored?.startedAt ?? null, finishedAt: stored?.finishedAt ?? null },
      imported,
    ),
    rating: stored?.rating ?? imported.rating,
  };
  const same =
    stored !== null &&
    next.status === stored.status &&
    next.startedAt === stored.startedAt &&
    next.finishedAt === stored.finishedAt &&
    next.rating === stored.rating;
  return same ? null : next;
}
