import type { ReviewSubject } from './ReviewSubject.js';

/** The titles of one user whose review reminder is due. */
export interface DueReviewReminders {
  userId: number;
  subjects: ReviewSubject[];
}
