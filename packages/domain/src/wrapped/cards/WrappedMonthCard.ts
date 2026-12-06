import type { WrappedDayCount } from '../WrappedDayCount.js';
import type { WrappedMonth } from '../WrappedMonth.js';

/** Things per month, the busiest month and the record day. */
export interface WrappedMonthCard {
  kind: 'month';
  months: WrappedMonth[];
  best: WrappedMonth;
  recordDay: WrappedDayCount | null;
}
