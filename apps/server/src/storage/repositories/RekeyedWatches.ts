import type { EpisodeWatches } from '@metrack/domain';

/** One user's watches of a series after their keys moved to the TMDB ids of a new catalog. */
export interface RekeyedWatches {
  userId: number;
  seriesId: number;
  watched: EpisodeWatches;
  skipped: string[];
}
