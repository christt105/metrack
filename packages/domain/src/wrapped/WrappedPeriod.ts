/** The period a yearly summary covers: from December 1 of the year before `year` to November 30 of `year`, as ISO `YYYY-MM-DD` days. */
export interface WrappedPeriod {
  year: number;
  start: string;
  end: string;
}
