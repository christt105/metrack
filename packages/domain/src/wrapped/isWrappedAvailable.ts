/** Whether the summary of `year` is ready on `today` (`YYYY-MM-DD`): from December 1 of that year, once its period has ended. */
export function isWrappedAvailable(year: number, today: string): boolean {
  return today >= `${year}-12-01`;
}
