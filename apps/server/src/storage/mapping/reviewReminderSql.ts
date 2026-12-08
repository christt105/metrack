export const SCHEDULE_REVIEW_REMINDER = `INSERT INTO review_reminder (user_id, subject_type, subject_id, due_at)
   VALUES (?, ?, ?, ?)
   ON CONFLICT (user_id, subject_type, subject_id) DO UPDATE SET due_at = excluded.due_at`;

export const CANCEL_REVIEW_REMINDER =
  'DELETE FROM review_reminder WHERE user_id = ? AND subject_type = ? AND subject_id = ?';

export const NEXT_DUE_REVIEW_REMINDERS = `SELECT r.user_id, r.subject_type, r.subject_id,
     (SELECT COUNT(*) FROM review_reminder c WHERE c.user_id = r.user_id AND c.due_at <= ?) AS total
   FROM review_reminder r
   WHERE r.due_at <= ?
     AND r.user_id = (SELECT user_id FROM review_reminder WHERE due_at <= ? ORDER BY due_at, user_id LIMIT 1)
   ORDER BY r.due_at, r.subject_type, r.subject_id
   LIMIT ?`;

export const CLEAR_DUE_REVIEW_REMINDERS =
  'DELETE FROM review_reminder WHERE user_id = ? AND due_at <= ?';
