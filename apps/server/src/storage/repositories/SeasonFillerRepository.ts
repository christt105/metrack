import type { SeasonFiller } from './SeasonFiller.js';

/** The filler classification of a series' episodes, shared by every user and kept per season. */
export interface SeasonFillerRepository {
  get(seasonId: number): Promise<SeasonFiller | undefined>;
  /**
   * Replaces what is stored for the seasons of one ordering of the series (`null` for the regular seasons) with
   * `seasons`, dropping the seasons of that ordering that are not in it. The other orderings are not touched.
   */
  replaceForOrdering(
    seriesId: number,
    episodeGroup: string | null,
    seasons: readonly SeasonFiller[],
  ): Promise<void>;
}
