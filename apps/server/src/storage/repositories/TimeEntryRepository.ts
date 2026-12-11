import type { TimeEntry, TimeEntryKind } from '@metrack/domain';

/**
 * The time entries of the user in scope on their games and books. Each write is one atomic step that also shifts the
 * item's `time_spent_minutes` by what the entries gained or lost, so the part of the total that no entry holds (the
 * undated time) stays, and leaves it null once the total is 0 with no entries, except on a game with Steam playtime
 * snapshots, whose time Steam keeps.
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
  /**
   * Sets the undated time of an item without Steam snapshots: its total becomes `minutes` plus the sum of its
   * entries, null when that is 0 and it has no entries. Does nothing on a game with snapshots.
   */
  setUndated(kind: TimeEntryKind, itemId: number, minutes: number): Promise<void>;
}
