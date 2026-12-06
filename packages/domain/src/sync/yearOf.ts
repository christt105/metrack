/** The year of an ISO `YYYY-MM-DD` date as a number; null when there is no date. */
export function yearOf(date: string | null): number | null {
  return date === null || date.length < 4 ? null : Number(date.slice(0, 4));
}
