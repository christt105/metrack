import type { WrappedDayCount } from './WrappedDayCount.js';
import type { WrappedMonth } from './WrappedMonth.js';
import type { WrappedStreak } from './WrappedStreak.js';

/**
 * When things happened in a period. A thing is a movie viewing, a dated episode viewing, a finished season pass without dated episodes in the period (one thing on its finish day, however many episodes it holds), a finished game or book pass, or the day Steam last saw a game played (once per game and day, not on top of a finish that day). `months` has the twelve months of the period in order, December first; `weekdays` has seven counts, Monday first, and `favouriteWeekday` is an index into it.
 */
export interface WrappedCalendar {
  activeDays: number;
  days: number;
  months: WrappedMonth[];
  bestMonth: WrappedMonth | null;
  recordDay: WrappedDayCount | null;
  weekdays: number[];
  favouriteWeekday: number | null;
  streak: WrappedStreak | null;
}
