/** The year whose summary the notice on `today` (`YYYY-MM-DD`) offers: from December 1 of a year to January 31 of the next; `null` outside that window. */
export function wrappedNoticeYear(today: string): number | null {
  const year = Number(today.slice(0, 4));
  const monthDay = today.slice(5);
  if (monthDay >= '12-01') return year;
  if (monthDay <= '01-31') return year - 1;
  return null;
}
