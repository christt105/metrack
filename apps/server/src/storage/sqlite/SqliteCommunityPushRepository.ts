import type { DatabaseSync } from 'node:sqlite';
import { SqlCommunityPushRepository } from '../SqlCommunityPushRepository.js';
import type { Row } from '../mapping/Row.js';
import type { SqlValue } from '../mapping/SqlValue.js';

export class SqliteCommunityPushRepository extends SqlCommunityPushRepository {
  constructor(private readonly db: DatabaseSync) {
    super();
  }

  protected async read(sql: string, ...params: SqlValue[]): Promise<Row[]> {
    return this.db.prepare(sql).all(...params);
  }

  protected async transact(
    statements: readonly (readonly [string, ...SqlValue[]])[],
  ): Promise<Row[][]> {
    this.db.exec('SAVEPOINT community_push');
    try {
      const rows = statements.map(([sql, ...params]) => this.db.prepare(sql).all(...params));
      this.db.exec('RELEASE community_push');
      return rows;
    } catch (error) {
      this.db.exec('ROLLBACK TO community_push');
      this.db.exec('RELEASE community_push');
      throw error;
    }
  }
}
