import type { Viewing } from '@metrack/domain';

/** The watched and skipped episodes of someone's series; `viewings` follows the keys asked for, with null for an episode not watched. */
export interface SeasonWatches {
  userId: number;
  seriesId: number;
  viewings: (Viewing[] | null)[];
  skipped: string[];
}
