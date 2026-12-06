import { dayNumber } from './dayNumber.js';
import type { WrappedCalendar } from './WrappedCalendar.js';
import type { WrappedDayCount } from './WrappedDayCount.js';
import type { WrappedMonth } from './WrappedMonth.js';
import type { WrappedPeriod } from './WrappedPeriod.js';
import type { WrappedStreak } from './WrappedStreak.js';
import type { WrappedThing } from './WrappedThing.js';

function monthsOf(period: WrappedPeriod): string[] {
  return Array.from({ length: 12 }, (_, index) =>
    index === 0 ? `${period.year - 1}-12` : `${period.year}-${String(index).padStart(2, '0')}`,
  );
}

function longestStreak(days: readonly string[]): WrappedStreak | null {
  let best: WrappedStreak | null = null;
  let start = 0;
  for (let index = 0; index < days.length; index += 1) {
    if (index > 0 && dayNumber(days[index]!) - dayNumber(days[index - 1]!) !== 1) start = index;
    const length = index - start + 1;
    if (best === null || length > best.days) {
      best = { days: length, start: days[start]!, end: days[index]! };
    }
  }
  return best;
}

/** When the things of a period happened: by month, by day and by weekday, and the longest streak of active days. */
export function buildCalendar(
  things: readonly WrappedThing[],
  period: WrappedPeriod,
): WrappedCalendar {
  const perDay = new Map<string, number>();
  for (const thing of things) perDay.set(thing.date, (perDay.get(thing.date) ?? 0) + 1);
  const days = [...perDay.keys()].sort();
  const months: WrappedMonth[] = monthsOf(period).map((month) => ({ month, count: 0 }));
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  let recordDay: WrappedDayCount | null = null;
  for (const date of days) {
    const count = perDay.get(date)!;
    const month = months.find((entry) => entry.month === date.slice(0, 7));
    if (month) month.count += count;
    weekdays[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7]! += count;
    if (recordDay === null || count > recordDay.count) recordDay = { date, count };
  }
  const top = Math.max(...months.map((month) => month.count));
  const busiest = Math.max(...weekdays);
  return {
    activeDays: days.length,
    days: dayNumber(period.end) - dayNumber(period.start) + 1,
    months,
    bestMonth: top > 0 ? months.find((month) => month.count === top)! : null,
    recordDay,
    weekdays,
    favouriteWeekday: busiest > 0 ? weekdays.indexOf(busiest) : null,
    streak: longestStreak(days),
  };
}
