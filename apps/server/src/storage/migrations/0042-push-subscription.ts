import type { Migration } from '../Migration.js';

/**
 * The devices that receive Web Push notifications: one browser subscription per row, owned by one user. The
 * endpoint is unique, so the same browser is never stored twice and signing in as another user moves it.
 */
export const pushSubscriptionMigration: Migration = {
  version: 42,
  name: 'push-subscription',
  up: (db) => {
    db.exec(`
      CREATE TABLE push_subscription (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent TEXT,
        created_at TEXT NOT NULL,
        last_success_at TEXT
      );

      CREATE INDEX push_subscription_user ON push_subscription (user_id);
    `);
  },
};
