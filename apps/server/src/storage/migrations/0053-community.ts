import type { Migration } from '../Migration.js';

export const communityMigration: Migration = {
  version: 53,
  name: 'community',
  up: (db) => {
    db.exec(`
      CREATE TABLE follow (
        follower_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        followee_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (follower_id, followee_id),
        CHECK (follower_id <> followee_id)
      ) WITHOUT ROWID;

      CREATE INDEX follow_followee ON follow (followee_id);

      CREATE TABLE activity (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('episodes', 'finished', 'reviewed')),
        collection TEXT NOT NULL CHECK (collection IN ('movie', 'series', 'season', 'videogame', 'book')),
        item_id INTEGER NOT NULL,
        day TEXT NOT NULL,
        episode_count INTEGER NOT NULL DEFAULT 0,
        episodes TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL,
        UNIQUE (user_id, kind, collection, item_id, day)
      );

      CREATE INDEX activity_user_day ON activity (user_id, day DESC, updated_at DESC);
    `);
  },
};
