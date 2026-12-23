import type { Season } from '@metrack/domain';

/** The season entries of someone's series, in the episode order they follow. Only what tells their progress is set. */
export interface SeriesTracking {
  userId: number;
  seriesId: number;
  /** Read on demand, so a series nobody looks at costs nothing. */
  seasons: () => Season[];
  /** When the next announced episode of the series airs, `YYYY-MM-DD`; null when none is known. */
  nextAirDate: string | null;
}
