/** The times that decide which activity is due, as ISO strings except `today`. */
export interface DueActivityLimits {
  /** Activity up to this moment is too old. */
  oldest: string;
  /** Someone with activity after this moment may still be adding more, so they wait. */
  settled: string;
  /** Someone the user was told about after this moment waits. */
  personBefore: string;
  /** A user told about any activity after this moment waits. */
  userBefore: string;
  /** Activity of later days waits for its day. */
  today: string;
}
