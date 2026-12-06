import type { Season } from '../Season.js';
import type { WrappedItem } from './WrappedItem.js';

/** A dated viewing of the episodes of a season (see `SeasonEpisodeViewing`), with the episode's air date when the catalog has it. */
export interface WrappedEpisodeViewing {
  season: Season;
  item: WrappedItem;
  key: string | null;
  date: string;
  episodes: number;
  minutes: number | null;
  airDate: string | null;
}
