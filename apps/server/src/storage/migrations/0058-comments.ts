import type { Migration } from '../Migration.js';

export const commentsMigration: Migration = {
  version: 58,
  name: 'comments',
  up: (db) => {
    db.exec(`
      CREATE TABLE comment (
        id INTEGER PRIMARY KEY,
        owner_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        collection TEXT NOT NULL CHECK (collection IN ('movie', 'series', 'season', 'videogame', 'book')),
        item_id INTEGER NOT NULL,
        author_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
        created_at TEXT NOT NULL,
        edited_at TEXT,
        notified_at TEXT
      );

      CREATE INDEX comment_entry ON comment (owner_id, collection, item_id, created_at);
      CREATE INDEX comment_author ON comment (author_id, created_at);
      CREATE INDEX comment_unnotified ON comment (owner_id) WHERE notified_at IS NULL;

      CREATE TABLE reaction (
        owner_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        collection TEXT NOT NULL CHECK (collection IN ('movie', 'series', 'season', 'videogame', 'book')),
        item_id INTEGER NOT NULL,
        author_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
        emoji TEXT NOT NULL CHECK (emoji IN ('heart', 'laugh', 'fire', 'wow', 'sad', 'clap')),
        created_at TEXT NOT NULL,
        notified_at TEXT,
        PRIMARY KEY (owner_id, collection, item_id, author_id)
      ) WITHOUT ROWID;

      CREATE INDEX reaction_author ON reaction (author_id);
    `);
  },
};
