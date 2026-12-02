export const SCHEDULE_RELEASE_CHECK_SQL = `INSERT INTO release_check (user_id, subject_type, subject_id, next_check_at) VALUES (?, ?, ?, ?)
  ON CONFLICT (user_id, subject_type, subject_id) DO UPDATE SET next_check_at = excluded.next_check_at`;
