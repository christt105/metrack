import { SqlCommunityPushRepository } from '../SqlCommunityPushRepository.js';
import type { Row } from '../mapping/Row.js';
import type { SqlValue } from '../mapping/SqlValue.js';
import type { D1Database } from './D1Database.js';
import { queryAll, statement } from './d1Query.js';

export class D1CommunityPushRepository extends SqlCommunityPushRepository {
  constructor(private readonly db: D1Database) {
    super();
  }

  protected read(sql: string, ...params: SqlValue[]): Promise<Row[]> {
    return queryAll(this.db, sql, ...params);
  }

  protected async transact(
    statements: readonly (readonly [string, ...SqlValue[]])[],
  ): Promise<Row[][]> {
    const results = await this.db.batch(
      statements.map(([sql, ...params]) => statement(this.db, sql, params)),
    );
    return results.map(({ results: rows }) => rows);
  }
}
