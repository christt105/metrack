import type { DateAlertKey } from '@metrack/domain';
import type { UserScope } from '../../users/UserScope.js';
import { dateAlertKeyFromRow } from '../mapping/dateAlertKeyFromRow.js';
import {
  INSERT_DATE_ALERT_SQL,
  SELECT_DATE_ALERT_KEYS_SQL,
} from '../mapping/releaseDateAlertSql.js';
import type { NewReleaseDateAlert } from '../repositories/NewReleaseDateAlert.js';
import type { ReleaseDateAlertRepository } from '../repositories/ReleaseDateAlertRepository.js';
import type { D1Database } from './D1Database.js';
import { execute, queryAll } from './d1Query.js';

export class D1ReleaseDateAlertRepository implements ReleaseDateAlertRepository {
  constructor(
    private readonly db: D1Database,
    private readonly scope: UserScope,
  ) {}

  async record(alert: NewReleaseDateAlert): Promise<boolean> {
    const meta = await execute(
      this.db,
      INSERT_DATE_ALERT_SQL,
      this.scope.userId(),
      alert.subjectType,
      alert.subjectId,
      alert.kind,
      alert.releaseDate,
      alert.title,
      alert.message,
      alert.sentAt,
    );
    return meta.changes > 0;
  }

  async allKeys(): Promise<DateAlertKey[]> {
    const rows = await queryAll(this.db, SELECT_DATE_ALERT_KEYS_SQL, this.scope.userId());
    return rows.map(dateAlertKeyFromRow);
  }
}
