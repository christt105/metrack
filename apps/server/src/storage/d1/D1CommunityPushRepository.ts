import { SqlCommunityPushRepository } from '../SqlCommunityPushRepository.js';
import type { Row } from '../mapping/Row.js';
import type { SqlValue } from '../mapping/SqlValue.js';
import type { D1Database } from './D1Database.js';
import { execute, queryAll } from './d1Query.js';

export class D1CommunityPushRepository extends SqlCommunityPushRepository {
  constructor(private readonly db: D1Database) {
    super();
  }

  protected read(sql: string, ...params: SqlValue[]): Promise<Row[]> {
    return queryAll(this.db, sql, ...params);
  }

  protected async write(sql: string, ...params: SqlValue[]): Promise<void> {
    await execute(this.db, sql, ...params);
  }
}
