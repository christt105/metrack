import type { Season } from '../Season.js';
import type { WrappedEpisodeViewing } from './WrappedEpisodeViewing.js';
import type { WrappedItem } from './WrappedItem.js';

/** What a season had in a period: its episodes, from the first to the last dated viewing (or the start and finish of its pass when it has no dated episodes) and its dated catalog episode viewings. */
export interface WrappedSeasonRun {
  season: Season;
  item: WrappedItem;
  episodes: number;
  start: string | null;
  end: string;
  viewings: WrappedEpisodeViewing[];
}
