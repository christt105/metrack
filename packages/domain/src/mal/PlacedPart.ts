/** One TMDB season an anime entry covers, whole or in part. */
export interface PlacedPart {
  season: number;
  /** How many episodes of the season come before the entry, which orders the entries of a season. */
  offset: number;
  /** Whether the entry begins in this season, and whether what was watched of it ends here. */
  first: boolean;
  last: boolean;
}
