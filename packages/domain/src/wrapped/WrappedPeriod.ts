/** The period a yearly summary covers: from January 1 to December 31 of `year`, as ISO `YYYY-MM-DD` days. */
export interface WrappedPeriod {
  year: number;
  start: string;
  end: string;
}
