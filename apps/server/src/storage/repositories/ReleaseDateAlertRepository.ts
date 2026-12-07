import type { DateAlertKey } from '@metrack/domain';
import type { NewReleaseDateAlert } from './NewReleaseDateAlert.js';

/** The date alerts that were sent. A (subject, kind, date) triple can be recorded once per user. */
export interface ReleaseDateAlertRepository {
  /** Records the alert. Resolves to false when that key was already recorded. */
  record(alert: NewReleaseDateAlert): Promise<boolean>;
  /** The keys of every date alert recorded for the user, in one read. */
  allKeys(): Promise<DateAlertKey[]>;
}
