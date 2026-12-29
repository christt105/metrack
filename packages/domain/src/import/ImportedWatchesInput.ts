import type { EpisodeWatches } from '../EpisodeWatches.js';
import type { SeriesSeasonInput } from '../SeriesSeasonInput.js';
import type { ImportedTracking } from './ImportedTracking.js';

export interface ImportedWatchesInput {
  /** The seasons the import touches, with their expected episodes. */
  seasons: readonly SeriesSeasonInput[];
  /** What the user recorded of the whole series. */
  watches: EpisodeWatches;
  skipped: readonly string[];
  /** The day each imported episode was watched, by episode key; null when unknown. */
  incoming: ReadonlyMap<string, string | null>;
  /** What the history says of each season as a whole, by season id. */
  tracking?: ReadonlyMap<number, ImportedTracking>;
  /** The rating each season has, by season id. */
  ratings?: ReadonlyMap<number, number | null>;
  /** Today as `YYYY-MM-DD`. */
  today: string;
}
