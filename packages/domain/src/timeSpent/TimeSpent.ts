/**
 * Minutes spent on an item. `byYear` splits the part that has a date by year (`YYYY`), the calendar year unless the caller placed dates otherwise (see `YearOf`), so it never sums to more than `minutes`; undated viewings only count in `minutes`.
 */
export interface TimeSpent {
  minutes: number;
  byYear: Record<string, number>;
}
