import type { DueReviewReminders } from '../repositories/DueReviewReminders.js';
import type { ReviewSubject } from '../repositories/ReviewSubject.js';
import type { Row } from './Row.js';

const TYPES: readonly ReviewSubject['type'][] = ['movie', 'season', 'videogame', 'book'];

/** Groups the rows of `NEXT_DUE_REVIEW_REMINDERS`, which all belong to one user and carry their count of due rows. */
export function dueReviewRemindersFromRows(rows: readonly Row[]): DueReviewReminders | undefined {
  const first = rows[0];
  if (first === undefined) return undefined;
  return {
    userId: Number(first.user_id),
    total: Number(first.total),
    subjects: rows.flatMap((row) => {
      const type = TYPES.find((candidate) => candidate === row.subject_type);
      return type === undefined ? [] : [{ type, id: Number(row.subject_id) }];
    }),
  };
}
