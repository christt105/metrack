import { wrappedNoticeYear } from './wrappedNoticeYear';

/** The year to announce on `today`: the window's year when the API lists it and it was not dismissed. */
export function wrappedNoticeFor(
  available: readonly number[],
  today: string,
  dismissed: readonly number[],
): number | null {
  const year = wrappedNoticeYear(today);
  if (year === null || !available.includes(year) || dismissed.includes(year)) return null;
  return year;
}
