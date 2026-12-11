import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { MigrationRunner } from '../../src/storage/MigrationRunner.js';
import { migrations } from '../../src/storage/migrations/index.js';

interface TableRows {
  insert: string;
  rows: SQLInputValue[][];
}

/** The fully migrated schema and its seed rows, captured once so each test database is a replay instead of a migration run. */
export class MigratedDatabaseTemplate {
  private readonly schema: string;
  private readonly tables: TableRows[];

  constructor() {
    const source = new DatabaseSync(':memory:');
    new MigrationRunner(source, migrations).run();
    this.schema = source
      .prepare(
        "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
      )
      .all()
      .map((row) => String(row.sql))
      .join(';\n');
    this.tables = source
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .flatMap((table) => {
        const name = String(table.name);
        const rows = source.prepare(`SELECT * FROM "${name}"`).all();
        if (rows.length === 0) return [];
        const columns = Object.keys(rows[0]!);
        const insert = `INSERT INTO "${name}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
        return [{ insert, rows: rows.map((row) => columns.map((c) => row[c] as SQLInputValue)) }];
      });
    source.close();
  }

  open(): DatabaseSync {
    const db = new DatabaseSync(':memory:');
    db.exec(this.schema);
    db.exec('BEGIN');
    db.exec('PRAGMA defer_foreign_keys = ON');
    for (const table of this.tables) {
      const statement = db.prepare(table.insert);
      for (const row of table.rows) statement.run(...row);
    }
    db.exec('COMMIT');
    return db;
  }
}
