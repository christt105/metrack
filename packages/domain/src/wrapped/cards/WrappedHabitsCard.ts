import type { WrappedStreak } from '../WrappedStreak.js';

/** The favourite weekday (an index into `weekdays`, Monday first), the longest streak and the active days. */
export interface WrappedHabitsCard {
  kind: 'habits';
  weekdays: number[];
  favouriteWeekday: number | null;
  streak: WrappedStreak | null;
  activeDays: number;
  days: number;
}
