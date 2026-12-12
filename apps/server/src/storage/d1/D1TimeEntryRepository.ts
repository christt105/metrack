import type { TimeEntry, TimeEntryKind } from '@metrack/domain';
import type { UserScope } from '../../users/UserScope.js';
import type { SqlStatement } from '../mapping/SqlStatement.js';
import { timeEntryFromRow } from '../mapping/timeEntryFromRow.js';
import { LIST_ITEM_TIME_ENTRIES_SQL, LIST_TIME_ENTRIES_SQL } from '../mapping/timeEntrySql.js';
import { timeEntryStatements } from '../mapping/timeEntryStatements.js';
import type { TimeEntryRepository } from '../repositories/TimeEntryRepository.js';
import type { D1Database } from './D1Database.js';
import { queryAll, statement } from './d1Query.js';

export class D1TimeEntryRepository implements TimeEntryRepository {
  constructor(
    private readonly db: D1Database,
    private readonly scope: UserScope,
  ) {}

  async list(): Promise<TimeEntry[]> {
    return (await queryAll(this.db, LIST_TIME_ENTRIES_SQL, this.scope.userId())).map(
      timeEntryFromRow,
    );
  }

  async listFor(kind: TimeEntryKind, itemId: number): Promise<TimeEntry[]> {
    const rows = await queryAll(
      this.db,
      LIST_ITEM_TIME_ENTRIES_SQL,
      this.scope.userId(),
      kind,
      itemId,
    );
    return rows.map(timeEntryFromRow);
  }

  async add(kind: TimeEntryKind, itemId: number, date: string, minutes: number): Promise<void> {
    await this.run(timeEntryStatements.add(this.scope.userId(), kind, itemId, date, minutes));
  }

  async update(entry: TimeEntry): Promise<void> {
    await this.run(timeEntryStatements.update(this.scope.userId(), entry));
  }

  async delete(entry: Pick<TimeEntry, 'id' | 'kind' | 'itemId'>): Promise<void> {
    await this.run(timeEntryStatements.delete(this.scope.userId(), entry));
  }

  async setUndated(kind: TimeEntryKind, itemId: number, minutes: number): Promise<void> {
    await this.run(timeEntryStatements.setUndated(this.scope.userId(), kind, itemId, minutes));
  }

  private async run(statements: readonly SqlStatement[]): Promise<void> {
    await this.db.batch(statements.map(({ sql, params }) => statement(this.db, sql, params)));
  }
}
