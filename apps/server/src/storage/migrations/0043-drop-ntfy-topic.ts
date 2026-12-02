import type { Migration } from '../Migration.js';

/** Release alerts go out as Web Push to each user's devices, so the per-user ntfy topic is gone. */
export const dropNtfyTopicMigration: Migration = {
  version: 43,
  name: 'drop-ntfy-topic',
  up: (db) => {
    db.exec('ALTER TABLE user_setting DROP COLUMN ntfy_topic;');
  },
};
