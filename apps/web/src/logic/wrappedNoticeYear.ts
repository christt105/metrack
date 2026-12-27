import { isWrappedAvailable } from '@metrack/domain';

/** The year whose summary the notice on `today` (`YYYY-MM-DD`) offers: from the day the summary of a year is ready to January 31 of the next; `null` outside that window. */
export function wrappedNoticeYear(today: string): number | null {
  const year = Number(today.slice(0, 4));
  if (isWrappedAvailable(year, today)) return year;
  if (today.slice(5) <= '01-31') return year - 1;
  return null;
}
