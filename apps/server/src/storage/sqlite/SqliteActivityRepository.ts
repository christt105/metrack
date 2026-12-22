import type { DatabaseSync } from 'node:sqlite';
import { SqlActivityRepository } from '../SqlActivityRepository.js';
import type { Row } from '../mapping/Row.js';
import type { SqlValue } from '../mapping/SqlValue.js';

export class SqliteActivityRepository extends SqlActivityRepository {
  constructor(private readonly db: DatabaseSync) {
    super();
  }

  protected async read(sql: string, ...params: SqlValue[]): Promise<Row[]> {
    return this.db.prepare(sql).all(...params);
  }

  protected async write(sql: string, ...params: SqlValue[]): Promise<void> {
    this.db.prepare(sql).run(...params);
  }
}
