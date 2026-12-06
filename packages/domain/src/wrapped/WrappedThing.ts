import type { WrappedItem } from './WrappedItem.js';

/** One thing on the calendar of a period (see `WrappedCalendar`). */
export interface WrappedThing {
  date: string;
  item: WrappedItem;
}
