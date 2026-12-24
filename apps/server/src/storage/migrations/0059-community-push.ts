import type { Migration } from '../Migration.js';

/**
 * Who gets push notifications about the community and when each was last sent, without the giscus settings nothing
 * reads any more. Everything stored before counts as already notified; whoever commented gets a settings row to hold
 * that mark.
 */
export const communityPushMigration: Migration = {
  version: 59,
  name: 'community-push',
  up: (db) => {
    db.exec(`
      ALTER TABLE follow ADD COLUMN notify INTEGER NOT NULL DEFAULT 1 CHECK (notify IN (0, 1));
      ALTER TABLE follow ADD COLUMN notified_at TEXT;
      ALTER TABLE user_setting ADD COLUMN community_alerts INTEGER NOT NULL DEFAULT 1 CHECK (community_alerts IN (0, 1));
      ALTER TABLE user_setting ADD COLUMN comment_alerts INTEGER NOT NULL DEFAULT 1 CHECK (comment_alerts IN (0, 1));
      ALTER TABLE user_setting ADD COLUMN community_notified_at TEXT;
      ALTER TABLE user_setting ADD COLUMN thread_notified_at TEXT;
      ALTER TABLE user_setting DROP COLUMN giscus_repo;
      ALTER TABLE user_setting DROP COLUMN giscus_repo_id;
      ALTER TABLE user_setting DROP COLUMN giscus_category;
      ALTER TABLE user_setting DROP COLUMN giscus_category_id;

      CREATE INDEX activity_user_updated ON activity (user_id, updated_at);
      CREATE INDEX comment_created ON comment (created_at);
      CREATE INDEX reaction_unnotified ON reaction (owner_id) WHERE notified_at IS NULL;

      INSERT OR IGNORE INTO user_setting (user_id) SELECT DISTINCT author_id FROM comment;
      UPDATE user_setting SET thread_notified_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
      UPDATE follow SET notified_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
      UPDATE comment SET notified_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
      UPDATE reaction SET notified_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
    `);
  },
};
