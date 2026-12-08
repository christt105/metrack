import type { DatabaseSync } from 'node:sqlite';
import type { UserScope } from '../../users/UserScope.js';
import { dueReviewRemindersFromRows } from '../mapping/dueReviewRemindersFromRows.js';
import {
  CANCEL_REVIEW_REMINDER,
  CLEAR_DUE_REVIEW_REMINDERS,
  NEXT_DUE_REVIEW_REMINDERS,
  SCHEDULE_REVIEW_REMINDER,
} from '../mapping/reviewReminderSql.js';
import type { DueReviewReminders } from '../repositories/DueReviewReminders.js';
import type { ReviewReminderRepository } from '../repositories/ReviewReminderRepository.js';
import type { ReviewSubject } from '../repositories/ReviewSubject.js';

export class SqliteReviewReminderRepository implements ReviewReminderRepository {
  constructor(
    private readonly db: DatabaseSync,
    private readonly scope: UserScope,
  ) {}

  async schedule(subject: ReviewSubject, dueAt: string): Promise<void> {
    this.db
      .prepare(SCHEDULE_REVIEW_REMINDER)
      .run(this.scope.userId(), subject.type, subject.id, dueAt);
  }

  async cancel(subject: ReviewSubject): Promise<void> {
    this.db.prepare(CANCEL_REVIEW_REMINDER).run(this.scope.userId(), subject.type, subject.id);
  }

  async nextDue(at: string, limit: number): Promise<DueReviewReminders | undefined> {
    return dueReviewRemindersFromRows(
      this.db.prepare(NEXT_DUE_REVIEW_REMINDERS).all(at, at, at, limit),
    );
  }

  async clearDue(userId: number, at: string): Promise<void> {
    this.db.prepare(CLEAR_DUE_REVIEW_REMINDERS).run(userId, at);
  }
}
