import type { NextClassification } from './NextClassification.js';
import type { NextClassificationInput } from './NextClassificationInput.js';
import { shiftDay } from './shiftDay.js';

/**
 * The group and activity date of a row. The activity date is the latest of the day of the last activity, the latest
 * viewing and, for a row that starts a new season, the air date of its episode once it has aired. A row is
 * `pinned` when the user pinned it, else `waiting` when it is not ready, else `stale` when its activity date is
 * before `today` minus `staleAfterDays` (or missing), else `active`.
 */
export function classifyNextRow(input: NextClassificationInput): NextClassification {
  const { row, today } = input;
  const dates: string[] = [];
  if (row.lastActivityAt !== null) dates.push(row.lastActivityAt.slice(0, 10));
  if (input.latestViewing !== null) dates.push(input.latestViewing.slice(0, 10));
  const airDate = row.episode.airDate;
  if (row.labels.includes('newSeason') && airDate !== null && airDate <= today) {
    dates.push(airDate.slice(0, 10));
  }
  const activityOn = dates.length === 0 ? null : dates.reduce((a, b) => (a > b ? a : b));
  if (input.pinned) return { group: 'pinned', activityOn };
  if (row.availability !== 'ready') return { group: 'waiting', activityOn };
  const stale =
    input.staleAfterDays !== null &&
    (activityOn === null || activityOn < shiftDay(today, input.staleAfterDays));
  return { group: stale ? 'stale' : 'active', activityOn };
}
