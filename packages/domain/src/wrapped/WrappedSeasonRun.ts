import type { Season } from '../Season.js';
import type { WrappedEpisodeViewing } from './WrappedEpisodeViewing.js';
import type { WrappedItem } from './WrappedItem.js';

/** What a season had in a period: its episodes, and the span its pace is measured over with how many episodes it covers: from the first to the last viewing of an episode with its own date, or, when it has none, the start and finish of its pass with every episode. `viewings` are those dated catalog episode viewings. */
export interface WrappedSeasonRun {
  season: Season;
  item: WrappedItem;
  episodes: number;
  pacedEpisodes: number;
  start: string | null;
  end: string;
  viewings: WrappedEpisodeViewing[];
}
