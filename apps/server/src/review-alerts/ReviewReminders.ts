import type { Logger } from '../notify/Logger.js';
import type { ReviewReminderRepository } from '../storage/repositories/ReviewReminderRepository.js';
import type { ReviewSubject } from '../storage/repositories/ReviewSubject.js';

/** How long after a title is marked pending review by hand its reminder is due. */
export const REVIEW_REMINDER_DELAY_MS = 2 * 60 * 60 * 1000;

/**
 * Keeps the review reminders of the user in scope in step with their hand edits: a title that becomes pending review
 * gets a reminder due in `REVIEW_REMINDER_DELAY_MS`, and a title that stops being pending loses it. A failure is logged
 * and never fails the edit, which is already written.
 */
export class ReviewReminders {
  constructor(
    private readonly reminders: ReviewReminderRepository,
    private readonly logger: Logger,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** `wasPending` is undefined when the state before the edit was not read; only a known change to pending schedules. */
  async edited(
    subject: ReviewSubject,
    wasPending: boolean | undefined,
    isPending: boolean,
  ): Promise<void> {
    try {
      if (!isPending) {
        await this.reminders.cancel(subject);
      } else if (wasPending === false) {
        const due = new Date(this.now().getTime() + REVIEW_REMINDER_DELAY_MS);
        await this.reminders.schedule(subject, due.toISOString());
      }
    } catch (error) {
      this.logger.error(
        `review reminder update failed for ${subject.type} ${subject.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
