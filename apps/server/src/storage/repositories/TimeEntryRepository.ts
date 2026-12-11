import type { TimeEntry, TimeEntryKind } from '@metrack/domain';

/**
 * The time entries of the user in scope on their games and books. Each write is one atomic step that also rewrites
 * the item's `time_spent_minutes` with the sum of its entries (null once it has none), except on a game with Steam
 * playtime snapshots, whose time Steam keeps.
 */
export interface TimeEntryRepository {
  /** Every entry of the user in scope, by kind, item and day. */
  list(): Promise<TimeEntry[]>;
  /** The entries of one item, oldest day first. */
  listFor(kind: TimeEntryKind, itemId: number): Promise<TimeEntry[]>;
  /** Adds minutes to the item's entry of that day, creating it when the day has none. */
  add(kind: TimeEntryKind, itemId: number, date: string, minutes: number): Promise<void>;
  /**
   * Stores the date and minutes of the stored entry `entry.id`. Moved to a day that has another entry of the item, it
   * adds its minutes to that entry and is removed.
   */
  update(entry: TimeEntry): Promise<void>;
  delete(entry: Pick<TimeEntry, 'id' | 'kind' | 'itemId'>): Promise<void>;
}
