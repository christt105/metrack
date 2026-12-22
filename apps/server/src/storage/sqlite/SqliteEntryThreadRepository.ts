import type { DatabaseSync } from 'node:sqlite';
import { SqlEntryThreadRepository } from '../SqlEntryThreadRepository.js';
import type { Row } from '../mapping/Row.js';
import type { SqlValue } from '../mapping/SqlValue.js';

export class SqliteEntryThreadRepository extends SqlEntryThreadRepository {
  constructor(private readonly db: DatabaseSync) {
    super();
  }

  protected async run(sql: string, ...params: SqlValue[]): Promise<Row[]> {
    return this.db.prepare(sql).all(...params);
  }
}
