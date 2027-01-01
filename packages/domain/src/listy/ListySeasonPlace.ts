import type { ListySeason } from './ListySeason.js';

/** Where a Listy season with watched episodes would be on TMDB. */
export interface ListySeasonPlace {
  season: ListySeason;
  /** The TMDB season number, 0 for specials, or null when the position does not say it. */
  number: number | null;
}
