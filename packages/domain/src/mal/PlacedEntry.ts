import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { MalEntry } from './MalEntry.js';
import type { PlacedPart } from './PlacedPart.js';
import type { UnplacedEpisodes } from './UnplacedEpisodes.js';

/** Where the watched episodes of an entry are on TMDB. */
export interface PlacedEntry {
  entry: MalEntry;
  /** The seasons the entry says something about, in order. Empty when it has no certain place. */
  parts: PlacedPart[];
  watched: OrderedEpisode[];
  /** Watched episodes without a certain place, or null when there are none. */
  left: UnplacedEpisodes | null;
}
