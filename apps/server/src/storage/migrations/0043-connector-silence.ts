import type { Migration } from '../Migration.js';

/**
 * Remembers that the owner was already warned about a silent home connector, so the cloud warns once per outage.
 * The row exists while the warning stands and is deleted when the connector talks again.
 */
export const connectorSilenceMigration: Migration = {
  version: 43,
  name: 'connector-silence',
  up: (db) => {
    db.exec(`
      CREATE TABLE connector_silence (
        user_id INTEGER PRIMARY KEY REFERENCES user (id) ON DELETE CASCADE,
        alerted_at TEXT NOT NULL
      );
    `);
  },
};
