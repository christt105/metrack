import type { Row } from '../mapping/Row.js';
import type { SqlValue } from '../mapping/SqlValue.js';
import { SqlFriendProgressRepository } from '../SqlFriendProgressRepository.js';
import type { D1Database } from './D1Database.js';
import { queryAll } from './d1Query.js';

export class D1FriendProgressRepository extends SqlFriendProgressRepository {
  constructor(private readonly db: D1Database) {
    super();
  }

  protected read(sql: string, ...params: SqlValue[]): Promise<Row[]> {
    return queryAll(this.db, sql, ...params);
  }
}
