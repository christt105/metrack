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
import type { D1Database } from './D1Database.js';
import { execute, queryAll } from './d1Query.js';

export class D1ReviewReminderRepository implements ReviewReminderRepository {
  constructor(
    private readonly db: D1Database,
    private readonly scope: UserScope,
  ) {}

  async schedule(subject: ReviewSubject, dueAt: string): Promise<void> {
    await execute(
      this.db,
      SCHEDULE_REVIEW_REMINDER,
      this.scope.userId(),
      subject.type,
      subject.id,
      dueAt,
    );
  }

  async cancel(subject: ReviewSubject): Promise<void> {
    await execute(this.db, CANCEL_REVIEW_REMINDER, this.scope.userId(), subject.type, subject.id);
  }

  async nextDue(at: string, limit: number): Promise<DueReviewReminders | undefined> {
    return dueReviewRemindersFromRows(
      await queryAll(this.db, NEXT_DUE_REVIEW_REMINDERS, at, at, at, limit),
    );
  }

  async clearDue(userId: number, at: string): Promise<void> {
    await execute(this.db, CLEAR_DUE_REVIEW_REMINDERS, userId, at);
  }
}
