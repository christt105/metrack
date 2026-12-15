import type { Tracking } from '../Tracking.js';

/** Whether a public page shows a tracked item (a movie, season, game or book): it is not pending review. */
export function isPublished(item: Pick<Tracking, 'pendingReview'>): boolean {
  return !item.pendingReview;
}
