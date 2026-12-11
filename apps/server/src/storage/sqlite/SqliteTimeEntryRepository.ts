import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { TimeEntry, TimeEntryKind } from '@metrack/domain';
import type { UserScope } from '../../users/UserScope.js';
import type { SqlStatement } from '../mapping/SqlStatement.js';
import { timeEntryFromRow } from '../mapping/timeEntryFromRow.js';
import { LIST_ITEM_TIME_ENTRIES_SQL, LIST_TIME_ENTRIES_SQL } from '../mapping/timeEntrySql.js';
import { timeEntryStatements } from '../mapping/timeEntryStatements.js';
import type { TimeEntryRepository } from '../repositories/TimeEntryRepository.js';

export class SqliteTimeEntryRepository implements TimeEntryRepository {
  constructor(
    private readonly db: DatabaseSync,
    private readonly scope: UserScope,
  ) {}

  async list(): Promise<TimeEntry[]> {
    return this.db.prepare(LIST_TIME_ENTRIES_SQL).all(this.scope.userId()).map(timeEntryFromRow);
  }

  async listFor(kind: TimeEntryKind, itemId: number): Promise<TimeEntry[]> {
    return this.db
      .prepare(LIST_ITEM_TIME_ENTRIES_SQL)
      .all(this.scope.userId(), kind, itemId)
      .map(timeEntryFromRow);
  }

  async add(kind: TimeEntryKind, itemId: number, date: string, minutes: number): Promise<void> {
    this.run(timeEntryStatements.add(this.scope.userId(), kind, itemId, date, minutes));
  }

  async update(entry: TimeEntry): Promise<void> {
    this.run(timeEntryStatements.update(this.scope.userId(), entry));
  }

  async delete(entry: Pick<TimeEntry, 'id' | 'kind' | 'itemId'>): Promise<void> {
    this.run(timeEntryStatements.delete(this.scope.userId(), entry));
  }

  async setUndated(kind: TimeEntryKind, itemId: number, minutes: number): Promise<void> {
    this.run(timeEntryStatements.setUndated(this.scope.userId(), kind, itemId, minutes));
  }

  private run(statements: readonly SqlStatement[]): void {
    this.db.exec('SAVEPOINT time_entry');
    try {
      for (const { sql, params } of statements) {
        this.db.prepare(sql).run(...(params as SQLInputValue[]));
      }
      this.db.exec('RELEASE time_entry');
    } catch (error) {
      this.db.exec('ROLLBACK TO time_entry');
      this.db.exec('RELEASE time_entry');
      throw error;
    }
  }
}
