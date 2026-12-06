/** The thresholds and list sizes of a yearly summary. */
export const WRAPPED_LIMITS = {
  /** Fewer dated things than this make a thin year. */
  thinYear: 5,
  /** Episodes a season needs in the period to be the binge or the one kept up with. */
  seasonEpisodes: 4,
  /** Rated items a category needs in the period for its own best-of list. */
  bestRated: 3,
  /** Items a best-of list shows. */
  bestItems: 6,
  /** Entries of the genre, platform and most-episodes lists. */
  topEntries: 5,
  /** Games the played list shows. */
  playedGames: 12,
  /** Covers on the closing card. */
  covers: 6,
} as const;
