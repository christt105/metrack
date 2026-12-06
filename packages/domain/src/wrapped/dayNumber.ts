/** The days since 1970-01-01 of an ISO `YYYY-MM-DD` day. */
export function dayNumber(date: string): number {
  return Math.round(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / 86_400_000);
}
