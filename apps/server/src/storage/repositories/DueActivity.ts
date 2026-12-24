import type { Language } from '@metrack/domain';
import type { DueActivityRow } from './DueActivityRow.js';

/** What the people one user follows did since the user was last told, reduced to what a notification names. */
export interface DueActivity {
  userId: number;
  language: Language;
  /** When the user was last told about anyone's activity, empty if never. */
  mark: string;
  /** Everyone with something due, in no particular order. */
  followeeIds: number[];
  /** The first two people, latest activity first. */
  people: { id: number; name: string; handle: string }[];
  /** The activity of the first two titles, latest day first, when only one person has something due. */
  rows: DueActivityRow[];
  titleCount: number;
}
