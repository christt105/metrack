import type { EpisodeWatches } from '../EpisodeWatches.js';
import type { SeasonEntryUpdate } from '../SeasonEntryUpdate.js';

export interface ImportedWatchesPlan {
  /** Everything recorded of the series after the import. */
  watches: EpisodeWatches;
  updates: SeasonEntryUpdate[];
  /** The keys of the episodes that become watched. */
  added: string[];
}
