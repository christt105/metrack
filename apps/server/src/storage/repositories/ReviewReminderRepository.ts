import type { DueReviewReminders } from './DueReviewReminders.js';
import type { ReviewSubject } from './ReviewSubject.js';

/**
 * The reminders due for titles a user marked pending review by hand, at most one per title. `schedule` and `cancel` act
 * on the user in scope; `nextDue` and `clearDue` on any user, for the scheduled job.
 */
export interface ReviewReminderRepository {
  /** Sets the reminder of a title of the user in scope to `dueAt`, replacing an earlier one. */
  schedule(subject: ReviewSubject, dueAt: string): Promise<void>;
  /** Drops the reminder of a title of the user in scope, if there is one. */
  cancel(subject: ReviewSubject): Promise<void>;
  /**
   * The user whose earliest reminder due at `at` is due first, with how many of theirs are due and the first `limit`
   * of them, earliest first, in one statement; undefined when nothing is due.
   */
  nextDue(at: string, limit: number): Promise<DueReviewReminders | undefined>;
  /** Removes every reminder of the user due at `at`. */
  clearDue(userId: number, at: string): Promise<void>;
}
