import type { DatabaseSync } from 'node:sqlite';
import type { DateAlertKey } from '@metrack/domain';
import type { UserScope } from '../../users/UserScope.js';
import { dateAlertKeyFromRow } from '../mapping/dateAlertKeyFromRow.js';
import {
  INSERT_DATE_ALERT_SQL,
  SELECT_DATE_ALERT_KEYS_SQL,
} from '../mapping/releaseDateAlertSql.js';
import type { NewReleaseDateAlert } from '../repositories/NewReleaseDateAlert.js';
import type { ReleaseDateAlertRepository } from '../repositories/ReleaseDateAlertRepository.js';

export class SqliteReleaseDateAlertRepository implements ReleaseDateAlertRepository {
  constructor(
    private readonly db: DatabaseSync,
    private readonly scope: UserScope,
  ) {}

  async record(alert: NewReleaseDateAlert): Promise<boolean> {
    const result = this.db
      .prepare(INSERT_DATE_ALERT_SQL)
      .run(
        this.scope.userId(),
        alert.subjectType,
        alert.subjectId,
        alert.kind,
        alert.releaseDate,
        alert.title,
        alert.message,
        alert.sentAt,
      );
    return Number(result.changes) > 0;
  }

  async allKeys(): Promise<DateAlertKey[]> {
    return this.db
      .prepare(SELECT_DATE_ALERT_KEYS_SQL)
      .all(this.scope.userId())
      .map(dateAlertKeyFromRow);
  }
}
