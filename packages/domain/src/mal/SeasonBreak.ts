/**
 * A long pause in the dates of a season. What follows it starts at some offset from `from` to `to`, which are the same
 * unless the episodes in between have no date.
 */
export interface SeasonBreak {
  from: number;
  to: number;
}
