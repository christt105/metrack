export const INSERT_DATE_ALERT_SQL = `INSERT OR IGNORE INTO release_date_alert
  (user_id, subject_type, subject_id, kind, release_date, title, message, sent_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

export const SELECT_DATE_ALERT_KEYS_SQL =
  'SELECT subject_type, subject_id, kind, release_date FROM release_date_alert WHERE user_id = ?';
