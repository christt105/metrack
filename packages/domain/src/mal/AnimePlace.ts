/** Where an anime entry starts on TMDB. */
export interface AnimePlace {
  tmdbId: number;
  /** The regular TMDB season, 0 for the specials, or null when the entry counts through all of them. */
  season: number | null;
  /** How many episodes of the season come before the entry. */
  offset: number;
}
