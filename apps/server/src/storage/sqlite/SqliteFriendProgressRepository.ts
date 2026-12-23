import type { DatabaseSync } from 'node:sqlite';
import type { Row } from '../mapping/Row.js';
import type { SqlValue } from '../mapping/SqlValue.js';
import { SqlFriendProgressRepository } from '../SqlFriendProgressRepository.js';

export class SqliteFriendProgressRepository extends SqlFriendProgressRepository {
  constructor(private readonly db: DatabaseSync) {
    super();
  }

  protected async read(sql: string, ...params: SqlValue[]): Promise<Row[]> {
    return this.db.prepare(sql).all(...params);
  }
}
