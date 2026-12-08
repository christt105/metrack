import type { ReviewReminderRepository } from '../storage/repositories/ReviewReminderRepository.js';
import { REVIEW_SUMMARY_THRESHOLD, type PendingReviewNotifier } from './PendingReviewNotifier.js';

/**
 * Sends the review reminders that are due, one user at a time: each user's due reminders are removed first, so a
 * reminder is sent at most once, and then the titles still pending review are notified.
 */
export class ReviewReminderJob {
  constructor(
    private readonly reminders: ReviewReminderRepository,
    private readonly notifier: PendingReviewNotifier,
  ) {}

  /** Handles at most `maxUsers` users and resolves to the number of notifications sent. */
  async run(now: Date, maxUsers: number): Promise<number> {
    const at = now.toISOString();
    let sent = 0;
    for (let handled = 0; handled < maxUsers; handled += 1) {
      const due = await this.reminders.nextDue(at, REVIEW_SUMMARY_THRESHOLD);
      if (!due) break;
      await this.reminders.clearDue(due.userId, at);
      sent += await this.notifier.notify(due.userId, due.subjects, due.total);
    }
    return sent;
  }
}
