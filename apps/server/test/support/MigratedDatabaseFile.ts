import { copyFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { MigrationRunner } from '../../src/storage/MigrationRunner.js';
import { migrations } from '../../src/storage/migrations/index.js';
import { openDatabase } from '../../src/storage/sqlite/openDatabase.js';

/** A migrated database file built once and copied for each test, so no test pays for the migrations. */
export class MigratedDatabaseFile {
  private readonly template: string;

  constructor() {
    this.template = join(mkdtempSync(join(tmpdir(), 'metrack-template-')), 'metrack.db');
    const db = openDatabase(this.template);
    new MigrationRunner(db, migrations).run();
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.close();
  }

  open(path: string): DatabaseSync {
    mkdirSync(dirname(path), { recursive: true });
    copyFileSync(this.template, path);
    const db = openDatabase(path);
    db.exec('PRAGMA synchronous = OFF');
    return db;
  }
}
