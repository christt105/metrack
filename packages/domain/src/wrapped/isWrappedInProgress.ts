/** Whether the year of a summary is still running on `today` (`YYYY-MM-DD`), December 31 included. */
export function isWrappedInProgress(year: number, today: string): boolean {
  return today <= `${year}-12-31`;
}
