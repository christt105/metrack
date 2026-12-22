import { makeDateOf } from '../sync/makeDateOf.js';

export const ACTIVITY_WINDOW_DAYS = 3;
export const ACTIVITY_BACKFILL_DAYS = 14;
export const ACTIVITY_RETENTION_DAYS = 60;
export const communityDay = makeDateOf('Europe/Madrid');

export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
