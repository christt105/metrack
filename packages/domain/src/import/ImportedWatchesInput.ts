import type { EpisodeWatches } from '../EpisodeWatches.js';
import type { SeriesSeasonInput } from '../SeriesSeasonInput.js';

export interface ImportedWatchesInput {
  /** The seasons the import touches, with their expected episodes. */
  seasons: readonly SeriesSeasonInput[];
  /** What the user recorded of the whole series. */
  watches: EpisodeWatches;
  skipped: readonly string[];
  /** The day each imported episode was watched, by episode key; null when unknown. */
  incoming: ReadonlyMap<string, string | null>;
  /** Today as `YYYY-MM-DD`. */
  today: string;
}
