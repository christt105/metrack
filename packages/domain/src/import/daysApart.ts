const DAY_MS = 86_400_000;

/** The days between two ISO dates, or null when either is unknown. */
export function daysApart(a: string | null, b: string | null): number | null {
  if (a === null || b === null) return null;
  return Math.round(Math.abs(Date.parse(a) - Date.parse(b)) / DAY_MS);
}
