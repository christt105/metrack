import type { WrappedPlaytime } from '../wrapped/WrappedPlaytime.js';
import type { TimedViewing } from './TimedViewing.js';
import type { YearOf } from './YearOf.js';

function nextMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const number = Number(month.slice(5, 7));
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
}

/**
 * The rises of a game's monthly Steam playtime snapshots that can be placed in a year. Each rise of a snapshot over the highest one before it was played after the previous snapshot's month and by the end of its own, so it is placed in that year when those months fall in one year by `yearOf`; a drop, and a rise whose months span two years, is never placed.
 */
export function snapshotRises(
  playtime: readonly Pick<WrappedPlaytime, 'month' | 'minutes'>[],
  yearOf: YearOf,
): TimedViewing[] {
  const [first, ...rest] = [...playtime].sort((a, b) => a.month.localeCompare(b.month));
  if (first === undefined) return [];
  const placed: TimedViewing[] = [];
  let highest = first.minutes;
  let previous = first.month;
  for (const snapshot of rest) {
    if (snapshot.minutes > highest) {
      const year = yearOf(snapshot.month);
      if (year !== null && yearOf(nextMonth(previous)) === year) {
        placed.push({ year, minutes: snapshot.minutes - highest });
      }
      highest = snapshot.minutes;
    }
    previous = snapshot.month;
  }
  return placed;
}
