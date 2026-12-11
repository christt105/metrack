import type { TimeEntryKind } from './TimeEntryKind.js';

/** Minutes a user spent on a game or book on one day (`YYYY-MM-DD`); an item has at most one entry per day. */
export interface TimeEntry {
  id: number;
  kind: TimeEntryKind;
  itemId: number;
  date: string;
  minutes: number;
}
