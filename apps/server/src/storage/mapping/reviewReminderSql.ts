/** The most reminders of one user `nextDue` reads. */
export const REVIEW_REMINDERS_READ_LIMIT = 50;

export const SCHEDULE_REVIEW_REMINDER = `INSERT INTO review_reminder (user_id, subject_type, subject_id, due_at)
   VALUES (?, ?, ?, ?)
   ON CONFLICT (user_id, subject_type, subject_id) DO UPDATE SET due_at = excluded.due_at`;

export const CANCEL_REVIEW_REMINDER =
  'DELETE FROM review_reminder WHERE user_id = ? AND subject_type = ? AND subject_id = ?';

export const NEXT_DUE_REVIEW_REMINDERS = `SELECT user_id, subject_type, subject_id FROM review_reminder
   WHERE due_at <= ?
     AND user_id = (SELECT user_id FROM review_reminder WHERE due_at <= ? ORDER BY due_at, user_id LIMIT 1)
   ORDER BY due_at, subject_type, subject_id
   LIMIT ${REVIEW_REMINDERS_READ_LIMIT}`;

export const CLEAR_DUE_REVIEW_REMINDERS =
  'DELETE FROM review_reminder WHERE user_id = ? AND due_at <= ?';
