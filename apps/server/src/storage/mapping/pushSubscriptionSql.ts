export const SAVE_PUSH_SUBSCRIPTION = `INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, user_agent, created_at)
   VALUES (?, ?, ?, ?, ?, ?)
   ON CONFLICT (endpoint) DO UPDATE SET
     user_id = excluded.user_id,
     p256dh = excluded.p256dh,
     auth = excluded.auth,
     user_agent = excluded.user_agent`;

export const LIST_PUSH_SUBSCRIPTIONS =
  'SELECT * FROM push_subscription WHERE user_id = ? ORDER BY id';

export const DELETE_PUSH_SUBSCRIPTION =
  'DELETE FROM push_subscription WHERE user_id = ? AND id = ?';

export const DELETE_PUSH_SUBSCRIPTION_BY_ENDPOINT =
  'DELETE FROM push_subscription WHERE user_id = ? AND endpoint = ?';

export const MARK_PUSH_SUCCESS =
  'UPDATE push_subscription SET last_success_at = ? WHERE user_id = ? AND id = ?';

export const PUSH_USER_IDS = 'SELECT DISTINCT user_id FROM push_subscription ORDER BY user_id';
