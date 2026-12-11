import { MAX_TIME_SPENT_MINUTES } from '@metrack/domain';
import { parseHours } from './parseHours';

const HOURS_AND_MINUTES = /^(\d+)\s*h(?:ours?)?(?:\s*(\d+)\s*(?:m|min|mins|minutes?)?)?$/i;
const MINUTES_ONLY = /^(\d+)\s*(?:m|min|mins|minutes?)$/i;

/**
 * Reads the time of one entry: a decimal ("1.5"), "h:mm" ("1:30"), hours and minutes ("1h 30m", "2h") or minutes
 * ("45m"). Returns whole minutes, at least one; anything else, blank or zero gives undefined.
 */
export function parseEntryHours(text: string): number | undefined {
  const value = text.trim();
  let minutes: number | null | undefined;
  const both = HOURS_AND_MINUTES.exec(value);
  const only = MINUTES_ONLY.exec(value);
  if (both) {
    const rest = both[2] === undefined ? 0 : Number(both[2]);
    minutes = rest > 59 ? undefined : parseHours(`${both[1]}:${rest}`);
  } else if (only) {
    const typed = Number(only[1]);
    minutes = typed <= MAX_TIME_SPENT_MINUTES ? typed : undefined;
  } else {
    minutes = parseHours(value);
  }
  return typeof minutes === 'number' && minutes >= 1 ? minutes : undefined;
}
