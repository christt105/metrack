import type { Tracking } from '../Tracking.js';
import { isPublished } from './isPublished.js';

/**
 * Whether a public page shows a series, given its seasons in the ordering the user follows: it has no season,
 * or at least one that is shown, so a series whose seasons are all pending review does not give them away.
 */
export function isSeriesPublished(seasons: readonly Pick<Tracking, 'pendingReview'>[]): boolean {
  return seasons.length === 0 || seasons.some(isPublished);
}
