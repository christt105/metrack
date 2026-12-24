import { readClock } from '../alerts/readClock.js';

const TIME_ZONE = 'Europe/Madrid';
const LAST_HOUR = 23;
const FIRST_HOUR = 9;

/** Whether the community sends no notifications: from 23:00 to 9:00 on the clocks of Madrid. */
export function isCommunityQuietTime(now: Date): boolean {
  const { hour } = readClock(now, TIME_ZONE);
  return hour >= LAST_HOUR || hour < FIRST_HOUR;
}
