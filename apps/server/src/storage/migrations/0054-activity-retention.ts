import type { Migration } from '../Migration.js';

export const activityRetentionMigration: Migration = {
  version: 54,
  name: 'activity-retention',
  up: (db) => {
    db.exec(`
      ALTER TABLE activity ADD COLUMN suppressed INTEGER NOT NULL DEFAULT 0 CHECK (suppressed IN (0, 1));

      CREATE INDEX activity_day ON activity (day);
    `);
  },
};
