/** The summary year an ISO date or timestamp belongs to: its calendar year, or the next one for a December date; null when there is no date. */
export function wrappedYearOfDate(date: string | null | undefined): string | null {
  if (!date) return null;
  const year = Number(date.slice(0, 4));
  return date.slice(5, 7) === '12' ? String(year + 1) : String(year);
}
