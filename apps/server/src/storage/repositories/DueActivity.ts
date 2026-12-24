import type { ActivityRow, Language } from '@metrack/domain';

/** What the people one user follows did since the user was last told, latest day first. */
export interface DueActivity {
  userId: number;
  language: Language;
  rows: ActivityRow[];
}
