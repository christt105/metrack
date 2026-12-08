import type { ReviewSubject } from './ReviewSubject.js';

/** One user's due review reminders: how many there are, and the first ones that were read. */
export interface DueReviewReminders {
  userId: number;
  total: number;
  subjects: ReviewSubject[];
}
