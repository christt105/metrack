import type { Migration } from '../Migration.js';

export const dropNtfyTopicMigration: Migration = {
  version: 60,
  name: 'drop-ntfy-topic',
  up: (db) => {
    db.exec('ALTER TABLE user_setting DROP COLUMN ntfy_topic');
  },
};
